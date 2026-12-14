// ===== 專業文字排版、畫布原地編輯（直排字距/欄距精準對齊、Alt+Enter 換欄/換行、Enter 退出）模組 (typography.js) =====
window.VS.modules.typography = {
  loadedGoogleFonts: new Set(),
  customFontBuffers: {},
  localFontObjects: {},
  previewOriginalFont: null,
  lastPreviewValue: null,
  activeInlineEditor: null,

  FONT_DB_NAME: 'VectorStudioFontsDB',
  FONT_STORE_NAME: 'custom_fonts',

  builtInFontCatalog: [
    // --- 書法與手寫類 (繁中適用) ---
    {
      group: '書法毛筆與手寫類 (免費商用)',
      label: '霞鶩文楷繁體 (手寫楷書)',
      value: "'LXGW WenKai TC', cursive",
      slug: 'LXGW+WenKai+TC',
      rawUrl: 'https://cdn.jsdelivr.net/gh/lxgw/LxgwWenKaiTC@main/fonts/TTF/LXGWWenKaiTC-Regular.ttf'
    },
    {
      group: '書法毛筆與手寫類 (免費商用)',
      label: 'Klee One 日系手寫楷體 (硬筆手寫)',
      value: "'Klee One', cursive",
      slug: 'Klee+One:wght@400;600',
      rawUrl: 'https://cdn.jsdelivr.net/gh/fontworks-fonts/Klee@master/fonts/ttf/KleeOne-Regular.ttf'
    },
    {
      group: '書法毛筆與手寫類 (免費商用)',
      label: 'Yuji Syuku 佑字肅 (傳統毛筆書法)',
      value: "'Yuji Syuku', serif",
      slug: 'Yuji+Syuku',
      rawUrl: 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/yujisyuku/YujiSyuku-Regular.ttf'
    },
    {
      group: '書法毛筆與手寫類 (免費商用)',
      label: 'Yuji Mai 佑字舞 (行草飛白書法)',
      value: "'Yuji Mai', serif",
      slug: 'Yuji+Mai',
      rawUrl: 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/yujimai/YujiMai-Regular.ttf'
    },
    {
      group: '書法毛筆與手寫類 (免費商用)',
      label: 'Yuji Boku 佑字墨 (豪邁濃墨書法)',
      value: "'Yuji Boku', serif",
      slug: 'Yuji+Boku',
      rawUrl: 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/yujiboku/YujiBoku-Regular.ttf'
    },
    {
      group: '書法毛筆與手寫類 (免費商用)',
      label: 'Shippori Mincho 築紫明朝 (古籍雕版體)',
      value: "'Shippori Mincho', serif",
      slug: 'Shippori+Mincho:wght@400;700',
      rawUrl: 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/shipporimincho/ShipporiMincho-Regular.ttf'
    },
    {
      group: '書法毛筆與手寫類 (免費商用)',
      label: 'Kaisei Tokumin 解星特明 (筆鋒明朝體)',
      value: "'Kaisei Tokumin', serif",
      slug: 'Kaisei+Tokumin:wght@400;700',
      rawUrl: 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/kaiseitokumin/KaiseiTokumin-Regular.ttf'
    },
    {
      group: '書法毛筆與手寫類 (免費商用)',
      label: 'Potta One (趣味粗筆 POP 手繪體)',
      value: "'Potta One', cursive",
      slug: 'Potta+One',
      rawUrl: 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/pottaone/PottaOne-Regular.ttf'
    },
    {
      group: '書法毛筆與手寫類 (免費商用)',
      label: 'Hachi Maru Pop (可愛圓潤手寫體)',
      value: "'Hachi Maru Pop', cursive",
      slug: 'Hachi+Maru+Pop',
      rawUrl: 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/hachimarupop/HachiMaruPop-Regular.ttf'
    },

    // --- 經典繁中黑體 / 明體 / 圓體 ---
    {
      group: '繁體中文黑體 / 明體 / 圓體 (免費商用)',
      label: '思源黑體 (Noto Sans TC)',
      value: "'Noto Sans TC', sans-serif",
      slug: 'Noto+Sans+TC:wght@400;700',
      rawUrl: 'https://cdn.jsdelivr.net/gh/googlefonts/noto-cjk@main/Sans/OTF/TraditionalChinese/NotoSansCJKtc-Regular.otf'
    },
    {
      group: '繁體中文黑體 / 明體 / 圓體 (免費商用)',
      label: '思源宋體 (Noto Serif TC)',
      value: "'Noto Serif TC', serif",
      slug: 'Noto+Serif+TC:wght@400;700',
      rawUrl: 'https://cdn.jsdelivr.net/gh/googlefonts/noto-cjk@main/Serif/OTF/TraditionalChinese/NotoSerifCJKtc-Regular.otf'
    },
    {
      group: '繁體中文黑體 / 明體 / 圓體 (免費商用)',
      label: '朱古力黑體 (Chocolate Classical Sans)',
      value: "'Chocolate Classical Sans', sans-serif",
      slug: 'Chocolate+Classical+Sans',
      rawUrl: 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/chocolateclassicalsans/ChocolateClassicalSans-Regular.ttf'
    },
    {
      group: '繁體中文黑體 / 明體 / 圓體 (免費商用)',
      label: '仙人掌明體 (Cactus Classical Serif)',
      value: "'Cactus Classical Serif', serif",
      slug: 'Cactus+Classical+Serif',
      rawUrl: 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/cactusclassicalserif/CactusClassicalSerif-Regular.ttf'
    },
    {
      group: '繁體中文黑體 / 明體 / 圓體 (免費商用)',
      label: 'Zen 圓體 (Zen Maru Gothic)',
      value: "'Zen Maru Gothic', sans-serif",
      slug: 'Zen+Maru+Gothic:wght@400;700',
      rawUrl: 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/zenmarugothic/ZenMaruGothic-Regular.ttf'
    },
    {
      group: '繁體中文黑體 / 明體 / 圓體 (免費商用)',
      label: 'Dela 超粗黑體 (海報標題大字)',
      value: "'Dela Gothic One', sans-serif",
      slug: 'Dela+Gothic+One',
      rawUrl: 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/delagothicone/DelaGothicOne-Regular.ttf'
    },

    // --- 系統內建繁中字體 ---
    { group: '系統內建中文字體', label: '標楷體 (DFKai-SB)', value: "'DFKai-SB', 'BiauKai', serif", slug: null, systemAliases: ['DFKai-SB', 'BiauKai', '標楷體'] },
    { group: '系統內建中文字體', label: '微軟正黑體 (Microsoft JhengHei)', value: "'Microsoft JhengHei', sans-serif", slug: null, systemAliases: ['Microsoft JhengHei', 'MicrosoftJhengHei', '微軟正黑體'] },
    { group: '系統內建中文字體', label: '新細明體 (PMingLiU)', value: "'PMingLiU', serif", slug: null, systemAliases: ['PMingLiU', 'MingLiU', '新細明體'] },

    // --- 英數設計字體 ---
    {
      group: '英數設計字型 (免費商用)',
      label: 'Montserrat (現代幾何無襯線)',
      value: "'Montserrat', sans-serif",
      slug: 'Montserrat:wght@400;700',
      rawUrl: 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/montserrat/Montserrat%5Bwght%5D.ttf'
    },
    {
      group: '英數設計字型 (免費商用)',
      label: 'Playfair Display (精品雜誌襯線)',
      value: "'Playfair Display', serif",
      slug: 'Playfair+Display:wght@400;700',
      rawUrl: 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/playfairdisplay/PlayfairDisplay%5Bwght%5D.ttf'
    },
    {
      group: '英數設計字型 (免費商用)',
      label: 'Bebas Neue (海報窄高大標題)',
      value: "'Bebas Neue', sans-serif",
      slug: 'Bebas+Neue',
      rawUrl: 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/bebasneue/BebasNeue-Regular.ttf'
    }
  ],

  dynamicFontItems: [],

  init(vs) {
    this.vs = vs;
    this.renderFontDropdown();
    this.bindEvents();
    this.ensureFontReady("'Noto Sans TC', sans-serif");

    if (document.fonts && document.fonts.addEventListener) {
      document.fonts.addEventListener('loadingdone', () => {
        if (this.vs && !this.activeInlineEditor) this.vs.renderArtwork();
      });
    }

    this.restoreSavedCustomFonts().catch(err => console.warn('還原字體庫略過:', err));
  },

  cleanupStaleInlineEditors() {
    document.querySelectorAll('.vs-inline-text-editor').forEach(el => el.remove());
  },

startInlineTextEdit(textObj) {
    if (!textObj || textObj.type !== 'text' || textObj.locked) return;
    if (this.activeInlineEditor && this.activeInlineEditor.textId === textObj.id) return;

    this.closeInlineTextEdit(true);
    this.cleanupStaleInlineEditors();

    const s = this.vs.state;
    const viewport = this.vs.dom.viewport;
    const svg = this.vs.dom.svg;
    if (!viewport || !svg) return;

    viewport.style.position = 'relative';
    s.selectedIds = [textObj.id];
    this.vs.renderAll();

    // 直接讀取底層 SVG 文字在畫面上的真實像素座標，確保編輯框與文字 100% 重疊不分離
    const svgTextEl = this.vs.dom.artworkLayer.querySelector(`[data-id="${textObj.id}"]`);
    const vpRect = viewport.getBoundingClientRect();
    let realLeft = null, realTop = null, realWidth = null, realHeight = null;
    if (svgTextEl) {
      const tRect = svgTextEl.getBoundingClientRect();
      if (tRect.width > 0 && tRect.height > 0) {
        realLeft = tRect.left - vpRect.left;
        realTop = tRect.top - vpRect.top;
        realWidth = tRect.width;
        realHeight = tRect.height;
      }
    }

    // 取得真實座標後，再設定 activeInlineEditor 並隱藏底層 SVG 文字避免重影
    this.activeInlineEditor = { textId: textObj.id, commit: () => {} };
    if (svgTextEl) svgTextEl.style.visibility = 'hidden';

    const svgRect = svg.getBoundingClientRect();
    const offsetX = svgRect.left - vpRect.left;
    const offsetY = svgRect.top - vpRect.top;

    const origText = (textObj.text !== undefined && textObj.text !== null) ? String(textObj.text) : '';
    const isVertical = textObj.writingMode === 'vertical-rl';

    const editor = document.createElement('div');
    editor.className = 'vs-inline-text-editor';
    editor.setAttribute('contenteditable', 'true');
    editor.setAttribute('spellcheck', 'false');
    editor.innerText = origText;

    const updateEditorGeometry = (useInitialRealRect = false) => {
      const bbox = this.vs.getShapeBBox(textObj);
      const fs = textObj.fontSize || 32;
      const ls = textObj.letterSpacing || 0;
      const lh = Math.max(1.0, textObj.lineHeight || 1.25);
      const scaledFs = Math.max(12, fs * s.zoom);

      const leftPx = (useInitialRealRect && realLeft !== null)
        ? realLeft
        : (offsetX + s.panX + bbox.x * s.zoom);
      const topPx = (useInitialRealRect && realTop !== null)
        ? realTop
        : (offsetY + s.panY + bbox.y * s.zoom);

      if (isVertical) {
        const compensatedVerticalSpacing = Math.max(0, (0.12 * fs + ls) * s.zoom);
        const colW = ((useInitialRealRect && realWidth !== null) ? Math.round(realWidth) : Math.round(bbox.width * s.zoom)) + 8;
        const colH = Math.max(scaledFs * 2, ((useInitialRealRect && realHeight !== null) ? Math.round(realHeight) : Math.round(bbox.height * s.zoom)) + 8);
        const rightEdgePx = leftPx + colW;

        editor.style.left = `${rightEdgePx - colW}px`;
        editor.style.top = `${topPx - 2}px`;
        editor.style.width = `${colW}px`;
        editor.style.minWidth = `${colW}px`;
        editor.style.height = `${colH}px`;
        editor.style.minHeight = `${colH}px`;
        editor.style.letterSpacing = `${compensatedVerticalSpacing}px`;
      } else {
        const boxW = Math.max(scaledFs * 1.5, ((useInitialRealRect && realWidth !== null) ? Math.round(realWidth) : Math.round(bbox.width * s.zoom)) + 12);
        const boxH = Math.max(scaledFs * 1.25, ((useInitialRealRect && realHeight !== null) ? Math.round(realHeight) : Math.round(bbox.height * s.zoom)) + 6);

        editor.style.left = `${leftPx - 2}px`;
        editor.style.top = `${topPx - 2}px`;
        editor.style.width = `${boxW}px`;
        editor.style.minWidth = `${boxW}px`;
        editor.style.height = `${boxH}px`;
        editor.style.minHeight = `${boxH}px`;
        editor.style.letterSpacing = `${ls * s.zoom}px`;
      }

      editor.style.fontSize = `${scaledFs}px`;
      editor.style.lineHeight = `${lh}`;
    };

    editor.style.cssText = `
      position: absolute;
      box-sizing: border-box;
      display: block;
      font-family: ${textObj.fontFamily || "'Noto Sans TC', sans-serif"};
      font-weight: ${textObj.fontWeight || '400'};
      writing-mode: ${isVertical ? 'vertical-rl' : 'horizontal-tb'};
      -webkit-writing-mode: ${isVertical ? 'vertical-rl' : 'horizontal-tb'};
      text-orientation: upright;
      -webkit-text-orientation: upright;
      text-align: ${isVertical ? 'start' : (textObj.textAnchor === 'middle' ? 'center' : (textObj.textAnchor === 'end' ? 'right' : 'left'))};
      color: ${textObj.fill && textObj.fill !== 'none' ? textObj.fill : '#111111'};
      caret-color: #2680eb;
      background: transparent;
      border: 1.5px dashed #2680eb;
      border-radius: 2px;
      padding: 2px 3px;
      margin: 0;
      outline: none;
      z-index: 9999;
      cursor: text;
      user-select: text !important;
      -webkit-user-select: text !important;
      white-space: pre;
      overflow: visible;
    `;

    updateEditorGeometry(true);
    viewport.appendChild(editor);

    editor.focus();
    try {
      const range = document.createRange();
      range.selectNodeContents(editor);
      range.collapse(false);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    } catch (_) {}

    const readPlainText = () => {
      return editor.innerText.replace(/\r\n/g, '\n').replace(/\n$/, '');
    };

    let isFinishing = false;
    const commit = (saveChanges) => {
      if (isFinishing || !this.activeInlineEditor) return;
      isFinishing = true;
      this.activeInlineEditor = null;
      document.removeEventListener('mousedown', onOutsideMouseDown, true);

      if (saveChanges) {
        const currentVal = readPlainText();
        const finalVal = currentVal === '' ? origText : currentVal;
        textObj.text = finalVal;
        textObj.name = `文字: ${finalVal.replace(/\r?\n/g, ' ').slice(0, 12)}`;
        const inpContent = document.getElementById('inpTextContent');
        if (inpContent) inpContent.value = finalVal;
        if (finalVal !== origText) {
          this.vs.pushHistory();
        }
      } else {
        textObj.text = origText;
      }

      editor.remove();
      this.cleanupStaleInlineEditors();
      this.vs.renderAll();
    };

    const onOutsideMouseDown = (e) => {
      if (e.target === editor || editor.contains(e.target)) return;
      commit(true);
    };
    const outsideTimer = setTimeout(() => {
      if (this.activeInlineEditor && this.activeInlineEditor.textId === textObj.id) {
        document.addEventListener('mousedown', onOutsideMouseDown, true);
      }
    }, 60);

    editor.addEventListener('input', () => {
      const val = readPlainText();
      textObj.text = val;
      textObj.name = `文字: ${val.replace(/\r?\n/g, ' ').slice(0, 12)}`;
      const inpContent = document.getElementById('inpTextContent');
      if (inpContent) inpContent.value = val;
      if (this.vs.modules.tools) this.vs.modules.tools.renderOverlays();
      updateEditorGeometry(false);
    });

    editor.addEventListener('paste', (e) => {
      e.preventDefault();
      const plain = (e.clipboardData || window.clipboardData).getData('text/plain');
      document.execCommand('insertText', false, plain);
    });

    editor.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.isComposing || e.keyCode === 229) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        clearTimeout(outsideTimer);
        commit(false);
        return;
      }

      if (e.key === 'Enter') {
        e.preventDefault();
        if (e.altKey) {
          document.execCommand('insertText', false, '\n');
        } else {
          clearTimeout(outsideTimer);
          commit(true);
        }
      }
    });

    editor.addEventListener('mousedown', (e) => e.stopPropagation());
    editor.addEventListener('mousemove', (e) => e.stopPropagation());
    editor.addEventListener('mouseup', (e) => e.stopPropagation());
    editor.addEventListener('dblclick', (e) => e.stopPropagation());

    this.activeInlineEditor = { textId: textObj.id, commit };
  },

    const vpRect = viewport.getBoundingClientRect();
    const svgRect = svg.getBoundingClientRect();
    const offsetX = svgRect.left - vpRect.left;
    const offsetY = svgRect.top - vpRect.top;

    const origText = (textObj.text !== undefined && textObj.text !== null) ? String(textObj.text) : '';
    const isVertical = textObj.writingMode === 'vertical-rl';

    const editor = document.createElement('div');
    editor.className = 'vs-inline-text-editor';
    editor.setAttribute('contenteditable', 'true');
    editor.setAttribute('spellcheck', 'false');
    editor.innerText = origText;

    const updateEditorGeometry = () => {
      const bbox = this.vs.getShapeBBox(textObj);
      const fs = textObj.fontSize || 32;
      const ls = textObj.letterSpacing || 0;
      const lh = Math.max(1.0, textObj.lineHeight || 1.25);
      const scaledFs = Math.max(12, fs * s.zoom);

      const leftPx = offsetX + s.panX + bbox.x * s.zoom;
      const topPx = offsetY + s.panY + bbox.y * s.zoom;

      if (isVertical) {
        // 補償垂直字距為 (0.12 * fs + ls) * zoom，使編輯層字元垂直步距與 SVG 的 1.12*fs + ls 一致、不擠壓重疊
        const compensatedVerticalSpacing = Math.max(0, (0.12 * fs + ls) * s.zoom);
        const colW = Math.round(bbox.width * s.zoom) + 8;
        const colH = Math.max(scaledFs * 2, Math.round(bbox.height * s.zoom) + 8);
        const rightEdgePx = offsetX + s.panX + (bbox.x + bbox.width) * s.zoom + 4;

        editor.style.left = `${rightEdgePx - colW}px`;
        editor.style.top = `${topPx - 2}px`;
        editor.style.width = `${colW}px`;
        editor.style.minWidth = `${colW}px`;
        editor.style.height = `${colH}px`;
        editor.style.minHeight = `${colH}px`;
        editor.style.letterSpacing = `${compensatedVerticalSpacing}px`;
      } else {
        const boxW = Math.max(scaledFs * 1.5, Math.round(bbox.width * s.zoom) + 12);
        const boxH = Math.max(scaledFs * 1.25, Math.round(bbox.height * s.zoom) + 6);

        editor.style.left = `${leftPx - 2}px`;
        editor.style.top = `${topPx - 2}px`;
        editor.style.width = `${boxW}px`;
        editor.style.minWidth = `${boxW}px`;
        editor.style.height = `${boxH}px`;
        editor.style.minHeight = `${boxH}px`;
        editor.style.letterSpacing = `${ls * s.zoom}px`;
      }

      editor.style.fontSize = `${scaledFs}px`;
      editor.style.lineHeight = `${lh}`;
    };

    editor.style.cssText = `
      position: absolute;
      box-sizing: border-box;
      display: block;
      font-family: ${textObj.fontFamily || "'Noto Sans TC', sans-serif"};
      font-weight: ${textObj.fontWeight || '400'};
      writing-mode: ${isVertical ? 'vertical-rl' : 'horizontal-tb'};
      -webkit-writing-mode: ${isVertical ? 'vertical-rl' : 'horizontal-tb'};
      text-orientation: upright;
      -webkit-text-orientation: upright;
      text-align: ${isVertical ? 'start' : (textObj.textAnchor === 'middle' ? 'center' : (textObj.textAnchor === 'end' ? 'right' : 'left'))};
      color: ${textObj.fill && textObj.fill !== 'none' ? textObj.fill : '#111111'};
      caret-color: #2680eb;
      background: transparent;
      border: 1.5px dashed #2680eb;
      border-radius: 2px;
      padding: 2px 3px;
      margin: 0;
      outline: none;
      z-index: 9999;
      cursor: text;
      user-select: text !important;
      -webkit-user-select: text !important;
      white-space: pre;
      overflow: visible;
    `;

    updateEditorGeometry();
    viewport.appendChild(editor);

    editor.focus();
    try {
      const range = document.createRange();
      range.selectNodeContents(editor);
      range.collapse(false);
      const sel = window.getSelection();
      sel.removeAllRanges();
      sel.addRange(range);
    } catch (_) {}

    const readPlainText = () => {
      return editor.innerText.replace(/\r\n/g, '\n').replace(/\n$/, '');
    };

    let isFinishing = false;
    const commit = (saveChanges) => {
      if (isFinishing || !this.activeInlineEditor) return;
      isFinishing = true;
      this.activeInlineEditor = null;
      document.removeEventListener('mousedown', onOutsideMouseDown, true);

      if (saveChanges) {
        const currentVal = readPlainText();
        const finalVal = currentVal === '' ? origText : currentVal;
        textObj.text = finalVal;
        textObj.name = `文字: ${finalVal.replace(/\r?\n/g, ' ').slice(0, 12)}`;
        const inpContent = document.getElementById('inpTextContent');
        if (inpContent) inpContent.value = finalVal;
        if (finalVal !== origText) {
          this.vs.pushHistory();
        }
      } else {
        textObj.text = origText;
      }

      editor.remove();
      this.cleanupStaleInlineEditors();
      this.vs.renderAll();
    };

    const onOutsideMouseDown = (e) => {
      if (e.target === editor || editor.contains(e.target)) return;
      commit(true);
    };
    const outsideTimer = setTimeout(() => {
      if (this.activeInlineEditor && this.activeInlineEditor.textId === textObj.id) {
        document.addEventListener('mousedown', onOutsideMouseDown, true);
      }
    }, 60);

    editor.addEventListener('input', () => {
      const val = readPlainText();
      textObj.text = val;
      textObj.name = `文字: ${val.replace(/\r?\n/g, ' ').slice(0, 12)}`;
      const inpContent = document.getElementById('inpTextContent');
      if (inpContent) inpContent.value = val;
      if (this.vs.modules.tools) this.vs.modules.tools.renderOverlays();
      updateEditorGeometry();
    });

    editor.addEventListener('paste', (e) => {
      e.preventDefault();
      const plain = (e.clipboardData || window.clipboardData).getData('text/plain');
      document.execCommand('insertText', false, plain);
    });

    editor.addEventListener('keydown', (e) => {
      e.stopPropagation();
      if (e.isComposing || e.keyCode === 229) return;

      if (e.key === 'Escape') {
        e.preventDefault();
        clearTimeout(outsideTimer);
        commit(false);
        return;
      }

      if (e.key === 'Enter') {
        e.preventDefault();
        if (e.altKey) {
          document.execCommand('insertText', false, '\n');
        } else {
          clearTimeout(outsideTimer);
          commit(true);
        }
      }
    });

    editor.addEventListener('mousedown', (e) => e.stopPropagation());
    editor.addEventListener('mousemove', (e) => e.stopPropagation());
    editor.addEventListener('mouseup', (e) => e.stopPropagation());
    editor.addEventListener('dblclick', (e) => e.stopPropagation());

    this.activeInlineEditor = { textId: textObj.id, commit };
  },

  closeInlineTextEdit(saveChanges = true) {
    if (this.activeInlineEditor) {
      this.activeInlineEditor.commit(saveChanges);
    }
  },

  // ===== IndexedDB 永久字體庫操作 =====
  openFontDB() {
    return new Promise((resolve, reject) => {
      if (!window.indexedDB) {
        reject(new Error('瀏覽器不支援 IndexedDB'));
        return;
      }
      const req = indexedDB.open(this.FONT_DB_NAME, 1);
      req.onupgradeneeded = (e) => {
        const db = e.target.result;
        if (!db.objectStoreNames.contains(this.FONT_STORE_NAME)) {
          db.createObjectStore(this.FONT_STORE_NAME, { keyPath: 'name' });
        }
      };
      req.onsuccess = () => resolve(req.result);
      req.onerror = () => reject(req.error);
    });
  },

  async saveCustomFontToDB(fontName, buffer, safeFamily) {
    try {
      const db = await this.openFontDB();
      return await new Promise((resolve, reject) => {
        const tx = db.transaction(this.FONT_STORE_NAME, 'readwrite');
        tx.objectStore(this.FONT_STORE_NAME).put({
          name: fontName,
          safeFamily: safeFamily,
          buffer: buffer,
          savedAt: Date.now()
        });
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      });
    } catch (err) {
      console.warn('字型寫入 IndexedDB 失敗:', err);
    }
  },

  async deleteCustomFontFromDB(fontName) {
    try {
      const db = await this.openFontDB();
      await new Promise((resolve, reject) => {
        const tx = db.transaction(this.FONT_STORE_NAME, 'readwrite');
        tx.objectStore(this.FONT_STORE_NAME).delete(fontName);
        tx.oncomplete = () => resolve(true);
        tx.onerror = () => reject(tx.error);
      });
    } catch (err) {
      console.warn('從 IndexedDB 刪除字型失敗:', err);
    }

    const target = this.dynamicFontItems.find(i => i.isCustom && i.fontName === fontName);
    if (target && target.safeFamily) delete this.customFontBuffers[target.safeFamily];
    delete this.customFontBuffers[fontName];

    this.dynamicFontItems = this.dynamicFontItems.filter(
      item => !(item.isCustom && item.fontName === fontName)
    );
    this.renderFontDropdown();
  },

  async restoreSavedCustomFonts() {
    const db = await this.openFontDB();
    const records = await new Promise((resolve, reject) => {
      const tx = db.transaction(this.FONT_STORE_NAME, 'readonly');
      const req = tx.objectStore(this.FONT_STORE_NAME).getAll();
      req.onsuccess = () => resolve(req.result || []);
      req.onerror = () => reject(req.error);
    });

    if (!records || records.length === 0) return;
    records.sort((a, b) => (b.savedAt || 0) - (a.savedAt || 0));

    const restoredItems = [];
    for (const rec of records) {
      const safeFamily = rec.safeFamily || `custom_font_${rec.savedAt || Date.now()}`;
      try {
        const blobUrl = URL.createObjectURL(new Blob([rec.buffer]));
        const fontFace = new FontFace(safeFamily, `url(${blobUrl})`);
        await fontFace.load();
        document.fonts.add(fontFace);
      } catch (fontErr) {
        console.warn(`自訂字型「${rec.name}」僅啟用向量外框模式:`, fontErr);
      }

      this.customFontBuffers[safeFamily] = rec.buffer;
      this.customFontBuffers[rec.name] = rec.buffer;

      restoredItems.push({
        group: '自訂匯入字體庫 (已永久保存)',
        label: `${rec.name} (自訂)`,
        value: `"${safeFamily}", sans-serif`,
        slug: null,
        isCustom: true,
        fontName: rec.name,
        safeFamily: safeFamily
      });
    }

    if (restoredItems.length > 0) {
      const nonCustom = this.dynamicFontItems.filter(i => !i.isCustom);
      this.dynamicFontItems = [...restoredItems, ...nonCustom];
      this.renderFontDropdown();

      if (this.vs && !this.activeInlineEditor) {
        this.vs.renderArtwork();
        const first = this.vs.state.shapes.find(item => this.vs.state.selectedIds.includes(item.id));
        if (first) this.syncUI(first);
      }
    }
  },

  async previewFontRow(row) {
    const listEl = document.getElementById('fontDropdownList');
    if (!row || !listEl) return;
    if (this.lastPreviewValue === row.dataset.value) return;
    this.lastPreviewValue = row.dataset.value;

    listEl.querySelectorAll('.font-option-row').forEach(r => r.style.backgroundColor = 'transparent');
    row.style.backgroundColor = '#2680eb';

    const val = row.dataset.value;
    this.applyPreviewFontToSelection(val);
    await this.ensureFontReady(val);
  },

  renderFontDropdown() {
    const listEl = document.getElementById('fontDropdownList');
    const customItems = this.dynamicFontItems.filter(i => i.isCustom);
    const localItems = this.dynamicFontItems.filter(i => !i.isCustom);
    const allItems = [...customItems, ...this.builtInFontCatalog, ...localItems];

    if (listEl) {
      listEl.innerHTML = '';
      let currentGroup = '';

      allItems.forEach(item => {
        if (item.group !== currentGroup) {
          currentGroup = item.group;
          const header = document.createElement('div');
          header.textContent = currentGroup;
          header.style.cssText = 'padding:5px 8px;font-size:10px;color:#888;background:#161616;border-top:1px solid #2e2e2e;border-bottom:1px solid #2e2e2e;position:sticky;top:0;z-index:2;';
          listEl.appendChild(header);
        }

        const row = document.createElement('div');
        row.className = 'font-option-row';
        row.dataset.value = item.value;
        row.dataset.label = item.label;
        row.style.cssText = `padding:6px 10px;font-size:13px;color:#eee;cursor:pointer;font-family:${item.value};display:flex;align-items:center;justify-content:space-between;gap:6px;`;

        const labelSpan = document.createElement('span');
        labelSpan.textContent = item.label;
        labelSpan.style.cssText = 'overflow:hidden;text-overflow:ellipsis;white-space:nowrap;flex:1;pointer-events:none;';
        row.appendChild(labelSpan);

        if (item.isCustom && item.fontName) {
          const delBtn = document.createElement('button');
          delBtn.type = 'button';
          delBtn.textContent = '✕';
          delBtn.title = `從永久字體庫移除「${item.fontName}」`;
          delBtn.style.cssText = 'background:transparent;border:none;color:#ff6b6b;font-size:11px;cursor:pointer;padding:2px 4px;border-radius:3px;flex-shrink:0;';
          delBtn.addEventListener('click', async (e) => {
            e.stopPropagation();
            if (confirm(`確定要從永久字體庫刪除「${item.fontName}」嗎？`)) {
              await this.deleteCustomFontFromDB(item.fontName);
            }
          });
          row.appendChild(delBtn);
        }

        row.addEventListener('mousemove', () => this.previewFontRow(row));
        row.addEventListener('mouseenter', () => this.previewFontRow(row));

        row.addEventListener('click', async (e) => {
          e.stopPropagation();
          const val = item.value;
          this.previewOriginalFont = null;
          this.lastPreviewValue = null;
          const selEl = document.getElementById('selFontFamily');
          const lblEl = document.getElementById('lblCurrentFont');
          if (selEl) selEl.value = val;
          if (lblEl) {
            lblEl.textContent = item.label;
            lblEl.style.fontFamily = val;
          }
          listEl.style.display = 'none';

          this.applyPreviewFontToSelection(val);
          await this.ensureFontReady(val);
          this.vs.pushHistory();
        });

        listEl.appendChild(row);
      });

      if (!listEl.dataset.scrollBound) {
        listEl.dataset.scrollBound = '1';
        let lastMouseX = 0, lastMouseY = 0;
        listEl.addEventListener('mousemove', (e) => {
          lastMouseX = e.clientX;
          lastMouseY = e.clientY;
        });
        listEl.addEventListener('scroll', () => {
          if (!lastMouseX && !lastMouseY) return;
          const elUnderCursor = document.elementFromPoint(lastMouseX, lastMouseY);
          const targetRow = elUnderCursor ? elUnderCursor.closest('.font-option-row') : null;
          if (targetRow) this.previewFontRow(targetRow);
        });
      }
    }

    const selEl = document.getElementById('selFontFamily');
    if (selEl && selEl.tagName === 'SELECT') {
      const prevVal = selEl.value;
      selEl.innerHTML = '';
      let grpEl = null, grpName = '';
      allItems.forEach(item => {
        if (item.group !== grpName) {
          grpName = item.group;
          grpEl = document.createElement('optgroup');
          grpEl.label = grpName;
          selEl.appendChild(grpEl);
        }
        const opt = document.createElement('option');
        opt.value = item.value;
        opt.textContent = item.label;
        (grpEl || selEl).appendChild(opt);
      });
      if (prevVal) selEl.value = prevVal;
    }
  },

  applyPreviewFontToSelection(fontVal) {
    const s = this.vs.state;
    let targets = s.shapes.filter(item => s.selectedIds.includes(item.id) && item.type === 'text');
    if (targets.length === 0) {
      const lastText = [...s.shapes].reverse().find(item => item.type === 'text');
      if (lastText) {
        s.selectedIds = [lastText.id];
        targets = [lastText];
      }
    }
    if (targets.length > 0) {
      targets.forEach(obj => { obj.fontFamily = fontVal; });
      if (!this.activeInlineEditor) this.vs.renderArtwork();
    }
  },

  async ensureFontReady(fontCssValue) {
    if (!fontCssValue) return;
    const primaryFont = fontCssValue.split(',')[0].replace(/['"]/g, '').trim();
    const matched = this.builtInFontCatalog.find(f => f.value === fontCssValue);
    const slug = matched ? matched.slug : null;

    if (slug) {
      if (!this.loadedGoogleFonts.has(slug)) {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = `https://fonts.googleapis.com/css2?family=${slug}&display=swap`;
        link.onload = () => {
          if (document.fonts && document.fonts.load) {
            document.fonts.load(`32px "${primaryFont}"`).then(() => {
              if (this.vs && !this.activeInlineEditor) this.vs.renderArtwork();
            }).catch(() => {});
          }
        };
        document.head.appendChild(link);
        this.loadedGoogleFonts.add(slug);
      } else if (document.fonts && document.fonts.load) {
        document.fonts.load(`32px "${primaryFont}"`).then(() => {
          if (this.vs && !this.activeInlineEditor) this.vs.renderArtwork();
        }).catch(() => {});
      }
      return;
    }

    const localFontData = this.localFontObjects[primaryFont];
    if (localFontData && !this.customFontBuffers[primaryFont]) {
      try {
        const blob = await localFontData.blob();
        const buffer = await blob.arrayBuffer();
        const blobUrl = URL.createObjectURL(blob);
        const fontFace = new FontFace(primaryFont, `url(${blobUrl})`);
        await fontFace.load();
        document.fonts.add(fontFace);
        this.customFontBuffers[primaryFont] = buffer;
        if (this.vs && !this.activeInlineEditor) this.vs.renderArtwork();
      } catch (err) {
        console.warn('本機字體 Blob 載入失敗:', err);
      }
    }
  },

  ensureGoogleFont(fontCssValue) {
    this.ensureFontReady(fontCssValue);
  },

  async resolveFontBufferForOutline(fontCssValue) {
    const cleanName = (fontCssValue || '').replace(/['"]/g, '').split(',')[0].trim();

    if (this.customFontBuffers[cleanName]) {
      return this.customFontBuffers[cleanName];
    }

    if (this.localFontObjects[cleanName]) {
      try {
        const blob = await this.localFontObjects[cleanName].blob();
        const buf = await blob.arrayBuffer();
        this.customFontBuffers[cleanName] = buf;
        return buf;
      } catch (e) {
        console.warn('本機 FontData 讀取 Blob 失敗:', e);
      }
    }

    const matchedCatalog = this.builtInFontCatalog.find(
      f => f.value === fontCssValue || f.value.split(',')[0].replace(/['"]/g, '').trim() === cleanName
    );

    if (matchedCatalog) {
      if (matchedCatalog.rawUrl) {
        const statusHint = document.getElementById('statusHint');
        const oldHint = statusHint ? statusHint.textContent : '';
        if (statusHint) statusHint.textContent = `正在載入「${matchedCatalog.label}」原始字型輪廓以建立外框...`;

        try {
          const resp = await fetch(matchedCatalog.rawUrl);
          if (resp.ok) {
            const buf = await resp.arrayBuffer();
            this.customFontBuffers[cleanName] = buf;
            return buf;
          }
        } catch (err) {
          console.warn(`下載內建字型輪廓失敗 (${matchedCatalog.rawUrl}):`, err);
        } finally {
          if (statusHint) statusHint.textContent = oldHint;
        }
      }

      if (matchedCatalog.systemAliases && 'queryLocalFonts' in window) {
        try {
          const sysFonts = await window.queryLocalFonts();
          const hit = sysFonts.find(sf =>
            matchedCatalog.systemAliases.some(alias =>
              (sf.family && sf.family.toLowerCase().includes(alias.toLowerCase())) ||
              (sf.fullName && sf.fullName.toLowerCase().includes(alias.toLowerCase())) ||
              (sf.postscriptName && sf.postscriptName.toLowerCase().includes(alias.toLowerCase()))
            )
          );
          if (hit) {
            const blob = await hit.blob();
            const buf = await blob.arrayBuffer();
            this.customFontBuffers[cleanName] = buf;
            return buf;
          }
        } catch (sysErr) {
          console.warn('自動取得系統內建字型檔未授權或失敗:', sysErr);
        }
      }
    }

    return null;
  },

  createTextAt(pt, hitPathId = null) {
    const s = this.vs.state;
    const hitShape = hitPathId ? s.shapes.find(item => item.id === hitPathId) : null;

    // 若點到既有的文字物件，直接進入原地游標編輯模式
    if (hitShape && hitShape.type === 'text') {
      this.startInlineTextEdit(hitShape);
      return;
    }

    // 其餘情況（即使背景有矩形或路徑）一律直接建立一般文字物件並進入編輯
    const created = this.insertNewTextObject(pt, 'Vector Studio 設計', null);
    if (created) {
      this.startInlineTextEdit(created);
    }
  },

  insertNewTextObject(pt, txt, pathRefId = null) {
    const s = this.vs.state;
    const selEl = document.getElementById('selFontFamily');
    const fontFam = (selEl && selEl.value) ? selEl.value : "'Noto Sans TC', sans-serif";
    this.ensureFontReady(fontFam);

    const activeWmBtn = document.querySelector('[data-writingmode].active-mini');
    const writingMode = activeWmBtn ? activeWmBtn.dataset.writingmode : 'horizontal-tb';

    const newText = {
      id: this.vs.genId('text'),
      type: 'text',
      name: `文字: ${txt.replace(/\r?\n/g, ' ').slice(0, 12)}`,
      x: Math.round(pt.x),
      y: Math.round(pt.y),
      text: txt,
      fontFamily: fontFam,
      fontSize: parseInt(document.getElementById('inpFontSize')?.value, 10) || 36,
      fontWeight: document.getElementById('selFontWeight')?.value || '400',
      letterSpacing: parseFloat(document.getElementById('inpLetterSpacing')?.value) || 0,
      lineHeight: parseFloat(document.getElementById('inpLineHeight')?.value) || 1.25,
      textAnchor: 'start',
      writingMode: pathRefId ? 'horizontal-tb' : writingMode,
      pathRefId: pathRefId,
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

    document.querySelector('[data-tab="typography"]')?.click();
    return newText;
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

  getPtsBBox(pts) {
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    pts.forEach(p => {
      if (p.x < minX) minX = p.x;
      if (p.y < minY) minY = p.y;
      if (p.x > maxX) maxX = p.x;
      if (p.y > maxY) maxY = p.y;
    });
    return { x: minX, y: minY, width: maxX - minX, height: maxY - minY, area: (maxX - minX) * (maxY - minY) };
  },

  isBoxInside(inner, outer) {
    return inner.x > outer.x + 0.5 &&
           inner.y > outer.y + 0.5 &&
           (inner.x + inner.width) < (outer.x + outer.width - 0.5) &&
           (inner.y + inner.height) < (outer.y + outer.height - 0.5);
  },

  async convertTextToOutlines() {
    this.closeInlineTextEdit(true);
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

    const newlyCreatedIds = [];

    for (const tObj of textObjs) {
      await this.ensureFontReady(tObj.fontFamily);
      const fontBuffer = await this.resolveFontBufferForOutline(tObj.fontFamily);

      if (!fontBuffer) {
        const displayFont = (tObj.fontFamily || '').split(',')[0].replace(/['"]/g, '').trim();
        alert(`無法自動取得「${displayFont}」的實體向量字型檔。\n\n建議先透過右側「+ 匯入字型檔」載入該字型的 .ttf / .otf 檔案後再按建立外框。`);
        return;
      }

      let font;
      try {
        font = opentype.parse(fontBuffer);
      } catch (parseErr) {
        alert('字型向量輪廓解析失敗，建議重新匯入標準的 .ttf / .otf 字型檔。');
        return;
      }

      const fontSize = tObj.fontSize || 36;
      const ls = tObj.letterSpacing || 0;
      const lh = tObj.lineHeight || 1.25;
      const textStr = (tObj.text !== undefined && tObj.text !== null) ? String(tObj.text) : 'Text';
      const lines = textStr.split(/\r?\n/);

      const charItems = [];
      if (tObj.writingMode === 'vertical-rl') {
        const colStepX = fontSize * lh;
        const rowStepY = fontSize * 1.12 + ls;
        lines.forEach((lineStr, colIdx) => {
          const colX = tObj.x - colIdx * colStepX;
          Array.from(lineStr).forEach((ch, rowIdx) => {
            const charAdvance = font.getAdvanceWidth(ch, fontSize);
            const offsetX = colX - charAdvance / 2;
            const baselineY = tObj.y + fontSize * 0.85 + rowIdx * rowStepY;
            charItems.push({ ch, path: font.getPath(ch, offsetX, baselineY, fontSize) });
          });
        });
      } else {
        const lineStepY = fontSize * lh;
        lines.forEach((lineStr, lineIdx) => {
          const chars = Array.from(lineStr);
          let totalWidth = 0;
          const advances = chars.map((ch, idx) => {
            const adv = font.getAdvanceWidth(ch, fontSize);
            totalWidth += adv + (idx < chars.length - 1 ? ls : 0);
            return adv;
          });

          let cursorX = tObj.x;
          if (tObj.textAnchor === 'middle') cursorX -= totalWidth / 2;
          else if (tObj.textAnchor === 'end') cursorX -= totalWidth;
          const lineY = tObj.y + lineIdx * lineStepY;

          chars.forEach((ch, idx) => {
            charItems.push({ ch, path: font.getPath(ch, cursorX, lineY, fontSize) });
            cursorX += advances[idx] + ls;
          });
        });
      }

      const createdShapesForThisText = [];

      charItems.forEach(({ ch, path }) => {
        if (!path || !path.commands || path.commands.length === 0) return;
        const subPaths = this.opentypeCommandsToSubPaths(path.commands);
        if (subPaths.length === 0) return;

        const contours = subPaths
          .filter(pts => pts && pts.length >= 2)
          .map(pts => ({ pts, box: this.getPtsBBox(pts), used: false }))
          .sort((a, b) => b.box.area - a.box.area);

        const finalPieces = [];

        for (let i = 0; i < contours.length; i++) {
          if (contours[i].used) continue;
          const outer = contours[i];
          outer.used = true;

          const piecePaths = [outer.pts];
          for (let j = i + 1; j < contours.length; j++) {
            if (!contours[j].used && this.isBoxInside(contours[j].box, outer.box)) {
              contours[j].used = true;
              piecePaths.push(contours[j].pts);
            }
          }
          finalPieces.push({ subPaths: piecePaths });
        }

        const charSubGroupId = finalPieces.length > 1 ? this.vs.genId('chargrp') : null;

        finalPieces.forEach((piece, subIdx) => {
          const allPtsList = piece.subPaths;
          const charShape = {
            id: this.vs.genId('path'),
            type: 'path',
            name: finalPieces.length > 1 ? `外框: ${ch} (筆畫${subIdx + 1})` : `外框: ${ch}`,
            groupId: charSubGroupId,
            points: allPtsList[0],
            subPaths: allPtsList,
            rawD: null,
            closed: true,
            rotation: tObj.rotation || 0,
            fill: tObj.fill,
            stroke: tObj.stroke,
            strokeWidth: tObj.strokeWidth,
            fillRule: 'evenodd',
            opacity: tObj.opacity ?? 1,
            dashed: false,
            visible: true,
            locked: false
          };
          createdShapesForThisText.push(charShape);
          newlyCreatedIds.push(charShape.id);
        });
      });

      if (createdShapesForThisText.length > 0) {
        const idx = s.shapes.findIndex(item => item.id === tObj.id);
        s.shapes.splice(idx, 1, ...createdShapesForThisText);
      }
    }

    if (newlyCreatedIds.length > 0) {
      const firstShape = s.shapes.find(item => item.id === newlyCreatedIds[0]);
      if (firstShape && firstShape.groupId) {
        s.selectedIds = s.shapes.filter(item => item.groupId === firstShape.groupId).map(item => item.id);
      } else {
        s.selectedIds = [newlyCreatedIds[0]];
      }
      this.vs.pushHistory();
      this.vs.renderAll();
    }
  },

  opentypeCommandsToSubPaths(commands) {
    const subPaths = [];
    let current = [];
    let startPt = null;

    for (const cmd of commands) {
      if (cmd.type === 'M') {
        if (current.length > 1) subPaths.push(current);
        startPt = { x: cmd.x, y: cmd.y };
        current = [{ x: cmd.x, y: cmd.y }];
      } else if (cmd.type === 'L') {
        if (current.length > 0) {
          const prev = current[current.length - 1];
          if (Math.hypot(cmd.x - prev.x, cmd.y - prev.y) > 0.05) {
            current.push({ x: cmd.x, y: cmd.y });
          }
        }
      } else if (cmd.type === 'C') {
        if (current.length > 0) {
          const prev = current[current.length - 1];
          prev.outX = cmd.x1;
          prev.outY = cmd.y1;
          current.push({
            x: cmd.x,
            y: cmd.y,
            inX: cmd.x2,
            inY: cmd.y2
          });
        }
      } else if (cmd.type === 'Q') {
        if (current.length > 0) {
          const prev = current[current.length - 1];
          const cp1x = prev.x + (2 / 3) * (cmd.x1 - prev.x);
          const cp1y = prev.y + (2 / 3) * (cmd.y1 - prev.y);
          const cp2x = cmd.x + (2 / 3) * (cmd.x1 - cmd.x);
          const cp2y = cmd.y + (2 / 3) * (cmd.y1 - cmd.y);
          prev.outX = cp1x;
          prev.outY = cp1y;
          current.push({
            x: cmd.x,
            y: cmd.y,
            inX: cp2x,
            inY: cp2y
          });
        }
      } else if (cmd.type === 'Z') {
        if (current.length > 1 && startPt) {
          const last = current[current.length - 1];
          if (Math.hypot(last.x - startPt.x, last.y - startPt.y) < 0.05) {
            if (last.inX !== undefined) {
              current[0].inX = last.inX;
              current[0].inY = last.inY;
            }
            current.pop();
          }
        }
        if (current.length > 1) {
          subPaths.push(current);
        }
        current = [];
      }
    }
    if (current.length > 1) subPaths.push(current);
    return subPaths;
  },

  async loadLocalSystemFonts() {
    if (!('queryLocalFonts' in window)) {
      alert('您目前的瀏覽器不支援直接讀取本機系統字體清單（建議使用最新版 Chrome 或 Edge），或請直接點擊右側「+ 匯入字型檔」載入電腦裡的 .ttf / .otf 檔案！');
      return;
    }
    try {
      const fonts = await window.queryLocalFonts();
      this.localFontObjects = {};
      const seen = new Set();
      const newItems = [];

      fonts.forEach(f => {
        const displayName = f.fullName || f.family;
        const uniqueKey = f.postscriptName || displayName;
        if (seen.has(uniqueKey)) return;
        seen.add(uniqueKey);

        this.localFontObjects[uniqueKey] = f;
        newItems.push({
          group: '電腦本地已安裝字體',
          label: `${displayName} (本機)`,
          value: `"${uniqueKey}", "${f.family}", sans-serif`,
          slug: null,
          isCustom: false
        });
      });

      const customOnly = this.dynamicFontItems.filter(i => i.isCustom);
      this.dynamicFontItems = [...customOnly, ...newItems];
      this.renderFontDropdown();
      alert(`已成功讀取 ${seen.size} 款電腦本機字體！展開字體選單並將滑鼠移過去即可即時預覽。`);
    } catch (err) {
      alert('讀取本機字體需要您的授權允許，請在瀏覽器上方彈出提示時點擊「允許」。');
    }
  },

  importCustomFontFile(file) {
    const reader = new FileReader();
    reader.onload = async (ev) => {
      const buffer = ev.target.result;
      const fontName = file.name.replace(/\.[^/.]+$/, '');
      const safeFamily = `custom_font_${Date.now()}`;
      let browserRenderOk = false;

      try {
        const blobUrl = URL.createObjectURL(new Blob([buffer]));
        const fontFace = new FontFace(safeFamily, `url(${blobUrl})`);
        await fontFace.load();
        document.fonts.add(fontFace);
        browserRenderOk = true;
      } catch (err) {
        console.warn('瀏覽器原生 FontFace 略過，改用 opentype.js 驗證:', err);
      }

      let opentypeOk = false;
      if (window.opentype) {
        try {
          const parsed = opentype.parse(buffer);
          if (parsed && parsed.glyphs && parsed.glyphs.length > 0) opentypeOk = true;
        } catch (otErr) {
          console.warn('opentype.js 解析失敗:', otErr);
        }
      }

      if (!browserRenderOk && !opentypeOk) {
        alert('字型檔解析失敗，請確認檔案為有效的 .ttf / .otf / .woff 格式。');
        return;
      }

      this.customFontBuffers[safeFamily] = buffer;
      this.customFontBuffers[fontName] = buffer;

      await this.saveCustomFontToDB(fontName, buffer, safeFamily);

      const val = `"${safeFamily}", sans-serif`;
      this.dynamicFontItems = this.dynamicFontItems.filter(
        i => !(i.isCustom && i.fontName === fontName)
      );
      this.dynamicFontItems.unshift({
        group: '自訂匯入字體庫 (已永久保存)',
        label: `${fontName} (自訂)`,
        value: val,
        slug: null,
        isCustom: true,
        fontName: fontName,
        safeFamily: safeFamily
      });
      this.renderFontDropdown();

      const selEl = document.getElementById('selFontFamily');
      const lblEl = document.getElementById('lblCurrentFont');
      if (selEl) selEl.value = val;
      if (lblEl) {
        lblEl.textContent = `${fontName} (自訂)`;
        lblEl.style.fontFamily = val;
      }
      this.applyPreviewFontToSelection(val);
      this.vs.pushHistory();

      if (browserRenderOk) {
        alert(`已將「${fontName}」永久存入字體資料庫！之後重新整理網頁也會自動保留。`);
      } else {
        alert(`已匯入「${fontName}」！因字型檔表頭格式特殊，畫布即時預覽可能顯示預設字體，但選取文字後按「Ctrl + Shift + O (建立外框)」即可轉出完整書法筆畫！`);
      }
    };
    reader.readAsArrayBuffer(file);
  },

  syncUI(firstShape) {
    if (!firstShape || firstShape.type !== 'text') return;
    const inpContent = document.getElementById('inpTextContent');
    if (inpContent) inpContent.value = firstShape.text || '';

    const fontVal = firstShape.fontFamily || "'Noto Sans TC', sans-serif";
    const selEl = document.getElementById('selFontFamily');
    if (selEl) selEl.value = fontVal;

    const allItems = [...this.builtInFontCatalog, ...this.dynamicFontItems];
    const found = allItems.find(i => i.value === fontVal);
    const lbl = document.getElementById('lblCurrentFont');
    if (lbl) {
      lbl.textContent = found ? found.label : fontVal.split(',')[0].replace(/['"]/g, '');
      lbl.style.fontFamily = fontVal;
    }

    const inpSz = document.getElementById('inpFontSize');
    const selWt = document.getElementById('selFontWeight');
    const inpLs = document.getElementById('inpLetterSpacing');
    const inpLh = document.getElementById('inpLineHeight');
    if (inpSz) inpSz.value = firstShape.fontSize || 32;
    if (selWt) selWt.value = firstShape.fontWeight || '400';
    if (inpLs) inpLs.value = firstShape.letterSpacing || 0;
    if (inpLh) inpLh.value = firstShape.lineHeight || 1.25;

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

    const btnPicker = document.getElementById('btnFontPicker');
    const listEl = document.getElementById('fontDropdownList');
    if (btnPicker && listEl) {
      btnPicker.addEventListener('click', (e) => {
        e.stopPropagation();
        const isOpen = listEl.style.display === 'block';
        if (isOpen) {
          this.closeFontDropdown(true);
        } else {
          const first = this.vs.state.shapes.find(item => this.vs.state.selectedIds.includes(item.id) && item.type === 'text');
          const selEl = document.getElementById('selFontFamily');
          this.previewOriginalFont = first ? first.fontFamily : (selEl ? selEl.value : "'Noto Sans TC', sans-serif");
          this.lastPreviewValue = null;
          listEl.style.display = 'block';
        }
      });

      window.addEventListener('click', (e) => {
        if (listEl.style.display === 'block' && !listEl.contains(e.target) && !btnPicker.contains(e.target)) {
          this.closeFontDropdown(true);
        }
      });
    }

    const selEl = document.getElementById('selFontFamily');
    if (selEl && selEl.tagName === 'SELECT') {
      selEl.addEventListener('change', async (e) => {
        const val = e.target.value;
        updateSelectedText(obj => { obj.fontFamily = val; });
        await this.ensureFontReady(val);
        this.vs.pushHistory();
      });
    }

    document.getElementById('inpTextContent')?.addEventListener('input', (e) => {
      updateSelectedText(obj => {
        obj.text = e.target.value;
        obj.name = `文字: ${e.target.value.replace(/\r?\n/g, ' ').slice(0, 12)}`;
      });
    });

    document.getElementById('inpFontSize')?.addEventListener('change', (e) => {
      const sz = Math.max(6, parseInt(e.target.value, 10) || 32);
      updateSelectedText(obj => { obj.fontSize = sz; });
      this.vs.pushHistory();
    });

    document.getElementById('selFontWeight')?.addEventListener('change', (e) => {
      updateSelectedText(obj => { obj.fontWeight = e.target.value; });
      this.vs.pushHistory();
    });

    document.getElementById('inpLetterSpacing')?.addEventListener('change', (e) => {
      const ls = parseFloat(e.target.value) || 0;
      updateSelectedText(obj => { obj.letterSpacing = ls; });
      this.vs.pushHistory();
    });

    document.getElementById('inpLineHeight')?.addEventListener('change', (e) => {
      const lh = Math.max(0.5, parseFloat(e.target.value) || 1.25);
      updateSelectedText(obj => { obj.lineHeight = lh; });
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

    document.getElementById('btnTextPathOffset')?.addEventListener('click', () => {
      updateSelectedText(obj => {
        if (obj.pathRefId) obj.pathOffset = ((obj.pathOffset || 0) + 10) % 100;
      });
      this.vs.pushHistory();
    });

    document.getElementById('btnTextOnPath')?.addEventListener('click', () => this.bindSelectedTextToPath());
    document.getElementById('btnCreateOutlines')?.addEventListener('click', () => this.convertTextToOutlines());
    document.getElementById('btnLoadLocalFonts')?.addEventListener('click', () => this.loadLocalSystemFonts());

    document.getElementById('btnImportFontFile')?.addEventListener('click', () => {
      document.getElementById('fontFileInput')?.click();
    });
    document.getElementById('fontFileInput')?.addEventListener('change', (e) => {
      if (e.target.files[0]) this.importCustomFontFile(e.target.files[0]);
      e.target.value = '';
    });
  },

  closeFontDropdown(revertPreview = false) {
    const listEl = document.getElementById('fontDropdownList');
    if (listEl) listEl.style.display = 'none';
    this.lastPreviewValue = null;
    if (revertPreview && this.previewOriginalFont) {
      this.applyPreviewFontToSelection(this.previewOriginalFont);
      this.previewOriginalFont = null;
    }
  }
};
