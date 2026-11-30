// ===== 專業文字排版、路徑文字、建立外框與多源字體庫模組 (typography.js) =====
window.VS.modules.typography = {
  loadedGoogleFonts: new Set(),
  customFontBuffers: {}, // { fontName: ArrayBuffer } 供 opentype.js 轉外框使用
  localFontObjects: {},  // { fontKey: FontData } 暫存本機字體控制代碼以按需載入 Blob
  previewOriginalFont: null,
  lastPreviewValue: null,

  // IndexedDB 永久字體庫設定
  FONT_DB_NAME: 'VectorStudioFontsDB',
  FONT_STORE_NAME: 'custom_fonts',

  // 內建繁體中文免費商用字庫（書法毛筆 / 手寫楷體 / 黑體明體 / 英數設計）
  builtInFontCatalog: [
    // --- 書法與手寫類 (繁中適用) ---
    { group: '書法毛筆與手寫類 (免費商用)', label: '霞鶩文楷繁體 (手寫楷書)', value: "'LXGW WenKai TC', cursive", slug: 'LXGW+WenKai+TC' },
    { group: '書法毛筆與手寫類 (免費商用)', label: 'Klee One 日系手寫楷體 (硬筆手寫)', value: "'Klee One', cursive", slug: 'Klee+One:wght@400;600' },
    { group: '書法毛筆與手寫類 (免費商用)', label: 'Yuji Syuku 佑字肅 (傳統毛筆書法)', value: "'Yuji Syuku', serif", slug: 'Yuji+Syuku' },
    { group: '書法毛筆與手寫類 (免費商用)', label: 'Yuji Mai 佑字舞 (行草飛白書法)', value: "'Yuji Mai', serif", slug: 'Yuji+Mai' },
    { group: '書法毛筆與手寫類 (免費商用)', label: 'Yuji Boku 佑字墨 (豪邁濃墨書法)', value: "'Yuji Boku', serif", slug: 'Yuji+Boku' },
    { group: '書法毛筆與手寫類 (免費商用)', label: 'Shippori Mincho 築紫明朝 (古籍雕版體)', value: "'Shippori Mincho', serif", slug: 'Shippori+Mincho:wght@400;700' },
    { group: '書法毛筆與手寫類 (免費商用)', label: 'Kaisei Tokumin 解星特明 (筆鋒明朝體)', value: "'Kaisei Tokumin', serif", slug: 'Kaisei+Tokumin:wght@400;700' },
    { group: '書法毛筆與手寫類 (免費商用)', label: 'Potta One (趣味粗筆 POP 手繪體)', value: "'Potta One', cursive", slug: 'Potta+One' },
    { group: '書法毛筆與手寫類 (免費商用)', label: 'Hachi Maru Pop (可愛圓潤手寫體)', value: "'Hachi Maru Pop', cursive", slug: 'Hachi+Maru+Pop' },

    // --- 經典繁中黑體 / 明體 / 圓體 ---
    { group: '繁體中文黑體 / 明體 / 圓體 (免費商用)', label: '思源黑體 (Noto Sans TC)', value: "'Noto Sans TC', sans-serif", slug: 'Noto+Sans+TC:wght@400;700' },
    { group: '繁體中文黑體 / 明體 / 圓體 (免費商用)', label: '思源宋體 (Noto Serif TC)', value: "'Noto Serif TC', serif", slug: 'Noto+Serif+TC:wght@400;700' },
    { group: '繁體中文黑體 / 明體 / 圓體 (免費商用)', label: '朱古力黑體 (Chocolate Classical Sans)', value: "'Chocolate Classical Sans', sans-serif", slug: 'Chocolate+Classical+Sans' },
    { group: '繁體中文黑體 / 明體 / 圓體 (免費商用)', label: '仙人掌明體 (Cactus Classical Serif)', value: "'Cactus Classical Serif', serif", slug: 'Cactus+Classical+Serif' },
    { group: '繁體中文黑體 / 明體 / 圓體 (免費商用)', label: 'Zen 圓體 (Zen Maru Gothic)', value: "'Zen Maru Gothic', sans-serif", slug: 'Zen+Maru+Gothic:wght@400;700' },
    { group: '繁體中文黑體 / 明體 / 圓體 (免費商用)', label: 'Dela 超粗黑體 (海報標題大字)', value: "'Dela Gothic One', sans-serif", slug: 'Dela+Gothic+One' },

    // --- 系統內建繁中字體 ---
    { group: '系統內建中文字體', label: '標楷體 (DFKai-SB)', value: "'DFKai-SB', 'BiauKai', serif", slug: null },
    { group: '系統內建中文字體', label: '微軟正黑體 (Microsoft JhengHei)', value: "'Microsoft JhengHei', sans-serif", slug: null },
    { group: '系統內建中文字體', label: '新細明體 (PMingLiU)', value: "'PMingLiU', serif", slug: null },

    // --- 英數設計字體 ---
    { group: '英數設計字型 (免費商用)', label: 'Montserrat (現代幾何無襯線)', value: "'Montserrat', sans-serif", slug: 'Montserrat:wght@400;700' },
    { group: '英數設計字型 (免費商用)', label: 'Playfair Display (精品雜誌襯線)', value: "'Playfair Display', serif", slug: 'Playfair+Display:wght@400;700' },
    { group: '英數設計字型 (免費商用)', label: 'Bebas Neue (海報窄高大標題)', value: "'Bebas Neue', sans-serif", slug: 'Bebas+Neue' }
  ],

  dynamicFontItems: [], // 存放「自訂匯入 (IndexedDB)」與「讀取本機字體」的項目

  init(vs) {
    this.vs = vs;
    this.renderFontDropdown();
    this.bindEvents();
    this.ensureFontReady("'Noto Sans TC', sans-serif");

    if (document.fonts && document.fonts.addEventListener) {
      document.fonts.addEventListener('loadingdone', () => {
        if (this.vs) this.vs.renderArtwork();
      });
    }

    this.restoreSavedCustomFonts().catch(err => console.warn('還原字體庫略過:', err));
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

      if (this.vs) {
        this.vs.renderArtwork();
        const first = this.vs.state.shapes.find(item => this.vs.state.selectedIds.includes(item.id));
        if (first) this.syncUI(first);
      }
    }
  },

  // ===== 觸發單一字體列的即時預覽（供滑鼠移入、移動與滾輪滾動共用） =====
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

  // ===== 渲染自訂字體下拉選單（支援滑鼠懸停、滾輪滾動即時預覽 + 兼容舊版 select） =====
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
      this.vs.renderArtwork();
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

    // 電腦本機字體透過 Blob 註冊真實 FontFace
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
        if (this.vs) this.vs.renderArtwork();
      } catch (err) {
        console.warn('本機字體 Blob 載入失敗:', err);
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

    const selEl = document.getElementById('selFontFamily');
    const fontFam = (selEl && selEl.value) ? selEl.value : "'Noto Sans TC', sans-serif";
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
      fontSize: parseInt(document.getElementById('inpFontSize')?.value, 10) || 36,
      fontWeight: document.getElementById('selFontWeight')?.value || '400',
      letterSpacing: parseFloat(document.getElementById('inpLetterSpacing')?.value) || 0,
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

    document.querySelector('[data-tab="typography"]')?.click();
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

  // 讀取電腦本地已安裝字體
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

  // 匯入自訂字型檔 (.ttf / .otf / .woff) 並雙軌驗證 + 寫入 IndexedDB 永久保存
  importCustomFontFile(file) {
    const reader = new FileReader();
    reader.onload = async (ev) => {
      const buffer = ev.target.result;
      const fontName = file.name.replace(/\.[^/.]+$/, '');
      const safeFamily = `custom_font_${Date.now()}`;
      let browserRenderOk = false;

      // 1. 使用 Blob URL + 純英數安全名稱註冊瀏覽器即時渲染字型
      try {
        const blobUrl = URL.createObjectURL(new Blob([buffer]));
        const fontFace = new FontFace(safeFamily, `url(${blobUrl})`);
        await fontFace.load();
        document.fonts.add(fontFace);
        browserRenderOk = true;
      } catch (err) {
        console.warn('瀏覽器原生 FontFace 略過，改用 opentype.js 驗證:', err);
      }

      // 2. 用 opentype.js 驗證字型輪廓是否有效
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

      // 寫入 IndexedDB 永久保存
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
    if (inpSz) inpSz.value = firstShape.fontSize || 32;
    if (selWt) selWt.value = firstShape.fontWeight || '400';
    if (inpLs) inpLs.value = firstShape.letterSpacing || 0;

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
      updateSelectedText(obj => { obj.text = e.target.value; obj.name = `文字: ${e.target.value.slice(0, 10)}`; });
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
