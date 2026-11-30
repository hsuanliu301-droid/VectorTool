// ===== 漸層填色與互動色標停駐點模組 (gradient.js) =====
window.VS.modules.gradient = {
  activeStopIdx: 0,

  init(vs) {
    this.vs = vs;
    this.bindEvents();
  },

  getDefaultGradient() {
    return {
      type: 'linear', // 'linear' | 'radial'
      angle: 0,
      stops: [
        { offset: 0, color: '#ffffff' },
        { offset: 100, color: '#2680eb' }
      ]
    };
  },

  // 在 <defs> 中動態建立 SVG <linearGradient> 或 <radialGradient>
  ensureGradientDef(shape) {
    const g = shape.gradient;
    const gradId = `grad_${shape.id}`;
    const tag = g.type === 'radial' ? 'radialGradient' : 'linearGradient';
    const el = document.createElementNS('http://www.w3.org/2000/svg', tag);
    el.id = gradId;

    if (g.type === 'linear') {
      const rad = ((g.angle || 0) * Math.PI) / 180;
      const x1 = 50 - Math.cos(rad) * 50;
      const y1 = 50 - Math.sin(rad) * 50;
      const x2 = 50 + Math.cos(rad) * 50;
      const y2 = 50 + Math.sin(rad) * 50;
      el.setAttribute('x1', `${x1}%`); el.setAttribute('y1', `${y1}%`);
      el.setAttribute('x2', `${x2}%`); el.setAttribute('y2', `${y2}%`);
    } else {
      el.setAttribute('cx', '50%'); el.setAttribute('cy', '50%'); el.setAttribute('r', '50%');
    }

    const sortedStops = [...g.stops].sort((a, b) => a.offset - b.offset);
    sortedStops.forEach(st => {
      const stopEl = document.createElementNS('http://www.w3.org/2000/svg', 'stop');
      stopEl.setAttribute('offset', `${st.offset}%`);
      stopEl.setAttribute('stop-color', st.color);
      el.appendChild(stopEl);
    });

    this.vs.dom.svgDefs.appendChild(el);
    return gradId;
  },

  enableGradientOnSelected() {
    const s = this.vs.state;
    if (s.selectedIds.length === 0) return;
    s.selectedIds.forEach(id => {
      const obj = s.shapes.find(item => item.id === id);
      if (!obj || obj.type === 'line' || obj.type === 'image') return;
      if (!obj.gradient) obj.gradient = this.getDefaultGradient();
    });
    this.vs.pushHistory();
    this.vs.renderAll();
  },

  syncUI(firstShape) {
    const gradBox = document.getElementById('gradientEditorBox');
    const solidRow = document.getElementById('solidFillRow');
    const btnSolid = document.getElementById('btnFillTypeSolid');
    const btnGrad = document.getElementById('btnFillTypeGrad');

    if (firstShape && firstShape.gradient) {
      gradBox.style.display = 'block';
      solidRow.style.display = 'none';
      btnGrad.classList.add('active-mini');
      btnSolid.classList.remove('active-mini');
      this.renderGradientSlider(firstShape.gradient);
    } else {
      gradBox.style.display = 'none';
      solidRow.style.display = 'flex';
      btnSolid.classList.add('active-mini');
      btnGrad.classList.remove('active-mini');
    }
  },

  renderGradientSlider(grad) {
    document.getElementById('selGradType').value = grad.type || 'linear';
    document.getElementById('inpGradAngle').value = grad.angle || 0;

    const sorted = [...grad.stops].sort((a, b) => a.offset - b.offset);
    const cssStops = sorted.map(st => `${st.color} ${st.offset}%`).join(', ');
    document.getElementById('gradPreviewBar').style.background = `linear-gradient(90deg, ${cssStops})`;

    const track = document.getElementById('gradStopsTrack');
    track.innerHTML = '';
    grad.stops.forEach((st, idx) => {
      const pin = document.createElement('div');
      pin.className = 'grad-stop-pin' + (idx === this.activeStopIdx ? ' active-stop' : '');
      pin.style.left = `${st.offset}%`;
      pin.style.backgroundColor = st.color;
      pin.title = `${st.offset}% (${st.color}) — 左右拖曳調整，往下拖出刪除`;

      pin.addEventListener('mousedown', (e) => {
        e.stopPropagation();
        this.activeStopIdx = idx;
        document.getElementById('inpGradStopColor').value = st.color;
        this.renderGradientSlider(grad);

        const trackRect = track.getBoundingClientRect();
        const onMove = (me) => {
          const pct = Math.max(0, Math.min(100, Math.round(((me.clientX - trackRect.left) / trackRect.width) * 100)));
          st.offset = pct;
          this.vs.renderArtwork();
          this.renderGradientSlider(grad);
        };
        const onUp = (ue) => {
          window.removeEventListener('mousemove', onMove);
          window.removeEventListener('mouseup', onUp);
          // 往下拉超過 28px 且色標數 > 2 則刪除該停駐點
          if (ue.clientY - trackRect.bottom > 22 && grad.stops.length > 2) {
            grad.stops.splice(idx, 1);
            this.activeStopIdx = 0;
          }
          this.vs.pushHistory();
          this.vs.renderAll();
        };
        window.addEventListener('mousemove', onMove);
        window.addEventListener('mouseup', onUp);
      });

      track.appendChild(pin);
    });
  },

  // 畫布漸層工具 (G) 直接拖曳角度線
  renderGradientOverlay(layer, invZ) {
    const s = this.vs.state;
    const first = s.shapes.find(item => item.id === s.selectedIds[0]);
    if (!first || !first.gradient) return;
    const b = this.vs.getShapeBBox(first);
    const cx = b.x + b.width / 2, cy = b.y + b.height / 2;
    const rad = ((first.gradient.angle || 0) * Math.PI) / 180;
    const r = Math.max(b.width, b.height) * 0.45;
    const x1 = cx - Math.cos(rad) * r, y1 = cy - Math.sin(rad) * r;
    const x2 = cx + Math.cos(rad) * r, y2 = cy + Math.sin(rad) * r;

    const line = document.createElementNS('http://www.w3.org/2000/svg', 'line');
    line.setAttribute('x1', x1); line.setAttribute('y1', y1);
    line.setAttribute('x2', x2); line.setAttribute('y2', y2);
    line.setAttribute('stroke', '#ff9a00'); line.setAttribute('stroke-width', 2 * invZ);
    layer.appendChild(line);

    const endKnob = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
    endKnob.setAttribute('cx', x2); endKnob.setAttribute('cy', y2);
    endKnob.setAttribute('r', 5 * invZ); endKnob.setAttribute('fill', '#ff9a00');
    layer.appendChild(endKnob);
  },

  onCanvasMouseDown(pt) {
    const s = this.vs.state;
    const first = s.shapes.find(item => item.id === s.selectedIds[0]);
    if (!first) return;
    if (!first.gradient) first.gradient = this.getDefaultGradient();

    const onMove = (e) => {
      const cur = this.vs.screenToCanvas(e.clientX, e.clientY);
      const deg = Math.round((Math.atan2(cur.y - pt.y, cur.x - pt.x) * 180) / Math.PI);
      first.gradient.angle = deg;
      this.vs.renderArtwork();
      if (this.vs.modules.tools) this.vs.modules.tools.renderOverlays();
    };
    const onUp = () => {
      window.removeEventListener('mousemove', onMove);
      window.removeEventListener('mouseup', onUp);
      this.vs.pushHistory();
      this.vs.renderAll();
    };
    window.addEventListener('mousemove', onMove);
    window.addEventListener('mouseup', onUp);
  },

  bindEvents() {
    document.getElementById('btnFillTypeSolid').addEventListener('click', () => {
      this.vs.applyColorChange('fill', this.vs.state.currentFill === 'none' ? '#2680eb' : this.vs.state.currentFill);
    });
    document.getElementById('btnFillTypeGrad').addEventListener('click', () => this.enableGradientOnSelected());
    document.getElementById('btnGradMode').addEventListener('click', () => this.enableGradientOnSelected());
    document.getElementById('btnSolidMode').addEventListener('click', () => {
      this.vs.applyColorChange('fill', this.vs.state.currentFill === 'none' ? '#2680eb' : this.vs.state.currentFill);
    });

    // 點擊漸層軌道空白處新增色標停駐點
    document.getElementById('gradStopsTrack').addEventListener('mousedown', (e) => {
      const s = this.vs.state;
      const first = s.shapes.find(item => item.id === s.selectedIds[0]);
      if (!first || !first.gradient) return;
      const rect = e.currentTarget.getBoundingClientRect();
      const offset = Math.max(0, Math.min(100, Math.round(((e.clientX - rect.left) / rect.width) * 100)));
      const color = document.getElementById('inpGradStopColor').value;
      first.gradient.stops.push({ offset, color });
      this.activeStopIdx = first.gradient.stops.length - 1;
      this.vs.pushHistory();
      this.vs.renderAll();
    });

    document.getElementById('inpGradStopColor').addEventListener('input', (e) => {
      const s = this.vs.state;
      const first = s.shapes.find(item => item.id === s.selectedIds[0]);
      if (!first || !first.gradient) return;
      const st = first.gradient.stops[this.activeStopIdx];
      if (st) { st.color = e.target.value; this.vs.renderArtwork(); this.renderGradientSlider(first.gradient); }
    });

    document.getElementById('selGradType').addEventListener('change', (e) => {
      const first = this.vs.state.shapes.find(item => item.id === this.vs.state.selectedIds[0]);
      if (first && first.gradient) { first.gradient.type = e.target.value; this.vs.pushHistory(); this.vs.renderAll(); }
    });

    document.getElementById('inpGradAngle').addEventListener('change', (e) => {
      const first = this.vs.state.shapes.find(item => item.id === this.vs.state.selectedIds[0]);
      if (first && first.gradient) { first.gradient.angle = parseFloat(e.target.value) || 0; this.vs.pushHistory(); this.vs.renderAll(); }
    });
  }
};
