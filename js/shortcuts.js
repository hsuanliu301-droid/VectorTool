// ===== Adobe Illustrator 快捷鍵與鍵盤互動模組 (shortcuts.js) =====
window.VS.modules.shortcuts = {
  init(vs) {
    this.vs = vs;
    this.bindKeyboardEvents();
    this.bindModalEvents();
  },

  bindKeyboardEvents() {
    window.addEventListener('keydown', (e) => {
      const s = this.vs.state;
      const tag = (e.target.tagName || '').toLowerCase();
      if (tag === 'input' || tag === 'textarea' || tag === 'select' || e.target.isContentEditable) {
        if (e.key === 'Escape') e.target.blur();
        return;
      }

      const mod = e.ctrlKey || e.metaKey;

      // 空白鍵暫時切換手形平移工具
      if (e.code === 'Space' && !s.spacePanning) {
        e.preventDefault();
        s.spacePanning = true;
        this.vs.dom.viewport.style.cursor = 'grab';
        return;
      }

      // Esc 退出隔離模式、取消鋼筆路徑或取消選取
      if (e.key === 'Escape') {
        if (s.penPath && this.vs.modules.tools) {
          this.vs.modules.tools.finishPenPath(false);
          return;
        }
        if (s.isolatedGroupId) {
          this.vs.exitIsolation();
          return;
        }
        s.selectedIds = [];
        s.selectedAnchor = null;
        this.vs.renderAll();
        return;
      }

      // Enter 完成鋼筆開放路徑
      if (e.key === 'Enter' && s.penPath && this.vs.modules.tools) {
        e.preventDefault();
        this.vs.modules.tools.finishPenPath(false);
        return;
      }

      // Delete / Backspace：刪除作用中工作區域、錨點或選取物件
      if (e.key === 'Delete' || e.key === 'Backspace') {
        if (s.tool === 'artboard' && s.selectedIds.length === 0) {
          e.preventDefault();
          if (this.vs.modules.artboard) this.vs.modules.artboard.deleteActiveArtboard();
          return;
        }
        if (['direct', 'pen-del', 'anchor-convert'].includes(s.tool) && s.selectedAnchor) {
          e.preventDefault();
          const shape = s.shapes.find(item => item.id === s.selectedAnchor.shapeId);
          if (shape) {
            const subIdx = s.selectedAnchor.subIdx ?? 0;
            const targetPts = (shape.subPaths && shape.subPaths[subIdx]) ? shape.subPaths[subIdx] : shape.points;
            if (targetPts && targetPts.length > 2) {
              targetPts.splice(s.selectedAnchor.pointIndex, 1);
              if (subIdx === 0 && shape.subPaths) shape.points = targetPts;
              s.selectedAnchor = null;
              this.vs.pushHistory();
              this.vs.renderAll();
            }
          }
          return;
        }
        if (s.selectedIds.length > 0) {
          e.preventDefault();
          s.shapes = s.shapes.filter(item => !s.selectedIds.includes(item.id));
          s.selectedIds = [];
          s.keyObjectId = null;
          this.vs.pushHistory();
          this.vs.renderAll();
        }
        return;
      }

      // 方向鍵微調物件位置
      if (['ArrowUp', 'ArrowDown', 'ArrowLeft', 'ArrowRight'].includes(e.key) && s.selectedIds.length > 0) {
        e.preventDefault();
        const step = e.shiftKey ? 10 : 1;
        const dx = e.key === 'ArrowLeft' ? -step : (e.key === 'ArrowRight' ? step : 0);
        const dy = e.key === 'ArrowUp' ? -step : (e.key === 'ArrowDown' ? step : 0);
        if (this.vs.modules.tools) {
          s.selectedIds.forEach(id => {
            const obj = s.shapes.find(item => item.id === id);
            if (obj && !obj.locked) this.vs.modules.tools.translateShape(obj, dx, dy);
          });
          this.vs.pushHistory();
          this.vs.renderAll();
        }
        return;
      }

      // ===== Ctrl / Cmd 組合鍵 =====
      if (mod) {
        const k = e.key.toLowerCase();
        if (k === 'z') {
          e.preventDefault();
          if (e.shiftKey) this.vs.redo(); else this.vs.undo();
          return;
        }
        if (e.shiftKey && k === 'o') {
          e.preventDefault();
          if (this.vs.modules.typography) this.vs.modules.typography.convertTextToOutlines();
          return;
        }
        if (k === 'g') {
          e.preventDefault();
          if (e.shiftKey) this.vs.ungroupSelected(); else this.vs.groupSelected();
          return;
        }
        if (e.key === '7') {
          e.preventDefault();
          if (e.altKey) this.vs.releaseClippingMask(); else this.vs.makeClippingMask();
          return;
        }
        if (k === 'd') {
          e.preventDefault();
          if (this.vs.modules.tools) this.vs.modules.tools.duplicateLastTransform();
          return;
        }
        if (k === 'a') {
          e.preventDefault();
          s.selectedIds = s.shapes.filter(item => item.visible && !item.locked).map(item => item.id);
          this.vs.renderAll();
          return;
        }
        if (k === 'r') {
          e.preventDefault();
          s.showRulers = !s.showRulers;
          if (this.vs.modules.artboard) this.vs.modules.artboard.syncUI();
          return;
        }
        if (k === 'u') {
          e.preventDefault();
          s.smartGuides = !s.smartGuides;
          const chk = document.getElementById('chkSmartGuides');
          if (chk) chk.checked = s.smartGuides;
          return;
        }
        if (k === 'y') {
          e.preventDefault();
          s.outlineView = !s.outlineView;
          const chk = document.getElementById('chkOutlineView');
          if (chk) chk.checked = s.outlineView;
          this.vs.renderAll();
          return;
        }
        if (e.key === '0') { e.preventDefault(); this.vs.centerArtboard(); return; }
        if (e.key === '=' || e.key === '+') { e.preventDefault(); s.zoom = Math.min(8, s.zoom * 1.25); this.vs.updateTransform(); return; }
        if (e.key === '-') { e.preventDefault(); s.zoom = Math.max(0.1, s.zoom * 0.8); this.vs.updateTransform(); return; }
        return;
      }

      // ===== Shift 組合鍵 =====
      if (e.shiftKey) {
        const k = e.key.toUpperCase();
        if (k === 'C' && this.vs.modules.tools) { e.preventDefault(); this.vs.modules.tools.setTool('anchor-convert'); return; }
        if (k === 'M' && this.vs.modules.tools) { e.preventDefault(); this.vs.modules.tools.setTool('shapebuilder'); return; }
        if (k === 'O' && this.vs.modules.tools) { e.preventDefault(); this.vs.modules.tools.setTool('artboard'); return; }
        if (k === 'X') {
          e.preventDefault();
          [s.currentFill, s.currentStroke] = [s.currentStroke, s.currentFill];
          s.selectedIds.forEach(id => {
            const obj = s.shapes.find(item => item.id === id);
            if (obj && obj.type !== 'image' && obj.type !== 'line') {
              [obj.fill, obj.stroke] = [obj.stroke, obj.fill];
            }
          });
          this.vs.pushHistory();
          this.vs.renderAll();
          return;
        }
      }

      // ===== 單鍵工具與顏色切換 =====
      const tools = this.vs.modules.tools;
      const keyLower = e.key.toLowerCase();
      if (tools) {
        if (keyLower === 'v') { tools.setTool('select'); return; }
        if (keyLower === 'a') { tools.setTool('direct'); return; }
        if (keyLower === 'p') { tools.setTool('pen'); return; }
        if (e.key === '+' || e.key === '=') { tools.setTool('pen-add'); return; }
        if (e.key === '-' || e.key === '_') { tools.setTool('pen-del'); return; }
        if (keyLower === 'n') { tools.setTool('pencil'); return; }
        if (keyLower === 'm') { tools.setTool('rect'); return; }
        if (keyLower === 'l') { tools.setTool('ellipse'); return; }
        if (e.key === '\\') { tools.setTool('line'); return; }
        if (keyLower === 't') { tools.setTool('text'); return; }
        if (keyLower === 'g') { tools.setTool('gradient'); return; }
        if (keyLower === 'i') { tools.setTool('eyedropper'); return; }
        if (keyLower === 'h') { tools.setTool('hand'); return; }
        if (keyLower === 'z') { tools.setTool('zoom'); return; }
      }

      if (keyLower === 'x') {
        s.activeColorTarget = s.activeColorTarget === 'fill' ? 'stroke' : 'fill';
        this.vs.updateColorSwatchesUI();
      } else if (keyLower === 'd') {
        this.vs.applyColorChange('fill', '#ffffff', false);
        this.vs.applyColorChange('stroke', '#000000', true);
      } else if (e.key === '/') {
        this.vs.applyColorChange(s.activeColorTarget, 'none', true);
      }
    });

    window.addEventListener('keyup', (e) => {
      if (e.code === 'Space' && this.vs.state.spacePanning) {
        this.vs.state.spacePanning = false;
        this.vs.dom.viewport.style.cursor = this.vs.state.tool === 'hand' ? 'grab' : 'default';
      }
    });
  },

  bindModalEvents() {
    const modal = document.getElementById('shortcutsModal');
    document.getElementById('btnShortcuts')?.addEventListener('click', () => {
      if (modal) modal.style.display = 'flex';
    });
    document.getElementById('btnCloseShortcuts')?.addEventListener('click', () => {
      if (modal) modal.style.display = 'none';
    });
    modal?.addEventListener('click', (e) => {
      if (e.target === modal) modal.style.display = 'none';
    });
  }
};
