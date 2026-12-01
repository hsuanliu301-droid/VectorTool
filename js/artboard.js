// ===== 工作區域、多畫板管理與排序、印刷規格與動態尺標模組 (artboard.js) =====
window.VS.modules.artboard = {
  // 96 DPI 標準螢幕換算基準 (1 mm = 3.7795275591 px)
  MM_TO_PX: 96 / 25.4,
  isListExpanded: false, // 預設收合畫板順序清單，節省右側面板空間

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
    const ab = this.vs.getActiveArtboard();
    s.unit = p.unit;
    ab.width = p.unit === 'mm' ? Math.round(p.w * this.MM_TO_PX) : p.w;
    ab.height = p.unit === 'mm' ? Math.round(p.h * this.MM_TO_PX) : p.h;
    s.artboardW = ab.width;
    s.artboardH = ab.height;
    this.vs.pushHistory();
    this.vs.centerArtboard();
    this.vs.renderAll();
  },

  setOrientation(dir) {
    const s = this.vs.state;
    const ab = this.vs.getActiveArtboard();
    const isPortrait = ab.height >= ab.width;
    if ((dir === 'portrait' && !isPortrait) || (dir === 'landscape' && isPortrait)) {
      [ab.width, ab.height] = [ab.height, ab.width];
      s.artboardW = ab.width;
      s.artboardH = ab.height;
      this.vs.pushHistory();
      this.vs.centerArtboard();
      this.vs.renderAll();
    }
  },

  // 調整工作區域前後順序（決定 01 / 02 編號與轉檔頁序）
  moveArtboardOrder(index, direction) {
    const s = this.vs.state;
    const targetIdx = index + direction;
    if (targetIdx < 0 || targetIdx >= s.artboards.length) return;
    const [moved] = s.artboards.splice(index, 1);
    s.artboards.splice(targetIdx, 0, moved);
    this.vs.pushHistory();
    this.vs.renderAll();
  },

  // 複製工作區域（可選擇連同該工作區內的設計物件一起複製）
  duplicateArtboard(sourceAb, targetX = null, targetY = null, copyContents = true) {
    const s = this.vs.state;
    const ab = sourceAb || this.vs.getActiveArtboard();
    const newX = targetX !== null ? targetX : (ab.x + ab.width + 60);
    const newY = targetY !== null ? targetY : ab.y;
    const dx = newX - ab.x;
    const dy = newY - ab.y;

    const newAb = {
      id: this.vs.genId('ab'),
      name: `工作區域 ${s.artboards.length + 1}`,
      x: newX,
      y: newY,
      width: ab.width,
      height: ab.height
    };
    s.artboards.push(newAb);
    s.activeArtboardId = newAb.id;

    if (copyContents && this.vs.modules.tools) {
      const clonedIds = [];
      [...s.shapes].forEach(shape => {
        const b = this.vs.getShapeBBox(shape);
        const cx = b.x + b.width / 2;
        const cy = b.y + b.height / 2;
        if (cx >= ab.x && cx <= ab.x + ab.width && cy >= ab.y && cy <= ab.y + ab.height) {
          const copy = JSON.parse(JSON.stringify(shape));
          copy.id = this.vs.genId(copy.type);
          this.vs.modules.tools.translateShape(copy, dx, dy);
          s.shapes.push(copy);
          clonedIds.push(copy.id);
        }
      });
      if (clonedIds.length > 0) s.selectedIds = clonedIds;
    }

    this.vs.pushHistory();
    this.vs.renderAll();
    return newAb;
  },

  deleteActiveArtboard() {
    const s = this.vs.state;
    if (s.artboards.length <= 1) {
      alert('文件至少需保留一個工作區域！');
      return;
    }
    const idx = s.artboards.findIndex(a => a.id === s.activeArtboardId);
    if (idx !== -1) {
      s.artboards.splice(idx, 1);
      s.activeArtboardId = s.artboards[Math.max(0, idx - 1)].id;
      this.vs.pushHistory();
      this.vs.renderAll();
    }
  },

  // 同步「目前畫板」下拉選單與可收合的工作區域順序清單
  renderArtboardList() {
    const selAb = document.getElementById('selActiveArtboard');
    const listEl = document.getElementById('artboardList');
    const summaryEl = document.getElementById('lblActiveAbSummary');
    const s = this.vs.state;
    const activeAb = this.vs.getActiveArtboard();

    // 1. 同步「目前畫板」下拉選單
    if (selAb) {
      selAb.innerHTML = '';
      s.artboards.forEach((ab, idx) => {
        const opt = document.createElement('option');
        const numStr = String(idx + 1).padStart(2, '0');
        opt.value = ab.id;
        opt.textContent = `${numStr} - ${ab.name || `工作區域 ${idx + 1}`}`;
        if (ab.id === activeAb.id) opt.selected = true;
        selAb.appendChild(opt);
      });
    }

    // 2. 更新收合按鈕狀態
    if (summaryEl) {
      const arrow = this.isListExpanded ? '▾' : '▸';
      summaryEl.textContent = `${arrow} 調整畫板頁序 / 重新命名`;
    }

    if (!listEl) return;
    listEl.style.display = this.isListExpanded ? 'block' : 'none';
    if (!this.isListExpanded) return;

    // 3. 展開時渲染排序清單
    listEl.innerHTML = '';
    s.artboards.forEach((ab, idx) => {
      const isActive = ab.id === activeAb.id;
      const row = document.createElement('div');
      row.style.cssText = `display:flex;align-items:center;justify-content:space-between;padding:4px 6px;border-radius:3px;font-size:11px;cursor:pointer;margin-bottom:2px;background:${isActive ? '#2680eb' : 'transparent'};color:${isActive ? '#fff' : '#ccc'};`;

      const titleSpan = document.createElement('span');
      const numStr = String(idx + 1).padStart(2, '0');
      titleSpan.textContent = `${numStr} - ${ab.name || `工作區域 ${idx + 1}`}`;
      titleSpan.title = '點擊選取此工作區；雙擊可重新命名';
      titleSpan.style.cssText = 'flex:1;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;';

      titleSpan.addEventListener('dblclick', (e) => {
        e.stopPropagation();
        const newName = prompt('輸入新的工作區域名稱：', ab.name || `工作區域 ${idx + 1}`);
        if (newName && newName.trim()) {
          ab.name = newName.trim();
          this.vs.pushHistory();
          this.vs.renderAll();
        }
      });

      const ctrlWrap = document.createElement('div');
      ctrlWrap.style.cssText = 'display:flex;gap:2px;flex-shrink:0;';

      const btnUp = document.createElement('button');
      btnUp.type = 'button';
      btnUp.textContent = '▲';
      btnUp.title = '往前移動順序（成為較前面的頁碼）';
      btnUp.disabled = idx === 0;
      btnUp.style.cssText = `background:rgba(0,0,0,0.25);border:none;color:${idx === 0 ? '#666' : '#fff'};font-size:9px;padding:1px 4px;border-radius:2px;cursor:${idx === 0 ? 'default' : 'pointer'};`;
      btnUp.addEventListener('click', (e) => {
        e.stopPropagation();
        this.moveArtboardOrder(idx, -1);
      });

      const btnDown = document.createElement('button');
      btnDown.type = 'button';
      btnDown.textContent = '▼';
      btnDown.title = '往後移動順序（成為較後面的頁碼）';
      btnDown.disabled = idx === s.artboards.length - 1;
      btnDown.style.cssText = `background:rgba(0,0,0,0.25);border:none;color:${idx === s.artboards.length - 1 ? '#666' : '#fff'};font-size:9px;padding:1px 4px;border-radius:2px;cursor:${idx === s.artboards.length - 1 ? 'default' : 'pointer'};`;
      btnDown.addEventListener('click', (e) => {
        e.stopPropagation();
        this.moveArtboardOrder(idx, 1);
      });

      ctrlWrap.appendChild(btnUp);
      ctrlWrap.appendChild(btnDown);
      row.appendChild(titleSpan);
      row.appendChild(ctrlWrap);

      row.addEventListener('click', () => {
        s.activeArtboardId = ab.id;
        s.selectedIds = [];
        s.keyObjectId = null;
        if (typeof this.vs.focusArtboard === 'function') {
          this.vs.focusArtboard(ab);
        }
        this.vs.renderAll();
      });

      listEl.appendChild(row);
    });
  },

  syncUI() {
    const s = this.vs.state;
    const ab = this.vs.getActiveArtboard();
    document.getElementById('inpArtW').value = this.pxToUnit(ab.width);
    document.getElementById('inpArtH').value = this.pxToUnit(ab.height);
    document.getElementById('selUnit').value = s.unit;
    document.getElementById('rulerCorner').textContent = s.unit;
    document.querySelectorAll('#artboardProps .unit-tag').forEach(el => el.textContent = s.unit);
    document.getElementById('chkShowBleed').checked = s.showBleed;
    document.getElementById('chkRulers').checked = s.showRulers;

    const lblCount = document.getElementById('lblArtboardCount');
    if (lblCount) lblCount.textContent = s.artboards.length;

    const btnEdit = document.getElementById('btnEditArtboards');
    if (btnEdit) btnEdit.classList.toggle('active-mini', s.tool === 'artboard');

    this.renderArtboardList();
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
        line.setAttribute('x1', -4000); line.setAttribute('y1', g.pos);
        line.setAttribute('x2', 8000); line.setAttribute('y2', g.pos);
      } else {
        line.setAttribute('x1', g.pos); line.setAttribute('y1', -4000);
        line.setAttribute('x2', g.pos); line.setAttribute('y2', 8000);
      }
      line.setAttribute('class', 'user-guide-line');
      line.setAttribute('stroke-width', 1 * invZ);
      line.dataset.guideId = g.id;
      layer.appendChild(line);
    });
  },

  bindEvents() {
    // 監聽「目前畫板」下拉選單切換
    const selActiveAb = document.getElementById('selActiveArtboard');
    if (selActiveAb) {
      selActiveAb.addEventListener('change', (e) => {
        this.vs.state.activeArtboardId = e.target.value;
        this.vs.state.selectedIds = [];
        this.vs.state.keyObjectId = null;
        const targetAb = this.vs.getActiveArtboard();
        if (typeof this.vs.focusArtboard === 'function') {
          this.vs.focusArtboard(targetAb);
        }
        this.vs.renderAll();
      });
    }

    document.getElementById('selArtPreset').addEventListener('change', (e) => {
      if (e.target.value !== 'CUSTOM') this.applyPreset(e.target.value);
    });
    document.getElementById('btnOrientPortrait').addEventListener('click', () => this.setOrientation('portrait'));
    document.getElementById('btnOrientLandscape').addEventListener('click', () => this.setOrientation('landscape'));

    const btnToggleList = document.getElementById('btnToggleArtboardList');
    if (btnToggleList) {
      btnToggleList.addEventListener('click', () => {
        this.isListExpanded = !this.isListExpanded;
        this.renderArtboardList();
      });
    }

    const btnEdit = document.getElementById('btnEditArtboards');
    if (btnEdit) {
      btnEdit.addEventListener('click', () => {
        if (!this.vs.modules.tools) return;
        const nextTool = this.vs.state.tool === 'artboard' ? 'select' : 'artboard';
        this.vs.modules.tools.setTool(nextTool);
        this.vs.renderAll();
      });
    }

    const btnDupAb = document.getElementById('btnDuplicateArtboard');
    if (btnDupAb) {
      btnDupAb.addEventListener('click', () => this.duplicateArtboard());
    }

    const btnDelAb = document.getElementById('btnDeleteArtboard');
    if (btnDelAb) {
      btnDelAb.addEventListener('click', () => this.deleteActiveArtboard());
    }

    const updateCustomSize = () => {
      const s = this.vs.state;
      const ab = this.vs.getActiveArtboard();
      const wVal = Math.max(10, parseFloat(document.getElementById('inpArtW').value) || 210);
      const hVal = Math.max(10, parseFloat(document.getElementById('inpArtH').value) || 297);
      ab.width = Math.round(this.unitToPx(wVal));
      ab.height = Math.round(this.unitToPx(hVal));
      s.artboardW = ab.width;
      s.artboardH = ab.height;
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
