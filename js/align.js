// ===== 專業對齊、均分物件、關鍵物件與圖層順序模組 (align.js) =====
window.VS.modules.align = {
  alignTo: 'artboard', // 'artboard' | 'selection' | 'key'
  MM_TO_PX: 3.7795275591,

  init(vs) {
    this.vs = vs;
    this.bindEvents();
  },

  // 切換對齊基準並同步右側面板按鈕亮燈狀態（供 Alt+點擊關鍵物件時自動呼叫）
  setAlignTo(mode) {
    this.alignTo = mode;
    document.querySelectorAll('[data-alignto]').forEach(b => {
      b.classList.toggle('active-mini', b.dataset.alignto === mode);
    });
  },

  // 將使用者輸入的間距數值依據目前工作區域單位 (mm 或 px) 轉換為畫布像素
  getSpacingInPx() {
    const rawVal = parseFloat(document.getElementById('inpDistSpace')?.value) || 0;
    const unit = this.vs.state.unit || 'px';
    return unit === 'mm' ? rawVal * this.MM_TO_PX : rawVal;
  },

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
    const customSpacePx = this.getSpacingInPx();
    const hasKeyObject = this.alignTo === 'key' && s.keyObjectId && items.some(it => it.obj.id === s.keyObjectId);

    // 1. 以兩端物件為基準，將中間所有物件水平等距排開（淨間距完全一致，Y 座標不變）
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
    // 2. 以兩端物件為基準，將中間所有物件垂直等距排開（淨間距完全一致，X 座標不變）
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
    // 3. 以指定間距數值（mm / px）水平等距排開（若選取橘色關鍵物件則以關鍵物件位置不動向兩側排開）
    else if (mode === 'spaceH') {
      items.sort((a, b) => a.bbox.x - b.bbox.x);
      if (hasKeyObject) {
        const keyIdx = items.findIndex(it => it.obj.id === s.keyObjectId);
        let rightCursor = items[keyIdx].bbox.x + items[keyIdx].bbox.width + customSpacePx;
        for (let i = keyIdx + 1; i < items.length; i++) {
          if (this.vs.modules.tools) {
            this.vs.modules.tools.translateShape(items[i].obj, rightCursor - items[i].bbox.x, 0);
          }
          rightCursor += items[i].bbox.width + customSpacePx;
        }
        let leftCursor = items[keyIdx].bbox.x - customSpacePx;
        for (let i = keyIdx - 1; i >= 0; i--) {
          const targetX = leftCursor - items[i].bbox.width;
          if (this.vs.modules.tools) {
            this.vs.modules.tools.translateShape(items[i].obj, targetX - items[i].bbox.x, 0);
          }
          leftCursor = targetX - customSpacePx;
        }
      } else {
        let cursorX = items[0].bbox.x;
        items.forEach((it, idx) => {
          if (idx > 0 && this.vs.modules.tools) {
            this.vs.modules.tools.translateShape(it.obj, cursorX - it.bbox.x, 0);
          }
          cursorX += it.bbox.width + customSpacePx;
        });
      }
    }
    // 4. 以指定間距數值（mm / px）垂直等距排開（若選取橘色關鍵物件則以關鍵物件位置不動向上下排開）
    else if (mode === 'spaceV') {
      items.sort((a, b) => a.bbox.y - b.bbox.y);
      if (hasKeyObject) {
        const keyIdx = items.findIndex(it => it.obj.id === s.keyObjectId);
        let bottomCursor = items[keyIdx].bbox.y + items[keyIdx].bbox.height + customSpacePx;
        for (let i = keyIdx + 1; i < items.length; i++) {
          if (this.vs.modules.tools) {
            this.vs.modules.tools.translateShape(items[i].obj, 0, bottomCursor - items[i].bbox.y);
          }
          bottomCursor += items[i].bbox.height + customSpacePx;
        }
        let topCursor = items[keyIdx].bbox.y - customSpacePx;
        for (let i = keyIdx - 1; i >= 0; i--) {
          const targetY = topCursor - items[i].bbox.height;
          if (this.vs.modules.tools) {
            this.vs.modules.tools.translateShape(items[i].obj, 0, targetY - items[i].bbox.y);
          }
          topCursor = targetY - customSpacePx;
        }
      } else {
        let cursorY = items[0].bbox.y;
        items.forEach((it, idx) => {
          if (idx > 0 && this.vs.modules.tools) {
            this.vs.modules.tools.translateShape(it.obj, 0, cursorY - it.bbox.y);
          }
          cursorY += it.bbox.height + customSpacePx;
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
      btn.addEventListener('click', () => this.setAlignTo(btn.dataset.alignto));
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
