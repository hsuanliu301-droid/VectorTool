// ===== 繪圖工具、鋼筆增減與轉換錨點、工作區域編輯、即時圓角小圓點與形狀建立程式 (tools.js) =====
window.VS.modules.tools = {
  dragSession: null,
  hoverPt: null,
  nearestAddHit: null,
  lastTextClickInfo: { id: null, time: 0 },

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
    this.nearestAddHit = null;

    if (['direct', 'pen-add', 'pen-del', 'anchor-convert'].includes(toolName) && s.selectedIds.length > 0) {
      s.selectedIds.forEach(id => {
        const shape = s.shapes.find(item => item.id === id);
        if (shape && !shape.locked && ['rect', 'ellipse', 'star', 'line'].includes(shape.type)) {
          this.convertShapeToPath(shape);
        }
      });
    }

    document.querySelectorAll('.tool-btn').forEach(btn => {
      btn.classList.toggle('active', btn.dataset.tool === toolName);
    });
    const cursorMap = {
      hand: 'grab',
      zoom: 'zoom-in',
      'pen-add': 'copy',
      'pen-del': 'not-allowed',
      'anchor-convert': 'crosshair'
    };
    this.vs.dom.viewport.style.cursor = cursorMap[toolName] || 'default';
    const names = {
      select: '選取工具 (V)',
      direct: '直接選取工具 (A) — 編輯錨點、貝茲桿與即時圓角小圓點',
      pen: '鋼筆工具 (P) — 點擊加點、拖曳拉弧、Alt點擊收起手柄',
      'pen-add': '增加錨點工具 (+) — 移到路徑線段上點擊即可無損插入新錨點',
      'pen-del': '刪除錨點工具 (-) — 點擊路徑上的既有錨點將其移除',
      'anchor-convert': '錨點轉換工具 (Shift+C) — 點擊轉尖角 / 拖曳拉出平滑弧線 / 拖曳單側把手',
      pencil: '鉛筆工具 (N) — 自由手繪平滑路徑',
      shapebuilder: '形狀建立程式 (Shift+M)',
      line: '線段工具 (\\)',
      rect: '矩形工具 (M)',
      ellipse: '橢圓工具 (L)',
      star: '星形工具',
      text: '文字工具 (T)',
      gradient: '漸層工具 (G)',
      eyedropper: '滴管工具 (I)',
      artboard: '工作區域工具 (Shift+O) — 拖曳縮放或 Alt+拖曳複製畫板',
      hand: '手形工具 (H)',
      zoom: '縮放工具 (Z)'
    };
    document.getElementById('statusTool').textContent = `工具: ${names[toolName] || toolName}`;
    this.vs.renderAll();
  },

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
    s.subPaths = [pts];
    delete s.rawD;
    return s;
  },

  getShapePointLists(shape) {
    if (shape.subPaths && shape.subPaths.length > 0) return shape.subPaths;
    if (shape.points && shape.points.length > 0) return [shape.points];
    return [];
  },

  findNearestAnchorAt(pt) {
    const s = this.vs.state;
    const maxDist = 11 / s.zoom;
    let best = null;
    let bestDist = maxDist;

    const candidateShapes = s.selectedIds.length > 0
      ? s.shapes.filter(item => s.selectedIds.includes(item.id) && item.type === 'path' && !item.locked && item.visible)
      : s.shapes.filter(item => item.type === 'path' && !item.locked && item.visible);

    candidateShapes.forEach(shape => {
      const lists = this.getShapePointLists(shape);
      lists.forEach((pts, subIdx) => {
        pts.forEach((p, ptIdx) => {
          const d = Math.hypot(pt.x - p.x, pt.y - p.y);
          if (d < bestDist) {
            bestDist = d;
            best = { shapeId: shape.id, subIdx, ptIdx };
          }
        });
      });
    });

    return best;
  },

  evalCubicBezier(p0, p1, p2, p3, t) {
    const mt = 1 - t;
    return {
      x: mt * mt * mt * p0.x + 3 * mt * mt * t * p1.x + 3 * mt * t * t * p2.x + t * t * t * p3.x,
      y: mt * mt * mt * p0.y + 3 * mt * mt * t * p1.y + 3 * mt * t * t * p2.y + t * t * t * p3.y
    };
  },

  findNearestPointOnEditablePaths(pt) {
    const s = this.vs.state;
    const maxDist = 10 / s.zoom;
    let best = null;
    let bestDist = maxDist;

    const candidateShapes = s.selectedIds.length > 0
      ? s.shapes.filter(item => s.selectedIds.includes(item.id) && item.type === 'path' && !item.locked && item.visible)
      : s.shapes.filter(item => item.type === 'path' && !item.locked && item.visible);

    candidateShapes.forEach(shape => {
      const lists = this.getShapePointLists(shape);
      lists.forEach((pts, subIdx) => {
        const n = pts.length;
        if (n < 2) return;
        const segCount = shape.closed ? n : n - 1;
        for (let i = 0; i < segCount; i++) {
          const a = pts[i];
          const b = pts[(i + 1) % n];
          const p0 = { x: a.x, y: a.y };
          const p1 = { x: a.outX !== undefined ? a.outX : a.x, y: a.outY !== undefined ? a.outY : a.y };
          const p2 = { x: b.inX !== undefined ? b.inX : b.x, y: b.inY !== undefined ? b.inY : b.y };
          const p3 = { x: b.x, y: b.y };

          for (let step = 1; step < 24; step++) {
            const t = step / 24;
            const q = this.evalCubicBezier(p0, p1, p2, p3, t);
            const d = Math.hypot(pt.x - q.x, pt.y - q.y);
            if (d < bestDist) {
              bestDist = d;
              best = { shapeId: shape.id, subIdx, segIdx: i, t, x: q.x, y: q.y };
            }
          }
        }
      });
    });

    return best;
  },

  insertAnchorAtHit(hit) {
    if (!hit) return false;
    const s = this.vs.state;
    const shape = s.shapes.find(item => item.id === hit.shapeId);
    if (!shape || shape.type !== 'path') return false;

    const lists = this.getShapePointLists(shape);
    const pts = lists[hit.subIdx];
    if (!pts || pts.length < 2) return false;

    const n = pts.length;
    const i = hit.segIdx;
    const nextIdx = (i + 1) % n;
    const a = pts[i];
    const b = pts[nextIdx];
    const t = hit.t;

    const p0 = { x: a.x, y: a.y };
    const p1 = { x: a.outX !== undefined ? a.outX : a.x, y: a.outY !== undefined ? a.outY : a.y };
    const p2 = { x: b.inX !== undefined ? b.inX : b.x, y: b.inY !== undefined ? b.inY : b.y };
    const p3 = { x: b.x, y: b.y };

    const lerp = (u, v) => ({ x: u.x + (v.x - u.x) * t, y: u.y + (v.y - u.y) * t });
    const q0 = lerp(p0, p1);
    const q1 = lerp(p1, p2);
    const q2 = lerp(p2, p3);
    const r0 = lerp(q0, q1);
    const r1 = lerp(q1, q2);
    const mid = lerp(r0, r1);

    a.outX = q0.x;
    a.outY = q0.y;
    b.inX = q2.x;
    b.inY = q2.y;

    const newPt = {
      x: mid.x,
      y: mid.y,
      inX: r0.x,
      inY: r0.y,
      outX: r1.x,
      outY: r1.y
    };

    const insertPos = i + 1;
    pts.splice(insertPos, 0, newPt);
    if (hit.subIdx === 0) shape.points = pts;
    s.selectedIds = [shape.id];
    s.selectedAnchor = { shapeId: shape.id, subIdx: hit.subIdx, pointIndex: insertPos };
    return true;
  },

  deleteAnchorAt(shapeId, subIdx, ptIdx) {
    const s = this.vs.state;
    const shape = s.shapes.find(item => item.id === shapeId);
    if (!shape || shape.type !== 'path') return false;
    const lists = this.getShapePointLists(shape);
    const pts = lists[subIdx];
    if (!pts) return false;

    if (pts.length <= 2) {
      alert('路徑至少需保留 2 個錨點（若要刪除整個物件請使用選取工具 V 按 Delete）。');
      return false;
    }
    pts.splice(ptIdx, 1);
    if (subIdx === 0) shape.points = pts;
    s.selectedAnchor = null;
    return true;
  },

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

  applyCornerRadiusToPoint(points, idx, closed, radius) {
    const info = this.getCornerBisector(points, idx, closed);
    if (!info || radius < 1) return;
    const r = Math.min(radius, info.maxRadius);
    const distAlongEdge = r / Math.tan(info.halfAngle);
    const curr = points[idx];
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
    points.splice(idx, 1, pStart, pEnd);
  },

  renderOverlays() {
    const layer = this.vs.dom.overlayLayer;
    layer.innerHTML = '';
    const s = this.vs.state;
    const invZ = 1 / s.zoom;
    const activeTool = s.ctrlTempSelect ? 'select' : s.tool;

    if (activeTool === 'artboard') {
      const ab = this.vs.getActiveArtboard();
      const box = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
      box.setAttribute('x', ab.x); box.setAttribute('y', ab.y);
      box.setAttribute('width', ab.width); box.setAttribute('height', ab.height);
      box.setAttribute('fill', 'rgba(38, 128, 235, 0.04)');
      box.setAttribute('stroke', '#2680eb');
      box.setAttribute('stroke-width', 2 * invZ);
      box.setAttribute('stroke-dasharray', `${6 * invZ} ${4 * invZ}`);
      box.setAttribute('pointer-events', 'none');
      layer.appendChild(box);

      const handles = [
        { name: 'nw', x: ab.x, y: ab.y }, { name: 'n', x: ab.x + ab.width / 2, y: ab.y },
        { name: 'ne', x: ab.x + ab.width, y: ab.y }, { name: 'e', x: ab.x + ab.width, y: ab.y + ab.height / 2 },
        { name: 'se', x: ab.x + ab.width, y: ab.y + ab.height }, { name: 's', x: ab.x + ab.width / 2, y: ab.y + ab.height },
        { name: 'sw', x: ab.x, y: ab.y + ab.height }, { name: 'w', x: ab.x, y: ab.y + ab.height / 2 }
      ];
      const hs = 9 * invZ;
      handles.forEach(h => {
        const r = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        r.setAttribute('x', h.x - hs / 2); r.setAttribute('y', h.y - hs / 2);
        r.setAttribute('width', hs); r.setAttribute('height', hs);
        r.setAttribute('fill', '#ffffff');
        r.setAttribute('stroke', '#2680eb');
        r.setAttribute('stroke-width', 1.6 * invZ);
        r.style.cursor = `${h.name}-resize`;
        r.dataset.abHandle = h.name;
        layer.appendChild(r);
      });
      return;
    }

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

    if (activeTool === 'select' && s.selectedIds.length > 0) {
      const bbox = this.vs.getSelectionBBox();
      if (bbox) {
        const box = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
        box.setAttribute('x', bbox.x); box.setAttribute('y', bbox.y);
        box.setAttribute('width', bbox.width); box.setAttribute('height', bbox.height);
        box.setAttribute('class', 'bbox-rect');
        box.setAttribute('stroke-width', 1.2 * invZ);
        box.setAttribute('pointer-events', 'none');
        layer.appendChild(box);

        // 關鍵物件 (Key Object) 醒目橘色外框標示
        if (s.keyObjectId && s.selectedIds.includes(s.keyObjectId) && s.selectedIds.length > 1) {
          const kObj = s.shapes.find(item => item.id === s.keyObjectId);
          if (kObj) {
            const kb = this.vs.getShapeBBox(kObj);
            const kBox = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
            kBox.setAttribute('x', kb.x - 1.5 * invZ);
            kBox.setAttribute('y', kb.y - 1.5 * invZ);
            kBox.setAttribute('width', kb.width + 3 * invZ);
            kBox.setAttribute('height', kb.height + 3 * invZ);
            kBox.setAttribute('fill', 'rgba(255, 122, 0, 0.06)');
            kBox.setAttribute('stroke', '#ff7a00');
            kBox.setAttribute('stroke-width', 2.8 * invZ);
            kBox.setAttribute('pointer-events', 'none');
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

    const isNodeEditingTool = ['direct', 'pen-add', 'pen-del', 'anchor-convert'].includes(activeTool);
    if (isNodeEditingTool && s.selectedIds.length > 0) {
      s.selectedIds.forEach(id => {
        const shape = s.shapes.find(item => item.id === id);
        if (!shape || shape.type !== 'path') return;
        const pointLists = this.getShapePointLists(shape);
        if (pointLists.length === 0) return;

        pointLists.forEach((pts, subIdx) => {
          const outline = document.createElementNS('http://www.w3.org/2000/svg', 'path');
          outline.setAttribute('d', this.vs.buildPathD(pts, shape.closed));
          outline.setAttribute('fill', 'none');
          outline.setAttribute('stroke', '#2680eb');
          outline.setAttribute('stroke-width', 1.1 * invZ);
          outline.setAttribute('pointer-events', 'none');
          layer.appendChild(outline);

          pts.forEach((pt, idx) => {
            const isSelPt = s.selectedAnchor &&
              s.selectedAnchor.shapeId === shape.id &&
              (s.selectedAnchor.subIdx ?? 0) === subIdx &&
              s.selectedAnchor.pointIndex === idx;

            if (isSelPt || pt.inX !== undefined || pt.outX !== undefined) {
              this.drawBezierHandles(pt, invZ, shape.id, subIdx, idx);
            }

            if (activeTool === 'direct') {
              const cornerInfo = this.getCornerBisector(pts, idx, shape.closed);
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
                cRing.dataset.cornerSub = subIdx;
                cRing.dataset.cornerIdx = idx;
                layer.appendChild(cRing);

                const cDot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
                cDot.setAttribute('cx', cx); cDot.setAttribute('cy', cy);
                cDot.setAttribute('r', 1.6 * invZ);
                cDot.setAttribute('class', 'corner-widget-dot');
                layer.appendChild(cDot);
              }
            }

            const sz = (activeTool === 'pen-del' ? 9 : 7) * invZ;
            const anchor = document.createElementNS('http://www.w3.org/2000/svg', 'rect');
            anchor.setAttribute('x', pt.x - sz / 2); anchor.setAttribute('y', pt.y - sz / 2);
            anchor.setAttribute('width', sz); anchor.setAttribute('height', sz);
            anchor.setAttribute('class', 'anchor-point' + (isSelPt ? ' active-pt' : ''));
            if (activeTool === 'pen-del') anchor.style.stroke = '#ff3b30';
            if (activeTool === 'anchor-convert') anchor.style.stroke = '#ff9a00';
            anchor.setAttribute('stroke-width', 1.4 * invZ);
            anchor.dataset.anchorShape = shape.id;
            anchor.dataset.anchorSub = subIdx;
            anchor.dataset.anchorIdx = idx;
            layer.appendChild(anchor);
          });
        });
      });
    }

    if (activeTool === 'pen-add' && this.nearestAddHit) {
      const h = this.nearestAddHit;
      const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      dot.setAttribute('cx', h.x); dot.setAttribute('cy', h.y);
      dot.setAttribute('r', 5 * invZ);
      dot.setAttribute('fill', '#34c759');
      dot.setAttribute('stroke', '#ffffff');
      dot.setAttribute('stroke-width', 1.5 * invZ);
      dot.setAttribute('pointer-events', 'none');
      layer.appendChild(dot);
    }

    if (activeTool === 'gradient' && this.vs.modules.gradient) {
      this.vs.modules.gradient.renderGradientOverlay(layer, invZ);
    }
  },

  drawBezierHandles(pt, invZ, shapeId = null, subIdx = 0, ptIdx = null) {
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
        knob.dataset.knobSub = subIdx;
        knob.dataset.knobIdx = ptIdx;
        knob.dataset.knobDir = dir;
      }
      layer.appendChild(knob);
    });
  },

  computeSmartGuides(movingBBox, excludeIds) {
    const layer = this.vs.dom.guidesLayer;
    layer.innerHTML = '';
    const s = this.vs.state;
    if (!s.smartGuides) return { dx: 0, dy: 0 };

    const thresh = 6 / s.zoom;
    const targetsX = [...s.userGuides.filter(g => g.axis === 'x').map(g => g.pos)];
    const targetsY = [...s.userGuides.filter(g => g.axis === 'y').map(g => g.pos)];

    (s.artboards || []).forEach(ab => {
      targetsX.push(ab.x, ab.x + ab.width / 2, ab.x + ab.width);
      targetsY.push(ab.y, ab.y + ab.height / 2, ab.y + ab.height);
    });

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
      l.setAttribute('x1', guideX); l.setAttribute('y1', -2000);
      l.setAttribute('x2', guideX); l.setAttribute('y2', 4000);
      l.setAttribute('class', 'smart-guide'); l.setAttribute('stroke-width', 1 * invZ);
      layer.appendChild(l);
    }
    if (guideY !== null) {
      const l = document.createElementNS('http://www.w3.org/2000/svg', 'line');
      l.setAttribute('x1', -2000); l.setAttribute('y1', guideY);
      l.setAttribute('x2', 4000); l.setAttribute('y2', guideY);
      l.setAttribute('class', 'smart-guide'); l.setAttribute('stroke-width', 1 * invZ);
      layer.appendChild(l);
    }
    return { dx: bestDx, dy: bestDy };
  },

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
      const d = this.vs.buildShapeFullPathD(pCopy);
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
        item.subPaths = [item.points];
        item.closed = true;
        item.fill = item.stroke;
        item.stroke = 'none';
        changed = true;
      }
    });
    if (changed) { this.vs.pushHistory(); this.vs.renderAll(); }
  },

  flipSelected(axis) {
    const bbox = this.vs.getSelectionBBox();
    if (!bbox) return;
    const cx = bbox.x + bbox.width / 2, cy = bbox.y + bbox.height / 2;
    this.vs.state.selectedIds.forEach(id => {
      const item = this.vs.state.shapes.find(obj => obj.id === id);
      if (!item) return;
      this.convertShapeToPath(item);
      this.getShapePointLists(item).forEach(pts => {
        pts.forEach(p => {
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
      });
    });
    this.vs.pushHistory();
    this.vs.renderAll();
  },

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
    } else if (s.type === 'path') {
      this.getShapePointLists(s).forEach(pts => {
        pts.forEach(p => {
          p.x += dx; p.y += dy;
          if (p.inX !== undefined) { p.inX += dx; p.inY += dy; }
          if (p.outX !== undefined) { p.outX += dx; p.outY += dy; }
        });
      });
    } else {
      s.x = (s.x || 0) + dx;
      s.y = (s.y || 0) + dy;
    }
  },

  findTextShapeAt(targetEl, pt) {
    const s = this.vs.state;
    const hitId = this.findTopShapeAt(targetEl);
    if (hitId) {
      const obj = s.shapes.find(item => item.id === hitId);
      if (obj && obj.type === 'text' && !obj.locked) return obj;
    }
    return [...s.shapes].reverse().find(item => {
      if (item.type !== 'text' || !item.visible || item.locked) return false;
      const b = this.vs.getShapeBBox(item);
      return pt.x >= b.x - 8 && pt.x <= b.x + b.width + 8 && pt.y >= b.y - 8 && pt.y <= b.y + b.height + 8;
    }) || null;
  },

  bindCanvasEvents() {
    const svg = this.vs.dom.svg;
    const s = this.vs.state;

    window.addEventListener('dblclick', (e) => {
      if (!svg || !svg.contains(e.target)) return;
      const pt = this.vs.screenToCanvas(e.clientX, e.clientY);
      const textObj = this.findTextShapeAt(e.target, pt);
      if (textObj && ((!textObj.groupId && !textObj.clipGroupId) || s.isolatedGroupId)) {
        e.preventDefault();
        e.stopPropagation();
        this.dragSession = null;
        this.lastTextClickInfo = { id: null, time: 0 };
        if (this.vs.modules.typography) {
          this.vs.modules.typography.startInlineTextEdit(textObj);
        }
        return;
      }

      const hitId = this.findTopShapeAt(e.target);
      if (hitId) {
        const shape = s.shapes.find(item => item.id === hitId);
        if (shape && (shape.groupId || shape.clipGroupId) && !s.isolatedGroupId) {
          this.vs.enterIsolation(shape.groupId || shape.clipGroupId);
        }
      } else if (s.isolatedGroupId) {
        this.vs.exitIsolation();
      }
    }, true);

    svg.addEventListener('mousedown', (e) => {
      if (e.button !== 0 && e.button !== 1) return;
      const pt = this.vs.screenToCanvas(e.clientX, e.clientY);
      const activeTool = s.ctrlTempSelect ? 'select' : s.tool;

      if (e.button === 1 || s.spacePanning || activeTool === 'hand') {
        this.dragSession = { mode: 'pan', sx: e.clientX, sy: e.clientY, px: s.panX, py: s.panY };
        this.vs.dom.viewport.style.cursor = 'grabbing';
        return;
      }

      if (activeTool === 'zoom') {
        this.zoomAt(e.clientX, e.clientY, e.altKey ? 0.8 : 1.25);
        return;
      }

      if (activeTool === 'pen-add') {
        const hit = this.nearestAddHit || this.findNearestPointOnEditablePaths(pt);
        if (hit && this.insertAnchorAtHit(hit)) {
          this.nearestAddHit = null;
          this.vs.pushHistory();
          this.vs.renderAll();
          return;
        }
        const hitId = this.findTopShapeAt(e.target);
        if (hitId) {
          const shape = s.shapes.find(item => item.id === hitId);
          if (shape && !shape.locked && shape.type !== 'image' && shape.type !== 'text') {
            this.convertShapeToPath(shape);
            if (shape.groupId) {
              s.selectedIds = s.shapes.filter(item => item.groupId === shape.groupId).map(item => item.id);
            } else {
              s.selectedIds = [shape.id];
            }
            this.vs.renderAll();
          }
        }
        return;
      }

      if (activeTool === 'pen-del') {
        if (e.target.dataset.anchorShape) {
          const shapeId = e.target.dataset.anchorShape;
          const subIdx = parseInt(e.target.dataset.anchorSub || '0', 10);
          const ptIdx = parseInt(e.target.dataset.anchorIdx, 10);
          if (this.deleteAnchorAt(shapeId, subIdx, ptIdx)) {
            this.vs.pushHistory();
            this.vs.renderAll();
          }
          return;
        }
        const nearAnchor = this.findNearestAnchorAt(pt);
        if (nearAnchor) {
          if (this.deleteAnchorAt(nearAnchor.shapeId, nearAnchor.subIdx, nearAnchor.ptIdx)) {
            this.vs.pushHistory();
            this.vs.renderAll();
          }
          return;
        }
        const hitId = this.findTopShapeAt(e.target);
        if (hitId) {
          const shape = s.shapes.find(item => item.id === hitId);
          if (shape && !shape.locked && shape.type !== 'image' && shape.type !== 'text') {
            this.convertShapeToPath(shape);
            if (shape.groupId) {
              s.selectedIds = s.shapes.filter(item => item.groupId === shape.groupId).map(item => item.id);
            } else {
              s.selectedIds = [shape.id];
            }
            const afterConvertHit = this.findNearestAnchorAt(pt);
            if (afterConvertHit && this.deleteAnchorAt(afterConvertHit.shapeId, afterConvertHit.subIdx, afterConvertHit.ptIdx)) {
              this.vs.pushHistory();
            }
            this.vs.renderAll();
          }
        }
        return;
      }

      if (activeTool === 'anchor-convert') {
        if (e.target.dataset.knobShape) {
          this.dragSession = {
            mode: 'convertKnobSingle',
            shapeId: e.target.dataset.knobShape,
            subIdx: parseInt(e.target.dataset.knobSub || '0', 10),
            ptIdx: parseInt(e.target.dataset.knobIdx, 10),
            dir: e.target.dataset.knobDir
          };
          return;
        }
        const nearAnchor = e.target.dataset.anchorShape
          ? {
              shapeId: e.target.dataset.anchorShape,
              subIdx: parseInt(e.target.dataset.anchorSub || '0', 10),
              ptIdx: parseInt(e.target.dataset.anchorIdx, 10)
            }
          : this.findNearestAnchorAt(pt);

        if (nearAnchor) {
          s.selectedAnchor = { shapeId: nearAnchor.shapeId, subIdx: nearAnchor.subIdx, pointIndex: nearAnchor.ptIdx };
          this.dragSession = {
            mode: 'convertAnchor',
            shapeId: nearAnchor.shapeId,
            subIdx: nearAnchor.subIdx,
            ptIdx: nearAnchor.ptIdx,
            startPt: pt,
            dragged: false
          };
          this.renderOverlays();
          return;
        }
        const hitId = this.findTopShapeAt(e.target);
        if (hitId) {
          const shape = s.shapes.find(item => item.id === hitId);
          if (shape && !shape.locked && shape.type !== 'image' && shape.type !== 'text') {
            this.convertShapeToPath(shape);
            if (shape.groupId) {
              s.selectedIds = s.shapes.filter(item => item.groupId === shape.groupId).map(item => item.id);
            } else {
              s.selectedIds = [shape.id];
            }
            this.vs.renderAll();
          }
        }
        return;
      }

      if (activeTool === 'artboard') {
        const ab = this.vs.getActiveArtboard();

        if (e.target.dataset.abHandle) {
          this.dragSession = {
            mode: 'resizeArtboard',
            handle: e.target.dataset.abHandle,
            abId: ab.id,
            origAb: { ...ab }
          };
          return;
        }

        const hitAb = [...s.artboards].reverse().find(a =>
          pt.x >= a.x && pt.x <= a.x + a.width && pt.y >= a.y && pt.y <= a.y + a.height
        );

        if (hitAb) {
          s.activeArtboardId = hitAb.id;
          let targetAb = hitAb;
          let childShapes = s.shapes.filter(sh => {
            const b = this.vs.getShapeBBox(sh);
            const cx = b.x + b.width / 2, cy = b.y + b.height / 2;
            return cx >= hitAb.x && cx <= hitAb.x + hitAb.width && cy >= hitAb.y && cy <= hitAb.y + hitAb.height;
          });

          if (e.altKey && this.vs.modules.artboard) {
            targetAb = this.vs.modules.artboard.duplicateArtboard(hitAb, hitAb.x, hitAb.y, true);
            childShapes = s.shapes.filter(sh => s.selectedIds.includes(sh.id));
          }

          this.dragSession = {
            mode: 'moveArtboard',
            abId: targetAb.id,
            startPt: pt,
            origAb: { ...targetAb },
            origChildShapes: JSON.parse(JSON.stringify(childShapes)),
            moved: false
          };
          this.vs.renderAll();
        } else {
          const newAb = {
            id: this.vs.genId('ab'),
            name: `工作區域 ${s.artboards.length + 1}`,
            x: Math.round(pt.x),
            y: Math.round(pt.y),
            width: 10,
            height: 10
          };
          s.artboards.push(newAb);
          s.activeArtboardId = newAb.id;
          this.dragSession = {
            mode: 'createArtboard',
            abId: newAb.id,
            startPt: pt
          };
          this.vs.renderAll();
        }
        return;
      }

      if (activeTool === 'gradient' && this.vs.modules.gradient) {
        this.vs.modules.gradient.onCanvasMouseDown(pt);
        return;
      }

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

      if (activeTool === 'direct') {
        if (e.target.dataset.cornerShape) {
          const shapeId = e.target.dataset.cornerShape;
          const subIdx = parseInt(e.target.dataset.cornerSub || '0', 10);
          const ptIdx = parseInt(e.target.dataset.cornerIdx, 10);
          const shape = s.shapes.find(item => item.id === shapeId);
          const ptsList = this.getShapePointLists(shape);
          this.dragSession = {
            mode: 'dragCorner',
            shapeId,
            subIdx,
            ptIdx,
            startPt: pt,
            origPoints: JSON.parse(JSON.stringify(ptsList[subIdx]))
          };
          return;
        }
        if (e.target.dataset.knobShape) {
          this.dragSession = {
            mode: 'dragKnob',
            shapeId: e.target.dataset.knobShape,
            subIdx: parseInt(e.target.dataset.knobSub || '0', 10),
            ptIdx: parseInt(e.target.dataset.knobIdx, 10),
            dir: e.target.dataset.knobDir
          };
          return;
        }
        const nearAnchor = e.target.dataset.anchorShape
          ? {
              shapeId: e.target.dataset.anchorShape,
              subIdx: parseInt(e.target.dataset.anchorSub || '0', 10),
              ptIdx: parseInt(e.target.dataset.anchorIdx, 10)
            }
          : this.findNearestAnchorAt(pt);

        if (nearAnchor) {
          const { shapeId, subIdx, ptIdx } = nearAnchor;
          s.selectedAnchor = { shapeId, subIdx, pointIndex: ptIdx };
          const shape = s.shapes.find(item => item.id === shapeId);
          const ptsList = this.getShapePointLists(shape);
          this.dragSession = {
            mode: 'dragAnchor',
            shapeId,
            subIdx,
            ptIdx,
            startPt: pt,
            origPt: JSON.parse(JSON.stringify(ptsList[subIdx][ptIdx]))
          };
          this.renderOverlays();
          return;
        }
        const hitId = this.findTopShapeAt(e.target);
        if (hitId) {
          const shape = s.shapes.find(item => item.id === hitId);
          if (shape && !shape.locked && shape.type !== 'image') {
            this.convertShapeToPath(shape);
            if (shape.groupId) {
              s.selectedIds = s.shapes.filter(item => item.groupId === shape.groupId).map(item => item.id);
            } else {
              s.selectedIds = [shape.id];
            }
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
        let hitId = this.findTopShapeAt(e.target);
        if (!hitId) {
          const hitText = this.findTextShapeAt(e.target, pt);
          if (hitText) hitId = hitText.id;
        }

        if (hitId) {
          const hitShape = s.shapes.find(item => item.id === hitId);
          if (!hitShape || hitShape.locked) return;

          // 1. 抗 DOM 重繪雙擊偵測：550ms 內連續兩次點擊同一個文字物件，直接進入編輯模式並阻斷後方重繪
          const now = Date.now();
          if (hitShape.type === 'text' && !e.shiftKey && !e.altKey) {
            if (this.lastTextClickInfo.id === hitShape.id && (now - this.lastTextClickInfo.time) < 550) {
              this.lastTextClickInfo = { id: null, time: 0 };
              this.dragSession = null;
              if ((!hitShape.groupId && !hitShape.clipGroupId) || s.isolatedGroupId) {
                if (this.vs.modules.typography) {
                  this.vs.modules.typography.startInlineTextEdit(hitShape);
                }
                return;
              }
            }
            this.lastTextClickInfo = { id: hitShape.id, time: now };
          } else {
            this.lastTextClickInfo = { id: null, time: 0 };
          }

          // 2. Adobe Illustrator 關鍵物件 (Key Object) 操作：
          // 當已選取多個物件時，按住 Alt + 點擊其中一個已選取物件，設為橘色框關鍵物件（不複製）並自動切換對齊基準為「關鍵物件」
          if (e.altKey && s.selectedIds.includes(hitId) && s.selectedIds.length > 1) {
            s.keyObjectId = hitId;
            if (this.vs.modules.align && typeof this.vs.modules.align.setAlignTo === 'function') {
              this.vs.modules.align.setAlignTo('key');
            }
            this.dragSession = null;
            this.vs.renderAll();
            return;
          }

          const sb = this.vs.getShapeBBox(hitShape);
          const scx = sb.x + sb.width / 2, scy = sb.y + sb.height / 2;
          const ownerAb = (s.artboards || []).find(a =>
            scx >= a.x && scx <= a.x + a.width && scy >= a.y && scy <= a.y + a.height
          );
          if (ownerAb) s.activeArtboardId = ownerAb.id;

          let groupIds = [hitId];
          if (!s.isolatedGroupId) {
            if (hitShape.groupId) groupIds = s.shapes.filter(item => item.groupId === hitShape.groupId).map(item => item.id);
            else if (hitShape.clipGroupId) groupIds = s.shapes.filter(item => item.clipGroupId === hitShape.clipGroupId).map(item => item.id);
          }

          if (e.shiftKey) {
            if (s.selectedIds.includes(hitId)) {
              s.selectedIds = s.selectedIds.filter(id => !groupIds.includes(id));
              if (s.keyObjectId === hitId) s.keyObjectId = null;
            } else {
              s.selectedIds = Array.from(new Set([...s.selectedIds, ...groupIds]));
              if (!s.keyObjectId) s.keyObjectId = hitId;
            }
          } else if (s.selectedIds.includes(hitId) && s.selectedIds.length > 1) {
            // 維持目前多選集合不打散，方便直接拖曳移動整個多選群組
          } else {
            s.selectedIds = groupIds;
            s.keyObjectId = hitId;
          }

          // 若按住 Alt 準備拖曳複製（單選或未觸發關鍵物件時），延遲到真正拖曳超過 3px 才建立複本，避免純 Alt+點擊誤複製
          this.dragSession = {
            mode: 'move',
            startPt: pt,
            origShapes: JSON.parse(JSON.stringify(s.shapes.filter(item => s.selectedIds.includes(item.id)))),
            origBBox: this.vs.getSelectionBBox(),
            moved: false,
            pendingAltCopy: e.altKey,
            isAltCopy: false
          };
          this.vs.renderAll();
        } else {
          this.lastTextClickInfo = { id: null, time: 0 };
          const clickedAb = [...(s.artboards || [])].reverse().find(a =>
            pt.x >= a.x && pt.x <= a.x + a.width && pt.y >= a.y && pt.y <= a.y + a.height
          );
          if (clickedAb) s.activeArtboardId = clickedAb.id;

          if (!e.shiftKey) { s.selectedIds = []; s.keyObjectId = null; }
          this.dragSession = { mode: 'marquee', startPt: pt };
          this.vs.renderAll();
        }
        return;
      }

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

      if (activeTool === 'pencil') {
        const pts = [{ x: pt.x, y: pt.y }];
        const newPath = {
          id: this.vs.genId('path'), type: 'path', name: `手繪路徑 ${this.vs.idCounter}`,
          points: pts, subPaths: [pts], closed: false,
          fill: 'none', stroke: s.currentStroke === 'none' ? '#000000' : s.currentStroke,
          strokeWidth: s.currentStrokeWidth || 2, opacity: 1, dashed: false, visible: true, locked: false
        };
        s.shapes.push(newPath);
        s.selectedIds = [newPath.id];
        this.dragSession = { mode: 'pencilDraw', shapeId: newPath.id };
        this.vs.renderAll();
        return;
      }

      if (activeTool === 'text' && this.vs.modules.typography) {
        const hitText = this.findTextShapeAt(e.target, pt);
        if (hitText) {
          const now = Date.now();
          if (this.lastTextClickInfo.id === hitText.id && (now - this.lastTextClickInfo.time) < 550) {
            this.lastTextClickInfo = { id: null, time: 0 };
            this.vs.modules.typography.startInlineTextEdit(hitText);
            return;
          }
          this.lastTextClickInfo = { id: hitText.id, time: now };
          s.selectedIds = [hitText.id];
          this.vs.renderAll();
          return;
        }
        const hitId = this.findTopShapeAt(e.target);
        this.vs.modules.typography.createTextAt(pt, hitId);
        return;
      }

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

      if (!this.dragSession) {
        if (s.tool === 'pen' && s.penPath) {
          this.renderOverlays();
        } else if (s.tool === 'pen-add') {
          this.nearestAddHit = this.findNearestPointOnEditablePaths(pt);
          this.renderOverlays();
        }
        return;
      }

      const ds = this.dragSession;
      if (ds.mode === 'pan') {
        s.panX = ds.px + (e.clientX - ds.sx);
        s.panY = ds.py + (e.clientY - ds.sy);
        this.vs.updateTransform();
        return;
      }

      if (ds.mode === 'convertKnobSingle') {
        const obj = s.shapes.find(item => item.id === ds.shapeId);
        if (!obj) return;
        const ptsList = this.getShapePointLists(obj);
        const targetPts = ptsList[ds.subIdx] || obj.points;
        const p = targetPts[ds.ptIdx];
        if (ds.dir === 'in') { p.inX = pt.x; p.inY = pt.y; }
        else { p.outX = pt.x; p.outY = pt.y; }
        ds.dragged = true;
        this.vs.renderArtwork();
        this.renderOverlays();
        return;
      }

      if (ds.mode === 'convertAnchor') {
        const dist = Math.hypot(pt.x - ds.startPt.x, pt.y - ds.startPt.y);
        if (dist > 2 / s.zoom) {
          const obj = s.shapes.find(item => item.id === ds.shapeId);
          if (!obj) return;
          const ptsList = this.getShapePointLists(obj);
          const targetPts = ptsList[ds.subIdx] || obj.points;
          const p = targetPts[ds.ptIdx];
          const dx = pt.x - p.x, dy = pt.y - p.y;
          p.outX = p.x + dx; p.outY = p.y + dy;
          p.inX = p.x - dx; p.inY = p.y - dy;
          ds.dragged = true;
          this.vs.renderArtwork();
          this.renderOverlays();
        }
        return;
      }

      if (ds.mode === 'resizeArtboard') {
        const ab = s.artboards.find(a => a.id === ds.abId);
        if (!ab) return;
        const oa = ds.origAb;
        let nx = oa.x, ny = oa.y, nw = oa.width, nh = oa.height;
        if (ds.handle.includes('e')) nw = Math.max(40, Math.round(pt.x - oa.x));
        if (ds.handle.includes('s')) nh = Math.max(40, Math.round(pt.y - oa.y));
        if (ds.handle.includes('w')) {
          const r = oa.x + oa.width;
          nx = Math.min(Math.round(pt.x), r - 40);
          nw = r - nx;
        }
        if (ds.handle.includes('n')) {
          const b = oa.y + oa.height;
          ny = Math.min(Math.round(pt.y), b - 40);
          nh = b - ny;
        }
        if (e.shiftKey && oa.width > 0 && oa.height > 0) {
          const ratio = oa.width / oa.height;
          if (nw / nh > ratio) nw = Math.round(nh * ratio); else nh = Math.round(nw / ratio);
        }
        ab.x = nx; ab.y = ny; ab.width = nw; ab.height = nh;
        s.artboardW = nw; s.artboardH = nh;
        this.vs.renderArtboards();
        this.renderOverlays();
        if (this.vs.modules.artboard) this.vs.modules.artboard.syncUI();
        return;
      }

      if (ds.mode === 'moveArtboard') {
        const ab = s.artboards.find(a => a.id === ds.abId);
        if (!ab) return;
        let dx = Math.round(pt.x - ds.startPt.x);
        let dy = Math.round(pt.y - ds.startPt.y);
        if (e.shiftKey) {
          if (Math.abs(dx) > Math.abs(dy)) dy = 0; else dx = 0;
        }
        ab.x = ds.origAb.x + dx;
        ab.y = ds.origAb.y + dy;

        ds.origChildShapes.forEach(orig => {
          const obj = s.shapes.find(item => item.id === orig.id);
          if (!obj) return;
          if (obj.type === 'line') {
            obj.x1 = orig.x1 + dx; obj.y1 = orig.y1 + dy; obj.x2 = orig.x2 + dx; obj.y2 = orig.y2 + dy;
          } else if (obj.type === 'path') {
            const origLists = this.getShapePointLists(orig);
            const newLists = origLists.map(pts => pts.map(p => ({
              x: p.x + dx, y: p.y + dy,
              inX: p.inX !== undefined ? p.inX + dx : undefined, inY: p.inY !== undefined ? p.inY + dy : undefined,
              outX: p.outX !== undefined ? p.outX + dx : undefined, outY: p.outY !== undefined ? p.outY + dy : undefined
            })));
            obj.subPaths = newLists;
            obj.points = newLists[0] || [];
          } else {
            obj.x = orig.x + dx; obj.y = orig.y + dy;
          }
        });
        ds.moved = true;
        this.vs.renderArtboards();
        this.vs.renderArtwork();
        this.renderOverlays();
        return;
      }

      if (ds.mode === 'createArtboard') {
        const ab = s.artboards.find(a => a.id === ds.abId);
        if (!ab) return;
        let w = Math.abs(pt.x - ds.startPt.x), h = Math.abs(pt.y - ds.startPt.y);
        if (e.shiftKey) { const side = Math.max(w, h); w = side; h = side; }
        ab.x = Math.round(pt.x < ds.startPt.x ? ds.startPt.x - w : ds.startPt.x);
        ab.y = Math.round(pt.y < ds.startPt.y ? ds.startPt.y - h : ds.startPt.y);
        ab.width = Math.max(40, Math.round(w));
        ab.height = Math.max(40, Math.round(h));
        s.artboardW = ab.width; s.artboardH = ab.height;
        this.vs.renderArtboards();
        this.renderOverlays();
        if (this.vs.modules.artboard) this.vs.modules.artboard.syncUI();
        return;
      }

      if (ds.mode === 'move') {
        let dx = pt.x - ds.startPt.x, dy = pt.y - ds.startPt.y;
        if (!ds.moved && Math.hypot(dx, dy) < 3 / s.zoom) return;

        // 真正開始拖曳時若按住 Alt，才建立拷貝複本
        if (ds.pendingAltCopy && !ds.isAltCopy) {
          ds.pendingAltCopy = false;
          ds.isAltCopy = true;
          const clones = [];
          ds.origShapes.forEach(src => {
            const copy = JSON.parse(JSON.stringify(src));
            copy.id = this.vs.genId(copy.type);
            copy.name = `${copy.name} 拷貝`;
            s.shapes.push(copy);
            clones.push(copy.id);
          });
          s.selectedIds = clones;
          ds.origShapes = JSON.parse(JSON.stringify(s.shapes.filter(item => s.selectedIds.includes(item.id))));
        }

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
          } else if (obj.type === 'path') {
            const origLists = this.getShapePointLists(orig);
            const newLists = origLists.map(pts => pts.map(p => ({
              x: p.x + dx, y: p.y + dy,
              inX: p.inX !== undefined ? p.inX + dx : undefined, inY: p.inY !== undefined ? p.inY + dy : undefined,
              outX: p.outX !== undefined ? p.outX + dx : undefined, outY: p.outY !== undefined ? p.outY + dy : undefined
            })));
            obj.subPaths = newLists;
            obj.points = newLists[0] || [];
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
          } else if (obj.type === 'path') {
            const origLists = this.getShapePointLists(orig);
            const newLists = origLists.map(pts => pts.map(p => ({
              x: nx + (p.x - ob.x) * sx, y: ny + (p.y - ob.y) * sy,
              inX: p.inX !== undefined ? nx + (p.inX - ob.x) * sx : undefined, inY: p.inY !== undefined ? ny + (p.inY - ob.y) * sy : undefined,
              outX: p.outX !== undefined ? nx + (p.outX - ob.x) * sx : undefined, outY: p.outY !== undefined ? ny + (p.outY - ob.y) * sy : undefined
            })));
            obj.subPaths = newLists;
            obj.points = newLists[0] || [];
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
        const ptsList = this.getShapePointLists(obj);
        const targetPts = ptsList[ds.subIdx] || obj.points;
        const dx = pt.x - ds.startPt.x, dy = pt.y - ds.startPt.y;
        const p = targetPts[ds.ptIdx], orig = ds.origPt;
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
        const ptsList = this.getShapePointLists(obj);
        const targetPts = ptsList[ds.subIdx] || obj.points;
        const p = targetPts[ds.ptIdx];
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
        const freshPts = JSON.parse(JSON.stringify(ds.origPoints));
        const radius = Math.hypot(pt.x - ds.startPt.x, pt.y - ds.startPt.y);
        if (e.shiftKey) {
          for (let i = freshPts.length - 1; i >= 0; i--) {
            this.applyCornerRadiusToPoint(freshPts, i, obj.closed, radius);
          }
        } else {
          this.applyCornerRadiusToPoint(freshPts, ds.ptIdx, obj.closed, radius);
        }
        if (obj.subPaths && obj.subPaths.length > 0) {
          obj.subPaths[ds.subIdx] = freshPts;
          if (ds.subIdx === 0) obj.points = freshPts;
        } else {
          obj.points = freshPts;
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

      if (ds.mode === 'convertAnchor') {
        if (!ds.dragged) {
          const obj = this.vs.state.shapes.find(item => item.id === ds.shapeId);
          if (obj) {
            const ptsList = this.getShapePointLists(obj);
            const targetPts = ptsList[ds.subIdx] || obj.points;
            const p = targetPts[ds.ptIdx];
            if (p) {
              delete p.inX; delete p.inY;
              delete p.outX; delete p.outY;
            }
          }
        }
        this.vs.pushHistory();
      } else if (ds.mode === 'convertKnobSingle') {
        this.vs.pushHistory();
      } else if (ds.mode === 'resizeArtboard' || (ds.mode === 'moveArtboard' && ds.moved)) {
        document.getElementById('selArtPreset').value = 'CUSTOM';
        this.vs.pushHistory();
      } else if (ds.mode === 'createArtboard') {
        const ab = this.vs.state.artboards.find(a => a.id === ds.abId);
        if (ab && ab.width < 45 && ab.height < 45 && this.vs.state.artboards.length > 1) {
          this.vs.state.artboards = this.vs.state.artboards.filter(a => a.id !== ds.abId);
          this.vs.state.activeArtboardId = this.vs.state.artboards[0].id;
        } else {
          this.vs.pushHistory();
        }
      } else if (ds.mode === 'move' && ds.moved) {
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
        if (this.vs.state.selectedIds.length > 0 && !this.vs.state.keyObjectId) {
          this.vs.state.keyObjectId = this.vs.state.selectedIds[0];
        }
      } else if (ds.mode === 'createShape') {
        const obj = this.vs.state.shapes.find(item => item.id === ds.shapeId);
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

    window.addEventListener('wheel', (e) => {
      const container = document.getElementById('canvasContainer');
      if (!container || !container.contains(e.target)) return;

      e.preventDefault();
      e.stopPropagation();

      if (e.altKey) {
        this.zoomAt(e.clientX, e.clientY, e.deltaY < 0 ? 1.12 : 0.89);
      } else if (e.ctrlKey || e.metaKey) {
        const delta = Math.abs(e.deltaY) >= Math.abs(e.deltaX) ? e.deltaY : e.deltaX;
        s.panX -= delta;
        this.vs.updateTransform();
      } else {
        s.panX -= e.deltaX;
        s.panY -= e.deltaY;
        this.vs.updateTransform();
      }
    }, { passive: false, capture: true });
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
      points: s.penPath.points, subPaths: [s.penPath.points], closed,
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
