// ===== 專案存檔 (.vsai) 與多工作區勾選多格式匯出模組 (io.js) =====
window.VS.modules.io = {
  init(vs) {
    this.vs = vs;
    this.injectExportArtboardPickerUI();
    this.bindEvents();
  },

  // 動態在匯出視窗內插入「選擇工作區域（勾選 / 全選）」區塊（無需改動 index.html）
  injectExportArtboardPickerUI() {
    const confirmBtn = document.getElementById('btnConfirmExport');
    if (!confirmBtn || document.getElementById('exportArtboardsBox')) return;

    const wrapper = document.createElement('div');
    wrapper.id = 'exportArtboardsBox';
    wrapper.style.cssText = 'display:flex;flex-direction:column;gap:6px;background:#1a1a1a;border:1px solid #333;border-radius:4px;padding:8px;';

    wrapper.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;">
        <span style="font-size:11px;color:#ccc;font-weight:500;">選擇匯出工作區域 (<span id="lblSelectedAbCount">1</span>)</span>
        <div style="display:flex;gap:4px;">
          <button type="button" id="btnExportSelectAll" class="icon-action-btn" style="padding:2px 6px;font-size:10px;">全選</button>
          <button type="button" id="btnExportSelectNone" class="icon-action-btn" style="padding:2px 6px;font-size:10px;">全不選</button>
        </div>
      </div>
      <div id="exportArtboardsChecklist" style="max-height:120px;overflow-y:auto;display:flex;flex-direction:column;gap:4px;"></div>
    `;

    confirmBtn.parentNode.insertBefore(wrapper, confirmBtn);

    document.getElementById('btnExportSelectAll').addEventListener('click', () => {
      document.querySelectorAll('.chk-export-ab').forEach(chk => { chk.checked = true; });
      this.updateSelectedAbCount();
    });

    document.getElementById('btnExportSelectNone').addEventListener('click', () => {
      document.querySelectorAll('.chk-export-ab').forEach(chk => { chk.checked = false; });
      this.updateSelectedAbCount();
    });
  },

  // 開啟匯出視窗時，重新整理工作區域勾選清單（預設全選）
  refreshExportArtboardChecklist() {
    const listEl = document.getElementById('exportArtboardsChecklist');
    if (!listEl) return;
    const s = this.vs.state;
    const artboards = (Array.isArray(s.artboards) && s.artboards.length > 0)
      ? s.artboards
      : [this.vs.getActiveArtboard()];

    listEl.innerHTML = '';
    artboards.forEach((ab, idx) => {
      const numStr = String(idx + 1).padStart(2, '0');
      const label = document.createElement('label');
      label.style.cssText = 'display:flex;align-items:center;gap:6px;font-size:11px;color:#eee;cursor:pointer;padding:2px 4px;border-radius:3px;';
      label.innerHTML = `
        <input type="checkbox" class="chk-export-ab" value="${ab.id}" checked />
        <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">${numStr} - ${ab.name || `工作區域 ${idx + 1}`}</span>
      `;
      label.querySelector('input').addEventListener('change', () => this.updateSelectedAbCount());
      listEl.appendChild(label);
    });
    this.updateSelectedAbCount();
  },

  updateSelectedAbCount() {
    const countEl = document.getElementById('lblSelectedAbCount');
    if (!countEl) return;
    const checked = document.querySelectorAll('.chk-export-ab:checked').length;
    const total = document.querySelectorAll('.chk-export-ab').length;
    countEl.textContent = `${checked} / ${total}`;
  },

  // 1. 儲存為日後可繼續無損編輯的 .vsai 工作檔（完整支援多工作區與頁序）
  saveProjectFile() {
    const s = this.vs.state;
    if (typeof this.vs.getActiveArtboard === 'function') {
      this.vs.getActiveArtboard();
    }
    const payload = {
      format: 'VectorStudioProject',
      version: '2.0',
      savedAt: new Date().toISOString(),
      artboards: s.artboards,
      activeArtboardId: s.activeArtboardId,
      artboard: {
        width: s.artboardW,
        height: s.artboardH,
        unit: s.unit,
        showBleed: s.showBleed
      },
      swatches: s.swatches,
      userGuides: s.userGuides,
      shapes: s.shapes
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json;charset=utf-8' });
    this.downloadBlob(blob, 'VectorStudio_專案檔.vsai');
  },

  // 2. 載入先前儲存的 .vsai 工作檔繼續編輯
  openProjectFile(file) {
    const reader = new FileReader();
    reader.onload = (ev) => {
      try {
        const data = JSON.parse(ev.target.result);
        if (!data.shapes) throw new Error('無效的專案結構');
        const s = this.vs.state;
        s.shapes = data.shapes;

        if (Array.isArray(data.artboards) && data.artboards.length > 0) {
          s.artboards = data.artboards;
          s.activeArtboardId = data.activeArtboardId || data.artboards[0].id;
        } else if (data.artboard) {
          const w = data.artboard.width || 794;
          const h = data.artboard.height || 1123;
          s.artboards = [{ id: 'ab_1', name: '工作區域 1', x: 0, y: 0, width: w, height: h }];
          s.activeArtboardId = 'ab_1';
        }

        if (data.artboard) {
          s.unit = data.artboard.unit || 'mm';
          s.showBleed = !!data.artboard.showBleed;
        }
        if (typeof this.vs.getActiveArtboard === 'function') {
          this.vs.getActiveArtboard();
        }
        if (data.swatches) s.swatches = data.swatches;
        if (data.userGuides) s.userGuides = data.userGuides;
        s.selectedIds = [];
        s.isolatedGroupId = null;
        this.vs.renderSwatches();
        this.vs.pushHistory();
        this.vs.centerArtboard();
        this.vs.renderAll();
      } catch (err) {
        alert('專案檔讀取失敗，請確認檔案為有效的 .vsai 專案格式。');
      }
    };
    reader.readAsText(file);
  },

  // 3. 匯入外部 SVG 向量檔
  importSvgFile(file) {
    const reader = new FileReader();
    reader.onload = (ev) => {
      const doc = new DOMParser().parseFromString(ev.target.result, 'image/svg+xml');
      const elements = doc.querySelectorAll('rect, circle, ellipse, line, polygon, path, text');
      elements.forEach(el => {
        const tag = el.tagName.toLowerCase();
        const base = {
          fill: el.getAttribute('fill') || '#000000',
          stroke: el.getAttribute('stroke') || 'none',
          strokeWidth: parseFloat(el.getAttribute('stroke-width')) || 1,
          opacity: parseFloat(el.getAttribute('opacity')) || 1,
          dashed: false, visible: true, locked: false
        };
        if (tag === 'rect') {
          this.vs.state.shapes.push({
            ...base, id: this.vs.genId('rect'), type: 'rect', name: '匯入矩形',
            x: parseFloat(el.getAttribute('x')) || 0, y: parseFloat(el.getAttribute('y')) || 0,
            width: parseFloat(el.getAttribute('width')) || 50, height: parseFloat(el.getAttribute('height')) || 50,
            rx: parseFloat(el.getAttribute('rx')) || 0
          });
        } else if (tag === 'circle' || tag === 'ellipse') {
          const cx = parseFloat(el.getAttribute('cx')) || 0, cy = parseFloat(el.getAttribute('cy')) || 0;
          const rx = parseFloat(el.getAttribute(tag === 'circle' ? 'r' : 'rx')) || 25;
          const ry = parseFloat(el.getAttribute(tag === 'circle' ? 'r' : 'ry')) || 25;
          this.vs.state.shapes.push({
            ...base, id: this.vs.genId('ellipse'), type: 'ellipse', name: '匯入橢圓',
            x: cx - rx, y: cy - ry, width: rx * 2, height: ry * 2
          });
        } else if (tag === 'path') {
          const d = el.getAttribute('d') || '';
          if (d) {
            this.vs.state.shapes.push({
              ...base, id: this.vs.genId('path'), type: 'path', name: '匯入向量路徑',
              rawD: d, cachedBBox: { x: 20, y: 20, width: 150, height: 150 }, closed: true
            });
          }
        }
      });
      this.vs.pushHistory();
      this.vs.renderAll();
    };
    reader.readAsText(file);
  },

  // 使用 FileReader 安全將 ArrayBuffer 轉為 Data URL（避免大型字型檔導致堆疊溢位或字元錯誤）
  bufferToDataUrl(buffer) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(new Blob([buffer], { type: 'font/opentype' }));
    });
  },

  // 非同步收集作品中使用到的自訂/本機字型並轉為內嵌 @font-face CSS（避免外部 @import 阻擋離線 SVG 渲染）
  async buildEmbeddedFontStyle() {
    const s = this.vs.state;
    const typo = this.vs.modules.typography;
    if (!typo || !typo.customFontBuffers) return '';

    const usedFamilies = new Set();
    s.shapes.forEach(sh => {
      if (sh.type === 'text' && sh.fontFamily) {
        const primary = sh.fontFamily.split(',')[0].replace(/['"]/g, '').trim();
        if (primary) usedFamilies.add(primary);
      }
    });

    if (usedFamilies.size === 0) return '';

    let cssRules = '';
    for (const family of usedFamilies) {
      const buf = typo.customFontBuffers[family];
      if (buf) {
        try {
          const dataUrl = await this.bufferToDataUrl(buf);
          cssRules += `@font-face { font-family: "${family}"; src: url("${dataUrl}"); }\n`;
        } catch (err) {
          console.warn(`字型 ${family} 內嵌轉換略過:`, err);
        }
      }
    }

    return cssRules ? `<style type="text/css"><![CDATA[\n${cssRules}]]></style>` : '';
  },

  // 4. 針對指定工作區域產生純淨獨立的 SVG 字串
  buildStandaloneSvgForArtboard(artboard, includeBg = false, fontStyleTag = '') {
    const ab = artboard || this.vs.getActiveArtboard();
    const defsClone = this.vs.dom.svgDefs.cloneNode(true);
    const gp = defsClone.querySelector('#gridPattern');
    if (gp) gp.remove();
    const artClone = this.vs.dom.artworkLayer.cloneNode(true);

    const bgRect = includeBg
      ? `<rect x="${ab.x}" y="${ab.y}" width="${ab.width}" height="${ab.height}" fill="#ffffff"/>`
      : '';

    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="${ab.x} ${ab.y} ${ab.width} ${ab.height}" width="${ab.width}" height="${ab.height}">
  <defs>
    ${fontStyleTag}
    ${defsClone.innerHTML}
  </defs>
  ${bgRect}
  ${artClone.innerHTML}
</svg>`;
  },

  // 將單一工作區渲染為高解析度 Canvas
  renderArtboardToCanvas(artboard, scale, needWhiteBg, fontStyleTag) {
    return new Promise((resolve, reject) => {
      const svgStr = this.buildStandaloneSvgForArtboard(artboard, needWhiteBg, fontStyleTag);
      const img = new Image();
      const url = URL.createObjectURL(new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' }));

      img.onload = () => {
        setTimeout(() => {
          try {
            const canvas = document.createElement('canvas');
            canvas.width = Math.round(artboard.width * scale);
            canvas.height = Math.round(artboard.height * scale);
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
            URL.revokeObjectURL(url);
            resolve(canvas);
          } catch (err) {
            URL.revokeObjectURL(url);
            reject(err);
          }
        }, 60);
      };

      img.onerror = (err) => {
        URL.revokeObjectURL(url);
        reject(new Error('SVG 影像轉換失敗'));
      };

      img.src = url;
    });
  },

  // 5. 多工作區勾選匯出執行器 (SVG / 多頁 PDF / PNG / JPG / WebP)
  async executeExport() {
    const confirmBtn = document.getElementById('btnConfirmExport');
    const exModal = document.getElementById('exportModal');

    // 取得使用者勾選的工作區域（依照 01 -> 02 -> 03... 頁序排列）
    const checkedIds = Array.from(document.querySelectorAll('.chk-export-ab:checked')).map(el => el.value);
    const s = this.vs.state;
    const allArtboards = (Array.isArray(s.artboards) && s.artboards.length > 0)
      ? s.artboards
      : [this.vs.getActiveArtboard()];

    const targetArtboards = allArtboards.filter(ab => checkedIds.includes(ab.id));
    if (targetArtboards.length === 0) {
      alert('請至少勾選一個要匯出的工作區域！');
      return;
    }

    const name = (document.getElementById('inpExportName').value || 'VectorStudio_作品').trim();
    const fmt = document.getElementById('selExportFormat').value;
    const scale = parseFloat(document.getElementById('selExportScale').value) || 2;

    const origBtnText = confirmBtn ? confirmBtn.textContent : '立即下載匯出檔案';
    if (confirmBtn) {
      confirmBtn.disabled = true;
      confirmBtn.textContent = '⏳ 正在處理字型與匯出中...';
    }

    try {
      const fontStyleTag = await this.buildEmbeddedFontStyle();

      // 1. SVG 向量匯出
      if (fmt === 'svg') {
        for (let i = 0; i < targetArtboards.length; i++) {
          const ab = targetArtboards[i];
          const abIndex = allArtboards.findIndex(a => a.id === ab.id);
          const svgStr = this.buildStandaloneSvgForArtboard(ab, false, fontStyleTag);
          const suffix = targetArtboards.length > 1 ? `_${String(abIndex + 1).padStart(2, '0')}` : '';
          this.downloadBlob(new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' }), `${name}${suffix}.svg`);
          await new Promise(r => setTimeout(r, 150));
        }
        if (exModal) exModal.classList.remove('open');
        return;
      }

      const needWhiteBg = (fmt === 'jpg' || fmt === 'pdf');

      // 2. 多頁 PDF 匯出（依勾選的工作區順序生成多頁 PDF）
      if (fmt === 'pdf') {
        if (!window.jspdf) {
          alert('PDF 引擎 (jsPDF) 尚未載入完成，請檢查網路連線後重試。');
          return;
        }
        const { jsPDF } = window.jspdf;
        const pxToMm = 25.4 / 96;
        let pdf = null;

        for (let i = 0; i < targetArtboards.length; i++) {
          const ab = targetArtboards[i];
          const canvas = await this.renderArtboardToCanvas(ab, scale, needWhiteBg, fontStyleTag);
          const mmW = ab.width * pxToMm;
          const mmH = ab.height * pxToMm;
          const orientation = mmW > mmH ? 'landscape' : 'portrait';

          if (i === 0) {
            pdf = new jsPDF({ orientation, unit: 'mm', format: [mmW, mmH] });
          } else {
            pdf.addPage([mmW, mmH], orientation);
          }
          pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, mmW, mmH);
        }

        if (pdf) pdf.save(`${name}.pdf`);
        if (exModal) exModal.classList.remove('open');
        return;
      }

      // 3. 點陣圖匯出 (PNG / JPG / WebP)
      const mime = fmt === 'jpg' ? 'image/jpeg' : (fmt === 'webp' ? 'image/webp' : 'image/png');
      for (let i = 0; i < targetArtboards.length; i++) {
        const ab = targetArtboards[i];
        const abIndex = allArtboards.findIndex(a => a.id === ab.id);
        const canvas = await this.renderArtboardToCanvas(ab, scale, needWhiteBg, fontStyleTag);
        const suffix = targetArtboards.length > 1 ? `_${String(abIndex + 1).padStart(2, '0')}` : '';
        await new Promise((res) => {
          canvas.toBlob((blob) => {
            if (blob) this.downloadBlob(blob, `${name}${suffix}.${fmt}`);
            setTimeout(res, 180);
          }, mime, 0.95);
        });
      }
      if (exModal) exModal.classList.remove('open');
    } catch (err) {
      console.error('匯出失敗:', err);
      alert(`匯出過程中發生錯誤：${err.message || err}`);
    } finally {
      if (confirmBtn) {
        confirmBtn.disabled = false;
        confirmBtn.textContent = origBtnText;
      }
    }
  },

  downloadBlob(blob, filename) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(a.href), 1500);
  },

  bindEvents() {
    document.getElementById('btnNewDoc').addEventListener('click', () => {
      if (confirm('確定要清空目前畫布並新建文件嗎？')) {
        const s = this.vs.state;
        s.shapes = [];
        s.selectedIds = [];
        s.isolatedGroupId = null;
        s.artboards = [{ id: 'ab_1', name: '工作區域 1', x: 0, y: 0, width: 794, height: 1123 }];
        s.activeArtboardId = 'ab_1';
        this.vs.pushHistory();
        this.vs.centerArtboard();
        this.vs.renderAll();
      }
    });

    document.getElementById('btnSaveProject').addEventListener('click', () => this.saveProjectFile());
    document.getElementById('btnOpenProject').addEventListener('click', () => document.getElementById('projectFileInput').click());
    document.getElementById('projectFileInput').addEventListener('change', (e) => {
      if (e.target.files[0]) this.openProjectFile(e.target.files[0]);
      e.target.value = '';
    });

    document.getElementById('btnImportFile').addEventListener('click', () => document.getElementById('assetFileInput').click());
    document.getElementById('assetFileInput').addEventListener('change', (e) => {
      const f = e.target.files[0];
      if (!f) return;
      if (f.name.toLowerCase().endsWith('.svg')) this.importSvgFile(f);
      else if (this.vs.modules.trace) this.vs.modules.trace.embedImageFile(f);
      e.target.value = '';
    });

    const exModal = document.getElementById('exportModal');
    document.getElementById('btnOpenExport').addEventListener('click', () => {
      this.refreshExportArtboardChecklist();
      exModal.classList.add('open');
    });
    document.getElementById('btnCloseExport').addEventListener('click', () => exModal.classList.remove('open'));
    exModal.addEventListener('click', (e) => { if (e.target === exModal) exModal.classList.remove('open'); });

    document.getElementById('selExportFormat').addEventListener('change', (e) => {
      document.getElementById('exportScaleRow').style.display = e.target.value === 'svg' ? 'none' : 'flex';
    });

    document.getElementById('btnConfirmExport').addEventListener('click', () => {
      this.executeExport();
    });
  }
};
