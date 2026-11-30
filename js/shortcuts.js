// ===== Adobe Illustrator 完整快捷鍵系統模組 (shortcuts.js) =====
window.VS.modules.shortcuts = {
  init(vs) {
    this.vs = vs;
    this.bindKeyboard();
    this.bindColorButtons();
  },

  swapFillAndStroke() {
    const s = this.vs.state;
    const tmp = s.currentFill;
    s.currentFill = s.currentStroke;
    s.currentStroke = tmp;
    if (s.selectedIds.length > 0) {
      s.selectedIds.forEach(id => {
        const obj = s.shapes.find(item => item.id === id);
        if (!obj || obj.type === 'line' || obj.type === 'image') return;
        const f = obj.fill;
        obj.fill = obj.stroke;
        obj.stroke = f;
        delete obj.gradient;
      });
      this.vs.pushHistory();
    }
    this.vs.renderAll();
  },

  deleteSelected() {
    const s = this.vs.state;
    if (s.selectedIds.length === 0) return;
    s.shapes = s.shapes.filter(item => !s.selectedIds.includes(item.id));
    s.selectedIds = [];
    s.selectedAnchor = null;
    this.vs.pushHistory();
    this.vs.renderAll();
  },

  nudgeSelected(dx, dy) {
    const s = this.vs.state;
    const tools = this.vs.modules.tools;
    s.selectedIds.forEach(id => {
      const obj = s.shapes.find(item => item.id === id);
      if (obj && !obj.locked) tools.translateShape(obj, dx, dy);
    });
    this.vs.pushHistory();
    this.vs.renderAll();
  },

  bindKeyboard() {
    const s = this.vs.state;
    const tools = this.vs.modules.tools;

    window.addEventListener('keydown', (e) => {
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement.tagName)) {
        if (e.key === 'Escape') document.activeElement.blur();
        return;
      }

      const ctrl = e.ctrlKey || e.metaKey;
      const key = e.key.toLowerCase();

      // 空白鍵：臨時手形平移工具
      if (e.code === 'Space' && !s.spacePanning) {
        e.preventDefault();
        s.spacePanning = true;
        this.vs.dom.viewport.style.cursor = 'grab';
        return;
      }

      // Ctrl 鍵按住：在繪圖工具下臨時切換為選取工具 (V)
      if (e.key === 'Control' && !s.ctrlTempSelect && !['select', 'direct'].includes(s.tool)) {
        s.ctrlTempSelect = true;
        tools.renderOverlays();
      }

      // 復原 / 重做 (Ctrl + Z / Ctrl + Shift + Z)
      if (ctrl && key === 'z') {
        e.preventDefault();
        if (e.shiftKey) this.vs.redo(); else this.vs.undo();
        return;
      }

      // 全選 (Ctrl + A)
      if (ctrl && key === 'a') {
        e.preventDefault();
        s.selectedIds = s.shapes.filter(item => item.visible && !item.locked).map(item => item.id);
        tools.setTool('select');
        this.vs.renderAll();
        return;
      }

      // 群組 / 解散群組 (Ctrl + G / Ctrl + Shift + G)
      if (ctrl && key === 'g') {
        e.preventDefault();
        if (e.shiftKey) this.vs.ungroupSelected(); else this.vs.groupSelected();
        return;
      }

      // 製作 / 釋放剪裁遮罩 (Ctrl + 7 / Ctrl + Alt + 7)
      if (ctrl && e.key === '7') {
        e.preventDefault();
        if (e.altKey) this.vs.releaseClippingMask(); else this.vs.makeClippingMask();
        return;
      }

      // 文字建立外框 (Ctrl + Shift + O)
      if (ctrl && e.shiftKey && key === 'o') {
        e.preventDefault();
        if (this.vs.modules.typography) this.vs.modules.typography.convertTextToOutlines();
        return;
      }

      // 再次變形 / 重複複製 (Ctrl + D)
      if (ctrl && key === 'd') {
        e.preventDefault();
        tools.duplicateLastTransform();
        return;
      }

      // 顯示/隱藏尺標 (Ctrl + R)
      if (ctrl && key === 'r') {
        e.preventDefault();
        s.showRulers = !s.showRulers;
        this.vs.renderAll();
        return;
      }

      // 智慧參考線開關 (Ctrl + U)
      if (ctrl && key === 'u') {
        e.preventDefault();
        s.smartGuides = !s.smartGuides;
        document.getElementById('chkSmartGuides').checked = s.smartGuides;
        return;
      }

      // 外框線骨架檢視 (Ctrl + Y)
      if (ctrl && key === 'y') {
        e.preventDefault();
        s.outlineView = !s.outlineView;
        document.getElementById('chkOutlineView').checked = s.outlineView;
        this.vs.renderAll();
        return;
      }

      // 鎖定 / 全部解除鎖定 (Ctrl + 2 / Ctrl + Alt + 2)
      if (ctrl && e.key === '2') {
        e.preventDefault();
        if (e.altKey) {
          s.shapes.forEach(item => item.locked = false);
        } else {
          s.shapes.forEach(item => { if (s.selectedIds.includes(item.id)) item.locked = true; });
          s.selectedIds = [];
        }
        this.vs.renderAll();
        return;
      }

      // 隱藏 / 全部顯示 (Ctrl + 3 / Ctrl + Alt + 3)
      if (ctrl && e.key === '3') {
        e.preventDefault();
        if (e.altKey) {
          s.shapes.forEach(item => item.visible = true);
        } else {
          s.shapes.forEach(item => { if (s.selectedIds.includes(item.id)) item.visible = false; });
          s.selectedIds = [];
        }
        this.vs.pushHistory();
        this.vs.renderAll();
        return;
      }

      // 圖層順序 (Ctrl + ] / [)
      if (ctrl && (e.key === ']' || e.key === '[')) {
        e.preventDefault();
        if (this.vs.modules.align) this.vs.modules.align.arrangeZOrder(e.key === ']' ? 1 : -1, e.shiftKey);
        return;
      }

      // 畫布縮放快捷鍵 (Ctrl + + / - / 0)
      if (ctrl && (e.key === '=' || e.key === '+')) { e.preventDefault(); s.zoom = Math.min(8, s.zoom * 1.25); this.vs.updateTransform(); return; }
      if (ctrl && e.key === '-') { e.preventDefault(); s.zoom = Math.max(0.1, s.zoom * 0.8); this.vs.updateTransform(); return; }
      if (ctrl && e.key === '0') { e.preventDefault(); this.vs.centerArtboard(); return; }

      // 形狀建立程式工具 (Shift + M)
      if (!ctrl && e.shiftKey && key === 'm') {
        e.preventDefault();
        tools.setTool('shapebuilder');
        return;
      }

      // Escape / Enter
      if (e.key === 'Escape' || e.key === 'Enter') {
        if (s.tool === 'pen' && s.penPath) {
          tools.finishPenPath(false);
          return;
        }
        if (e.key === 'Escape') {
          if (s.isolatedGroupId) this.vs.exitIsolation();
          else { s.selectedIds = []; s.selectedAnchor = null; this.vs.renderAll(); }
          return;
        }
      }

      if (e.key === 'Backspace' || e.key === 'Delete') {
        this.deleteSelected();
        return;
      }

      // 方向鍵微調 (Shift 10px / 單按 1px)
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key) && s.selectedIds.length > 0) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -step : (e.key === 'ArrowRight' ? step : 0);
        const dy = e.key === 'ArrowUp' ? -step : (e.key === 'ArrowDown' ? step : 0);
        this.nudgeSelected(dx, dy);
        return;
      }

      // 色彩快捷鍵 (X, Shift+X, D, /)
      if (!ctrl && key === 'x') {
        if (e.shiftKey) this.swapFillAndStroke();
        else { s.activeColorTarget = s.activeColorTarget === 'fill' ? 'stroke' : 'fill'; this.vs.updateColorSwatchesUI(); }
        return;
      }
      if (!ctrl && key === 'd') {
        this.vs.applyColorChange('fill', '#ffffff');
        this.vs.applyColorChange('stroke', '#000000');
        return;
      }
      if (!ctrl && e.key === '/') {
        this.vs.applyColorChange(s.activeColorTarget, 'none');
        return;
      }

      // 工具單鍵
      if (!ctrl && !e.altKey) {
        const map = {
          v: 'select', a: 'direct', p: 'pen', n: 'pencil',
          '\\': 'line', m: 'rect', l: 'ellipse', t: 'text',
          g: 'gradient', i: 'eyedropper', h: 'hand', z: 'zoom'
        };
        if (map[key]) tools.setTool(map[key]);
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'Space') {
        s.spacePanning = false;
        this.vs.dom.viewport.style.cursor = s.tool === 'hand' ? 'grab' : 'default';
      }
      if (e.key === 'Control' && s.ctrlTempSelect) {
        s.ctrlTempSelect = false;
        tools.renderOverlays();
      }
    });
  },

  bindColorButtons() {
    document.getElementById('fillSwatchBox').addEventListener('click', () => {
      this.vs.state.activeColorTarget = 'fill';
      this.vs.updateColorSwatchesUI();
    });
    document.getElementById('strokeSwatchBox').addEventListener('click', () => {
      this.vs.state.activeColorTarget = 'stroke';
      this.vs.updateColorSwatchesUI();
    });
    document.getElementById('btnDefaultColors').addEventListener('click', () => {
      this.vs.applyColorChange('fill', '#ffffff');
      this.vs.applyColorChange('stroke', '#000000');
    });
    document.getElementById('btnSwapColors').addEventListener('click', () => this.swapFillAndStroke());
    document.getElementById('btnNoneColor').addEventListener('click', () => {
      this.vs.applyColorChange(this.vs.state.activeColorTarget, 'none');
    });

    document.getElementById('inpFillColor').addEventListener('input', (e) => this.vs.applyColorChange('fill', e.target.value));
    document.getElementById('inpStrokeColor').addEventListener('input', (e) => this.vs.applyColorChange('stroke', e.target.value));
    document.getElementById('btnFillNone').addEventListener('click', () => this.vs.applyColorChange('fill', 'none'));
    document.getElementById('btnStrokeNone').addEventListener('click', () => this.vs.applyColorChange('stroke', 'none'));

    document.getElementById('inpStrokeWidth').addEventListener('change', (e) => {
      const w = Math.max(0, parseFloat(e.target.value) || 0);
      this.vs.state.currentStrokeWidth = w;
      this.vs.state.selectedIds.forEach(id => {
        const obj = this.vs.state.shapes.find(item => item.id === id);
        if (obj) obj.strokeWidth = w;
      });
      this.vs.pushHistory();
      this.vs.renderAll();
    });

    document.getElementById('inpOpacity').addEventListener('change', (e) => {
      const op = Math.min(100, Math.max(0, parseFloat(e.target.value) || 100)) / 100;
      this.vs.state.selectedIds.forEach(id => {
        const obj = this.vs.state.shapes.find(item => item.id === id);
        if (obj) obj.opacity = op;
      });
      this.vs.pushHistory();
      this.vs.renderAll();
    });

    document.getElementById('chkDashed').addEventListener('change', (e) => {
      this.vs.state.selectedIds.forEach(id => {
        const obj = this.vs.state.shapes.find(item => item.id === id);
        if (obj) obj.dashed = e.target.checked;
      });
      this.vs.pushHistory();
      this.vs.renderAll();
    });

    document.getElementById('btnDeleteSelected').addEventListener('click', () => this.deleteSelected());

    const scModal = document.getElementById('shortcutsModal');
    document.getElementById('btnShortcuts').addEventListener('click', () => scModal.classList.add('open'));
    document.getElementById('btnCloseShortcuts').addEventListener('click', () => scModal.classList.remove('open'));
    scModal.addEventListener('click', (e) => { if (e.target === scModal) scModal.classList.remove('open'); });
  }
};
