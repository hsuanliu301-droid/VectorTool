// ===== 工作區域、印刷規格與動態尺標模組 (artboard.js) =====
window.VS.modules.artboard = {
  // 96 DPI 標準螢幕換算基準 (1 mm = 3.7795275591 px)
  MM_TO_PX: 96 / 25.4,

  presets: {
    A4:     { w: 210, h: 297, unit: 'mm' },
    A3:     { w: 297, h: 420, unit: 'mm' },
    A5:     { w: 148, h: 210, unit: 'mm' },
    B4:     { w: 257, h: 364, unit: 'mm' },
    B5:     { w: 182, h: 257, unit: 'mm' },
    CARD:   { w: 90,  h: 54,  unit: 'mm' },
    IG:     { w: 1080, h: 1080, unit: 'px' },
    FHD:    { w: 1920, h: 1080, unit: 'px' }
  },

  init(vs) {
    this.vs = vs;
    this.rulerTop = document.getElementById('rulerTop');
    this.rulerLeft = document.getElementById('rulerLeft');
    this.container = document.getElementById('canvasContainer');

    this.bindEvents();
    window.addEventListener('resize', () => this.drawRulers());
  },

  pxToUnit(px) {
    return this.vs.state.unit === 'mm' ? Math.round((px / this.MM_TO_PX) * 10) / 10 : Math.round(px);
  },

  unitToPx(val) {
    return this.vs.state.unit === 'mm' ? val * this.MM_TO_PX : val;
  },

  applyPreset(key) {
    const p = this.presets[key];
    if (!p) return;
    const s = this.vs.state;
    s.unit = p.unit;
    s.artboardW = p.unit === 'mm' ? Math.round(p.w * this.MM_TO_PX) : p.w;
    s.artboardH = p.unit === 'mm' ? Math.round(p.h * this.MM_TO_PX) : p.h;
    this.vs.pushHistory();
    this.vs.centerArtboard();
    this.vs.renderAll();
  },

  setOrientation(dir) {
    const s = this.vs.state;
    const isPortrait = s.artboardH >= s.artboardW;
    if ((dir === 'portrait' && !isPortrait) || (dir === 'landscape' && isPortrait)) {
      [s.artboardW, s.artboardH] = [s.artboardH, s.artboardW];
      this.vs.pushHistory();
      this.vs.centerArtboard();
      this.vs.renderAll();
    }
  },

  syncUI() {
    const s = this.vs.state;
    document.getElementById('inpArtW').value = this.pxToUnit(s.artboardW);
    document.getElementById('inpArtH').value = this.pxToUnit(s.artboardH);
    document.getElementById('selUnit').value = s.unit;
    document.getElementById('rulerCorner').textContent = s.unit;
    document.querySelectorAll('#artboardProps .unit-tag').forEach(el => el.textContent = s.unit);
    document.getElementById('chkShowBleed').checked = s.showBleed;
    document.getElementById('chkRulers').checked = s.showRulers;
    this.container.classList.toggle('hide-rulers', !s.showRulers);
    this.drawRulers();
  },

  // 繪製上方與左側動態刻度尺標
  drawRulers() {
    const s = this.vs.state;
    if (!s.showRulers || !this.rulerTop || !this.rulerLeft) return;

    const topRect = this.rulerTop.getBoundingClientRect();
    const leftRect = this.rulerLeft.getBoundingClientRect();
    if (topRect.width <= 0 || leftRect.height <= 0) return;

    const dpr = window.devicePixelRatio || 1;
    this.rulerTop.width = topRect.width * dpr;
    this.rulerTop.height = topRect.height * dpr;
    this.rulerLeft.width = leftRect.width * dpr;
    this.rulerLeft.height = leftRect.height * dpr;

    const unitPx = s.unit === 'mm' ? this.MM_TO_PX : 1;
    const rawStep = (s.unit === 'mm' ? 10 : 50) / s.zoom;
    const niceSteps = s.unit === 'mm' ? [1, 2, 5, 10, 20, 50, 100] : [10, 25, 50, 100, 250, 500];
    const majorStep = niceSteps.find(st => st >= rawStep) || niceSteps[niceSteps.length - 1];
    const subDiv = 5;

    // 水平尺標 (Top)
    const ctxT = this.rulerTop.getContext('2d');
    ctxT.scale(dpr, dpr);
    ctxT.fillStyle = '#252525';
    ctxT.fillRect(0, 0, topRect.width, topRect.height);
    ctxT.strokeStyle = '#777';
    ctxT.fillStyle = '#aaa';
    ctxT.font = '9px sans-serif';

    const startUnitX = Math.floor((-s.panX / s.zoom) / unitPx / majorStep) * majorStep;
    const endUnitX = Math.ceil(((topRect.width - s.panX) / s.zoom) / unitPx / majorStep) * majorStep;
    ctxT.beginPath();
    for (let u = startUnitX; u <= endUnitX; u += majorStep / subDiv) {
      const sx = s.panX + (u * unitPx) * s.zoom;
      if (sx < 0 || sx > topRect.width) continue;
      const isMajor = Math.abs(Math.round(u / majorStep) * majorStep - u) < 0.001;
      ctxT.moveTo(sx, isMajor ? 4 : 13);
      ctxT.lineTo(sx, 20);
      if (isMajor) ctxT.fillText(Math.round(u), sx + 2, 11);
    }
    ctxT.stroke();

    // 垂直尺標 (Left)
    const ctxL = this.rulerLeft.getContext('2d');
    ctxL.scale(dpr, dpr);
    ctxL.fillStyle = '#252525';
    ctxL.fillRect(0, 0, leftRect.width, leftRect.height);
    ctxL.strokeStyle = '#777';
    ctxL.fillStyle = '#aaa';
    ctxL.font = '9px sans-serif';

    const startUnitY = Math.floor((-s.panY / s.zoom) / unitPx / majorStep) * majorStep;
    const endUnitY = Math.ceil(((leftRect.height - s.panY) / s.zoom) / unitPx / majorStep) * majorStep;
    ctxL.beginPath();
    for (let u = startUnitY; u <= endUnitY; u += majorStep / subDiv) {
      const sy = s.panY + (u * unitPx) * s.zoom;
      if (sy < 0 || sy > leftRect.height) continue;
      const isMajor = Math.abs(Math.round(u / majorStep) * majorStep - u) < 0.001;
      ctxL.moveTo(isMajor ? 4 : 13, sy);
      ctxL.lineTo(20, sy);
      if (isMajor) {
        ctxL.save();
        ctxL.translate(10, sy + 2);
        ctxL.rotate(-Math.PI / 2);
        ctxL.fillText(Math.round(u), 0, 0);
        ctxL.restore();
      }
    }
    ctxL.stroke();
  },

  renderUserGuides() {
    const layer = this.vs.dom.userGuidesLayer;
    if (!layer) return;
    layer.innerHTML = '';
    const s = this.vs.state;
    const invZ = 1 / s.zoom;
    s.userGuides.forEach(g => {
      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      if (g.axis === 'y') {
        line.setAttribute('x1', -2000); line.setAttribute('y1', g.pos);
        line.setAttribute('x2', s.artboardW + 2000); line.setAttribute('y2', g.pos);
      } else {
        line.setAttribute('x1', g.pos); line.setAttribute('y1', -2000);
        line.setAttribute('x2', g.pos); line.setAttribute('y2', s.artboardH + 2000);
      }
      line.setAttribute('class', 'user-guide-line');
      line.setAttribute('stroke-width', 1 * invZ);
      line.dataset.guideId = g.id;
      layer.appendChild(line);
    });
  },

  bindEvents() {
    document.getElementById('selArtPreset').addEventListener('change', (e) => {
      if (e.target.value !== 'CUSTOM') this.applyPreset(e.target.value);
    });
    document.getElementById('btnOrientPortrait').addEventListener('click', () => this.setOrientation('portrait'));
    document.getElementById('btnOrientLandscape').addEventListener('click', () => this.setOrientation('landscape'));

    const updateCustomSize = () => {
      const s = this.vs.state;
      const wVal = Math.max(10, parseFloat(document.getElementById('inpArtW').value) || 210);
      const hVal = Math.max(10, parseFloat(document.getElementById('inpArtH').value) || 297);
      s.artboardW = Math.round(this.unitToPx(wVal));
      s.artboardH = Math.round(this.unitToPx(hVal));
      document.getElementById('selArtPreset').value = 'CUSTOM';
      this.vs.pushHistory();
      this.vs.renderAll();
    };
    document.getElementById('inpArtW').addEventListener('change', updateCustomSize);
    document.getElementById('inpArtH').addEventListener('change', updateCustomSize);

    document.getElementById('selUnit').addEventListener('change', (e) => {
      this.vs.state.unit = e.target.value;
      this.syncUI();
    });
    document.getElementById('rulerCorner').addEventListener('click', () => {
      this.vs.state.unit = this.vs.state.unit === 'mm' ? 'px' : 'mm';
      this.syncUI();
    });
    document.getElementById('chkShowBleed').addEventListener('change', (e) => {
      this.vs.state.showBleed = e.target.checked;
      this.vs.renderAll();
    });
    document.getElementById('chkRulers').addEventListener('change', (e) => {
      this.vs.state.showRulers = e.target.checked;
      this.syncUI();
    });

    // 從尺標拖曳拉出輔助參考線
    let pullingGuide = null;
    this.rulerTop.addEventListener('mousedown', () => {
      const g = { id: this.vs.genId('guide'), axis: 'y', pos: 0 };
      this.vs.state.userGuides.push(g);
      pullingGuide = g;
    });
    this.rulerLeft.addEventListener('mousedown', () => {
      const g = { id: this.vs.genId('guide'), axis: 'x', pos: 0 };
      this.vs.state.userGuides.push(g);
      pullingGuide = g;
    });
    window.addEventListener('mousemove', (e) => {
      if (!pullingGuide) return;
      const pt = this.vs.screenToCanvas(e.clientX, e.clientY);
      pullingGuide.pos = pullingGuide.axis === 'y' ? Math.round(pt.y) : Math.round(pt.x);
      this.renderUserGuides();
    });
    window.addEventListener('mouseup', () => {
      if (pullingGuide) {
        pullingGuide = null;
        this.vs.renderAll();
      }
    });
  }
};
