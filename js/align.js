// ===== 專業對齊、均分物件、關鍵物件與圖層順序模組 (align.js) =====
window.VS.modules.align = {
  alignTo: 'artboard', // 'artboard' | 'selection' | 'key'

  init(vs) {
    this.vs = vs;
    this.bindEvents();
  },

  // 取得目前作用中工作區域的真實座標與尺寸
  getTargetArtboardBounds() {
    const s = this.vs.state;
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
    if (this.alignTo === 'selection') {
      return this.vs.getSelectionBBox();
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
      alert('等距排開或均分物件需先選取至少 2 個物件（兩端自動等距需至少 3 個物件）！');
      return;
    }

    const items = s.selectedIds
      .map(id => s.shapes.find(item => item.id === id))
      .filter(obj => obj && !obj.locked)
      .map(obj => ({ obj, bbox: this.vs.getShapeBBox(obj) }));

    if (items.length < 2) return;
    const customSpace = parseFloat(document.getElementById('inpDistSpace')?.value) || 0;
    const hasKeyObject = this.alignTo === 'key' && s.keyObjectId && items.some(it => it.obj.id === s.keyObjectId);

    // 1. 以兩端物件為基準，將中間所有物件水平等距排開（淨間距完全一致）
    if (mode === 'equalGapH') {
      if (items.length < 3) {
        alert('「兩端自動等距」需選取至少 3 個物件（會固定最左與最右兩端物件，均分中間間距）！');
        return;
      }
      items.sort((a, b) => a.bbox.x - b.bbox.x);
      const first = items[0];
      const last = items[items.length - 1];
      const totalSpan = (last.bbox.x + last.bbox.width) - first.bbox.x;
      const totalObjWidth = items.reduce((sum, it) => sum + it.bbox.width, 0);
      const gap = (totalSpan - totalObjWidth) / (items.length - 1);

      let cursorX = first.bbox.x + first.bbox.width + gap;
      for (let i = 1; i < items.length - 1; i++) {
        const it = items[i];
        if (this.vs.modules.tools) {
          this.vs.modules.tools.translateShape(it.obj, cursorX - it.bbox.x, 0);
        }
        cursorX += it.bbox.width + gap;
      }
    }
    // 2. 以兩端物件為基準，將中間所有物件垂直等距排開（淨間距完全一致）
    else if (mode === 'equalGapV') {
      if (items.length < 3) {
        alert('「兩端自動等距」需選取至少 3 個物件（會固定最上與最下兩端物件，均分中間間距）！');
        return;
      }
      items.sort((a, b) => a.bbox.y - b.bbox.y);
      const first = items[0];
      const last = items[items.length - 1];
      const totalSpan = (last.bbox.y + last.bbox.height) - first.bbox.y;
      const totalObjHeight = items.reduce((sum, it) => sum + it.bbox.height, 0);
      const gap = (totalSpan - totalObjHeight) / (items.length - 1);

      let cursorY = first.bbox.y + first.bbox.height + gap;
      for (let i = 1; i < items.length - 1; i++) {
        const it = items[i];
        if (this.vs.modules.tools) {
          this.vs.modules.tools.translateShape(it.obj, 0, cursorY - it.bbox.y);
        }
        cursorY += it.bbox.height + gap;
      }
    }
    // 3. 以指定間距數值水平排開（若指定關鍵物件則以關鍵物件位置不動向兩側排開，否則以最左側物件為基準）
    else if (mode === 'spaceH') {
      items.sort((a, b) => a.bbox.x - b.bbox.x);
      if (hasKeyObject) {
        const keyIdx = items.findIndex(it => it.obj.id === s.keyObjectId);
        // 向右側依序排開
        let rightCursor = items[keyIdx].bbox.x + items[keyIdx].bbox.width + customSpace;
        for (let i = keyIdx + 1; i < items.length; i++) {
          if (this.vs.modules.tools) {
            this.vs.modules.tools.translateShape(items[i].obj, rightCursor - items[i].bbox.x, 0);
          }
          rightCursor += items[i].bbox.width + customSpace;
        }
        // 向左側依序排開
        let leftCursor = items[keyIdx].bbox.x - customSpace;
        for (let i = keyIdx - 1; i >= 0; i--) {
          const targetX = leftCursor - items[i].bbox.width;
          if (this.vs.modules.tools) {
            this.vs.modules.tools.translateShape(items[i].obj, targetX - items[i].bbox.x, 0);
          }
          leftCursor = targetX - customSpace;
        }
      } else {
        let cursorX = items[0].bbox.x;
        items.forEach((it, idx) => {
          if (idx > 0 && this.vs.modules.tools) {
            this.vs.modules.tools.translateShape(it.obj, cursorX - it.bbox.x, 0);
          }
          cursorX += it.bbox.width + customSpace;
        });
      }
    }
    // 4. 以指定間距數值垂直排開（若指定關鍵物件則以關鍵物件位置不動向上下排開，否則以最上方物件為基準）
    else if (mode === 'spaceV') {
      items.sort((a, b) => a.bbox.y - b.bbox.y);
      if (hasKeyObject) {
        const keyIdx = items.findIndex(it => it.obj.id === s.keyObjectId);
        let bottomCursor = items[keyIdx].bbox.y + items[keyIdx].bbox.height + customSpace;
        for (let i = keyIdx + 1; i < items.length; i++) {
          if (this.vs.modules.tools) {
            this.vs.modules.tools.translateShape(items[i].obj, 0, bottomCursor - items[i].bbox.y);
          }
          bottomCursor += items[i].bbox.height + customSpace;
        }
        let topCursor = items[keyIdx].bbox.y - customSpace;
        for (let i = keyIdx - 1; i >= 0; i--) {
          const targetY = topCursor - items[i].bbox.height;
          if (this.vs.modules.tools) {
            this.vs.modules.tools.translateShape(items[i].obj, 0, targetY - items[i].bbox.y);
          }
          topCursor = targetY - customSpace;
        }
      } else {
        let cursorY = items[0].bbox.y;
        items.forEach((it, idx) => {
          if (idx > 0 && this.vs.modules.tools) {
            this.vs.modules.tools.translateShape(it.obj, 0, cursorY - it.bbox.y);
          }
          cursorY += it.bbox.height + customSpace;
        });
      }
    }
    // 5. 傳統 6 種位置基準均分
    else if (items.length >= 3) {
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
