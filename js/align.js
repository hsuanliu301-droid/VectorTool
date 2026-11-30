// ===== 對齊、均分與關鍵物件基準模組 (align.js) =====
window.VS.modules.align = {
  alignTo: 'artboard', // 'artboard' | 'selection' | 'key'

  init(vs) {
    this.vs = vs;
    this.bindEvents();
  },

  getReferenceBox() {
    const s = this.vs.state;
    if (this.alignTo === 'key' && s.keyObjectId && s.selectedIds.includes(s.keyObjectId)) {
      const kObj = s.shapes.find(item => item.id === s.keyObjectId);
      if (kObj) return this.vs.getShapeBBox(kObj);
    }
    if (this.alignTo === 'selection' && s.selectedIds.length > 1) {
      return this.vs.getSelectionBBox();
    }
    return { x: 0, y: 0, width: s.artboardW, height: s.artboardH };
  },

  alignSelected(mode) {
    const s = this.vs.state;
    if (s.selectedIds.length === 0) return;
    // 若只選一個物件且模式為 selection，自動改以畫板為基準
    const refBox = (s.selectedIds.length === 1 && this.alignTo === 'selection')
      ? { x: 0, y: 0, width: s.artboardW, height: s.artboardH }
      : this.getReferenceBox();

    const tools = this.vs.modules.tools;
    s.selectedIds.forEach(id => {
      if (this.alignTo === 'key' && id === s.keyObjectId && s.selectedIds.length > 1) return;
      const obj = s.shapes.find(item => item.id === id);
      if (!obj || obj.locked) return;
      const b = this.vs.getShapeBBox(obj);
      let dx = 0, dy = 0;

      if (mode === 'left') dx = refBox.x - b.x;
      if (mode === 'centerH') dx = (refBox.x + refBox.width / 2) - (b.x + b.width / 2);
      if (mode === 'right') dx = (refBox.x + refBox.width) - (b.x + b.width);
      if (mode === 'top') dy = refBox.y - b.y;
      if (mode === 'centerV') dy = (refBox.y + refBox.height / 2) - (b.y + b.height / 2);
      if (mode === 'bottom') dy = (refBox.y + refBox.height) - (b.y + b.height);

      tools.translateShape(obj, dx, dy);
    });

    this.vs.pushHistory();
    this.vs.renderAll();
  },

  distributeSelected(mode) {
    const s = this.vs.state;
    const items = s.shapes
      .filter(item => s.selectedIds.includes(item.id) && !item.locked)
      .map(obj => ({ obj, bbox: this.vs.getShapeBBox(obj) }));

    if (items.length < 2) return;
    const tools = this.vs.modules.tools;
    const fixedGap = parseFloat(document.getElementById('inpDistSpace').value) || 0;

    if (mode === 'spaceH') {
      items.sort((a, b) => a.bbox.x - b.bbox.x);
      let cursorX = items[0].bbox.x + items[0].bbox.width + fixedGap;
      for (let i = 1; i < items.length; i++) {
        tools.translateShape(items[i].obj, cursorX - items[i].bbox.x, 0);
        cursorX += items[i].bbox.width + fixedGap;
      }
    } else if (mode === 'spaceV') {
      items.sort((a, b) => a.bbox.y - b.bbox.y);
      let cursorY = items[0].bbox.y + items[0].bbox.height + fixedGap;
      for (let i = 1; i < items.length; i++) {
        tools.translateShape(items[i].obj, 0, cursorY - items[i].bbox.y);
        cursorY += items[i].bbox.height + fixedGap;
      }
    } else if (['left', 'centerH', 'right'].includes(mode)) {
      if (items.length < 3) return;
      const getAnchorX = (b) => mode === 'left' ? b.x : (mode === 'right' ? b.x + b.width : b.x + b.width / 2);
      items.sort((a, b) => getAnchorX(a.bbox) - getAnchorX(b.bbox));
      const minX = getAnchorX(items[0].bbox);
      const maxX = getAnchorX(items[items.length - 1].bbox);
      const step = (maxX - minX) / (items.length - 1);
      items.forEach((it, idx) => {
        const targetX = minX + step * idx;
        tools.translateShape(it.obj, targetX - getAnchorX(it.bbox), 0);
      });
    } else if (['top', 'centerV', 'bottom'].includes(mode)) {
      if (items.length < 3) return;
      const getAnchorY = (b) => mode === 'top' ? b.y : (mode === 'bottom' ? b.y + b.height : b.y + b.height / 2);
      items.sort((a, b) => getAnchorY(a.bbox) - getAnchorY(b.bbox));
      const minY = getAnchorY(items[0].bbox);
      const maxY = getAnchorY(items[items.length - 1].bbox);
      const step = (maxY - minY) / (items.length - 1);
      items.forEach((it, idx) => {
        const targetY = minY + step * idx;
        tools.translateShape(it.obj, 0, targetY - getAnchorY(it.bbox));
      });
    }

    this.vs.pushHistory();
    this.vs.renderAll();
  },

  arrangeZOrder(dir, extreme = false) {
    const s = this.vs.state;
    if (s.selectedIds.length === 0) return;
    const selected = s.shapes.filter(item => s.selectedIds.includes(item.id));
    const unselected = s.shapes.filter(item => !s.selectedIds.includes(item.id));

    if (extreme) {
      s.shapes = dir > 0 ? [...unselected, ...selected] : [...selected, ...unselected];
    } else if (dir > 0) {
      for (let i = s.shapes.length - 2; i >= 0; i--) {
        if (s.selectedIds.includes(s.shapes[i].id) && !s.selectedIds.includes(s.shapes[i + 1].id)) {
          [s.shapes[i], s.shapes[i + 1]] = [s.shapes[i + 1], s.shapes[i]];
        }
      }
    } else {
      for (let i = 1; i < s.shapes.length; i++) {
        if (s.selectedIds.includes(s.shapes[i].id) && !s.selectedIds.includes(s.shapes[i - 1].id)) {
          [s.shapes[i], s.shapes[i - 1]] = [s.shapes[i - 1], s.shapes[i]];
        }
      }
    }
    this.vs.pushHistory();
    this.vs.renderAll();
  },

  bindEvents() {
    document.querySelectorAll('[data-align]').forEach(btn => {
      btn.addEventListener('click', () => this.alignSelected(btn.dataset.align));
    });
    document.querySelectorAll('[data-dist]').forEach(btn => {
      btn.addEventListener('click', () => this.distributeSelected(btn.dataset.dist));
    });
    document.querySelectorAll('[data-alignto]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.alignTo = btn.dataset.alignto;
        document.querySelectorAll('[data-alignto]').forEach(b => b.classList.remove('active-mini'));
        btn.classList.add('active-mini');
        this.vs.renderAll();
      });
    });

    document.getElementById('btnBringFront').addEventListener('click', () => this.arrangeZOrder(1, true));
    document.getElementById('btnBringForward').addEventListener('click', () => this.arrangeZOrder(1, false));
    document.getElementById('btnSendBackward').addEventListener('click', () => this.arrangeZOrder(-1, false));
    document.getElementById('btnSendBack').addEventListener('click', () => this.arrangeZOrder(-1, true));
  }
};
