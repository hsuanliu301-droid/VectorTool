// ===== 圖片嵌入與影像描圖向量化模組 (trace.js) =====
window.VS.modules.trace = {
  init(vs) {
    this.vs = vs;
    this.bindEvents();
  },

  // 將圖片置入畫布 (預設保持高畫質嵌入，並顯示右側「影像描圖」選項)
  embedImageFromDataUrl(dataUrl, name = '嵌入圖片') {
    const img = new Image();
    img.onload = () => {
      const s = this.vs.state;
      // 限制初始顯示尺寸不超過畫布 70%
      const maxW = s.artboardW * 0.7;
      const maxH = s.artboardH * 0.7;
      const scale = Math.min(maxW / img.width, maxH / img.height, 1);
      const w = Math.round(img.width * scale);
      const h = Math.round(img.height * scale);

      const imgObj = {
        id: this.vs.genId('img'),
        type: 'image',
        name,
        x: Math.round((s.artboardW - w) / 2),
        y: Math.round((s.artboardH - h) / 2),
        width: w,
        height: h,
        src: dataUrl,
        rotation: 0,
        opacity: 1,
        visible: true,
        locked: false
      };

      s.shapes.push(imgObj);
      s.selectedIds = [imgObj.id];
      if (this.vs.modules.tools) this.vs.modules.tools.setTool('select');
      this.vs.pushHistory();
      this.vs.renderAll();

      // 自動切回「屬性」頁籤顯示「影像描圖」轉換按鈕
      document.querySelector('[data-tab="properties"]').click();
    };
    img.src = dataUrl;
  },

  embedImageFile(file) {
    const reader = new FileReader();
    reader.onload = (ev) => this.embedImageFromDataUrl(ev.target.result, file.name);
    reader.readAsDataURL(file);
  },

  // 影像描圖「展開」：將點陣圖量化並追蹤輪廓轉換為可編輯向量路徑群組
  expandSelectedImageToVectors() {
    const s = this.vs.state;
    const imgObj = s.shapes.find(item => item.id === s.selectedIds[0] && item.type === 'image');
    if (!imgObj) return;

    const preset = document.getElementById('selTracePreset').value;
    const ignoreWhite = document.getElementById('chkTraceIgnoreWhite').checked;
    const colorCount = preset === 'bw' ? 2 : (preset === 'color3' ? 3 : (preset === 'color16' ? 16 : 6));

    const img = new Image();
    img.onload = () => {
      // 縮放至適中取樣解析度以兼顧速度與平滑度
      const sampleMax = 160;
      const ratio = Math.min(sampleMax / img.width, sampleMax / img.height, 1);
      const sw = Math.max(16, Math.round(img.width * ratio));
      const sh = Math.max(16, Math.round(img.height * ratio));

      const canvas = document.createElement('canvas');
      canvas.width = sw; canvas.height = sh;
      const ctx = canvas.getContext('2d');
      ctx.drawImage(img, 0, 0, sw, sh);
      const pixels = ctx.getImageData(0, 0, sw, sh).data;

      // 色彩量化分桶並合併水平掃描線段成向量輪廓區塊
      const step = Math.max(1, Math.floor(256 / Math.cbrt(colorCount)));
      const colorPaths = {}; // { hex: pathDString }
      const scaleX = imgObj.width / sw;
      const scaleY = imgObj.height / sh;

      for (let y = 0; y < sh; y++) {
        let runColor = null;
        let runStartX = 0;

        for (let x = 0; x <= sw; x++) {
          let hex = null;
          if (x < sw) {
            const idx = (y * sw + x) * 4;
            const r = pixels[idx], g = pixels[idx + 1], b = pixels[idx + 2], a = pixels[idx + 3];
            if (a > 100) {
              if (preset === 'bw') {
                const lum = 0.299 * r + 0.587 * g + 0.114 * b;
                hex = lum < 145 ? '#000000' : '#ffffff';
              } else {
                const qr = Math.min(255, Math.round(r / step) * step);
                const qg = Math.min(255, Math.round(g / step) * step);
                const qb = Math.min(255, Math.round(b / step) * step);
                hex = `#${[qr, qg, qb].map(v => v.toString(16).padStart(2, '0')).join('')}`;
              }
              if (ignoreWhite && (hex === '#ffffff' || (r > 242 && g > 242 && b > 242))) {
                hex = null;
              }
            }
          }

          if (hex !== runColor) {
            if (runColor !== null) {
              const rx = (imgObj.x + runStartX * scaleX).toFixed(1);
              const ry = (imgObj.y + y * scaleY).toFixed(1);
              const rw = ((x - runStartX) * scaleX + 0.3).toFixed(1);
              const rh = (scaleY + 0.3).toFixed(1);
              if (!colorPaths[runColor]) colorPaths[runColor] = '';
              colorPaths[runColor] += `M${rx} ${ry}h${rw}v${rh}h-${rw}Z `;
            }
            runColor = hex;
            runStartX = x;
          }
        }
      }

      const entries = Object.entries(colorPaths);
      if (entries.length === 0) {
        alert('未偵測到有效前景圖案（可嘗試取消勾選「忽略白底」再試一次）。');
        return;
      }

      const grpId = this.vs.genId('grp');
      const createdIds = [];
      entries.forEach(([hex, rawD], index) => {
        const pShape = {
          id: this.vs.genId('path'),
          type: 'path',
          name: `描圖色塊 ${index + 1} (${hex})`,
          rawD: rawD.trim(),
          cachedBBox: { x: imgObj.x, y: imgObj.y, width: imgObj.width, height: imgObj.height },
          closed: true,
          fill: hex,
          stroke: 'none',
          strokeWidth: 0,
          groupId: grpId,
          opacity: 1, dashed: false, visible: true, locked: false
        };
        s.shapes.push(pShape);
        createdIds.push(pShape.id);
      });

      // 移除原點陣圖並選取轉換後的向量群組
      s.shapes = s.shapes.filter(item => item.id !== imgObj.id);
      s.selectedIds = createdIds;
      this.vs.pushHistory();
      this.vs.renderAll();
    };
    img.src = imgObj.src;
  },

  bindEvents() {
    document.getElementById('btnExpandTrace').addEventListener('click', () => {
      this.expandSelectedImageToVectors();
    });

    // 支援 Ctrl + V 直接從剪貼簿貼上截圖或複製的圖片
    window.addEventListener('paste', (e) => {
      if (['INPUT', 'TEXTAREA'].includes(document.activeElement.tagName)) return;
      const items = e.clipboardData && e.clipboardData.items;
      if (!items) return;
      for (const item of items) {
        if (item.type.startsWith('image/')) {
          const file = item.getAsFile();
          if (file) this.embedImageFile(file);
          break;
        }
      }
    });

    // 支援直接從桌面拖曳圖片進畫布
    const vp = this.vs.dom.viewport;
    vp.addEventListener('dragover', (e) => e.preventDefault());
    vp.addEventListener('drop', (e) => {
      e.preventDefault();
      const file = e.dataTransfer && e.dataTransfer.files && e.dataTransfer.files[0];
      if (!file) return;
      if (file.type.startsWith('image/')) {
        if (file.name.toLowerCase().endsWith('.svg') && this.vs.modules.io) {
          this.vs.modules.io.importSvgFile(file);
        } else {
          this.embedImageFile(file);
        }
      }
    });
  }
};
