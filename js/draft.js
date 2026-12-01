// ===== 自動暫存草稿模組 (IndexedDB Auto-Save Draft — draft.js) =====
window.VS.modules.draft = {
  DB_NAME: 'VectorStudioDraftDB',
  STORE_NAME: 'drafts',
  DRAFT_KEY: 'latest_vs_draft',
  saveTimer: null,

  init(vs) {
    this.vs = vs;
    this.injectBadgeUI();
    this.hookHistory();
    this.restoreDraft();
  },

  injectBadgeUI() {
    const brand = document.querySelector('.brand');
    if (!brand || document.getElementById('vsDraftBadge')) return;
    const badge = document.createElement('span');
    badge.id = 'vsDraftBadge';
    badge.textContent = '💾 自動草稿就緒';
    badge.title = '作品、多工作區與置入圖片自動儲存於瀏覽器本機，重整或關閉不遺失；點擊可清除草稿';
    badge.style.cssText = 'font-size:10px;padding:2px 6px;border-radius:4px;background:rgba(16,185,129,0.16);color:#6ee7b7;border:1px solid rgba(16,185,129,0.35);cursor:pointer;margin-left:4px;font-weight:500;';
    badge.addEventListener('click', () => {
      if (confirm('確定要清除本機自動暫存的草稿嗎？（不會影響已匯出的檔案）')) {
        this.clearDraft();
      }
    });
    brand.appendChild(badge);
  },

  setBadgeStatus(text, isSaving = false) {
    const badge = document.getElementById('vsDraftBadge');
    if (!badge) return;
    badge.textContent = text;
    badge.style.color = isSaving ? '#fbbf24' : '#6ee7b7';
  },

  openDB() {
    return new Promise((resolve, reject) => {
      const req = indexedDB.open(this.DB_NAME, 1);
      req.onupgradeneeded = () => {
        if (!req.result.objectStoreNames.contains(this.STORE_NAME)) {
          req.result.createObjectStore(this.STORE_NAME);
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  },

  hookHistory() {
    const origPush = this.vs.pushHistory.bind(this.vs);
    this.vs.pushHistory = () => {
      origPush();
      this.scheduleSave();
    };
  },

  scheduleSave() {
    this.setBadgeStatus('⏳ 儲存草稿中...', true);
    clearTimeout(this.saveTimer);
    this.saveTimer = setTimeout(() => this.saveNow(), 500);
  },

  async saveNow() {
    try {
      const s = this.vs.state;
      if (typeof this.vs.getActiveArtboard === 'function') {
        this.vs.getActiveArtboard();
      }
      const payload = {
        savedAt: Date.now(),
        artboards: s.artboards,
        activeArtboardId: s.activeArtboardId,
        artboardW: s.artboardW,
        artboardH: s.artboardH,
        unit: s.unit,
        showBleed: s.showBleed,
        swatches: s.swatches,
        userGuides: s.userGuides,
        shapes: s.shapes
      };
      const db = await this.openDB();
      const tx = db.transaction(this.STORE_NAME, 'readwrite');
      tx.objectStore(this.STORE_NAME).put(payload, this.DRAFT_KEY);
      tx.oncomplete = () => this.setBadgeStatus('💾 草稿已自動儲存', false);
    } catch (err) {
      console.warn('Vector Studio 草稿儲存失敗:', err);
    }
  },

  async restoreDraft() {
    try {
      const db = await this.openDB();
      const tx = db.transaction(this.STORE_NAME, 'readonly');
      const req = tx.objectStore(this.STORE_NAME).get(this.DRAFT_KEY);
      req.onsuccess = () => {
        const data = req.result;
        if (!data) return;
        const hasShapes = Array.isArray(data.shapes) && data.shapes.length > 0;
        const hasArtboards = Array.isArray(data.artboards) && data.artboards.length > 0;
        if (!hasShapes && !hasArtboards) return;

        const s = this.vs.state;
        s.shapes = data.shapes || [];
        s.artboardW = data.artboardW || s.artboardW;
        s.artboardH = data.artboardH || s.artboardH;
        s.unit = data.unit || s.unit;
        s.showBleed = !!data.showBleed;
        if (data.swatches) s.swatches = data.swatches;
        if (data.userGuides) s.userGuides = data.userGuides;

        if (hasArtboards) {
          s.artboards = data.artboards;
          s.activeArtboardId = data.activeArtboardId || data.artboards[0].id;
        } else {
          // 向下相容舊草稿：重建預設第 1 個工作區，並自動偵測右方懸空物件補回對應工作區
          const baseW = s.artboardW;
          const baseH = s.artboardH;
          s.artboards = [{ id: 'ab_1', name: '工作區域 1', x: 0, y: 0, width: baseW, height: baseH }];
          s.activeArtboardId = 'ab_1';

          s.shapes.forEach(sh => {
            const b = this.vs.getShapeBBox(sh);
            const cx = b.x + b.width / 2;
            const cy = b.y + b.height / 2;
            const insideAny = s.artboards.some(ab =>
              cx >= ab.x - 20 && cx <= ab.x + ab.width + 20 && cy >= ab.y - 20 && cy <= ab.y + ab.height + 20
            );
            if (!insideAny) {
              // 依照橫向間距推算該物件所屬的工作區位置並自動補建
              const stepX = baseW + 60;
              const slotIdx = Math.max(1, Math.round(b.x / stepX));
              const newX = slotIdx * stepX;
              if (!s.artboards.some(ab => Math.abs(ab.x - newX) < 50)) {
                s.artboards.push({
                  id: this.vs.genId('ab'),
                  name: `工作區域 ${s.artboards.length + 1}`,
                  x: newX,
                  y: 0,
                  width: baseW,
                  height: baseH
                });
              }
            }
          });
        }

        if (typeof this.vs.getActiveArtboard === 'function') {
          this.vs.getActiveArtboard();
        }
        s.selectedIds = [];
        this.vs.renderSwatches();
        this.vs.centerArtboard();
        this.vs.renderAll();
        this.setBadgeStatus('💾 已還原上次草稿', false);
      };
    } catch (err) {
      console.warn('Vector Studio 草稿還原失敗:', err);
    }
  },

  async clearDraft() {
    const db = await this.openDB();
    const tx = db.transaction(this.STORE_NAME, 'readwrite');
    tx.objectStore(this.STORE_NAME).delete(this.DRAFT_KEY);
    tx.oncomplete = () => this.setBadgeStatus('💾 草稿已清除', false);
  }
};
