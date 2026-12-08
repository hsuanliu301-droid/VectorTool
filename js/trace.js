// ===== 圖片嵌入與進階輪廓影像描圖向量化模組 (trace.js) =====
window.VS.modules.trace = {
  previewTimer: null,

  init(vs) {
    this.vs = vs;
    this.bindEvents();
  },

  // 將圖片置入畫布 (置中於目前作用中工作區)
  embedImageFromDataUrl(dataUrl, name = '嵌入圖片') {
    const img = new Image();
    img.onload = () => {
      const s = this.vs.state;
      const ab = typeof this.vs.getActiveArtboard === 'function'
        ? this.vs.getActiveArtboard()
        : { x: 0, y: 0, width: s.artboardW, height: s.artboardH };

      const maxW = ab.width * 0.7;
      const maxH = ab.height * 0.7;
      const scale = Math.min(maxW / img.width, maxH / img.height, 1);
      const w = Math.round(img.width * scale);
      const h = Math.round(img.height * scale);

      const imgObj = {
        id: this.vs.genId('img'),
        type: 'image',
        name,
        x: Math.round(ab.x + (ab.width - w) / 2),
        y: Math.round(ab.y + (ab.height - h) / 2),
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

      document.querySelector('[data-tab="properties"]')?.click();
    };
    img.src = dataUrl;
  },

  embedImageFile(file) {
    const reader = new FileReader();
    reader.onload = (ev) => this.embedImageFromDataUrl(ev.target.result, file.name);
    reader.readAsDataURL(file);
  },

  // Ramer-Douglas-Peucker 多邊形折線簡化演算法（消除像素鋸齒、精簡錨點）
  simplifyContour(pts, tolerance) {
    if (pts.length <= 3 || tolerance <= 0) return pts;

    const sqSegDist = (p, a, b) => {
      let x = a.x, y = a.y;
      let dx = b.x - x, dy = b.y - y;
      if (dx !== 0 || dy !== 0) {
        const t = ((p.x - x) * dx + (p.y - y) * dy) / (dx * dx + dy * dy);
        if (t > 1) { x = b.x; y = b.y; }
        else if (t > 0) { x += dx * t; y += dy * t; }
      }
      dx = p.x - x;
      dy = p.y - y;
      return dx * dx + dy * dy;
    };

    const sqTol = tolerance * tolerance;
    const markers = new Uint8Array(pts.length);
    markers[0] = 1;
    markers[pts.length - 1] = 1;

    const stack = [[0, pts.length - 1]];
    while (stack.length > 0) {
      const [first, last] = stack.pop();
      let maxSqDist = 0;
      let index = -1;
      for (let i = first + 1; i < last; i++) {
        const sqDist = sqSegDist(pts[i], pts[first], pts[last]);
        if (sqDist > maxSqDist) {
          maxSqDist = sqDist;
          index = i;
        }
      }
      if (maxSqDist > sqTol && index !== -1) {
        markers[index] = 1;
        stack.push([first, index], [index, last]);
      }
    }

    const res = [];
    for (let i = 0; i < pts.length; i++) {
      if (markers[i]) res.push(pts[i]);
    }
    return res;
  },

  // Moore-Neighbor 輪廓追蹤：將二值化遮罩網格轉為封閉輪廓點集陣列
  traceBinaryGridContours(grid, w, h, minAreaPx) {
    const visited = new Uint8Array(w * h);
    const contours = [];
    // 8 鄰域順時針方向偏移
    const dirs = [
      [1, 0], [1, 1], [0, 1], [-1, 1],
      [-1, 0], [-1, -1], [0, -1], [1, -1]
    ];

    const isSet = (x, y) => (x >= 0 && x < w && y >= 0 && y < h && grid[y * w + x] === 1);

    for (let y = 0; y < h; y++) {
      for (let x = 0; x < w; x++) {
        const idx = y * w + x;
        if (grid[idx] === 1 && !visited[idx] && !isSet(x - 1, y)) {
          // 1. BFS 計算連通區塊面積並標記已造訪（過濾小雜點）
          const queue = [[x, y]];
          visited[idx] = 1;
          let area = 0;
          while (queue.length > 0) {
            const [cx, cy] = queue.pop();
            area++;
            for (let d = 0; d < 8; d += 2) {
              const nx = cx + dirs[d][0], ny = cy + dirs[d][1];
              if (nx >= 0 && nx < w && ny >= 0 && ny < h) {
                const nIdx = ny * w + nx;
                if (grid[nIdx] === 1 && !visited[nIdx]) {
                  visited[nIdx] = 1;
                  queue.push([nx, ny]);
                }
              }
            }
          }

          if (area < minAreaPx) continue;

          // 2. Moore-Neighbor 沿邊界追蹤封閉輪廓
          const rawPts = [];
          let cx = x, cy = y;
          let enterDir = 4; // 從左側進入
          const maxSteps = w * h * 2;
          let steps = 0;

          do {
            rawPts.push({ x: cx + 0.5, y: cy + 0.5 });
            let foundNext = false;
            const startSearch = (enterDir + 1) % 8;
            for (let k = 0; k < 8; k++) {
              const dirIdx = (startSearch + k) % 8;
              const nx = cx + dirs[dirIdx][0];
              const ny = cy + dirs[dirIdx][1];
              if (isSet(nx, ny)) {
                cx = nx;
                cy = ny;
                enterDir = (dirIdx + 4) % 8;
                foundNext = true;
                break;
              }
            }
            if (!foundNext) break;
            steps++;
          } while ((cx !== x || cy !== y) && steps < maxSteps);

          if (rawPts.length >= 3) {
            contours.push(rawPts);
          }
        }
      }
    }
    return contours;
  },

  // 依據目前面板參數計算向量輪廓群組（供即時預覽與正式展開共用）
  computeTracedShapes(imgObj) {
    return new Promise((resolve) => {
      const preset = document.getElementById('selTracePreset')?.value || 'color';
      const threshold = parseInt(document.getElementById('rngTraceThreshold')?.value || '145', 10);
      const colorCount = parseInt(document.getElementById('rngTraceColors')?.value || '6', 10);
      const smoothVal = parseFloat(document.getElementById('inpTraceSmooth')?.value || '1.5');
      const minNoise = parseInt(document.getElementById('inpTraceNoise')?.value || '6', 10);
      const ignoreWhite = document.getElementById('chkTraceIgnoreWhite')?.checked ?? true;

      const img = new Image();
      img.onload = () => {
        const sampleMax = 220;
        const ratio = Math.min(sampleMax / img.width, sampleMax / img.height, 1);
        const sw = Math.max(16, Math.round(img.width * ratio));
        const sh = Math.max(16, Math.round(img.height * ratio));

        const canvas = document.createElement('canvas');
        canvas.width = sw;
        canvas.height = sh;
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, sw, sh);
        const pixels = ctx.getImageData(0, 0, sw, sh).data;

        const colorGrids = {}; // { hex: Uint8Array }
        const grayStep = Math.max(1, Math.floor(255 / Math.max(1, colorCount - 1)));
        const rgbStep = Math.max(1, Math.floor(256 / Math.cbrt(colorCount)));

        for (let y = 0; y < sh; y++) {
          for (let x = 0; x < sw; x++) {
            const pIdx = (y * sw + x) * 4;
            const r = pixels[pIdx], g = pixels[pIdx + 1], b = pixels[pIdx + 2], a = pixels[pIdx + 3];
            if (a < 100) continue;

            let hex = null;
            if (preset === 'bw') {
              const lum = 0.299 * r + 0.587 * g + 0.114 * b;
              hex = lum < threshold ? '#000000' : '#ffffff';
            } else if (preset === 'grayscale') {
              const lum = 0.299 * r + 0.587 * g + 0.114 * b;
              const q = Math.min(255, Math.round(lum / grayStep) * grayStep);
              const hStr = q.toString(16).padStart(2, '0');
              hex = `#${hStr}${hStr}${hStr}`;
            } else {
              const qr = Math.min(255, Math.round(r / rgbStep) * rgbStep);
              const qg = Math.min(255, Math.round(g / rgbStep) * rgbStep);
              const qb = Math.min(255, Math.round(b / rgbStep) * rgbStep);
              hex = `#${[qr, qg, qb].map(v => v.toString(16).padStart(2, '0')).join('')}`;
            }

            if (ignoreWhite && (hex === '#ffffff' || (r > 242 && g > 242 && b > 242))) {
              continue;
            }

            if (!colorGrids[hex]) colorGrids[hex] = new Uint8Array(sw * sh);
            colorGrids[hex][y * sw + x] = 1;
          }
        }

        const scaleX = imgObj.width / sw;
        const scaleY = imgObj.height / sh;
        const grpId = this.vs.genId('grp');
        const results = [];

        Object.entries(colorGrids).forEach(([hex, grid], cIdx) => {
          const rawContours = this.traceBinaryGridContours(grid, sw, sh, minNoise);
          if (rawContours.length === 0) return;

          const subPaths = [];
          rawContours.forEach(contour => {
            const simplified = this.simplifyContour(contour, smoothVal * 0.65);
            if (simplified.length >= 3) {
              subPaths.push(simplified.map(p => ({
                x: Math.round((imgObj.x + p.x * scaleX) * 10) / 10,
                y: Math.round((imgObj.y + p.y * scaleY) * 10) / 10
              })));
            }
          });

          if (subPaths.length > 0) {
            results.push({
              id: this.vs.genId('path'),
              type: 'path',
              name: `描圖輪廓 ${cIdx + 1} (${hex})`,
              groupId: grpId,
              points: subPaths[0],
              subPaths: subPaths,
              closed: true,
              fill: hex,
              stroke: 'none',
              strokeWidth: 0,
              fillRule: 'evenodd',
              opacity: 1,
              dashed: false,
              visible: true,
              locked: false
            });
          }
        });

        resolve(results);
      };
      img.src = imgObj.src;
    });
  },

  // 即時在畫布覆蓋層預覽描圖結果
  async renderLivePreview() {
    const chk = document.getElementById('chkTracePreview');
    const s = this.vs.state;
    const imgObj = s.shapes.find(item => item.id === s.selectedIds[0] && item.type === 'image');
    if (!chk || !chk.checked || !imgObj) {
      if (this.vs.modules.tools) this.vs.modules.tools.renderOverlays();
      return;
    }

    const traced = await this.computeTracedShapes(imgObj);
    if (this.vs.modules.tools) this.vs.modules.tools.renderOverlays();
    const layer = this.vs.dom.overlayLayer;
    traced.forEach(sh => {
      const el = document.createElementNS('http://www.w3.org/2000/svg', 'path');
      el.setAttribute('d', this.vs.buildShapeFullPathD(sh));
      el.setAttribute('fill', sh.fill);
      el.setAttribute('fill-rule', 'evenodd');
      el.setAttribute('stroke', '#2680eb');
      el.setAttribute('stroke-width', 1 / s.zoom);
      el.setAttribute('opacity', '0.82');
      el.setAttribute('pointer-events', 'none');
      layer.appendChild(el);
    });
  },

  schedulePreview() {
    clearTimeout(this.previewTimer);
    this.previewTimer = setTimeout(() => this.renderLivePreview(), 120);
  },

  // 正式展開為可編輯貝茲向量路徑
  async expandSelectedImageToVectors() {
    const s = this.vs.state;
    const imgObj = s.shapes.find(item => item.id === s.selectedIds[0] && item.type === 'image');
    if (!imgObj) return;

    const keepSource = document.getElementById('chkTraceKeepSource')?.checked;
    const tracedShapes = await this.computeTracedShapes(imgObj);

    if (tracedShapes.length === 0) {
      alert('未偵測到有效前景圖案（可嘗試調低「去雜點」數值、調整閾值或取消勾選「忽略白底」）。');
      return;
    }

    const chkPrev = document.getElementById('chkTracePreview');
    if (chkPrev) chkPrev.checked = false;

    if (!keepSource) {
      s.shapes = s.shapes.filter(item => item.id !== imgObj.id);
    }
    s.shapes.push(...tracedShapes);
    s.selectedIds = tracedShapes.map(item => item.id);
    this.vs.pushHistory();
    this.vs.renderAll();
  },

  bindEvents() {
    const selPreset = document.getElementById('selTracePreset');
    const threshRow = document.getElementById('traceThresholdRow');
    const colorsRow = document.getElementById('traceColorsRow');
    const rngThresh = document.getElementById('rngTraceThreshold');
    const lblThresh = document.getElementById('lblTraceThreshold');
    const rngColors = document.getElementById('rngTraceColors');
    const lblColors = document.getElementById('lblTraceColors');

    if (selPreset) {
      selPreset.addEventListener('change', () => {
        const isBw = selPreset.value === 'bw';
        if (threshRow) threshRow.style.display = isBw ? 'block' : 'none';
        if (colorsRow) colorsRow.style.display = isBw ? 'none' : 'block';
        this.schedulePreview();
      });
    }

    rngThresh?.addEventListener('input', () => {
      if (lblThresh) lblThresh.textContent = rngThresh.value;
      this.schedulePreview();
    });

    rngColors?.addEventListener('input', () => {
      if (lblColors) lblColors.textContent = `${rngColors.value} 色`;
      this.schedulePreview();
    });

    ['inpTraceSmooth', 'inpTraceNoise', 'chkTraceIgnoreWhite', 'chkTracePreview'].forEach(id => {
      document.getElementById(id)?.addEventListener('change', () => this.schedulePreview());
    });

    document.getElementById('btnExpandTrace')?.addEventListener('click', () => {
      this.expandSelectedImageToVectors();
    });

    // 支援 Ctrl + V 直接從剪貼簿貼上圖片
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
