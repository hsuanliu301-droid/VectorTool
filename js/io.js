// ===== 專案存檔 (.vsai) 與多工作區勾選、字體內嵌、進度條匯出模組 (io.js) =====
window.VS.modules.io = {
  fontDataUrlCache: {}, // 快取已轉為 Base64 Data URL 的字型 CSS 規則，避免重複耗時轉換
  isExportCancelled: false,

  init(vs) {
    this.vs = vs;
    this.injectExportArtboardPickerUI();
    this.injectExportProgressUI();
    this.bindEvents();
  },

  // 1. 動態在匯出視窗內插入「選擇工作區域（勾選 / 全選 / 全不選 / 僅目前畫板）」區塊
  injectExportArtboardPickerUI() {
    const confirmBtn = document.getElementById('btnConfirmExport');
    if (!confirmBtn || document.getElementById('exportArtboardsBox')) return;

    const wrapper = document.createElement('div');
    wrapper.id = 'exportArtboardsBox';
    wrapper.style.cssText = 'display:flex;flex-direction:column;gap:6px;background:#1a1a1a;border:1px solid #333;border-radius:4px;padding:8px;';

    wrapper.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;gap:4px;">
        <span style="font-size:11px;color:#ccc;font-weight:500;">選擇匯出工作區域 (<span id="lblSelectedAbCount">1</span>)</span>
        <div style="display:flex;gap:4px;">
          <button type="button" id="btnExportSelectCurrent" class="icon-action-btn" style="padding:2px 6px;font-size:10px;" title="僅勾選目前編輯中的工作區">僅目前畫板</button>
          <button type="button" id="btnExportSelectAll" class="icon-action-btn" style="padding:2px 6px;font-size:10px;">全選</button>
          <button type="button" id="btnExportSelectNone" class="icon-action-btn" style="padding:2px 6px;font-size:10px;">全不選</button>
        </div>
      </div>
      <div id="exportArtboardsChecklist" style="max-height:130px;overflow-y:auto;display:flex;flex-direction:column;gap:4px;"></div>
    `;

    confirmBtn.parentNode.insertBefore(wrapper, confirmBtn);

    document.getElementById('btnExportSelectCurrent').addEventListener('click', () => {
      const activeId = this.vs.state.activeArtboardId;
      document.querySelectorAll('.chk-export-ab').forEach(chk => {
        chk.checked = (chk.value === activeId);
      });
      this.updateSelectedAbCount();
    });

    document.getElementById('btnExportSelectAll').addEventListener('click', () => {
      document.querySelectorAll('.chk-export-ab').forEach(chk => { chk.checked = true; });
      this.updateSelectedAbCount();
    });

    document.getElementById('btnExportSelectNone').addEventListener('click', () => {
      document.querySelectorAll('.chk-export-ab').forEach(chk => { chk.checked = false; });
      this.updateSelectedAbCount();
    });
  },

  // 2. 動態插入匯出進度條與取消按鈕 UI
  injectExportProgressUI() {
    const confirmBtn = document.getElementById('btnConfirmExport');
    if (!confirmBtn || document.getElementById('exportProgressBox')) return;

    const progBox = document.createElement('div');
    progBox.id = 'exportProgressBox';
    progBox.style.cssText = 'display:none;flex-direction:column;gap:6px;background:#161616;border:1px solid #333;border-radius:4px;padding:8px;';
    progBox.innerHTML = `
      <div style="display:flex;justify-content:space-between;align-items:center;font-size:11px;color:#ccc;">
        <span id="lblExportProgressText">準備匯出中...</span>
        <span id="lblExportProgressPct" style="font-weight:700;color:#4da3ff;">0%</span>
      </div>
      <div style="width:100%;height:6px;background:#2a2a2a;border-radius:3px;overflow:hidden;">
        <div id="barExportProgress" style="width:0%;height:100%;background:linear-gradient(90deg,#2680eb,#4da3ff);transition:width 0.15s ease;"></div>
      </div>
      <button type="button" id="btnCancelExport" class="icon-action-btn" style="align-self:flex-end;padding:2px 8px;font-size:10px;color:#ff6b6b;">取消匯出</button>
    `;

    confirmBtn.parentNode.appendChild(progBox);

    document.getElementById('btnCancelExport').addEventListener('click', () => {
      this.isExportCancelled = true;
      this.updateProgressUI(0, '正在取消匯出...', true);
    });
  },

  updateProgressUI(percent, text, show = true) {
    const box = document.getElementById('exportProgressBox');
    const bar = document.getElementById('barExportProgress');
    const lblText = document.getElementById('lblExportProgressText');
    const lblPct = document.getElementById('lblExportProgressPct');
    if (!box) return;

    box.style.display = show ? 'flex' : 'none';
    if (show) {
      const pct = Math.max(0, Math.min(100, Math.round(percent)));
      if (bar) bar.style.width = `${pct}%`;
      if (lblText) lblText.textContent = text;
      if (lblPct) lblPct.textContent = `${pct}%`;
    }
  },

  // 開啟匯出視窗時重新整理工作區域勾選清單（預設全選）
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
    this.updateProgressUI(0, '', false);
  },

  updateSelectedAbCount() {
    const countEl = document.getElementById('lblSelectedAbCount');
    if (!countEl) return;
    const checked = document.querySelectorAll('.chk-export-ab:checked').length;
    const total = document.querySelectorAll('.chk-export-ab').length;
    countEl.textContent = `${checked} / ${total}`;
  },

  // 儲存 .vsai 專案工作檔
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

  // 載入 .vsai 專案工作檔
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

  // 匯入外部 SVG 向量檔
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

  // 安全將 Blob / ArrayBuffer 轉為 Data URL
  blobToDataUrl(blob) {
    return new Promise((resolve, reject) => {
      const reader = new FileReader();
      reader.onload = () => resolve(reader.result);
      reader.onerror = () => reject(reader.error);
      reader.readAsDataURL(blob);
    });
  },

  // 抓取 Google Fonts CSS 並將所有 woff2 子字型轉為 Base64 Data URL 內嵌（解決雲端字體匯出失效）
  async fetchAndEmbedGoogleFontCss(slug, primaryFamily) {
    try {
      const cssResp = await fetch(`https://fonts.googleapis.com/css2?family=${slug}&display=swap`);
      if (!cssResp.ok) return '';
      let cssText = await cssResp.text();

      const urlMatches = [...cssText.matchAll(/url\((https:\/\/[^)]+)\)/g)];
      for (const m of urlMatches) {
        const fontUrl = m[1].replace(/['"]/g, '');
        try {
          const fResp = await fetch(fontUrl);
          if (fResp.ok) {
            const fBlob = await fResp.blob();
            const dataUrl = await this.blobToDataUrl(fBlob);
            cssText = cssText.replace(m[1], `"${dataUrl}"`);
          }
        } catch (subErr) {
          console.warn(`子字型檔載入略過 (${primaryFamily}):`, subErr);
        }
      }
      return cssText;
    } catch (err) {
      console.warn(`Google Font CSS 內嵌失敗 (${primaryFamily}):`, err);
      return '';
    }
  },

  // 同時內嵌「自訂匯入字型」與「內建 Google Fonts 雲端字體」，並快取結果
  async buildEmbeddedFontStyle(targetArtboards) {
    const s = this.vs.state;
    const typo = this.vs.modules.typography;
    if (!typo) return '';

    // 僅收集有出現在目標工作區域內的文字字體（避免載入未用到的巨型字型）
    const usedFamilies = new Set();
    s.shapes.forEach(sh => {
      if (sh.type !== 'text' || !sh.visible || !sh.fontFamily) return;
      const b = this.vs.getShapeBBox(sh);
      const inTarget = targetArtboards.some(ab =>
        !(b.x + b.width < ab.x - 50 || b.x > ab.x + ab.width + 50 || b.y + b.height < ab.y - 50 || b.y > ab.y + ab.height + 50)
      );
      if (inTarget) {
        const primary = sh.fontFamily.split(',')[0].replace(/['"]/g, '').trim();
        if (primary) usedFamilies.add(primary);
      }
    });

    if (usedFamilies.size === 0) return '';

    let cssRules = '';
    let idx = 0;
    for (const family of usedFamilies) {
      idx++;
      this.updateProgressUI(
        Math.round((idx / usedFamilies.size) * 18),
        `正在內嵌字型 (${idx}/${usedFamilies.size})：${family}...`,
        true
      );
      await new Promise(r => setTimeout(r, 10));

      // 命中記憶體快取則直接取用
      if (this.fontDataUrlCache[family]) {
        cssRules += this.fontDataUrlCache[family] + '\n';
        continue;
      }

      // 1. 檢查是否為自訂匯入或本機已讀取的字型 Buffer
      const buf = typo.customFontBuffers && typo.customFontBuffers[family];
      if (buf) {
        try {
          const dataUrl = await this.blobToDataUrl(new Blob([buf], { type: 'font/opentype' }));
          const rule = `@font-face { font-family: "${family}"; src: url("${dataUrl}"); font-weight: 100 900; font-style: normal; }`;
          this.fontDataUrlCache[family] = rule;
          cssRules += rule + '\n';
          continue;
        } catch (err) {
          console.warn(`自訂字型 ${family} 轉換失敗:`, err);
        }
      }

      // 2. 檢查是否為內建 Google Fonts 雲端字體
      const catalogItem = (typo.builtInFontCatalog || []).find(item => {
        const p = item.value.split(',')[0].replace(/['"]/g, '').trim();
        return p === family;
      });
      if (catalogItem && catalogItem.slug) {
        const gCss = await this.fetchAndEmbedGoogleFontCss(catalogItem.slug, family);
        if (gCss) {
          this.fontDataUrlCache[family] = gCss;
          cssRules += gCss + '\n';
        }
      }
    }

    return cssRules ? `<style type="text/css"><![CDATA[\n${cssRules}]]></style>` : '';
  },

  // 僅克隆落在指定工作區內的物件（大幅加速 43 頁多工作區匯出，避免每一頁都背負全畫布所有物件）
  buildArtboardArtworkMarkup(artboard) {
    const s = this.vs.state;
    const margin = 40;
    const minX = artboard.x - margin;
    const maxX = artboard.x + artboard.width + margin;
    const minY = artboard.y - margin;
    const maxY = artboard.y + artboard.height + margin;

    const validIds = new Set();
    s.shapes.forEach(sh => {
      if (!sh.visible) return;
      const b = this.vs.getShapeBBox(sh);
      const overlaps = !(b.x + b.width < minX || b.x > maxX || b.y + b.height < minY || b.y > maxY);
      if (overlaps) validIds.add(sh.id);
    });

    const artClone = this.vs.dom.artworkLayer.cloneNode(true);
    Array.from(artClone.children).forEach(node => {
      if (node.tagName.toLowerCase() === 'g' && node.hasAttribute('clip-path')) {
        Array.from(node.children).forEach(child => {
          if (child.dataset && child.dataset.id && !validIds.has(child.dataset.id)) {
            child.remove();
          }
        });
        if (node.children.length === 0) node.remove();
      } else if (node.dataset && node.dataset.id && !validIds.has(node.dataset.id)) {
        node.remove();
      }
    });

    return artClone.innerHTML;
  },

  // 針對指定工作區域產生純淨獨立的 SVG 字串
  buildStandaloneSvgForArtboard(artboard, includeBg = false, fontStyleTag = '') {
    const ab = artboard || this.vs.getActiveArtboard();
    const defsClone = this.vs.dom.svgDefs.cloneNode(true);
    const gp = defsClone.querySelector('#gridPattern');
    if (gp) gp.remove();
    const artworkMarkup = this.buildArtboardArtworkMarkup(ab);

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
  ${artworkMarkup}
</svg>`;
  },

  // 將單一工作區渲染為高解析度 Canvas（含解碼等待與逾時保護）
  renderArtboardToCanvas(artboard, scale, needWhiteBg, fontStyleTag) {
    return new Promise((resolve, reject) => {
      const svgStr = this.buildStandaloneSvgForArtboard(artboard, needWhiteBg, fontStyleTag);
      const img = new Image();
      const url = URL.createObjectURL(new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' }));

      const finalizeDraw = () => {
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
        }, 40);
      };

      img.onload = () => {
        if (typeof img.decode === 'function') {
          img.decode().then(finalizeDraw).catch(finalizeDraw);
        } else {
          finalizeDraw();
        }
      };

      img.onerror = () => {
        URL.revokeObjectURL(url);
        reject(new Error(`工作區域「${artboard.name || artboard.id}」SVG 影像轉換失敗`));
      };

      img.src = url;
    });
  },

  // 多工作區勾選匯出執行器 (SVG / 多頁 PDF / PNG / JPG / WebP + 自動 ZIP 打包)
  async executeExport() {
    const confirmBtn = document.getElementById('btnConfirmExport');
    const exModal = document.getElementById('exportModal');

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

    this.isExportCancelled = false;
    const origBtnText = confirmBtn ? confirmBtn.textContent : '立即下載匯出檔案';
    if (confirmBtn) {
      confirmBtn.disabled = true;
      confirmBtn.textContent = '⏳ 匯出處理中...';
    }
    this.updateProgressUI(2, '正在準備字型資源...', true);

    try {
      const fontStyleTag = await this.buildEmbeddedFontStyle(targetArtboards);
      if (this.isExportCancelled) return;

      const total = targetArtboards.length;

      // 1. SVG 向量匯出（多張自動打包成 ZIP，單張直接下載）
      if (fmt === 'svg') {
        if (total > 1 && window.JSZip) {
          const zip = new JSZip();
          for (let i = 0; i < total; i++) {
            if (this.isExportCancelled) return;
            const ab = targetArtboards[i];
            const abIndex = allArtboards.findIndex(a => a.id === ab.id);
            const pct = 20 + Math.round(((i + 1) / total) * 75);
            this.updateProgressUI(pct, `正在產生向量檔第 ${i + 1} / ${total} 頁 (${ab.name || ''})...`, true);
            await new Promise(r => setTimeout(r, 15));

            const svgStr = this.buildStandaloneSvgForArtboard(ab, false, fontStyleTag);
            const safeAbName = (ab.name || `工作區域_${abIndex + 1}`).replace(/[\\/:*?"<>|]/g, '_');
            zip.file(`${String(abIndex + 1).padStart(2, '0')}_${safeAbName}.svg`, svgStr);
          }
          this.updateProgressUI(96, '正在壓縮打包 ZIP 檔案...', true);
          const zipBlob = await zip.generateAsync({ type: 'blob' });
          this.downloadBlob(zipBlob, `${name}_SVG合輯.zip`);
        } else {
          for (let i = 0; i < total; i++) {
            if (this.isExportCancelled) return;
            const ab = targetArtboards[i];
            const abIndex = allArtboards.findIndex(a => a.id === ab.id);
            this.updateProgressUI(50, `正在產生向量檔 (${ab.name || ''})...`, true);
            const svgStr = this.buildStandaloneSvgForArtboard(ab, false, fontStyleTag);
            const suffix = total > 1 ? `_${String(abIndex + 1).padStart(2, '0')}` : '';
            this.downloadBlob(new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' }), `${name}${suffix}.svg`);
            await new Promise(r => setTimeout(r, 150));
          }
        }
        this.updateProgressUI(100, '匯出完成！', true);
        if (exModal) exModal.classList.remove('open');
        return;
      }

      const needWhiteBg = (fmt === 'jpg' || fmt === 'pdf');

      // 2. 多頁 PDF 匯出（依勾選的工作區順序生成單一多頁 PDF）
      if (fmt === 'pdf') {
        if (!window.jspdf) {
          alert('PDF 引擎 (jsPDF) 尚未載入完成，請檢查網路連線後重試。');
          return;
        }
        const { jsPDF } = window.jspdf;
        const pxToMm = 25.4 / 96;
        let pdf = null;

        for (let i = 0; i < total; i++) {
          if (this.isExportCancelled) return;
          const ab = targetArtboards[i];
          const pct = 20 + Math.round((i / total) * 72);
          this.updateProgressUI(pct, `正在渲染 PDF 第 ${i + 1} / ${total} 頁 (${ab.name || ''})...`, true);
          await new Promise(r => setTimeout(r, 20)); // 讓出主執行緒刷新進度條

          const canvas = await this.renderArtboardToCanvas(ab, scale, needWhiteBg, fontStyleTag);
          const mmW = ab.width * pxToMm;
          const mmH = ab.height * pxToMm;
          const orientation = mmW > mmH ? 'landscape' : 'portrait';

          if (i === 0) {
            pdf = new jsPDF({ orientation, unit: 'mm', format: [mmW, mmH], compress: true });
          } else {
            pdf.addPage([mmW, mmH], orientation);
          }

          // 使用高畫質 JPEG 壓縮嵌入 PDF，避免 43 頁 300DPI PNG 導致瀏覽器記憶體崩潰
          const imgData = canvas.toDataURL('image/jpeg', 0.94);
          pdf.addImage(imgData, 'JPEG', 0, 0, mmW, mmH, undefined, 'FAST');

          // 立即釋放暫存 Canvas 記憶體
          canvas.width = 0;
          canvas.height = 0;
        }

        if (this.isExportCancelled) return;
        this.updateProgressUI(95, '正在封裝並下載 PDF 文件...', true);
        await new Promise(r => setTimeout(r, 30));

        if (pdf) pdf.save(`${name}.pdf`);
        this.updateProgressUI(100, '匯出完成！', true);
        if (exModal) exModal.classList.remove('open');
        return;
      }

      // 3. 點陣圖匯出 (PNG / JPG / WebP — 多張自動打包成 ZIP，單張直接下載)
      const mime = fmt === 'jpg' ? 'image/jpeg' : (fmt === 'webp' ? 'image/webp' : 'image/png');
      if (total > 1 && window.JSZip) {
        const zip = new JSZip();
        for (let i = 0; i < total; i++) {
          if (this.isExportCancelled) return;
          const ab = targetArtboards[i];
          const abIndex = allArtboards.findIndex(a => a.id === ab.id);
          const pct = 20 + Math.round((i / total) * 72);
          this.updateProgressUI(pct, `正在渲染圖片第 ${i + 1} / ${total} 張 (${ab.name || ''})...`, true);
          await new Promise(r => setTimeout(r, 20));

          const canvas = await this.renderArtboardToCanvas(ab, scale, needWhiteBg, fontStyleTag);
          const blob = await new Promise(res => canvas.toBlob(res, mime, 0.95));
          canvas.width = 0;
          canvas.height = 0;

          if (blob) {
            const safeAbName = (ab.name || `工作區域_${abIndex + 1}`).replace(/[\\/:*?"<>|]/g, '_');
            zip.file(`${String(abIndex + 1).padStart(2, '0')}_${safeAbName}.${fmt}`, blob);
          }
        }
        if (this.isExportCancelled) return;
        this.updateProgressUI(95, '正在壓縮打包 ZIP 圖片包...', true);
        const zipBlob = await zip.generateAsync({ type: 'blob' });
        this.downloadBlob(zipBlob, `${name}_${fmt.toUpperCase()}合輯.zip`);
      } else {
        for (let i = 0; i < total; i++) {
          if (this.isExportCancelled) return;
          const ab = targetArtboards[i];
          const abIndex = allArtboards.findIndex(a => a.id === ab.id);
          this.updateProgressUI(50, `正在渲染圖片 (${ab.name || ''})...`, true);
          const canvas = await this.renderArtboardToCanvas(ab, scale, needWhiteBg, fontStyleTag);
          const suffix = total > 1 ? `_${String(abIndex + 1).padStart(2, '0')}` : '';
          await new Promise((res) => {
            canvas.toBlob((blob) => {
              if (blob) this.downloadBlob(blob, `${name}${suffix}.${fmt}`);
              canvas.width = 0;
              canvas.height = 0;
              setTimeout(res, 180);
            }, mime, 0.95);
          });
        }
      }

      this.updateProgressUI(100, '匯出完成！', true);
      if (exModal) exModal.classList.remove('open');
    } catch (err) {
      console.error('匯出失敗:', err);
      alert(`匯出過程中發生錯誤：${err.message || err}`);
    } finally {
      if (confirmBtn) {
        confirmBtn.disabled = false;
        confirmBtn.textContent = origBtnText;
      }
      if (this.isExportCancelled) {
        this.updateProgressUI(0, '已取消匯出', false);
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
    setTimeout(() => URL.revokeObjectURL(a.href), 2000);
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
    document.getElementById('btnCloseExport').addEventListener('click', () => {
      this.isExportCancelled = true;
      exModal.classList.remove('open');
    });
    exModal.addEventListener('click', (e) => {
      if (e.target === exModal) {
        this.isExportCancelled = true;
        exModal.classList.remove('open');
      }
    });

    document.getElementById('selExportFormat').addEventListener('change', (e) => {
      document.getElementById('exportScaleRow').style.display = e.target.value === 'svg' ? 'none' : 'flex';
    });

    document.getElementById('btnConfirmExport').addEventListener('click', () => {
      this.executeExport();
    });
  }
};
