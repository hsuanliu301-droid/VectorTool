// ===== 專案存檔 (.vsai) 與多工作區多格式匯出模組 (io.js) =====
window.VS.modules.io = {
  init(vs) {
    this.vs = vs;
    this.bindEvents();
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

  // 將 ArrayBuffer 轉為 Base64 字串（供內嵌 @font-face 使用）
  arrayBufferToBase64(buffer) {
    const bytes = new Uint8Array(buffer);
    const chunkSize = 0x8000;
    let binary = '';
    for (let i = 0; i < bytes.length; i += chunkSize) {
      binary += String.fromCharCode.apply(null, bytes.subarray(i, i + chunkSize));
    }
    return btoa(binary);
  },

  // 收集作品中使用到的自訂字型與 Google Fonts，組裝成內嵌 <style> 區塊
  buildEmbeddedFontStyle() {
    const s = this.vs.state;
    const typo = this.vs.modules.typography;
    if (!typo) return '';

    const usedFamilies = new Set();
    s.shapes.forEach(sh => {
      if (sh.type === 'text' && sh.fontFamily) {
        const primary = sh.fontFamily.split(',')[0].replace(/['"]/g, '').trim();
        if (primary) usedFamilies.add(primary);
      }
    });

    if (usedFamilies.size === 0) return '';

    let cssRules = '';
    usedFamilies.forEach(family => {
      // 1. 優先檢查自訂匯入或本機讀取的字型二進位檔 (ArrayBuffer -> Base64 @font-face)
      const buf = typo.customFontBuffers && typo.customFontBuffers[family];
      if (buf) {
        const b64 = this.arrayBufferToBase64(buf);
        cssRules += `@font-face { font-family: "${family}"; src: url("data:font/opentype;base64,${b64}"); }\n`;
        return;
      }

      // 2. 檢查是否為內建 Google Fonts 雲端書法/設計字型
      if (Array.isArray(typo.builtInFontCatalog)) {
        const found = typo.builtInFontCatalog.find(item => {
          const itemPrimary = item.value.split(',')[0].replace(/['"]/g, '').trim();
          return itemPrimary === family && item.slug;
        });
        if (found && found.slug) {
          cssRules += `@import url("https://fonts.googleapis.com/css2?family=${found.slug}&display=swap");\n`;
        }
      }
    });

    return cssRules ? `<style type="text/css"><![CDATA[\n${cssRules}]]></style>` : '';
  },

  // 4. 針對指定工作區域產生純淨獨立的 SVG 字串 (含漸層、遮罩與內嵌字體)
  buildStandaloneSvgForArtboard(artboard, includeBg = false, fontStyleTag = '') {
    const ab = artboard || this.vs.getActiveArtboard();
    const defsClone = this.vs.dom.svgDefs.cloneNode(true);
    const gp = defsClone.querySelector('#gridPattern');
    if (gp) gp.remove();
    const artClone = this.vs.dom.artworkLayer.cloneNode(true);

    // 計算該工作區的白底（若有需要）
    const bgRect = includeBg
      ? `<rect x="${ab.x}" y="${ab.y}" width="${ab.width}" height="${ab.height}" fill="#ffffff"/>`
      : '';

    // 利用 viewBox 精準裁切該工作區的座標範圍 (ab.x, ab.y, ab.width, ab.height)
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

  // 將單一工作區渲染為高解析度 Canvas（確保內嵌字體載入完成後才繪製）
  renderArtboardToCanvas(artboard, scale, needWhiteBg, fontStyleTag) {
    return new Promise((resolve, reject) => {
      const svgStr = this.buildStandaloneSvgForArtboard(artboard, needWhiteBg, fontStyleTag);
      const img = new Image();
      img.crossOrigin = 'anonymous';
      const url = URL.createObjectURL(new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' }));

      img.onload = async () => {
        try {
          if (img.decode) await img.decode().catch(() => {});
        } catch (e) {}
        // 給予極短緩衝讓內嵌 Base64 字體在離線 SVG 中完成字形光柵化
        setTimeout(() => {
          const canvas = document.createElement('canvas');
          canvas.width = Math.round(artboard.width * scale);
          canvas.height = Math.round(artboard.height * scale);
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          URL.revokeObjectURL(url);
          resolve(canvas);
        }, 60);
      };

      img.onerror = (err) => {
        URL.revokeObjectURL(url);
        reject(err);
      };

      img.src = url;
    });
  },

  // 5. 多工作區多格式匯出執行器 (SVG / 多頁 PDF / PNG / JPG / WebP)
  async executeExport() {
    const name = (document.getElementById('inpExportName').value || 'VectorStudio_作品').trim();
    const fmt = document.getElementById('selExportFormat').value;
    const scale = parseFloat(document.getElementById('selExportScale').value) || 2;
    const s = this.vs.state;
    const artboards = (Array.isArray(s.artboards) && s.artboards.length > 0)
      ? s.artboards
      : [this.vs.getActiveArtboard()];

    const fontStyleTag = this.buildEmbeddedFontStyle();

    // 1. SVG 向量匯出（單畫板直接下載，多畫板依 01, 02... 編號下載）
    if (fmt === 'svg') {
      artboards.forEach((ab, idx) => {
        const svgStr = this.buildStandaloneSvgForArtboard(ab, false, fontStyleTag);
        const suffix = artboards.length > 1 ? `_${String(idx + 1).padStart(2, '0')}` : '';
        setTimeout(() => {
          this.downloadBlob(new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' }), `${name}${suffix}.svg`);
        }, idx * 180);
      });
      return;
    }

    const needWhiteBg = (fmt === 'jpg' || fmt === 'pdf');

    // 2. 多頁 PDF 匯出（嚴格依照 01 -> 02 -> 03... 工作區頁序生成多頁 PDF）
    if (fmt === 'pdf') {
      if (!window.jspdf) {
        alert('PDF 引擎尚未載入完成。');
        return;
      }
      const { jsPDF } = window.jspdf;
      const pxToMm = 25.4 / 96;
      let pdf = null;

      for (let i = 0; i < artboards.length; i++) {
        const ab = artboards[i];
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
      return;
    }

    // 3. 點陣圖匯出 (PNG / JPG / WebP)：多工作區依序匯出帶編號圖檔
    const mime = fmt === 'jpg' ? 'image/jpeg' : (fmt === 'webp' ? 'image/webp' : 'image/png');
    for (let i = 0; i < artboards.length; i++) {
      const ab = artboards[i];
      const canvas = await this.renderArtboardToCanvas(ab, scale, needWhiteBg, fontStyleTag);
      const suffix = artboards.length > 1 ? `_${String(i + 1).padStart(2, '0')}` : '';
      await new Promise((res) => {
        canvas.toBlob((blob) => {
          this.downloadBlob(blob, `${name}${suffix}.${fmt}`);
          setTimeout(res, 180);
        }, mime, 0.95);
      });
    }
  },

  downloadBlob(blob, filename) {
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = filename;
    a.click();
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
    document.getElementById('btnOpenExport').addEventListener('click', () => exModal.classList.add('open'));
    document.getElementById('btnCloseExport').addEventListener('click', () => exModal.classList.remove('open'));
    exModal.addEventListener('click', (e) => { if (e.target === exModal) exModal.classList.remove('open'); });

    document.getElementById('selExportFormat').addEventListener('change', (e) => {
      document.getElementById('exportScaleRow').style.display = e.target.value === 'svg' ? 'none' : 'flex';
    });

    document.getElementById('btnConfirmExport').addEventListener('click', () => {
      this.executeExport();
      exModal.classList.remove('open');
    });
  }
};
