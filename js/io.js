// ===== 專案存檔 (.vsai) 與多格式匯出模組 (io.js) =====
window.VS.modules.io = {
  init(vs) {
    this.vs = vs;
    this.bindEvents();
  },

  // 1. 儲存為日後可繼續無損編輯的 .vsai 工作檔
  saveProjectFile() {
    const s = this.vs.state;
    const payload = {
      format: 'VectorStudioProject',
      version: '1.0',
      savedAt: new Date().toISOString(),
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
        if (data.artboard) {
          s.artboardW = data.artboard.width || 794;
          s.artboardH = data.artboard.height || 1123;
          s.unit = data.artboard.unit || 'mm';
          s.showBleed = !!data.artboard.showBleed;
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

  // 4. 產生純淨的獨立 SVG 字串 (含漸層與遮罩定義)
  buildStandaloneSvg(includeBg = false) {
    const s = this.vs.state;
    const defsClone = this.vs.dom.svgDefs.cloneNode(true);
    const gp = defsClone.querySelector('#gridPattern');
    if (gp) gp.remove();
    const artClone = this.vs.dom.artworkLayer.cloneNode(true);
    const bgRect = includeBg ? `<rect x="0" y="0" width="${s.artboardW}" height="${s.artboardH}" fill="#ffffff"/>` : '';

    return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 ${s.artboardW} ${s.artboardH}" width="${s.artboardW}" height="${s.artboardH}">
  <defs>${defsClone.innerHTML}</defs>
  ${bgRect}
  ${artClone.innerHTML}
</svg>`;
  },

  // 5. 多格式匯出執行器 (SVG / PDF / PNG / JPG / WebP)
  executeExport() {
    const name = (document.getElementById('inpExportName').value || 'VectorStudio_作品').trim();
    const fmt = document.getElementById('selExportFormat').value;
    const scale = parseFloat(document.getElementById('selExportScale').value) || 2;
    const s = this.vs.state;

    if (fmt === 'svg') {
      const svgStr = this.buildStandaloneSvg(false);
      this.downloadBlob(new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' }), `${name}.svg`);
      return;
    }

    // 點陣與 PDF 渲染管線
    const needWhiteBg = (fmt === 'jpg' || fmt === 'pdf');
    const svgStr = this.buildStandaloneSvg(needWhiteBg);
    const img = new Image();
    const url = URL.createObjectURL(new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' }));

    img.onload = () => {
      const canvas = document.createElement('canvas');
      canvas.width = Math.round(s.artboardW * scale);
      canvas.height = Math.round(s.artboardH * scale);
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      URL.revokeObjectURL(url);

      if (fmt === 'pdf') {
        if (!window.jspdf) { alert('PDF 引擎尚未載入完成。'); return; }
        const { jsPDF } = window.jspdf;
        const mmW = s.artboardW / (96 / 25.4);
        const mmH = s.artboardH / (96 / 25.4);
        const pdf = new jsPDF({
          orientation: mmW > mmH ? 'landscape' : 'portrait',
          unit: 'mm',
          format: [mmW, mmH]
        });
        pdf.addImage(canvas.toDataURL('image/png'), 'PNG', 0, 0, mmW, mmH);
        pdf.save(`${name}.pdf`);
      } else {
        const mime = fmt === 'jpg' ? 'image/jpeg' : (fmt === 'webp' ? 'image/webp' : 'image/png');
        canvas.toBlob(blob => this.downloadBlob(blob, `${name}.${fmt}`), mime, 0.95);
      }
    };
    img.src = url;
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
        this.vs.state.shapes = [];
        this.vs.state.selectedIds = [];
        this.vs.state.isolatedGroupId = null;
        this.vs.pushHistory();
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
