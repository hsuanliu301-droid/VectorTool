// ===== 專業對齊、均分物件、關鍵物件與圖層順序模組 (align.js) =====
window.VS.modules.align = {
  alignTo: 'artboard', // 'artboard' | 'selection' | 'key'

  init(vs) {
    this.vs = vs;
    this.bindEvents();
  },

  // 取得目前物件所屬（或作用中）的工作區域邊界框
  getTargetArtboardBounds() {
    const s = this.vs.state;
    const selBox = this.vs.getSelectionBBox();

    // 若選取物件的中心點落在某個工作區域內，自動對齊該工作區域並同步切換 activeArtboardId
    if (selBox && Array.isArray(s.artboards) && s.artboards.length > 0) {
      const cx = selBox.x + selBox.width / 2;
      const cy = selBox.y + selBox.height / 2;
      const hostAb = s.artboards.find(ab =>
        cx >= ab.x && cx <= ab.x + ab.width && cy >= ab.y && cy <= ab.y + ab.height
      );
      if (hostAb) {
        s.activeArtboardId = hostAb.id;
        return { x: hostAb.x, y: hostAb.y, width: hostAb.width, height: hostAb.height };
      }
    }

    // 否則使用目前作用中的工作區域
    if (typeof this.vs.getActiveArtboard === 'function') {
      const ab = this.vs.getActiveArtboard();
      return { x: ab.x, y: ab.y, width: ab.width, height: ab.height };
    }

    return { x: 0, y: 0, width: s.artboardW, height: s.artboardH };
  },

  getReferenceBounds() {
    const s = this.vs.state;
    if (this.alignTo === 'key' && s.keyObjectId && s.selectedIds.includes(s.keyObjectId)) {
      const keyObj = s.shapes.find(item => item.id === s.keyObjectId);
      if (keyObj) return this.vs.getShapeBBox(keyObj);
    }
    if (this.alignTo === 'selection' || s.selectedIds.length > 1) {
      if (this.alignTo === 'selection') return this.vs.getSelectionBBox();
    }
    return this.getTargetArtboardBounds();
  },

  alignObjects(mode) {
    const s = this.vs.state;
    if (s.selectedIds.length === 0) return;
    const ref = this.getReferenceBounds();
    if (!ref) return;

    s.selectedIds.forEach(id => {
      if (this.alignTo === 'key' && id === s.keyObjectId) return;
      const obj = s.shapes.find(item => item.id === id);
      if (!obj || obj.locked) return;
      const b = this.vs.getShapeBBox(obj);
      let dx = 0, dy = 0;

      if (mode === 'left') dx = ref.x - b.x;
      if (mode === 'centerH') dx = (ref.x + ref.width / 2) - (b.x + b.width / 2);
      if (mode === 'right') dx = (ref.x + ref.width) - (b.x + b.width);
      if (mode === 'top') dy = ref.y - b.y;
      if (mode === 'centerV') dy = (ref.y + ref.height / 2) - (b.y + b.height / 2);
      if (mode === 'bottom') dy = (ref.y + ref.height) - (b.y + b.height);

      if ((dx !== 0 || dy !== 0) && this.vs.modules.tools) {
        this.vs.modules.tools.translateShape(obj, dx, dy);
      }
    });

    this.vs.pushHistory();
    this.vs.renderAll();
  },

  distributeObjects(mode) {
    const s = this.vs.state;
    if (s.selectedIds.length < 2) {
      alert('均分物件需先選取至少 2 個物件（間距均分）或 3 個物件（位置均分）！');
      return;
    }

    const items = s.selectedIds
      .map(id => s.shapes.find(item => item.id === id))
      .filter(obj => obj && !obj.locked)
      .map(obj => ({ obj, bbox: this.vs.getShapeBBox(obj) }));

    if (items.length < 2) return;
    const customSpace = parseFloat(document.getElementById('inpDistSpace')?.value) || 0;

    if (mode === 'spaceH') {
      items.sort((a, b) => a.bbox.x - b.bbox.x);
      let cursorX = items[0].bbox.x;
      items.forEach((it, idx) => {
        if (idx > 0 && this.vs.modules.tools) {
          this.vs.modules.tools.translateShape(it.obj, cursorX - it.bbox.x, 0);
        }
        cursorX += it.bbox.width + customSpace;
      });
    } else if (mode === 'spaceV') {
      items.sort((a, b) => a.bbox.y - b.bbox.y);
      let cursorY = items[0].bbox.y;
      items.forEach((it, idx) => {
        if (idx > 0 && this.vs.modules.tools) {
          this.vs.modules.tools.translateShape(it.obj, 0, cursorY - it.bbox.y);
        }
        cursorY += it.bbox.height + customSpace;
      });
    } else if (items.length >= 3) {
      if (['left', 'centerH', 'right'].includes(mode)) {
        const getVal = (b) => mode === 'left' ? b.x : (mode === 'right' ? b.x + b.width : b.x + b.width / 2);
        items.sort((a, b) => getVal(a.bbox) - getVal(b.bbox));
        const firstVal = getVal(items[0].bbox);
        const lastVal = getVal(items[items.length - 1].bbox);
        const step = (lastVal - firstVal) / (items.length - 1);
        items.forEach((it, idx) => {
          const target = firstVal + step * idx;
          const dx = target - getVal(it.bbox);
          if (this.vs.modules.tools) this.vs.modules.tools.translateShape(it.obj, dx, 0);
        });
      } else {
        const getVal = (b) => mode === 'top' ? b.y : (mode === 'bottom' ? b.y + b.height : b.y + b.height / 2);
        items.sort((a, b) => getVal(a.bbox) - getVal(b.bbox));
        const firstVal = getVal(items[0].bbox);
        const lastVal = getVal(items[items.length - 1].bbox);
        const step = (lastVal - firstVal) / (items.length - 1);
        items.forEach((it, idx) => {
          const target = firstVal + step * idx;
          const dy = target - getVal(it.bbox);
          if (this.vs.modules.tools) this.vs.modules.tools.translateShape(it.obj, 0, dy);
        });
      }
    }

    this.vs.pushHistory();
    this.vs.renderAll();
  },

  arrangeOrder(dir) {
    const s = this.vs.state;
    if (s.selectedIds.length === 0) return;
    const selected = s.shapes.filter(item => s.selectedIds.includes(item.id));
    const others = s.shapes.filter(item => !s.selectedIds.includes(item.id));

    if (dir === 'front') {
      s.shapes = [...others, ...selected];
    } else if (dir === 'back') {
      s.shapes = [...selected, ...others];
    } else if (dir === 'forward') {
      for (let i = s.shapes.length - 2; i >= 0; i--) {
        if (s.selectedIds.includes(s.shapes[i].id) && !s.selectedIds.includes(s.shapes[i + 1].id)) {
          [s.shapes[i], s.shapes[i + 1]] = [s.shapes[i + 1], s.shapes[i]];
        }
      }
    } else if (dir === 'backward') {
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
      btn.addEventListener('click', () => this.alignObjects(btn.dataset.align));
    });
    document.querySelectorAll('[data-dist]').forEach(btn => {
      btn.addEventListener('click', () => this.distributeObjects(btn.dataset.dist));
    });
    document.querySelectorAll('[data-alignto]').forEach(btn => {
      btn.addEventListener('click', () => {
        this.alignTo = btn.dataset.alignto;
        document.querySelectorAll('[data-alignto]').forEach(b => b.classList.remove('active-mini'));
        btn.classList.add('active-mini');
      });
    });

    document.getElementById('btnBringFront')?.addEventListener('click', () => this.arrangeOrder('front'));
    document.getElementById('btnBringForward')?.addEventListener('click', () => this.arrangeOrder('forward'));
    document.getElementById('btnSendBackward')?.addEventListener('click', () => this.arrangeOrder('backward'));
    document.getElementById('btnSendBack')?.addEventListener('click', () => this.arrangeOrder('back'));

    document.getElementById('btnDeleteSelected')?.addEventListener('click', () => {
      const s = this.vs.state;
      if (s.selectedIds.length === 0) return;
      s.shapes = s.shapes.filter(item => !s.selectedIds.includes(item.id));
      s.selectedIds = [];
      s.keyObjectId = null;
      this.vs.pushHistory();
      this.vs.renderAll();
    });
  }
};
