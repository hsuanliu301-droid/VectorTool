// ===== 繪圖工具、即時圓角小圓點、形狀建立程式與路徑管理員 (tools.js) =====
window.VS.modules.tools = {
  dragSession: null,
  hoverPt: null,

  init(vs) {
    this.vs = vs;
    this.bindCanvasEvents();
    this.bindPanelEvents();
  },

  setTool(toolName) {
    const s = this.vs.state;
    if (s.tool === 'pen' && toolName !== 'pen' && s.penPath) {
      this.finishPenPath(false);
    }
    s.tool = toolName;
    document.querySelectorAll('.tool-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tool === toolName);
    });
    this.vs.dom.viewport.style.cursor = toolName === 'hand' ? 'grab' : (toolName === 'zoom' ? 'zoom-in' : 'default');
    const names = {
      select: '選取工具 (V)', direct: '直接選取工具 (A)', pen: '鋼筆工具 (P)',
      pencil: '鉛筆工具 (N)', shapebuilder: '形狀建立程式 (Shift+M)',
      line: '線段工具 (\\)', rect: '矩形工具 (M)', ellipse: '橢圓工具 (L)',
      star: '星形工具', text: '文字工具 (T)', gradient: '漸層工具 (G)',
      eyedropper: '滴管工具 (I)', hand: '手形工具 (H)', zoom: '縮放工具 (Z)'
    };
    document.getElementById('statusTool').textContent = `工具: ${names[toolName] || toolName}`;
    this.renderOverlays();
  },

  // 將基本幾何轉為可編輯貝茲路徑 (供直接選取 A、圓角小圓點、路徑管理員使用)
  convertShapeToPath(s) {
    if (s.type === 'path') return s;
    const pts = [];
    if (s.type === 'rect') {
      pts.push({ x: s.x, y: s.y });
      pts.push({ x: s.x + s.width, y: s.y });
      pts.push({ x: s.x + s.width, y: s.y + s.height });
      pts.push({ x: s.x, y: s.y + s.height });
      s.closed = true;
    } else if (s.type === 'ellipse') {
      const cx = s.x + s.width / 2, cy = s.y + s.height / 2;
      const rx = s.width / 2, ry = s.height / 2, k = 0.5522847498;
      pts.push({ x: cx, y: cy - ry, inX: cx - rx * k, inY: cy - ry, outX: cx + rx * k, outY: cy - ry });
      pts.push({ x: cx + rx, y: cy, inX: cx + rx, inY: cy - ry * k, outX: cx + rx, outY: cy + ry * k });
      pts.push({ x: cx, y: cy + ry, inX: cx + rx * k, inY: cy + ry, outX: cx - rx * k, outY: cy + ry });
      pts.push({ x: cx - rx, y: cy, inX: cx - rx, inY: cy + ry * k, outX: cx - rx, outY: cy - ry * k });
      s.closed = true;
    } else if (s.type === 'line') {
      pts.push({ x: s.x1, y: s.y1 }, { x: s.x2, y: s.y2 });
      s.closed = false;
    } else if (s.type === 'star') {
      this.vs.buildStarPoints(s.x, s.y, s.width, s.height).split(' ').forEach(pair => {
        const [px, py] = pair.split(',').map(Number);
        pts.push({ x: px, y: py });
      });
      s.closed = true;
    }
    s.type = 'path';
    s.points = pts;
    delete s.rawD;
    return s;
  },

  // 計算尖角錨點的內角平分線位置 (供即時圓角小圓點使用)
  getCornerBisector(points, idx, closed) {
    const n = points.length;
    if (n < 3 && !closed) return null;
    if (!closed && (idx === 0 || idx === n - 1)) return null;
    const curr = points[idx];
    if ((curr.inX !== undefined && Math.hypot(curr.inX - curr.x, curr.inY - curr.y) > 2) ||
        (curr.outX !== undefined && Math.hypot(curr.outX - curr.x, curr.outY - curr.y) > 2)) {
      return null;
    }
    const prev = points[(idx - 1 + n) % n];
    const next = points[(idx + 1) % n];
    const v1x = prev.x - curr.x, v1y = prev.y - curr.y;
    const v2x = next.x - curr.x, v2y = next.y - curr.y;
    const len1 = Math.hypot(v1x, v1y), len2 = Math.hypot(v2x, v2y);
    if (len1 < 8 || len2 < 8) return null;

    const u1x = v1x / len1, u1y = v1y / len1;
    const u2x = v2x / len2, u2y = v2y / len2;
    let bx = u1x + u2x, by = u1y + u2y;
    const blen = Math.hypot(bx, by);
    if (blen < 0.05) return null;
    bx /= blen; by /= blen;

    const halfAngle = Math.acos(Math.max(-0.99, Math.min(0.99, u1x * u2x + u1y * u2y))) / 2;
    const maxRadius = Math.min(len1, len2) * 0.48 * Math.tan(halfAngle);
    return { bx, by, u1x, u1y, u2x, u2y, halfAngle, maxRadius };
  },

  // 執行尖角導圓角：將單一尖角拆分為兩個帶貝茲弧線的平滑錨點
  applyCornerRadiusToPoint(shape, idx, radius) {
    const info = this.getCornerBisector(shape.points, idx, shape.closed);
    if (!info || radius < 1) return;
    const r = Math.min(radius, info.maxRadius);
    const distAlongEdge = r / Math.tan(info.halfAngle);
    const curr = shape.points[idx];
    const k = 0.5522847498 * (1 - Math.cos(info.halfAngle)) * 1.4;

    const pStart = {
      x: curr.x + info.u1x * distAlongEdge,
      y: curr.y + info.u1y * distAlongEdge,
      outX: curr.x + info.u1x * (distAlongEdge * (1 - k)),
      outY: curr.y + info.u1y * (distAlongEdge * (1 - k))
    };
    const pEnd = {
      x: curr.x + info.u2x * distAlongEdge,
      y: curr.y + info.u2y * distAlongEdge,
      inX: curr.x + info.u2x * (distAlongEdge * (1 - k)),
      inY: curr.y + info.u2y * (distAlongEdge * (1 - k))
    };
    shape.points.splice(idx, 1, pStart, pEnd);
  },

  // ===== 渲染互動覆蓋層 (選取框 / 錨點 / 貝茲桿 / 即時圓角小圓點 / 鋼筆預覽線) =====
  renderOverlays() {
    const layer = this.vs.dom.overlayLayer;
    layer.innerHTML = '';
    const s = this.vs.state;
    const invZ = 1 / s.zoom;
    const activeTool = s.ctrlTempSelect ? 'select' : s.tool;

    // 1. 鋼筆路徑與即時預覽線 (Rubber Band)
    if (activeTool === 'pen' && s.penPath && s.penPath.points.length > 0) {
      const pts = s.penPath.points;
      const preview = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      preview.setAttribute('d', this.vs.buildPathD(pts, false));
      preview.setAttribute('fill', 'none');
      preview.setAttribute('stroke', '#2680eb');
      preview.setAttribute('stroke-width', 1.4 * invZ);
      layer.appendChild(preview);

      if (this.hoverPt) {
        const last = pts[pts.length - 1];
        const rubber = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        const c1x = last.outX !== undefined ? last.outX : last.x;
        const c1y = last.outY !== undefined ? last.outY : last.y;
        rubber.setAttribute('d', `M ${last.x} ${last.y} C ${c1x} ${c1y}, ${this.hoverPt.x} ${this.hoverPt.y}, ${this.hoverPt.x} ${this.hoverPt.y}`);
        rubber.setAttribute('fill', 'none');
        rubber.setAttribute('stroke', '#2680eb');
        rubber.setAttribute('stroke-width', 1 * invZ);
        rubber.setAttribute('stroke-dasharray', `${3 * invZ}`);
        layer.appendChild(rubber);
      }

      pts.forEach((pt, idx) => {
        this.drawBezierHandles(pt, invZ);
        const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        const sz = (idx === 0 ? 7 : 6) * invZ;
        r.setAttribute('x', pt.x - sz / 2); r.setAttribute('y', pt.y - sz / 2);
        r.setAttribute('width', sz); r.setAttribute('height', sz);
        r.setAttribute('class', 'anchor-point' + (idx === pts.length - 1 ? ' active-pt' : ''));
        r.setAttribute('stroke-width', 1.4 * invZ);
        layer.appendChild(r);
      });
    }

    // 2. 選取工具 (V) 邊界框與 8 個縮放控制點
    if (activeTool === 'select' && s.selectedIds.length > 0) {
      const bbox = this.vs.getSelectionBBox();
      if (bbox) {
        const box = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        box.setAttribute('x', bbox.x); box.setAttribute('y', bbox.y);
        box.setAttribute('width', bbox.width); box.setAttribute('height', bbox.height);
        box.setAttribute('class', 'bbox-rect');
        box.setAttribute('stroke-width', 1.2 * invZ);
        layer.appendChild(box);

        if (s.keyObjectId && s.selectedIds.includes(s.keyObjectId) && s.selectedIds.length > 1) {
          const kObj = s.shapes.find(item => item.id === s.keyObjectId);
          if (kObj) {
            const kb = this.vs.getShapeBBox(kObj);
            const kBox = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
            kBox.setAttribute('x', kb.x); kBox.setAttribute('y', kb.y);
            kBox.setAttribute('width', kb.width); kBox.setAttribute('height', kb.height);
            kBox.setAttribute('class', 'key-bbox-rect');
            kBox.setAttribute('stroke-width', 2.4 * invZ);
            layer.appendChild(kBox);
          }
        }

        const handles = [
          { name: 'nw', x: bbox.x, y: bbox.y }, { name: 'n', x: bbox.x + bbox.width / 2, y: bbox.y },
          { name: 'ne', x: bbox.x + bbox.width, y: bbox.y }, { name: 'e', x: bbox.x + bbox.width, y: bbox.y + bbox.height / 2 },
          { name: 'se', x: bbox.x + bbox.width, y: bbox.y + bbox.height }, { name: 's', x: bbox.x + bbox.width / 2, y: bbox.y + bbox.height },
          { name: 'sw', x: bbox.x, y: bbox.y + bbox.height }, { name: 'w', x: bbox.x, y: bbox.y + bbox.height / 2 }
        ];
        const hs = 7 * invZ;
        handles.forEach(h => {
          const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
          r.setAttribute('x', h.x - hs / 2); r.setAttribute('y', h.y - hs / 2);
          r.setAttribute('width', hs); r.setAttribute('height', hs);
          r.setAttribute('class', 'resize-handle');
          r.setAttribute('stroke-width', 1.2 * invZ);
          r.dataset.handle = h.name;
          layer.appendChild(r);
        });
      }
    }

    // 3. 直接選取工具 (A)：顯示錨點、貝茲曲線控制桿 + 即時圓角小圓點
    if (activeTool === 'direct' && s.selectedIds.length > 0) {
      s.selectedIds.forEach(id => {
        const shape = s.shapes.find(item => item.id === id);
        if (!shape || shape.type !== 'path' || !shape.points) return;

        const outline = document.createElementNS('http://www.w3.org/2000/svg', 'path');
        outline.setAttribute('d', this.vs.buildPathD(shape.points, shape.closed));
        outline.setAttribute('fill', 'none');
        outline.setAttribute('stroke', '#2680eb');
        outline.setAttribute('stroke-width', 1 * invZ);
        outline.setAttribute('pointer-events', 'none');
        layer.appendChild(outline);

        shape.points.forEach((pt, idx) => {
          const isSelPt = s.selectedAnchor && s.selectedAnchor.shapeId === shape.id && s.selectedAnchor.pointIndex === idx;
          if (isSelPt || pt.inX !== undefined || pt.outX !== undefined) {
            this.drawBezierHandles(pt, invZ, shape.id, idx);
          }

          const cornerInfo = this.getCornerBisector(shape.points, idx, shape.closed);
          if (cornerInfo && cornerInfo.maxRadius > 3) {
            const offset = Math.min(16 * invZ, cornerInfo.maxRadius * 0.7);
            const cx = pt.x + cornerInfo.bx * offset;
            const cy = pt.y + cornerInfo.by * offset;

            const cRing = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
            cRing.setAttribute('cx', cx); cRing.setAttribute('cy', cy);
            cRing.setAttribute('r', 5 * invZ);
            cRing.setAttribute('class', 'corner-widget');
            cRing.setAttribute('stroke-width', 1.2 * invZ);
            cRing.dataset.cornerShape = shape.id;
            cRing.dataset.cornerIdx = idx;
            layer.appendChild(cRing);

            const cDot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
            cDot.setAttribute('cx', cx); cDot.setAttribute('cy', cy);
            cDot.setAttribute('r', 1.6 * invZ);
            cDot.setAttribute('class', 'corner-widget-dot');
            layer.appendChild(cDot);
          }

          const sz = 7 * invZ;
          const anchor = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
          anchor.setAttribute('x', pt.x - sz / 2); anchor.setAttribute('y', pt.y - sz / 2);
          anchor.setAttribute('width', sz); anchor.setAttribute('height', sz);
          anchor.setAttribute('class', 'anchor-point' + (isSelPt ? ' active-pt' : ''));
          anchor.setAttribute('stroke-width', 1.3 * invZ);
          anchor.dataset.anchorShape = shape.id;
          anchor.dataset.anchorIdx = idx;
          layer.appendChild(anchor);
        });
      });
    }

    // 4. 漸層工具 (G) 控制線
    if (activeTool === 'gradient' && this.vs.modules.gradient) {
      this.vs.modules.gradient.renderGradientOverlay(layer, invZ);
    }
  },

  drawBezierHandles(pt, invZ, shapeId = null, ptIdx = null) {
    const layer = this.vs.dom.overlayLayer;
    ['in', 'out'].forEach(dir => {
      const hx = dir === 'in' ? pt.inX : pt.outX;
      const hy = dir === 'in' ? pt.inY : pt.outY;
      if (hx === undefined || hy === undefined || Math.hypot(hx - pt.x, hy - pt.y) < 1) return;

      const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      line.setAttribute('x1', pt.x); line.setAttribute('y1', pt.y);
      line.setAttribute('x2', hx); line.setAttribute('y2', hy);
      line.setAttribute('class', 'bezier-handle-line');
      line.setAttribute('stroke-width', 1 * invZ);
      layer.appendChild(line);

      const knob = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      knob.setAttribute('cx', hx); knob.setAttribute('cy', hy);
      knob.setAttribute('r', 3.5 * invZ);
      knob.setAttribute('class', 'bezier-handle-knob');
      knob.setAttribute('stroke-width', 1 * invZ);
      if (shapeId !== null) {
        knob.dataset.knobShape = shapeId;
        knob.dataset.knobIdx = ptIdx;
        knob.dataset.knobDir = dir;
      }
      layer.appendChild(knob);
    });
  },

  // ===== 智慧參考線吸附 =====
  computeSmartGuides(movingBBox, excludeIds) {
    const layer = this.vs.dom.guidesLayer;
    layer.innerHTML = '';
    const s = this.vs.state;
    if (!s.smartGuides) return { dx: 0, dy: 0 };

    const thresh = 6 / s.zoom;
    const targetsX = [0, s.artboardW / 2, s.artboardW, ...s.userGuides.filter(g => g.axis === 'x').map(g => g.pos)];
    const targetsY = [0, s.artboardH / 2, s.artboardH, ...s.userGuides.filter(g => g.axis === 'y').map(g => g.pos)];

    s.shapes.forEach(item => {
      if (excludeIds.includes(item.id) || !item.visible) return;
      const b = this.vs.getShapeBBox(item);
      targetsX.push(b.x, b.x + b.width / 2, b.x + b.width);
      targetsY.push(b.y, b.y + b.height / 2, b.y + b.height);
    });

    const mPtsX = [movingBBox.x, movingBBox.x + movingBBox.width / 2, movingBBox.x + movingBBox.width];
    const mPtsY = [movingBBox.y, movingBBox.y + movingBBox.height / 2, movingBBox.y + movingBBox.height];

    let bestDx = 0, minX = thresh, guideX = null;
    targetsX.forEach(tx => mPtsX.forEach(mx => {
      if (Math.abs(tx - mx) < minX) { minX = Math.abs(tx - mx); bestDx = tx - mx; guideX = tx; }
    }));

    let bestDy = 0, minY = thresh, guideY = null;
    targetsY.forEach(ty => mPtsY.forEach(my => {
      if (Math.abs(ty - my) < minY) { minY = Math.abs(ty - my); bestDy = ty - my; guideY = ty; }
    }));

    const invZ = 1 / s.zoom;
    if (guideX !== null) {
      const l = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      l.setAttribute('x1', guideX); l.setAttribute('y1', -500);
      l.setAttribute('x2', guideX); l.setAttribute('y2', s.artboardH + 500);
      l.setAttribute('class', 'smart-guide'); l.setAttribute('stroke-width', 1 * invZ);
      layer.appendChild(l);
    }
    if (guideY !== null) {
      const l = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      l.setAttribute('x1', -500); l.setAttribute('y1', guideY);
      l.setAttribute('x2', s.artboardW + 500); l.setAttribute('y2', guideY);
      l.setAttribute('class', 'smart-guide'); l.setAttribute('stroke-width', 1 * invZ);
      layer.appendChild(l);
    }
    return { dx: bestDx, dy: bestDy };
  },

  // ===== Paper.js 路徑管理員 (聯集 / 減去上層 / 交集 / 差集) =====
  applyPathfinder(op) {
    const s = this.vs.state;
    if (s.selectedIds.length < 2) {
      alert('請先按住 Shift 選取至少兩個重疊的向量圖形！');
      return;
    }
    if (!window.paper) {
      alert('向量幾何引擎尚未載入完成，請確認網路連線後重試。');
      return;
    }
    const targets = s.shapes.filter(item => s.selectedIds.includes(item.id) && item.type !== 'image');
    if (targets.length < 2) return;

    const topStyle = targets[targets.length - 1];
    const paperItems = targets.map(t => {
      const pCopy = this.convertShapeToPath(JSON.parse(JSON.stringify(t)));
      const d = pCopy.rawD || this.vs.buildPathD(pCopy.points, true);
      return new paper.CompoundPath(d);
    });

    let result = paperItems[0];
    for (let i = 1; i < paperItems.length; i++) {
      if (op === 'unite') result = result.unite(paperItems[i]);
      else if (op === 'subtract') result = result.subtract(paperItems[i]);
      else if (op === 'intersect') result = result.intersect(paperItems[i]);
      else if (op === 'exclude') result = result.exclude(paperItems[i]);
    }

    const resD = result.pathData;
    const b = result.bounds;
    paperItems.forEach(pi => pi.remove());
    result.remove();

    if (!resD) return;
    const newPath = {
      id: this.vs.genId('path'),
      type: 'path',
      name: `路徑運算 (${op})`,
      rawD: resD,
      cachedBBox: { x: b.x, y: b.y, width: Math.max(1, b.width), height: Math.max(1, b.height) },
      closed: true,
      fill: topStyle.fill,
      stroke: topStyle.stroke,
      strokeWidth: topStyle.strokeWidth,
      fillRule: 'evenodd',
      opacity: 1, dashed: false, visible: true, locked: false
    };

    s.shapes = s.shapes.filter(item => !s.selectedIds.includes(item.id));
    s.shapes.push(newPath);
    s.selectedIds = [newPath.id];
    this.vs.pushHistory();
    this.vs.renderAll();
  },

  // 筆畫轉外框 (Outline Stroke)
  outlineStrokeSelected() {
    const s = this.vs.state;
    let changed = false;
    s.selectedIds.forEach(id => {
      const item = s.shapes.find(obj => obj.id === id);
      if (!item || !item.stroke || item.stroke === 'none') return;
      const w = item.strokeWidth || 2;
      if (item.type === 'line') {
        const dx = item.x2 - item.x1, dy = item.y2 - item.y1;
        const len = Math.hypot(dx, dy) || 1;
        const nx = (-dy / len) * (w / 2), ny = (dx / len) * (w / 2);
        item.type = 'path';
        item.points = [
          { x: item.x1 + nx, y: item.y1 + ny },
          { x: item.x2 + nx, y: item.y2 + ny },
          { x: item.x2 - nx, y: item.y2 - ny },
          { x: item.x1 - nx, y: item.y1 - ny }
        ];
        item.closed = true;
        item.fill = item.stroke;
        item.stroke = 'none';
        changed = true;
      }
    });
    if (changed) { this.vs.pushHistory(); this.vs.renderAll(); }
  },

  // 鏡射翻轉 (Flip Horizontal / Vertical)
  flipSelected(axis) {
    const bbox = this.vs.getSelectionBBox();
    if (!bbox) return;
    const cx = bbox.x + bbox.width / 2, cy = bbox.y + bbox.height / 2;
    this.vs.state.selectedIds.forEach(id => {
      const item = this.vs.state.shapes.find(obj => obj.id === id);
      if (!item) return;
      this.convertShapeToPath(item);
      if (item.points) {
        item.points.forEach(p => {
          if (axis === 'h') {
            p.x = cx - (p.x - cx);
            if (p.inX !== undefined) p.inX = cx - (p.inX - cx);
            if (p.outX !== undefined) p.outX = cx - (p.outX - cx);
          } else {
            p.y = cy - (p.y - cy);
            if (p.inY !== undefined) p.inY = cy - (p.inY - cy);
            if (p.outY !== undefined) p.outY = cy - (p.outY - cy);
          }
        });
      }
    });
    this.vs.pushHistory();
    this.vs.renderAll();
  },

  // Ctrl + D 再次變形/複製
  duplicateLastTransform() {
    const s = this.vs.state;
    if (!s.lastTransform || s.selectedIds.length === 0) return;
    const { dx, dy } = s.lastTransform;
    const clones = [];
    s.selectedIds.forEach(id => {
      const src = s.shapes.find(item => item.id === id);
      if (!src) return;
      const copy = JSON.parse(JSON.stringify(src));
      copy.id = this.vs.genId(copy.type);
      this.translateShape(copy, dx, dy);
      s.shapes.push(copy);
      clones.push(copy.id);
    });
    s.selectedIds = clones;
    this.vs.pushHistory();
    this.vs.renderAll();
  },

  translateShape(s, dx, dy) {
    if (s.type === 'line') {
      s.x1 += dx; s.y1 += dy; s.x2 += dx; s.y2 += dy;
    } else if (s.type === 'path' && s.points) {
      s.points.forEach(p => {
        p.x += dx; p.y += dy;
        if (p.inX !== undefined) { p.inX += dx; p.inY += dy; }
        if (p.outX !== undefined) { p.outX += dx; p.outY += dy; }
      });
    } else {
      s.x = (s.x || 0) + dx;
      s.y = (s.y || 0) + dy;
    }
  },

  // ===== 滑鼠與畫布事件綁定 =====
  bindCanvasEvents() {
    const svg = this.vs.dom.svg;
    const s = this.vs.state;

    // 雙擊群組/遮罩進入隔離編輯模式，雙擊空白處退出
    svg.addEventListener('dblclick', (e) => {
      const hitId = this.findTopShapeAt(e.target);
      if (hitId) {
        const shape = s.shapes.find(item => item.id === hitId);
        if (shape && (shape.groupId || shape.clipGroupId)) {
          this.vs.enterIsolation(shape.groupId || shape.clipGroupId);
        }
      } else if (s.isolatedGroupId) {
        this.vs.exitIsolation();
      }
    });

    svg.addEventListener('mousedown', (e) => {
      if (e.button !== 0 && e.button !== 1) return;
      const pt = this.vs.screenToCanvas(e.clientX, e.clientY);
      const activeTool = s.ctrlTempSelect ? 'select' : s.tool;

      // 中鍵 / 空白鍵 / 手形工具平移
      if (e.button === 1 || s.spacePanning || activeTool === 'hand') {
        this.dragSession = { mode: 'pan', sx: e.clientX, sy: e.clientY, px: s.panX, py: s.panY };
        this.vs.dom.viewport.style.cursor = 'grabbing';
        return;
      }

      if (activeTool === 'zoom') {
        this.zoomAt(e.clientX, e.clientY, e.altKey ? 0.8 : 1.25);
        return;
      }

      if (activeTool === 'gradient' && this.vs.modules.gradient) {
        this.vs.modules.gradient.onCanvasMouseDown(pt);
        return;
      }

      // 形狀建立程式工具 (Shift + M)
      if (activeTool === 'shapebuilder') {
        const hitId = this.findTopShapeAt(e.target);
        if (hitId && e.altKey) {
          s.shapes = s.shapes.filter(item => item.id !== hitId);
          s.selectedIds = s.selectedIds.filter(id => id !== hitId);
          this.vs.pushHistory();
          this.vs.renderAll();
        } else if (s.selectedIds.length >= 2) {
          this.applyPathfinder('unite');
        }
        return;
      }

      if (activeTool === 'eyedropper') {
        const hitId = this.findTopShapeAt(e.target);
        if (hitId) {
          const src = s.shapes.find(item => item.id === hitId);
          if (src) {
            s.currentFill = src.fill || 'none';
            s.currentStroke = src.stroke || 'none';
            s.selectedIds.forEach(id => {
              const t = s.shapes.find(item => item.id === id);
              if (t && t.type !== 'image') { t.fill = s.currentFill; t.stroke = s.currentStroke; }
            });
            this.vs.pushHistory();
            this.vs.renderAll();
          }
        }
        return;
      }

      // 直接選取工具 (A)
      if (activeTool === 'direct') {
        if (e.target.dataset.cornerShape) {
          this.dragSession = {
            mode: 'dragCorner',
            shapeId: e.target.dataset.cornerShape,
            ptIdx: parseInt(e.target.dataset.cornerIdx, 10),
            startPt: pt,
            origPoints: JSON.parse(JSON.stringify(s.shapes.find(item => item.id === e.target.dataset.cornerShape).points))
          };
          return;
        }
        if (e.target.dataset.knobShape) {
          this.dragSession = {
            mode: 'dragKnob',
            shapeId: e.target.dataset.knobShape,
            ptIdx: parseInt(e.target.dataset.knobIdx, 10),
            dir: e.target.dataset.knobDir
          };
          return;
        }
        if (e.target.dataset.anchorShape) {
          const shapeId = e.target.dataset.anchorShape;
          const ptIdx = parseInt(e.target.dataset.anchorIdx, 10);
          s.selectedAnchor = { shapeId, pointIndex: ptIdx };
          const shape = s.shapes.find(item => item.id === shapeId);
          this.dragSession = {
            mode: 'dragAnchor', shapeId, ptIdx, startPt: pt,
            origPt: JSON.parse(JSON.stringify(shape.points[ptIdx]))
          };
          this.renderOverlays();
          return;
        }
        const hitId = this.findTopShapeAt(e.target);
        if (hitId) {
          const shape = s.shapes.find(item => item.id === hitId);
          if (shape && !shape.locked && shape.type !== 'image') {
            this.convertShapeToPath(shape);
            s.selectedIds = [shape.id];
            s.selectedAnchor = null;
            this.vs.renderAll();
          }
        } else {
          s.selectedIds = [];
          s.selectedAnchor = null;
          this.vs.renderAll();
        }
        return;
      }

      // 選取工具 (V)
      if (activeTool === 'select') {
        if (e.target.dataset.handle) {
          this.dragSession = {
            mode: 'resize',
            handle: e.target.dataset.handle,
            origBBox: this.vs.getSelectionBBox(),
            origShapes: JSON.parse(JSON.stringify(s.shapes.filter(item => s.selectedIds.includes(item.id))))
          };
          return;
        }
        const hitId = this.findTopShapeAt(e.target);
        if (hitId) {
          const hitShape = s.shapes.find(item => item.id === hitId);
          if (!hitShape || hitShape.locked) return;

          let groupIds = [hitId];
          if (!s.isolatedGroupId) {
            if (hitShape.groupId) groupIds = s.shapes.filter(item => item.groupId === hitShape.groupId).map(item => item.id);
            else if (hitShape.clipGroupId) groupIds = s.shapes.filter(item => item.clipGroupId === hitShape.clipGroupId).map(item => item.id);
          }

          if (e.shiftKey) {
            if (s.selectedIds.includes(hitId)) s.selectedIds = s.selectedIds.filter(id => !groupIds.includes(id));
            else s.selectedIds = Array.from(new Set([...s.selectedIds, ...groupIds]));
          } else if (s.selectedIds.includes(hitId) && s.selectedIds.length > 1) {
            s.keyObjectId = hitId;
          } else {
            s.selectedIds = groupIds;
            s.keyObjectId = hitId;
          }

          if (e.altKey) {
            const clones = [];
            s.selectedIds.forEach(id => {
              const src = s.shapes.find(item => item.id === id);
              if (!src) return;
              const copy = JSON.parse(JSON.stringify(src));
              copy.id = this.vs.genId(copy.type);
              copy.name = `${copy.name} 拷貝`;
              s.shapes.push(copy);
              clones.push(copy.id);
            });
            s.selectedIds = clones;
          }

          this.dragSession = {
            mode: 'move',
            startPt: pt,
            origShapes: JSON.parse(JSON.stringify(s.shapes.filter(item => s.selectedIds.includes(item.id)))),
            origBBox: this.vs.getSelectionBBox(),
            moved: false,
            isAltCopy: e.altKey
          };
          this.vs.renderAll();
        } else {
          if (!e.shiftKey) { s.selectedIds = []; s.keyObjectId = null; }
          this.dragSession = { mode: 'marquee', startPt: pt };
          this.vs.renderAll();
        }
        return;
      }

      // 鋼筆工具 (P)
      if (activeTool === 'pen') {
        if (!s.penPath) {
          s.penPath = { points: [{ x: pt.x, y: pt.y }] };
        } else {
          const pts = s.penPath.points;
          const last = pts[pts.length - 1];
          const first = pts[0];
          if (e.altKey && Math.hypot(pt.x - last.x, pt.y - last.y) < 10 / s.zoom) {
            delete last.outX; delete last.outY;
            this.renderOverlays();
            return;
          }
          if (pts.length >= 2 && Math.hypot(pt.x - first.x, pt.y - first.y) < 10 / s.zoom) {
            this.finishPenPath(true);
            return;
          }
          pts.push({ x: pt.x, y: pt.y });
        }
        this.dragSession = { mode: 'penHandle', ptIdx: s.penPath.points.length - 1 };
        this.renderOverlays();
        return;
      }

      // 鉛筆工具 (N)
      if (activeTool === 'pencil') {
        const newPath = {
          id: this.vs.genId('path'), type: 'path', name: `手繪路徑 ${this.vs.idCounter}`,
          points: [{ x: pt.x, y: pt.y }], closed: false,
          fill: 'none', stroke: s.currentStroke === 'none' ? '#000000' : s.currentStroke,
          strokeWidth: s.currentStrokeWidth || 2, opacity: 1, dashed: false, visible: true, locked: false
        };
        s.shapes.push(newPath);
        s.selectedIds = [newPath.id];
        this.dragSession = { mode: 'pencilDraw', shapeId: newPath.id };
        this.vs.renderAll();
        return;
      }

      // 文字工具 (T)
      if (activeTool === 'text' && this.vs.modules.typography) {
        const hitId = this.findTopShapeAt(e.target);
        this.vs.modules.typography.createTextAt(pt, hitId);
        return;
      }

      // 幾何建立工具 (rect / ellipse / star / line)
      if (['rect', 'ellipse', 'star', 'line'].includes(activeTool)) {
        const shape = {
          id: this.vs.genId(activeTool), type: activeTool,
          name: `${activeTool} ${this.vs.idCounter}`,
          x: pt.x, y: pt.y, width: 1, height: 1, x1: pt.x, y1: pt.y, x2: pt.x, y2: pt.y,
          rx: 0, rotation: 0,
          fill: activeTool === 'line' ? 'none' : s.currentFill,
          stroke: s.currentStroke, strokeWidth: s.currentStrokeWidth,
          opacity: 1, dashed: false, visible: true, locked: false
        };
        s.shapes.push(shape);
        s.selectedIds = [shape.id];
        this.dragSession = { mode: 'createShape', shapeId: shape.id, startPt: pt };
        this.vs.renderAll();
      }
    });

    window.addEventListener('mousemove', (e) => {
      const pt = this.vs.screenToCanvas(e.clientX, e.clientY);
      this.hoverPt = pt;
      const unitFn = this.vs.modules.artboard ? (v) => this.vs.modules.artboard.pxToUnit(v) : Math.round;
      document.getElementById('statusCoords').textContent = `X: ${unitFn(pt.x)} ${s.unit}, Y: ${unitFn(pt.y)} ${s.unit}`;

      if (s.tool === 'pen' && s.penPath && !this.dragSession) {
        this.renderOverlays();
      }
      if (!this.dragSession) return;

      const ds = this.dragSession;
      if (ds.mode === 'pan') {
        s.panX = ds.px + (e.clientX - ds.sx);
        s.panY = ds.py + (e.clientY - ds.sy);
        this.vs.updateTransform();
        return;
      }

      if (ds.mode === 'move') {
        let dx = pt.x - ds.startPt.x, dy = pt.y - ds.startPt.y;
        if (e.shiftKey) {
          const angle = Math.atan2(dy, dx);
          const snapped = Math.round(angle / (Math.PI / 4)) * (Math.PI / 4);
          const dist = Math.hypot(dx, dy);
          dx = Math.cos(snapped) * dist;
          dy = Math.sin(snapped) * dist;
        }
        const snap = this.computeSmartGuides({
          x: ds.origBBox.x + dx, y: ds.origBBox.y + dy,
          width: ds.origBBox.width, height: ds.origBBox.height
        }, s.selectedIds);
        dx += snap.dx; dy += snap.dy;

        ds.origShapes.forEach(orig => {
          const obj = s.shapes.find(item => item.id === orig.id);
          if (!obj) return;
          if (obj.type === 'line') {
            obj.x1 = orig.x1 + dx; obj.y1 = orig.y1 + dy; obj.x2 = orig.x2 + dx; obj.y2 = orig.y2 + dy;
          } else if (obj.type === 'path' && orig.points) {
            obj.points = orig.points.map(p => ({
              x: p.x + dx, y: p.y + dy,
              inX: p.inX !== undefined ? p.inX + dx : undefined, inY: p.inY !== undefined ? p.inY + dy : undefined,
              outX: p.outX !== undefined ? p.outX + dx : undefined, outY: p.outY !== undefined ? p.outY + dy : undefined
            }));
          } else {
            obj.x = orig.x + dx; obj.y = orig.y + dy;
          }
        });
        ds.moved = true;
        ds.lastDx = dx; ds.lastDy = dy;
        this.vs.renderArtwork();
        this.renderOverlays();
        return;
      }

      if (ds.mode === 'resize') {
        const ob = ds.origBBox;
        let nx = ob.x, ny = ob.y, nw = ob.width, nh = ob.height;
        if (ds.handle.includes('e')) nw = Math.max(4, pt.x - ob.x);
        if (ds.handle.includes('s')) nh = Math.max(4, pt.y - ob.y);
        if (ds.handle.includes('w')) { const r = ob.x + ob.width; nx = Math.min(pt.x, r - 4); nw = r - nx; }
        if (ds.handle.includes('n')) { const b = ob.y + ob.height; ny = Math.min(pt.y, b - 4); nh = b - ny; }
        if (e.shiftKey && ob.width > 0 && ob.height > 0) {
          const ratio = ob.width / ob.height;
          if (nw / nh > ratio) nw = nh * ratio; else nh = nw / ratio;
        }
        const sx = ob.width ? nw / ob.width : 1, sy = ob.height ? nh / ob.height : 1;
        ds.origShapes.forEach(orig => {
          const obj = s.shapes.find(item => item.id === orig.id);
          if (!obj) return;
          if (obj.type === 'line') {
            obj.x1 = nx + (orig.x1 - ob.x) * sx; obj.y1 = ny + (orig.y1 - ob.y) * sy;
            obj.x2 = nx + (orig.x2 - ob.x) * sx; obj.y2 = ny + (orig.y2 - ob.y) * sy;
          } else if (obj.type === 'path' && orig.points) {
            obj.points = orig.points.map(p => ({
              x: nx + (p.x - ob.x) * sx, y: ny + (p.y - ob.y) * sy,
              inX: p.inX !== undefined ? nx + (p.inX - ob.x) * sx : undefined, inY: p.inY !== undefined ? ny + (p.inY - ob.y) * sy : undefined,
              outX: p.outX !== undefined ? nx + (p.outX - ob.x) * sx : undefined, outY: p.outY !== undefined ? ny + (p.outY - ob.y) * sy : undefined
            }));
          } else if (obj.type === 'text') {
            obj.x = nx + (orig.x - ob.x) * sx; obj.y = ny + (orig.y - ob.y) * sy;
            obj.fontSize = Math.max(8, Math.round((orig.fontSize || 32) * sy));
          } else {
            obj.x = nx + (orig.x - ob.x) * sx; obj.y = ny + (orig.y - ob.y) * sy;
            obj.width = Math.max(2, orig.width * sx); obj.height = Math.max(2, orig.height * sy);
          }
        });
        this.vs.renderArtwork();
        this.renderOverlays();
        return;
      }

      if (ds.mode === 'createShape') {
        const obj = s.shapes.find(item => item.id === ds.shapeId);
        if (!obj) return;
        const sx = ds.startPt.x, sy = ds.startPt.y;
        if (obj.type === 'line') {
          obj.x2 = pt.x; obj.y2 = pt.y;
        } else {
          let w = Math.abs(pt.x - sx), h = Math.abs(pt.y - sy);
          if (e.shiftKey) { const side = Math.max(w, h); w = side; h = side; }
          obj.x = pt.x < sx ? sx - w : sx;
          obj.y = pt.y < sy ? sy - h : sy;
          obj.width = Math.max(2, w); obj.height = Math.max(2, h);
        }
        this.vs.renderArtwork();
        this.renderOverlays();
        return;
      }

      if (ds.mode === 'penHandle') {
        const p = s.penPath.points[ds.ptIdx];
        const dx = pt.x - p.x, dy = pt.y - p.y;
        p.outX = p.x + dx; p.outY = p.y + dy;
        p.inX = p.x - dx; p.inY = p.y - dy;
        this.renderOverlays();
        return;
      }

      if (ds.mode === 'pencilDraw') {
        const obj = s.shapes.find(item => item.id === ds.shapeId);
        if (obj) {
          const last = obj.points[obj.points.length - 1];
          if (Math.hypot(pt.x - last.x, pt.y - last.y) > 4 / s.zoom) {
            obj.points.push({ x: pt.x, y: pt.y });
            this.vs.renderArtwork();
          }
        }
        return;
      }

      if (ds.mode === 'dragAnchor') {
        const obj = s.shapes.find(item => item.id === ds.shapeId);
        if (!obj) return;
        const dx = pt.x - ds.startPt.x, dy = pt.y - ds.startPt.y;
        const p = obj.points[ds.ptIdx], orig = ds.origPt;
        p.x = orig.x + dx; p.y = orig.y + dy;
        if (orig.inX !== undefined) { p.inX = orig.inX + dx; p.inY = orig.inY + dy; }
        if (orig.outX !== undefined) { p.outX = orig.outX + dx; p.outY = orig.outY + dy; }
        this.vs.renderArtwork();
        this.renderOverlays();
        return;
      }

      if (ds.mode === 'dragKnob') {
        const obj = s.shapes.find(item => item.id === ds.shapeId);
        if (!obj) return;
        const p = obj.points[ds.ptIdx];
        if (ds.dir === 'in') {
          p.inX = pt.x; p.inY = pt.y;
          if (!e.altKey) { p.outX = p.x - (pt.x - p.x); p.outY = p.y - (pt.y - p.y); }
        } else {
          p.outX = pt.x; p.outY = pt.y;
          if (!e.altKey) { p.inX = p.x - (pt.x - p.x); p.inY = p.y - (pt.y - p.y); }
        }
        this.vs.renderArtwork();
        this.renderOverlays();
        return;
      }

      if (ds.mode === 'dragCorner') {
        const obj = s.shapes.find(item => item.id === ds.shapeId);
        if (!obj) return;
        obj.points = JSON.parse(JSON.stringify(ds.origPoints));
        const radius = Math.hypot(pt.x - ds.startPt.x, pt.y - ds.startPt.y);
        if (e.shiftKey) {
          for (let i = obj.points.length - 1; i >= 0; i--) {
            this.applyCornerRadiusToPoint(obj, i, radius);
          }
        } else {
          this.applyCornerRadiusToPoint(obj, ds.ptIdx, radius);
        }
        this.vs.renderArtwork();
        this.renderOverlays();
        return;
      }

      if (ds.mode === 'marquee') {
        this.renderOverlays();
        const x = Math.min(ds.startPt.x, pt.x), y = Math.min(ds.startPt.y, pt.y);
        const w = Math.abs(pt.x - ds.startPt.x), h = Math.abs(pt.y - ds.startPt.y);
        const mRect = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        mRect.setAttribute('x', x); mRect.setAttribute('y', y);
        mRect.setAttribute('width', w); mRect.setAttribute('height', h);
        mRect.setAttribute('fill', 'rgba(38,128,235,0.12)');
        mRect.setAttribute('stroke', '#2680eb');
        mRect.setAttribute('stroke-width', 1 / s.zoom);
        this.vs.dom.overlayLayer.appendChild(mRect);
        ds.rect = { x, y, width: w, height: h };
      }
    });

    window.addEventListener('mouseup', () => {
      if (!this.dragSession) return;
      const ds = this.dragSession;
      this.vs.dom.guidesLayer.innerHTML = '';

      if (ds.mode === 'move' && ds.moved) {
        this.vs.state.lastTransform = { dx: ds.lastDx || 0, dy: ds.lastDy || 0 };
        this.vs.pushHistory();
      } else if (ds.mode === 'marquee' && ds.rect) {
        const r = ds.rect;
        const hits = this.vs.state.shapes.filter(item => {
          if (!item.visible || item.locked) return false;
          const b = this.vs.getShapeBBox(item);
          return !(b.x + b.width < r.x || b.x > r.x + r.width || b.y + b.height < r.y || b.y > r.y + r.height);
        }).map(item => item.id);
        this.vs.state.selectedIds = Array.from(new Set([...this.vs.state.selectedIds, ...hits]));
      } else if (ds.mode === 'createShape') {
        const obj = this.vs.state.shapes.find(item => item.id === ds.shapeId);
        // 過濾誤點擊產生的極小形狀（寬高皆小於 3px 或線段長度小於 3px）
        const isTooSmall = obj && (
          obj.type === 'line'
            ? Math.hypot(obj.x2 - obj.x1, obj.y2 - obj.y1) < 3
            : (obj.width < 3 && obj.height < 3)
        );
        if (isTooSmall) {
          this.vs.state.shapes = this.vs.state.shapes.filter(item => item.id !== ds.shapeId);
          this.vs.state.selectedIds = [];
        } else {
          this.vs.pushHistory();
        }
      } else if (ds.mode === 'pencilDraw') {
        const obj = this.vs.state.shapes.find(item => item.id === ds.shapeId);
        // 過濾鉛筆工具單純點擊產生的單點黑點
        if (obj && (!obj.points || obj.points.length < 2)) {
          this.vs.state.shapes = this.vs.state.shapes.filter(item => item.id !== ds.shapeId);
          this.vs.state.selectedIds = [];
        } else {
          this.vs.pushHistory();
        }
      } else if (['resize', 'dragAnchor', 'dragKnob', 'dragCorner'].includes(ds.mode)) {
        this.vs.pushHistory();
      }
      this.dragSession = null;
      this.vs.renderAll();
    });

    // 綁定在整個畫布容器（含尺標與視口），防止游標偏離導致瀏覽器搶走 Ctrl+滾輪縮放
    const wheelTarget = document.getElementById('canvasContainer') || this.vs.dom.viewport;
    wheelTarget.addEventListener('wheel', (e) => {
      if (e.ctrlKey || e.metaKey || e.altKey) {
        e.preventDefault();
        e.stopPropagation();
        this.zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.12 : 0.89);
      } else {
        e.preventDefault();
        s.panX -= e.deltaX;
        s.panY -= e.deltaY;
        this.vs.updateTransform();
      }
    }, { passive: false });
  },

  zoomAt(clientX, clientY, factor) {
    const rect = this.vs.dom.svg.getBoundingClientRect();
    const mx = clientX - rect.left, my = clientY - rect.top;
    const s = this.vs.state;
    const newZoom = Math.min(8, Math.max(0.1, s.zoom * factor));
    s.panX = mx - ((mx - s.panX) / s.zoom) * newZoom;
    s.panY = my - ((my - s.panY) / s.zoom) * newZoom;
    s.zoom = newZoom;
    this.vs.updateTransform();
    this.renderOverlays();
  },

  findTopShapeAt(targetEl) {
    let el = targetEl;
    while (el && el !== this.vs.dom.svg) {
      if (el.dataset && el.dataset.id) return el.dataset.id;
      el = el.parentNode;
    }
    return null;
  },

  finishPenPath(closed = false) {
    const s = this.vs.state;
    if (!s.penPath || s.penPath.points.length < 2) {
      s.penPath = null; this.renderOverlays(); return;
    }
    const newPath = {
      id: this.vs.genId('path'), type: 'path', name: `鋼筆路徑 ${this.vs.idCounter}`,
      points: s.penPath.points, closed,
      fill: closed ? s.currentFill : 'none',
      stroke: s.currentStroke, strokeWidth: s.currentStrokeWidth,
      opacity: 1, dashed: false, visible: true, locked: false
    };
    s.penPath = null;
    s.shapes.push(newPath);
    s.selectedIds = [newPath.id];
    this.vs.pushHistory();
    this.vs.renderAll();
  },

  bindPanelEvents() {
    document.querySelectorAll('.tool-btn').forEach(btn => {
      btn.addEventListener('click', () => this.setTool(btn.dataset.tool));
    });
    document.querySelectorAll('[data-pf]').forEach(btn => {
      btn.addEventListener('click', () => this.applyPathfinder(btn.dataset.pf));
    });
    document.getElementById('btnFlipH').addEventListener('click', () => this.flipSelected('h'));
    document.getElementById('btnFlipV').addEventListener('click', () => this.flipSelected('v'));
    document.getElementById('btnOutlineStroke').addEventListener('click', () => this.outlineStrokeSelected());
    document.getElementById('btnDupRepeat').addEventListener('click', () => this.duplicateLastTransform());

    // 數值輸入變形
    ['inpX', 'inpY', 'inpW', 'inpH', 'inpRot', 'inpRx'].forEach(id => {
      document.getElementById(id).addEventListener('change', (e) => {
        const s = this.vs.state;
        if (s.selectedIds.length === 0) return;
        const val = parseFloat(e.target.value) || 0;
        const bbox = this.vs.getSelectionBBox();
        s.selectedIds.forEach(sid => {
          const obj = s.shapes.find(item => item.id === sid);
          if (!obj) return;
          if (id === 'inpX') this.translateShape(obj, val - bbox.x, 0);
          if (id === 'inpY') this.translateShape(obj, 0, val - bbox.y);
          if (id === 'inpW' && obj.width !== undefined) obj.width = Math.max(1, val);
          if (id === 'inpH' && obj.height !== undefined) obj.height = Math.max(1, val);
          if (id === 'inpRot') obj.rotation = val;
          if (id === 'inpRx' && obj.type === 'rect') obj.rx = Math.max(0, val);
        });
        this.vs.pushHistory();
        this.vs.renderAll();
      });
    });
  }
};
