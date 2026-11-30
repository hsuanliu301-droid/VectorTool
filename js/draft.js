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
    badge.title = '作品與置入圖片自動儲存於瀏覽器本機，重整或關閉不遺失；點擊可清除草稿';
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
      const payload = {
        savedAt: Date.now(),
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
        if (!data || !Array.isArray(data.shapes) || data.shapes.length === 0) return;
        const s = this.vs.state;
        s.shapes = data.shapes;
        s.artboardW = data.artboardW || s.artboardW;
        s.artboardH = data.artboardH || s.artboardH;
        s.unit = data.unit || s.unit;
        s.showBleed = !!data.showBleed;
        if (data.swatches) s.swatches = data.swatches;
        if (data.userGuides) s.userGuides = data.userGuides;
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
