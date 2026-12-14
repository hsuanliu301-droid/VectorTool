// ===== Vector Studio 主控核心 (core.js) =====
window.VS = {
  state: {
    tool: 'select',
    spacePanning: false,
    ctrlTempSelect: false,
    shapes: [],
    selectedIds: [],
    keyObjectId: null,
    isolatedGroupId: null,
    outlineView: false,
    activeColorTarget: 'fill',
    currentFill: '#2680eb',
    currentStroke: '#000000',
    currentStrokeWidth: 2,
    zoom: 1,
    panX: 80,
    panY: 40,
    artboards: [
      { id: 'ab_1', name: '工作區域 1', x: 0, y: 0, width: 794, height: 1123 }
    ],
    activeArtboardId: 'ab_1',
    artboardW: 794,
    artboardH: 1123,
    unit: 'mm',
    showBleed: false,
    showRulers: true,
    smartGuides: true,
    userGuides: [],
    swatches: [
      '#ffffff', '#000000', '#ff3b30', '#ff9500', '#ffcc00', '#34c759', '#00c7be', '#2680eb',
      '#5856d6', '#af52de', '#ff2d55', '#8e8e93', '#d1d1d6', '#3a3a3c', '#0f3d75', '#6b2d00'
    ],
    history: [],
    historyIndex: -1,
    lastTransform: null,
    penPath: null,
    selectedAnchor: null
  },

  idCounter: 1,
  genId(prefix = 'obj') {
    return `${prefix}_${Date.now().toString(36)}_${this.idCounter++}`;
  },

  dom: {},
  modules: {},

  init() {
    this.dom = {
      svg: document.getElementById('mainSvg'),
      svgDefs: document.getElementById('svgDefs'),
      worldGroup: document.getElementById('worldGroup'),
      artboardsLayer: document.getElementById('artboardsLayer'),
      artworkLayer: document.getElementById('artworkLayer'),
      userGuidesLayer: document.getElementById('userGuidesLayer'),
      overlayLayer: document.getElementById('overlayLayer'),
      guidesLayer: document.getElementById('guidesLayer'),
      viewport: document.getElementById('viewport')
    };

    if (this.dom.viewport) {
      this.dom.viewport.style.position = 'relative';
    }

    if (window.paper) {
      const offCanvas = document.createElement('canvas');
      paper.setup(offCanvas);
    }

    Object.values(this.modules).forEach(mod => {
      if (typeof mod.init === 'function') mod.init(this);
    });

    this.centerArtboard();
    this.renderSwatches();
    this.pushHistory();
    this.renderAll();
    this.bindCoreUI();
  },

  getActiveArtboard() {
    const s = this.state;
    if (!s.artboards || s.artboards.length === 0) {
      s.artboards = [{ id: 'ab_1', name: '工作區域 1', x: 0, y: 0, width: s.artboardW || 794, height: s.artboardH || 1123 }];
      s.activeArtboardId = 'ab_1';
    }
    const seenIds = new Set();
    s.artboards.forEach((ab, i) => {
      if (!ab.id || seenIds.has(ab.id)) {
        ab.id = `ab_fix_${i}_${Date.now().toString(36)}`;
      }
      seenIds.add(ab.id);
    });

    let ab = s.artboards.find(a => a.id === s.activeArtboardId);
    if (!ab) {
      ab = s.artboards[0];
      s.activeArtboardId = ab.id;
    }
    s.artboardW = ab.width;
    s.artboardH = ab.height;
    return ab;
  },

  centerArtboard() {
    const rect = this.dom.viewport.getBoundingClientRect();
    const s = this.state;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    (s.artboards || []).forEach(ab => {
      minX = Math.min(minX, ab.x);
      minY = Math.min(minY, ab.y);
      maxX = Math.max(maxX, ab.x + ab.width);
      maxY = Math.max(maxY, ab.y + ab.height);
    });
    if (minX === Infinity) { minX = 0; minY = 0; maxX = s.artboardW; maxY = s.artboardH; }
    const totalW = maxX - minX, totalH = maxY - minY;

    s.zoom = Math.min((rect.width - 80) / totalW, (rect.height - 60) / totalH, 1);
    s.zoom = Math.max(0.1, Math.round(s.zoom * 100) / 100);
    s.panX = Math.round((rect.width - totalW * s.zoom) / 2 - minX * s.zoom);
    s.panY = Math.round((rect.height - totalH * s.zoom) / 2 - minY * s.zoom);
    this.updateTransform();
  },

  focusArtboard(ab) {
    if (!ab || !this.dom.viewport) return;
    const rect = this.dom.viewport.getBoundingClientRect();
    const s = this.state;
    s.panX = Math.round(rect.width / 2 - (ab.x + ab.width / 2) * s.zoom);
    s.panY = Math.round(rect.height / 2 - (ab.y + ab.height / 2) * s.zoom);
    this.updateTransform();
  },

  updateTransform() {
    const s = this.state;
    this.dom.worldGroup.setAttribute('transform', `translate(${s.panX}, ${s.panY}) scale(${s.zoom})`);
    document.getElementById('zoomLabel').textContent = `${Math.round(s.zoom * 100)}%`;
    if (this.modules.artboard) this.modules.artboard.drawRulers();
  },

  screenToCanvas(clientX, clientY) {
    const rect = this.dom.svg.getBoundingClientRect();
    return {
      x: (clientX - rect.left - this.state.panX) / this.state.zoom,
      y: (clientY - rect.top - this.state.panY) / this.state.zoom
    };
  },

  pushHistory() {
    const s = this.state;
    this.getActiveArtboard();
    const snap = JSON.stringify({
      shapes: s.shapes,
      artboards: s.artboards,
      activeArtboardId: s.activeArtboardId,
      artboardW: s.artboardW,
      artboardH: s.artboardH
    });
    if (s.historyIndex < s.history.length - 1) {
      s.history = s.history.slice(0, s.historyIndex + 1);
    }
    s.history.push(snap);
    if (s.history.length > 50) s.history.shift();
    else s.historyIndex++;
  },

  undo() {
    const s = this.state;
    if (s.historyIndex > 0) {
      s.historyIndex--;
      this.restoreSnapshot(s.history[s.historyIndex]);
    }
  },

  redo() {
    const s = this.state;
    if (s.historyIndex < s.history.length - 1) {
      s.historyIndex++;
      this.restoreSnapshot(s.history[s.historyIndex]);
    }
  },

  restoreSnapshot(snapStr) {
    const data = JSON.parse(snapStr);
    const s = this.state;
    s.shapes = data.shapes || [];
    if (data.artboards && data.artboards.length > 0) {
      s.artboards = data.artboards;
      s.activeArtboardId = data.activeArtboardId || data.artboards[0].id;
    } else {
      s.artboards = [{ id: 'ab_1', name: '工作區域 1', x: 0, y: 0, width: data.artboardW || 794, height: data.artboardH || 1123 }];
      s.activeArtboardId = 'ab_1';
    }
    this.getActiveArtboard();
    s.selectedIds = s.selectedIds.filter(id => s.shapes.some(item => item.id === id));
    s.penPath = null;
    this.renderAll();
  },

  measureLineVisualWidth(lineStr, fontSize, letterSpacing = 0) {
    const chars = Array.from(lineStr || '');
    if (chars.length === 0) return fontSize * 0.5;
    let width = 0;
    chars.forEach((ch, idx) => {
      const isWide = /[^\x00-\xff]/.test(ch);
      width += fontSize * (isWide ? 1.0 : 0.56);
      if (idx < chars.length - 1) width += letterSpacing;
    });
    return Math.max(fontSize * 0.5, width);
  },

  getShapeBBox(s) {
    if (['rect', 'ellipse', 'star', 'image'].includes(s.type)) {
      return { x: s.x, y: s.y, width: s.width, height: s.height };
    }
    if (s.type === 'line') {
      return {
        x: Math.min(s.x1, s.x2),
        y: Math.min(s.y1, s.y2),
        width: Math.max(1, Math.abs(s.x2 - s.x1)),
        height: Math.max(1, Math.abs(s.y2 - s.y1))
      };
    }
    if (s.type === 'path') {
      const allPointLists = (s.subPaths && s.subPaths.length > 0)
        ? s.subPaths
        : (s.points && s.points.length > 0 ? [s.points] : []);

      if (allPointLists.length === 0) {
        return s.cachedBBox || { x: 0, y: 0, width: 100, height: 100 };
      }
      let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
      allPointLists.forEach(pts => {
        pts.forEach(p => {
          [p.x, p.inX, p.outX].forEach(vx => { if (vx !== undefined) { minX = Math.min(minX, vx); maxX = Math.max(maxX, vx); } });
          [p.y, p.inY, p.outY].forEach(vy => { if (vy !== undefined) { minY = Math.min(minY, vy); maxY = Math.max(maxY, vy); } });
        });
      });
      return { x: minX, y: minY, width: Math.max(1, maxX - minX), height: Math.max(1, maxY - minY) };
    }
    if (s.type === 'text') {
      const isEditingThis = this.modules.typography &&
        this.modules.typography.activeInlineEditor &&
        this.modules.typography.activeInlineEditor.textId === s.id;

      // 非編輯狀態時優先讀取畫布上已渲染 SVG <text> 的真實幾何邊界
      if (!isEditingThis && this.dom && this.dom.artworkLayer) {
        const renderedEl = this.dom.artworkLayer.querySelector(`text[data-id="${s.id}"]`);
        if (renderedEl && typeof renderedEl.getBBox === 'function') {
          try {
            const rb = renderedEl.getBBox();
            if (rb && rb.width > 0 && rb.height > 0) {
              return { x: rb.x, y: rb.y, width: rb.width, height: rb.height };
            }
          } catch (_) {}
        }
      }

      const fs = s.fontSize || 32;
      const ls = s.letterSpacing || 0;
      const lh = s.lineHeight || 1.25;
      const rawText = (s.text !== undefined && s.text !== null) ? String(s.text) : '文字';
      const lines = rawText.split(/\r?\n/);

      if (s.writingMode === 'vertical-rl') {
        const colStepX = fs * lh;
        const rowStepY = fs * 1.12 + ls;
        const maxChars = Math.max(1, ...lines.map(l => Array.from(l).length));
        const totalW = Math.max(fs * 1.2, lines.length * colStepX);
        const totalH = Math.max(fs * 1.15, (maxChars - 1) * rowStepY + fs * 1.05);
        return {
          x: (s.x || 0) - (lines.length - 1) * colStepX - fs * 0.6,
          y: (s.y || 0),
          width: totalW,
          height: totalH
        };
      }

      const maxLineW = Math.max(24, ...lines.map(l => this.measureLineVisualWidth(l, fs, ls)));
      const lineStepY = fs * lh;
      const totalH = fs * 1.15 + Math.max(0, lines.length - 1) * lineStepY;
      let boxX = s.x || 0;
      if (s.textAnchor === 'middle') boxX -= maxLineW / 2;
      else if (s.textAnchor === 'end') boxX -= maxLineW;

      return {
        x: boxX,
        y: (s.y || 0) - fs * 0.85,
        width: maxLineW,
        height: totalH
      };
    }
    return { x: 0, y: 0, width: 0, height: 0 };
  },

  getSelectionBBox(ids = this.state.selectedIds) {
    if (ids.length === 0) return null;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    ids.forEach(id => {
      const s = this.state.shapes.find(item => item.id === id);
      if (!s) return;
      const b = this.getShapeBBox(s);
      minX = Math.min(minX, b.x);
      minY = Math.min(minY, b.y);
      maxX = Math.max(maxX, b.x + b.width);
      maxY = Math.max(maxY, b.y + b.height);
    });
    return minX === Infinity ? null : { x: minX, y: minY, width: maxX - minX, height: maxY - minY };
  },

  buildPathD(points, closed = false) {
    if (!points || points.length === 0) return '';
    let d = `M ${points[0].x} ${points[0].y}`;
    for (let i = 1; i < points.length; i++) {
      const prev = points[i - 1], curr = points[i];
      const c1x = prev.outX !== undefined ? prev.outX : prev.x;
      const c1y = prev.outY !== undefined ? prev.outY : prev.y;
      const c2x = curr.inX !== undefined ? curr.inX : curr.x;
      const c2y = curr.inY !== undefined ? curr.inY : curr.y;
      d += ` C ${c1x} ${c1y}, ${c2x} ${c2y}, ${curr.x} ${curr.y}`;
    }
    if (closed && points.length > 1) {
      const prev = points[points.length - 1], curr = points[0];
      const c1x = prev.outX !== undefined ? prev.outX : prev.x;
      const c1y = prev.outY !== undefined ? prev.outY : prev.y;
      const c2x = curr.inX !== undefined ? curr.inX : curr.x;
      const c2y = curr.inY !== undefined ? curr.inY : curr.y;
      d += ` C ${c1x} ${c1y}, ${c2x} ${c2y}, ${curr.x} ${curr.y} Z`;
    }
    return d;
  },

  buildShapeFullPathD(s) {
    if (s.subPaths && s.subPaths.length > 0) {
      return s.subPaths.map(pts => this.buildPathD(pts, s.closed !== false)).join(' ');
    }
    return s.rawD || this.buildPathD(s.points, s.closed);
  },

  buildStarPoints(x, y, w, h, spikes = 5) {
    const cx = x + w / 2, cy = y + h / 2;
    const outerRx = w / 2, outerRy = h / 2;
    const innerRx = outerRx * 0.42, innerRy = outerRy * 0.42;
    const pts = [];
    for (let i = 0; i < spikes * 2; i++) {
      const angle = (i * Math.PI) / spikes - Math.PI / 2;
      const rx = i % 2 === 0 ? outerRx : innerRx;
      const ry = i % 2 === 0 ? outerRy : innerRy;
      pts.push(`${(cx + Math.cos(angle) * rx).toFixed(2)},${(cy + Math.sin(angle) * ry).toFixed(2)}`);
    }
    return pts.join(' ');
  },

  renderArtboards() {
    const layer = this.dom.artboardsLayer;
    if (!layer) return;
    layer.innerHTML = '';
    const s = this.state;
    const activeAb = this.getActiveArtboard();
    const bleedPx = 11.34;
    const invZ = 1 / s.zoom;

    s.artboards.forEach((ab, idx) => {
      const isActive = ab.id === activeAb.id;
      const numStr = String(idx + 1).padStart(2, '0');

      const bg = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      bg.setAttribute('x', ab.x);
      bg.setAttribute('y', ab.y);
      bg.setAttribute('width', ab.width);
      bg.setAttribute('height', ab.height);
      bg.setAttribute('fill', '#ffffff');
      bg.dataset.artboardId = ab.id;
      layer.appendChild(bg);

      const grid = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      grid.setAttribute('x', ab.x);
      grid.setAttribute('y', ab.y);
      grid.setAttribute('width', ab.width);
      grid.setAttribute('height', ab.height);
      grid.setAttribute('fill', 'url(#gridPattern)');
      grid.setAttribute('opacity', '0.65');
      grid.setAttribute('pointer-events', 'none');
      layer.appendChild(grid);

      if (s.showBleed) {
        const bleed = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        bleed.setAttribute('x', ab.x - bleedPx);
        bleed.setAttribute('y', ab.y - bleedPx);
        bleed.setAttribute('width', ab.width + bleedPx * 2);
        bleed.setAttribute('height', ab.height + bleedPx * 2);
        bleed.setAttribute('fill', 'none');
        bleed.setAttribute('stroke', '#ff3b30');
        bleed.setAttribute('stroke-width', 1 * invZ);
        bleed.setAttribute('stroke-dasharray', `${4 * invZ} ${3 * invZ}`);
        bleed.setAttribute('pointer-events', 'none');
        layer.appendChild(bleed);
      }

      if (s.artboards.length > 1 || s.tool === 'artboard') {
        const border = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        border.setAttribute('x', ab.x);
        border.setAttribute('y', ab.y);
        border.setAttribute('width', ab.width);
        border.setAttribute('height', ab.height);
        border.setAttribute('fill', 'none');
        border.setAttribute('stroke', isActive ? '#2680eb' : '#666666');
        border.setAttribute('stroke-width', (isActive ? 2.5 : 1) * invZ);
        border.setAttribute('pointer-events', 'none');
        layer.appendChild(border);

        const label = document.createElementNS('http://www.w3.org/2000/svg', 'text');
        label.setAttribute('x', ab.x);
        label.setAttribute('y', ab.y - 6 * invZ);
        label.setAttribute('font-size', 11 * invZ);
        label.setAttribute('font-weight', isActive ? 'bold' : 'normal');
        label.setAttribute('font-family', 'sans-serif');
        label.setAttribute('fill', isActive ? '#4da3ff' : '#999999');
        label.setAttribute('pointer-events', 'none');
        label.style.cssText = 'position:static !important; transform:none !important;';
        label.textContent = `${numStr} - ${ab.name || `工作區域 ${idx + 1}`}${isActive ? ' (作用中)' : ''}`;
        layer.appendChild(label);
      }
    });
  },

  renderAll() {
    const s = this.state;
    this.getActiveArtboard();

    const isoBanner = document.getElementById('isolationBanner');
    if (isoBanner) isoBanner.style.display = s.isolatedGroupId ? 'flex' : 'none';

    this.renderArtboards();
    this.renderArtwork();
    if (this.modules.tools) this.modules.tools.renderOverlays();
    if (this.modules.artboard) this.modules.artboard.renderUserGuides();
    this.renderLayersPanel();
    this.syncPropertiesPanel();
    this.updateColorSwatchesUI();
  },

  createSvgElementFromShape(s, isOutlineMode = false) {
    let el;
    const bbox = this.getShapeBBox(s);
    const cx = bbox.x + bbox.width / 2;
    const cy = bbox.y + bbox.height / 2;

    if (s.type === 'rect') {
      el = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      el.setAttribute('x', s.x); el.setAttribute('y', s.y);
      el.setAttribute('width', s.width); el.setAttribute('height', s.height);
      if (s.rx) el.setAttribute('rx', s.rx);
    } else if (s.type === 'ellipse') {
      el = document.createElementNS('http://www.w3.org/2000/svg', 'ellipse');
      el.setAttribute('cx', s.x + s.width / 2); el.setAttribute('cy', s.y + s.height / 2);
      el.setAttribute('rx', s.width / 2); el.setAttribute('ry', s.height / 2);
    } else if (s.type === 'line') {
      el = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      el.setAttribute('x1', s.x1); el.setAttribute('y1', s.y1);
      el.setAttribute('x2', s.x2); el.setAttribute('y2', s.y2);
    } else if (s.type === 'star') {
      el = document.createElementNS('http://www.w3.org/2000/svg', 'polygon');
      el.setAttribute('points', this.buildStarPoints(s.x, s.y, s.width, s.height));
    } else if (s.type === 'path') {
      el = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      el.setAttribute('d', this.buildShapeFullPathD(s));
      el.setAttribute('fill-rule', s.fillRule || 'evenodd');
      el.setAttribute('pointer-events', 'all');
    } else if (s.type === 'image') {
      if (isOutlineMode) {
        el = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        el.setAttribute('x', s.x); el.setAttribute('y', s.y);
        el.setAttribute('width', s.width); el.setAttribute('height', s.height);
      } else {
        el = document.createElementNS('http://www.w3.org/2000/svg', 'image');
        el.setAttribute('x', s.x); el.setAttribute('y', s.y);
        el.setAttribute('width', s.width); el.setAttribute('height', s.height);
        el.setAttribute('href', s.src);
        el.setAttribute('preserveAspectRatio', 'none');
      }
    } else if (s.type === 'text') {
      el = document.createElementNS('http://www.w3.org/2000/svg', 'text');
      const fs = s.fontSize || 32;
      const ls = s.letterSpacing || 0;
      const lh = s.lineHeight || 1.25;
      const tx = Number.isFinite(s.x) ? s.x : 0;
      const ty = Number.isFinite(s.y) ? s.y : 0;

      const isCurrentlyEditing = this.modules.typography &&
        this.modules.typography.activeInlineEditor &&
        this.modules.typography.activeInlineEditor.textId === s.id;

      if (isCurrentlyEditing) {
        el.setAttribute('display', 'none');
        el.style.cssText = 'display:none !important; visibility:hidden !important; opacity:0 !important; pointer-events:none !important;';
      } else {
        el.style.cssText = 'position:static !important; transform:none !important; user-select:none; cursor:text;';
      }

      el.setAttribute('font-size', fs);
      el.setAttribute('font-weight', s.fontWeight || '400');
      el.setAttribute('font-family', s.fontFamily || "'Noto Sans TC', sans-serif");
      el.setAttribute('pointer-events', isCurrentlyEditing ? 'none' : 'all');

      const rawText = (s.text !== undefined && s.text !== null) ? String(s.text) : '輸入文字';
      const lines = rawText.split(/\r?\n/);

      if (s.pathRefId) {
        if (s.letterSpacing) el.setAttribute('letter-spacing', `${s.letterSpacing}px`);
        if (s.textAnchor) el.setAttribute('text-anchor', s.textAnchor);
        const tp = document.createElementNS('http://www.w3.org/2000/svg', 'textPath');
        tp.dataset.id = s.id;
        tp.setAttribute('href', `#path_def_${s.pathRefId}`);
        tp.setAttribute('startOffset', `${s.pathOffset || 0}%`);
        tp.textContent = lines.join(' ');
        el.appendChild(tp);
      } else if (s.writingMode === 'vertical-rl') {
        el.setAttribute('x', tx);
        el.setAttribute('y', ty);
        el.setAttribute('text-anchor', 'middle');
        const colStepX = fs * lh;
        const rowStepY = fs * 1.12 + ls;
        lines.forEach((lineStr, colIdx) => {
          const colX = tx - colIdx * colStepX;
          const chars = Array.from(lineStr);
          chars.forEach((ch, rowIdx) => {
            const tspan = document.createElementNS('http://www.w3.org/2000/svg', 'tspan');
            tspan.dataset.id = s.id;
            if (isCurrentlyEditing) {
              tspan.setAttribute('display', 'none');
              tspan.style.cssText = 'display:none !important; visibility:hidden !important; opacity:0 !important;';
            } else {
              tspan.style.cssText = 'position:static !important; transform:none !important;';
            }
            tspan.setAttribute('x', colX);
            tspan.setAttribute('y', ty + fs * 0.85 + rowIdx * rowStepY);
            tspan.textContent = ch;
            el.appendChild(tspan);
          });
        });
      } else {
        if (s.letterSpacing) el.setAttribute('letter-spacing', `${s.letterSpacing}px`);
        el.setAttribute('text-anchor', s.textAnchor || 'start');
        el.setAttribute('x', tx);
        el.setAttribute('y', ty);
        const lineStepY = fs * lh;
        lines.forEach((lineStr, idx) => {
          const tspan = document.createElementNS('http://www.w3.org/2000/svg', 'tspan');
          tspan.dataset.id = s.id;
          if (isCurrentlyEditing) {
            tspan.setAttribute('display', 'none');
            tspan.style.cssText = 'display:none !important; visibility:hidden !important; opacity:0 !important;';
          } else {
            tspan.style.cssText = 'position:static !important; transform:none !important;';
          }
          tspan.setAttribute('x', tx);
          tspan.setAttribute('y', ty + idx * lineStepY);
          tspan.textContent = lineStr === '' ? '\u200B' : lineStr;
          el.appendChild(tspan);
        });
      }
    }

    if (!el) return null;
    el.dataset.id = s.id;

    let fillVal = s.fill || 'none';
    if (s.gradient && !isOutlineMode && this.modules.gradient) {
      const gradId = this.modules.gradient.ensureGradientDef(s);
      fillVal = `url(#${gradId})`;
    }

    if (isOutlineMode) {
      el.setAttribute('fill', 'none');
      el.setAttribute('stroke', '#111111');
      el.setAttribute('stroke-width', 1 / this.state.zoom);
    } else {
      if (s.type !== 'image') {
        el.setAttribute('fill', s.type === 'line' ? 'none' : fillVal);
        el.setAttribute('stroke', s.stroke || 'none');
        el.setAttribute('stroke-width', s.strokeWidth ?? 2);
        el.setAttribute('stroke-linecap', 'round');
        el.setAttribute('stroke-linejoin', 'round');
        if (s.dashed) el.setAttribute('stroke-dasharray', `${(s.strokeWidth || 2) * 3} ${(s.strokeWidth || 2) * 2}`);
      }
      const isEditingText = s.type === 'text' &&
        this.modules.typography &&
        this.modules.typography.activeInlineEditor &&
        this.modules.typography.activeInlineEditor.textId === s.id;
      const baseOp = isEditingText ? 0 : (s.opacity ?? 1);
      const isoDim = (this.state.isolatedGroupId && s.groupId !== this.state.isolatedGroupId && s.clipGroupId !== this.state.isolatedGroupId) ? 0.22 : 1;
      el.setAttribute('opacity', baseOp * isoDim);
    }

    if (s.rotation && !s.pathRefId) {
      el.setAttribute('transform', `rotate(${s.rotation} ${cx} ${cy})`);
    }
    return el;
  },

  renderArtwork() {
    const s = this.state;
    Array.from(this.dom.svgDefs.children).forEach(ch => {
      if (ch.id !== 'gridPattern') ch.remove();
    });

    s.shapes.forEach(item => {
      if (s.shapes.some(t => t.pathRefId === item.id)) {
        const defPath = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        defPath.id = `path_def_${item.id}`;
        defPath.setAttribute('d', this.buildShapeFullPathD(item));
        this.dom.svgDefs.appendChild(defPath);
      }
    });

    const clipContainers = {};
    s.shapes.forEach(item => {
      if (item.isClipMask && item.clipGroupId) {
        const cp = document.createElementNS('http://www.w3.org/2000/svg', 'clipPath');
        cp.id = `clip_${item.clipGroupId}`;
        const maskEl = this.createSvgElementFromShape(item, false);
        if (maskEl) {
          maskEl.removeAttribute('opacity');
          cp.appendChild(maskEl);
          this.dom.svgDefs.appendChild(cp);
        }
        const g = document.createElementNS('http://www.w3.org/2000/svg', 'g');
        if (!s.outlineView) g.setAttribute('clip-path', `url(#clip_${item.clipGroupId})`);
        clipContainers[item.clipGroupId] = g;
        this.dom.artworkLayer.appendChild(g);
      }
    });

    Array.from(this.dom.artworkLayer.children).forEach(ch => {
      if (!Object.values(clipContainers).includes(ch)) ch.remove();
    });

    s.shapes.forEach(item => {
      if (!item.visible) return;
      const el = this.createSvgElementFromShape(item, s.outlineView);
      if (!el) return;

      if (item.isClipMask) {
        el.setAttribute('fill', 'transparent');
        el.setAttribute('stroke', s.outlineView ? '#2680eb' : 'none');
        this.dom.artworkLayer.appendChild(el);
      } else if (item.clipGroupId && clipContainers[item.clipGroupId]) {
        clipContainers[item.clipGroupId].appendChild(el);
      } else {
        this.dom.artworkLayer.appendChild(el);
      }
    });
  },

  groupSelected() {
    if (this.state.selectedIds.length < 2) return;
    const gid = this.genId('grp');
    this.state.shapes.forEach(s => {
      if (this.state.selectedIds.includes(s.id)) s.groupId = gid;
    });
    this.pushHistory();
    this.renderAll();
  },

  ungroupSelected() {
    let changed = false;
    this.state.shapes.forEach(s => {
      if (this.state.selectedIds.includes(s.id) && s.groupId) {
        delete s.groupId;
        changed = true;
      }
    });
    if (changed) { this.pushHistory(); this.renderAll(); }
  },

  makeClippingMask() {
    if (this.state.selectedIds.length < 2) {
      alert('請先選取至少兩個物件（最上層形狀將作為遮罩裁切框）。');
      return;
    }
    const ordered = this.state.shapes.filter(s => this.state.selectedIds.includes(s.id));
    const topMask = ordered[ordered.length - 1];
    if (['image', 'line', 'text'].includes(topMask.type)) {
      alert('最上層遮罩必須是封閉幾何形狀或鋼筆路徑（例如矩形、圓形、星形）。');
      return;
    }
    const cid = this.genId('clipgrp');
    ordered.forEach(s => {
      s.clipGroupId = cid;
      s.isClipMask = (s.id === topMask.id);
    });
    this.pushHistory();
    this.renderAll();
  },

  releaseClippingMask() {
    let changed = false;
    this.state.shapes.forEach(s => {
      if (this.state.selectedIds.includes(s.id) && s.clipGroupId) {
        delete s.clipGroupId;
        delete s.isClipMask;
        changed = true;
      }
    });
    if (changed) { this.pushHistory(); this.renderAll(); }
  },

  enterIsolation(groupId) {
    this.state.isolatedGroupId = groupId;
    this.state.selectedIds = [];
    this.renderAll();
  },

  exitIsolation() {
    if (this.state.isolatedGroupId) {
      this.state.isolatedGroupId = null;
      this.state.selectedIds = [];
      this.renderAll();
    }
  },

  renderSwatches() {
    const grid = document.getElementById('swatchesGrid');
    if (!grid) return;
    grid.innerHTML = '';
    this.state.swatches.forEach(hex => {
      const chip = document.createElement('div');
      chip.className = 'swatch-chip';
      chip.style.backgroundColor = hex;
      chip.title = `套用色票 ${hex}`;
      chip.addEventListener('click', () => this.applyColorChange(this.state.activeColorTarget, hex));
      grid.appendChild(chip);
    });
  },

  applyColorChange(target, color, recordHistory = true) {
    const s = this.state;
    if (target === 'fill') s.currentFill = color;
    else s.currentStroke = color;

    if (s.selectedIds.length > 0) {
      s.selectedIds.forEach(id => {
        const obj = s.shapes.find(item => item.id === id);
        if (!obj) return;
        if (target === 'fill' && obj.type !== 'line') {
          obj.fill = color;
          delete obj.gradient;
        }
        if (target === 'stroke') obj.stroke = color;
      });
      if (recordHistory) this.pushHistory();
    }
    this.renderAll();
  },

  updateColorSwatchesUI() {
    const s = this.state;
    const fillBox = document.getElementById('fillSwatchBox');
    const strokeBox = document.getElementById('strokeSwatchBox');
    fillBox.classList.toggle('focused', s.activeColorTarget === 'fill');
    strokeBox.classList.toggle('focused', s.activeColorTarget === 'stroke');

    if (s.currentFill === 'none') {
      fillBox.classList.add('none-slash');
      fillBox.style.backgroundColor = '#ffffff';
    } else {
      fillBox.classList.remove('none-slash');
      fillBox.style.backgroundColor = s.currentFill;
      document.getElementById('inpFillColor').value = s.currentFill.startsWith('#') && s.currentFill.length === 7 ? s.currentFill : '#2680eb';
    }

    if (s.currentStroke === 'none') {
      strokeBox.classList.add('none-slash');
      strokeBox.style.backgroundColor = '#ffffff';
    } else {
      strokeBox.classList.remove('none-slash');
      strokeBox.style.backgroundColor = s.currentStroke;
      document.getElementById('inpStrokeColor').value = s.currentStroke.startsWith('#') && s.currentStroke.length === 7 ? s.currentStroke : '#000000';
    }
  },

  syncPropertiesPanel() {
    const s = this.state;
    if (this.modules.artboard) this.modules.artboard.syncUI();

    const bbox = this.getSelectionBBox();
    const first = s.selectedIds.length > 0 ? s.shapes.find(item => item.id === s.selectedIds[0]) : null;

    const traceBox = document.getElementById('imageTraceProps');
    if (traceBox) traceBox.style.display = (first && first.type === 'image') ? 'block' : 'none';

    if (bbox && first) {
      document.getElementById('inpX').value = Math.round(bbox.x);
      document.getElementById('inpY').value = Math.round(bbox.y);
      document.getElementById('inpW').value = Math.round(bbox.width);
      document.getElementById('inpH').value = Math.round(bbox.height);
      document.getElementById('inpRot').value = first.rotation || 0;
      document.getElementById('inpRx').value = first.rx || 0;
      document.getElementById('inpStrokeWidth').value = first.strokeWidth ?? 2;
      document.getElementById('inpOpacity').value = Math.round((first.opacity ?? 1) * 100);
      document.getElementById('chkDashed').checked = !!first.dashed;

      if (this.modules.gradient) this.modules.gradient.syncUI(first);
      if (this.modules.typography) this.modules.typography.syncUI(first);
    } else {
      ['inpX', 'inpY', 'inpW', 'inpH', 'inpRot', 'inpRx'].forEach(id => {
        document.getElementById(id).value = '';
      });
    }
  },

  renderLayersPanel() {
    const list = document.getElementById('layersList');
    if (!list) return;
    list.innerHTML = '';
    [...this.state.shapes].reverse().forEach(item => {
      const row = document.createElement('div');
      const isSel = this.state.selectedIds.includes(item.id);
      const isKey = this.state.keyObjectId === item.id;
      row.className = 'layer-item' + (isSel ? ' selected' : '') + (isKey ? ' key-object' : '');
      const badge = item.isClipMask ? '✂️ ' : (item.clipGroupId ? '↳ ' : (item.groupId ? '📁 ' : ''));
      row.innerHTML = `
        <button class="layer-btn" data-act="vis">${item.visible ? '👁' : '—'}</button>
        <button class="layer-btn" data-act="lock">${item.locked ? '🔒' : '🔓'}</button>
        <span class="layer-name">${badge}${item.name}</span>
      `;
      row.addEventListener('click', (e) => {
        const act = e.target.dataset.act;
        if (act === 'vis') { item.visible = !item.visible; this.pushHistory(); this.renderAll(); return; }
        if (act === 'lock') { item.locked = !item.locked; this.renderAll(); return; }
        if (e.shiftKey) {
          if (this.state.selectedIds.includes(item.id)) {
            this.state.selectedIds = this.state.selectedIds.filter(id => id !== item.id);
          } else {
            this.state.selectedIds.push(item.id);
          }
        } else {
          this.state.selectedIds = [item.id];
          this.state.keyObjectId = item.id;
        }
        this.renderAll();
      });
      list.appendChild(row);
    });
  },

  bindCoreUI() {
    document.querySelectorAll('.panel-tab').forEach(tab => {
      tab.addEventListener('click', () => {
        document.querySelectorAll('.panel-tab').forEach(t => t.classList.remove('active'));
        document.querySelectorAll('.panel-content').forEach(c => c.classList.remove('active'));
        tab.classList.add('active');
        document.getElementById(`tab-${tab.dataset.tab}`).classList.add('active');
      });
    });

    document.getElementById('btnUndo').addEventListener('click', () => this.undo());
    document.getElementById('btnRedo').addEventListener('click', () => this.redo());
    document.getElementById('btnGroup').addEventListener('click', () => this.groupSelected());
    document.getElementById('btnUngroup').addEventListener('click', () => this.ungroupSelected());
    document.getElementById('btnClipMask').addEventListener('click', () => this.makeClippingMask());
    document.getElementById('btnReleaseMask').addEventListener('click', () => this.releaseClippingMask());
    document.getElementById('btnExitIsolation').addEventListener('click', () => this.exitIsolation());

    document.getElementById('chkOutlineView').addEventListener('change', (e) => {
      this.state.outlineView = e.target.checked;
      this.renderAll();
    });
    document.getElementById('chkSmartGuides').addEventListener('change', (e) => {
      this.state.smartGuides = e.target.checked;
    });

    document.getElementById('btnSaveSwatch').addEventListener('click', () => {
      const c = this.state.currentFill;
      if (c && c !== 'none' && !this.state.swatches.includes(c)) {
        this.state.swatches.push(c);
        this.renderSwatches();
      }
    });

    document.getElementById('btnZoomIn').addEventListener('click', () => { this.state.zoom = Math.min(8, this.state.zoom * 1.25); this.updateTransform(); });
    document.getElementById('btnZoomOut').addEventListener('click', () => { this.state.zoom = Math.max(0.1, this.state.zoom * 0.8); this.updateTransform(); });
    document.getElementById('btnZoomFit').addEventListener('click', () => this.centerArtboard());

    const inpFill = document.getElementById('inpFillColor');
    if (inpFill) {
      inpFill.addEventListener('input', (e) => {
        this.state.activeColorTarget = 'fill';
        this.applyColorChange('fill', e.target.value, false);
      });
      inpFill.addEventListener('change', (e) => {
        this.state.activeColorTarget = 'fill';
        this.applyColorChange('fill', e.target.value, true);
      });
    }

    const inpStroke = document.getElementById('inpStrokeColor');
    if (inpStroke) {
      inpStroke.addEventListener('input', (e) => {
        this.state.activeColorTarget = 'stroke';
        this.applyColorChange('stroke', e.target.value, false);
      });
      inpStroke.addEventListener('change', (e) => {
        this.state.activeColorTarget = 'stroke';
        this.applyColorChange('stroke', e.target.value, true);
      });
    }
  }
};

window.addEventListener('DOMContentLoaded', () => window.VS.init());
