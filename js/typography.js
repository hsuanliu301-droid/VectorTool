// ===== 專業文字排版、路徑文字、建立外框與多源字體庫模組 (typography.js) =====
window.VS.modules.typography = {
  loadedGoogleFonts: new Set(),
  customFontBuffers: {}, // { fontName: ArrayBuffer } 供 opentype.js 轉外框使用
  localFontObjects: {},  // { fontKey: FontData } 暫存本機字體控制代碼以按需載入 Blob

  // Google Fonts 免費商用中英文字型對照表
  googleFontMap: {
    "'Noto Sans TC', sans-serif": 'Noto+Sans+TC:wght@400;700',
    "'Noto Serif TC', serif": 'Noto+Serif+TC:wght@400;700',
    "'LXGW WenKai TC', cursive": 'LXGW+WenKai+TC',
    "'Chocolate Classical Sans', sans-serif": 'Chocolate+Classical+Sans',
    "'Cactus Classical Serif', serif": 'Cactus+Classical+Serif',
    "'Zen Maru Gothic', sans-serif": 'Zen+Maru+Gothic:wght@400;700',
    "'Dela Gothic One', sans-serif": 'Dela+Gothic+One',
    "'Potta One', cursive": 'Potta+One',
    "'Montserrat', sans-serif": 'Montserrat:wght@400;700',
    "'Playfair Display', serif": 'Playfair+Display:wght@400;700',
    "'Bebas Neue', sans-serif": 'Bebas+Neue'
  },

  init(vs) {
    this.vs = vs;
    this.ensureGoogleFont("'Noto Sans TC', sans-serif");
    this.bindEvents();

    if (document.fonts && document.fonts.addEventListener) {
      document.fonts.addEventListener('loadingdone', () => {
        if (this.vs) this.vs.renderArtwork();
      });
    }
  },

  async ensureFontReady(fontCssValue) {
    // 1. 檢查是否為 Google 雲端字體
    const slug = this.googleFontMap[fontCssValue];
    const primaryFont = fontCssValue.split(',')[0].replace(/['"]/g, '').trim();

    if (slug) {
      if (!this.loadedGoogleFonts.has(slug)) {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = `https://fonts.googleapis.com/css2?family=${slug}&display=swap`;
        link.onload = () => {
          if (document.fonts && document.fonts.load) {
            document.fonts.load(`32px "${primaryFont}"`).then(() => {
              if (this.vs) this.vs.renderArtwork();
            }).catch(() => {});
          }
        };
        document.head.appendChild(link);
        this.loadedGoogleFonts.add(slug);
      } else if (document.fonts && document.fonts.load) {
        document.fonts.load(`32px "${primaryFont}"`).then(() => {
          if (this.vs) this.vs.renderArtwork();
        }).catch(() => {});
      }
      return;
    }

    // 2. 檢查是否為已讀取的電腦本機字體 (透過 Blob 註冊真實 FontFace)
    const localFontData = this.localFontObjects[primaryFont];
    if (localFontData && !this.customFontBuffers[primaryFont]) {
      try {
        const blob = await localFontData.blob();
        const buffer = await blob.arrayBuffer();
        const fontFace = new FontFace(primaryFont, buffer);
        await fontFace.load();
        document.fonts.add(fontFace);
        this.customFontBuffers[primaryFont] = buffer;
        if (this.vs) this.vs.renderArtwork();
      } catch (err) {
        console.warn('本機字體 Blob 載入失敗，改用系統名稱匹配:', err);
      }
    }
  },

  ensureGoogleFont(fontCssValue) {
    this.ensureFontReady(fontCssValue);
  },

  createTextAt(pt, hitPathId = null) {
    const s = this.vs.state;
    const hitShape = hitPathId ? s.shapes.find(item => item.id === hitPathId) : null;
    const isValidPath = hitShape && ['path', 'rect', 'ellipse', 'star', 'line'].includes(hitShape.type);

    if (isValidPath && this.vs.modules.tools) {
      this.vs.modules.tools.convertShapeToPath(hitShape);
    }

    const txt = prompt(isValidPath ? '輸入沿著路徑排列的文字：' : '請輸入文字內容：', 'Vector Studio 設計');
    if (!txt || !txt.trim()) return;

    const fontFam = document.getElementById('selFontFamily').value;
    this.ensureFontReady(fontFam);

    const activeWmBtn = document.querySelector('[data-writingmode].active-mini');
    const writingMode = activeWmBtn ? activeWmBtn.dataset.writingmode : 'horizontal-tb';

    const newText = {
      id: this.vs.genId('text'),
      type: 'text',
      name: `文字: ${txt.slice(0, 10)}`,
      x: pt.x,
      y: pt.y,
      text: txt,
      fontFamily: fontFam,
      fontSize: parseInt(document.getElementById('inpFontSize').value, 10) || 36,
      fontWeight: document.getElementById('selFontWeight').value || '400',
      letterSpacing: parseFloat(document.getElementById('inpLetterSpacing').value) || 0,
      textAnchor: 'start',
      writingMode: isValidPath ? 'horizontal-tb' : writingMode,
      pathRefId: isValidPath ? hitShape.id : null,
      pathOffset: 0,
      fill: s.currentFill === 'none' ? '#000000' : s.currentFill,
      stroke: 'none',
      strokeWidth: 0,
      opacity: 1, dashed: false, visible: true, locked: false
    };

    s.shapes.push(newText);
    s.selectedIds = [newText.id];
    if (this.vs.modules.tools) this.vs.modules.tools.setTool('select');
    this.vs.pushHistory();
    this.vs.renderAll();

    document.querySelector('[data-tab="typography"]').click();
  },

  bindSelectedTextToPath() {
    const s = this.vs.state;
    const selected = s.shapes.filter(item => s.selectedIds.includes(item.id));
    const textObj = selected.find(item => item.type === 'text');
    const pathObj = selected.find(item => item.id !== (textObj && textObj.id) && item.type !== 'image' && item.type !== 'text');

    if (!textObj || !pathObj) {
      alert('請同時選取「一個文字物件」與「一個幾何/鋼筆路徑」後再點擊此按鈕！');
      return;
    }
    this.vs.modules.tools.convertShapeToPath(pathObj);
    textObj.pathRefId = pathObj.id;
    textObj.pathOffset = 0;
    textObj.writingMode = 'horizontal-tb';
    this.vs.pushHistory();
    this.vs.renderAll();
  },

  // 文字建立外框 (Ctrl + Shift + O)
  async convertTextToOutlines() {
    const s = this.vs.state;
    const textObjs = s.shapes.filter(item => s.selectedIds.includes(item.id) && item.type === 'text');
    if (textObjs.length === 0) {
      alert('請先選取要建立外框的文字物件！');
      return;
    }
    if (!window.opentype) {
      alert('字型向量解析引擎 (opentype.js) 尚未載入完成。');
      return;
    }

    for (const tObj of textObjs) {
      const cleanName = (tObj.fontFamily || '').replace(/['"]/g, '').split(',')[0].trim();
      await this.ensureFontReady(tObj.fontFamily);
      let fontBuffer = this.customFontBuffers[cleanName];

      if (!fontBuffer) {
        try {
          const fallbackUrl = 'https://cdn.jsdelivr.net/gh/googlefonts/noto-cjk@main/Sans/OTF/TraditionalChinese/NotoSansCJKtc-Bold.otf';
          const resp = await fetch(fallbackUrl);
          if (resp.ok) fontBuffer = await resp.arrayBuffer();
        } catch (err) {
          console.warn('雲端字型檔下載受限，改用預設幾何外框轉換', err);
        }
      }

      if (fontBuffer) {
        const font = opentype.parse(fontBuffer);
        const fontSize = tObj.fontSize || 36;
        const ls = tObj.letterSpacing || 0;
        const textStr = tObj.text || 'Text';
        let svgPathD = '';
        let bbox = { x1: tObj.x, y1: tObj.y, x2: tObj.x + fontSize, y2: tObj.y + fontSize };

        if (tObj.writingMode === 'vertical-rl') {
          const combinedPath = new opentype.Path();
          let currY = tObj.y + fontSize * 0.85;
          for (const char of Array.from(textStr)) {
            const charAdvance = font.getAdvanceWidth(char, fontSize);
            const offsetX = tObj.x - charAdvance / 2;
            const charPath = font.getPath(char, offsetX, currY, fontSize);
            combinedPath.extend(charPath);
            currY += fontSize * 1.1 + ls;
          }
          svgPathD = combinedPath.toPathData(2);
          bbox = combinedPath.getBoundingBox();
        } else {
          const otPath = font.getPath(textStr, tObj.x, tObj.y, fontSize, { letterSpacing: ls / fontSize });
          svgPathD = otPath.toPathData(2);
          bbox = otPath.getBoundingBox();
        }

        const outlineShape = {
          id: this.vs.genId('path'),
          type: 'path',
          name: `外框文字: ${textStr.slice(0, 8)}`,
          rawD: svgPathD,
          cachedBBox: {
            x: bbox.x1, y: bbox.y1,
            width: Math.max(1, bbox.x2 - bbox.x1),
            height: Math.max(1, bbox.y2 - bbox.y1)
          },
          closed: true,
          fill: tObj.fill,
          stroke: tObj.stroke,
          strokeWidth: tObj.strokeWidth,
          fillRule: 'nonzero',
          opacity: tObj.opacity ?? 1,
          dashed: false, visible: true, locked: false
        };

        const idx = s.shapes.findIndex(item => item.id === tObj.id);
        s.shapes.splice(idx, 1, outlineShape);
        s.selectedIds = [outlineShape.id];
      } else {
        alert('無法取得此字型的原始向量輪廓檔，建議先透過「+ 匯入字型檔」載入 .ttf / .otf 字型後再建立外框！');
        return;
      }
    }

    this.vs.pushHistory();
    this.vs.renderAll();
  },

  // 讀取電腦本地已安裝字體並儲存 FontData 供即時註冊與轉外框
  async loadLocalSystemFonts() {
    if (!('queryLocalFonts' in window)) {
      alert('您目前的瀏覽器不支援直接讀取本機系統字體清單（建議使用最新版 Chrome 或 Edge），或請直接點擊右側「+ 匯入字型檔」載入電腦裡的 .ttf / .otf 檔案！');
      return;
    }
    try {
      const fonts = await window.queryLocalFonts();
      const optGroup = document.getElementById('optGroupLocalFonts');
      optGroup.innerHTML = '';
      this.localFontObjects = {};
      const seen = new Set();

      fonts.forEach(f => {
        const displayName = f.fullName || f.family;
        const uniqueKey = f.postscriptName || displayName;
        if (seen.has(uniqueKey)) return;
        seen.add(uniqueKey);

        this.localFontObjects[uniqueKey] = f;
        const opt = document.createElement('option');
        opt.value = `"${uniqueKey}", "${f.family}", sans-serif`;
        opt.textContent = `${displayName} (本機)`;
        optGroup.appendChild(opt);
      });
      alert(`已成功讀取 ${seen.size} 款電腦本機字體！選取後將自動載入真實字型外觀。`);
    } catch (err) {
      alert('讀取本機字體需要您的授權允許，請在瀏覽器上方彈出提示時點擊「允許」。');
    }
  },

  // 匯入自訂字型檔 (.ttf / .otf / .woff)
  importCustomFontFile(file) {
    const reader = new FileReader();
    reader.onload = async (ev) => {
      const buffer = ev.target.result;
      const fontName = file.name.replace(/\.[^/.]+$/, '');
      try {
        const fontFace = new FontFace(fontName, buffer);
        await fontFace.load();
        document.fonts.add(fontFace);
        this.customFontBuffers[fontName] = buffer;

        const group = document.getElementById('optGroupCustomFonts');
        const opt = document.createElement('option');
        opt.value = `"${fontName}", sans-serif`;
        opt.textContent = `${fontName} (自訂匯入)`;
        group.appendChild(opt);

        const sel = document.getElementById('selFontFamily');
        sel.value = opt.value;
        sel.dispatchEvent(new Event('change'));
        alert(`已將「${fontName}」加入字體資料庫，並支援直接轉為向量外框！`);
      } catch (err) {
        alert('字型檔解析失敗，請確認檔案為有效的 .ttf / .otf / .woff 格式。');
      }
    };
    reader.readAsArrayBuffer(file);
  },

  syncUI(firstShape) {
    if (!firstShape || firstShape.type !== 'text') return;
    document.getElementById('inpTextContent').value = firstShape.text || '';
    document.getElementById('selFontFamily').value = firstShape.fontFamily || "'Noto Sans TC', sans-serif";
    document.getElementById('inpFontSize').value = firstShape.fontSize || 32;
    document.getElementById('selFontWeight').value = firstShape.fontWeight || '400';
    document.getElementById('inpLetterSpacing').value = firstShape.letterSpacing || 0;

    const wm = firstShape.writingMode || 'horizontal-tb';
    document.querySelectorAll('[data-writingmode]').forEach(btn => {
      btn.classList.toggle('active-mini', btn.dataset.writingmode === wm);
    });
  },

  bindEvents() {
    const updateSelectedText = (fn) => {
      const s = this.vs.state;
      let changed = false;
      s.selectedIds.forEach(id => {
        const obj = s.shapes.find(item => item.id === id);
        if (obj && obj.type === 'text') { fn(obj); changed = true; }
      });
      if (changed) { this.vs.renderAll(); }
    };

    document.getElementById('inpTextContent').addEventListener('input', (e) => {
      updateSelectedText(obj => { obj.text = e.target.value; obj.name = `文字: ${e.target.value.slice(0, 10)}`; });
    });

    document.getElementById('selFontFamily').addEventListener('change', async (e) => {
      const val = e.target.value;
      updateSelectedText(obj => { obj.fontFamily = val; });
      await this.ensureFontReady(val);
      this.vs.pushHistory();
    });

    document.getElementById('inpFontSize').addEventListener('change', (e) => {
      const sz = Math.max(6, parseInt(e.target.value, 10) || 32);
      updateSelectedText(obj => { obj.fontSize = sz; });
      this.vs.pushHistory();
    });

    document.getElementById('selFontWeight').addEventListener('change', (e) => {
      updateSelectedText(obj => { obj.fontWeight = e.target.value; });
      this.vs.pushHistory();
    });

    document.getElementById('inpLetterSpacing').addEventListener('change', (e) => {
      const ls = parseFloat(e.target.value) || 0;
      updateSelectedText(obj => { obj.letterSpacing = ls; });
      this.vs.pushHistory();
    });

    document.querySelectorAll('[data-textalign]').forEach(btn => {
      btn.addEventListener('click', () => {
        updateSelectedText(obj => { obj.textAnchor = btn.dataset.textalign; });
        this.vs.pushHistory();
      });
    });

    document.querySelectorAll('[data-writingmode]').forEach(btn => {
      btn.addEventListener('click', () => {
        const mode = btn.dataset.writingmode;
        document.querySelectorAll('[data-writingmode]').forEach(b => b.classList.remove('active-mini'));
        btn.classList.add('active-mini');

        updateSelectedText(obj => {
          obj.writingMode = mode;
          if (mode === 'vertical-rl') obj.pathRefId = null;
        });
        this.vs.pushHistory();
      });
    });

    document.getElementById('btnTextPathOffset').addEventListener('click', () => {
      updateSelectedText(obj => {
        if (obj.pathRefId) obj.pathOffset = ((obj.pathOffset || 0) + 10) % 100;
      });
      this.vs.pushHistory();
    });

    document.getElementById('btnTextOnPath').addEventListener('click', () => this.bindSelectedTextToPath());
    document.getElementById('btnCreateOutlines').addEventListener('click', () => this.convertTextToOutlines());
    document.getElementById('btnLoadLocalFonts').addEventListener('click', () => this.loadLocalSystemFonts());

    document.getElementById('btnImportFontFile').addEventListener('click', () => {
      document.getElementById('fontFileInput').click();
    });
    document.getElementById('fontFileInput').addEventListener('change', (e) => {
      if (e.target.files[0]) this.importCustomFontFile(e.target.files[0]);
      e.target.value = '';
    });
  }
};
