<!DOCTYPE html>
<html lang="zh-Hant">
<head>
<meta charset="UTF-8" />
<meta name="viewport" content="width=device-width, initial-scale=1.0" />
<title>Vector Studio — 專業向量繪圖工作室</title>
<link rel="stylesheet" href="css/studio.css" />
<!-- 開源向量與文字外框引擎 (CDN) -->
<script src="https://unpkg.com/paper@0.12.18/dist/paper-core.min.js"></script>
<script src="https://unpkg.com/opentype.js@1.3.4/dist/opentype.min.js"></script>
<script src="https://unpkg.com/jspdf@2.5.1/dist/jspdf.umd.min.js"></script>
</head>
<body>

  <!-- 頂部功能選單列 -->
  <div class="topbar">
    <div class="brand">
      <span class="brand-badge">Ai</span>
      <span>Vector Studio</span>
    </div>

    <button class="menu-btn" id="btnNewDoc" title="清空畫布新建文件">新建</button>
    <button class="menu-btn" id="btnOpenProject" title="開啟可繼續編輯的 .vsai 工作檔">開啟專案</button>
    <button class="menu-btn" id="btnSaveProject" title="儲存為日後可繼續編輯的 .vsai 工作檔">儲存專案 (.vsai)</button>
    <input type="file" id="projectFileInput" accept=".vsai,.json" style="display:none" />

    <div class="divider-v"></div>

    <button class="menu-btn" id="btnImportFile" title="匯入外部 SVG 向量檔或置入點陣圖片">置入圖檔 / SVG</button>
    <input type="file" id="assetFileInput" accept=".svg,.png,.jpg,.jpeg,.webp" style="display:none" />

    <div class="divider-v"></div>

    <button class="menu-btn" id="btnUndo" title="復原 (Ctrl/Cmd + Z)">復原</button>
    <button class="menu-btn" id="btnRedo" title="重做 (Ctrl/Cmd + Shift + Z)">重做</button>
    <button class="menu-btn" id="btnGroup" title="群組 (Ctrl + G)">群組</button>
    <button class="menu-btn" id="btnUngroup" title="解散群組 (Ctrl + Shift + G)">解散</button>
    <button class="menu-btn" id="btnClipMask" title="製作剪裁遮罩 (Ctrl + 7)">遮罩</button>
    <button class="menu-btn" id="btnReleaseMask" title="釋放剪裁遮罩 (Ctrl + Alt + 7)">釋放遮罩</button>

    <div class="divider-v"></div>

    <label class="chk-label" title="顯示/隱藏尺標 (Ctrl + R)">
      <input type="checkbox" id="chkRulers" checked /> 尺標
    </label>
    <label class="chk-label" title="開啟/關閉智慧參考線 (Ctrl + U)">
      <input type="checkbox" id="chkSmartGuides" checked /> 智慧參考線
    </label>
    <label class="chk-label" title="切換外框線骨架檢視 (Ctrl + Y)">
      <input type="checkbox" id="chkOutlineView" /> 外框檢視
    </label>

    <div class="spacer"></div>

    <!-- 隔離模式麵包屑提示列 -->
    <div id="isolationBanner" class="isolation-banner" style="display:none;">
      <span>🔒 隔離編輯模式（雙擊空白處或按 Esc 退出）</span>
      <button id="btnExitIsolation">退出</button>
    </div>

    <div class="zoom-control">
      <button id="btnZoomOut" title="縮小 (Ctrl + -)">−</button>
      <span id="zoomLabel" style="min-width:44px;text-align:center;">100%</span>
      <button id="btnZoomIn" title="放大 (Ctrl + +)">+</button>
      <button id="btnZoomFit" title="符合視窗 (Ctrl + 0)">符合</button>
    </div>

    <button class="menu-btn" id="btnShortcuts">快捷鍵</button>
    <button class="menu-btn primary" id="btnOpenExport">多格式匯出...</button>
  </div>

  <!-- 主工作區 -->
  <div class="workspace">
    <!-- 左側繪圖工具箱 -->
    <div class="toolbar" id="toolbar">
      <button class="tool-btn active" data-tool="select" title="選取工具 (V) — Alt+拖曳複製 / Shift+拖曳鎖定軸向">
        <svg viewBox="0 0 24 24"><path d="M5 3l14 9-6 2 3 6-2.5 1.2-3-6L5 20V3z" fill="currentColor" stroke="none"/></svg>
        <span class="tool-shortcut-tag">V</span>
      </button>

      <button class="tool-btn" data-tool="direct" title="直接選取工具 (A) — 編輯錨點、貝茲桿與即時圓角小圓點">
        <svg viewBox="0 0 24 24"><path d="M5 3l14 9-6 2 3 6-2.5 1.2-3-6L5 20V3z"/></svg>
        <span class="tool-shortcut-tag">A</span>
      </button>

      <button class="tool-btn" data-tool="pen" title="鋼筆工具 (P) — 點擊加點、拖曳拉弧、Alt點擊收起手柄">
        <svg viewBox="0 0 24 24"><path d="M12 19l7-7 3 3-7 7-3-3z"/><path d="M18 13l-1.5-7.5L2 2l3.5 14.5L13 18l5-5z"/><path d="M2 2l7.586 7.586"/><circle cx="11" cy="11" r="2"/></svg>
        <span class="tool-shortcut-tag">P</span>
      </button>

      <button class="tool-btn" data-tool="pencil" title="鉛筆工具 (N) — 自由手繪平滑路徑">
        <svg viewBox="0 0 24 24"><path d="M17 3a2.828 2.828 0 1 1 4 4L7.5 20.5 2 22l1.5-5.5L17 3z"/></svg>
        <span class="tool-shortcut-tag">N</span>
      </button>

      <button class="tool-btn" data-tool="shapebuilder" title="形狀建立程式工具 (Shift+M) — 拖曳合併區塊 / Alt點擊削去">
        <svg viewBox="0 0 24 24"><circle cx="9" cy="12" r="5"/><circle cx="15" cy="12" r="5"/><path d="M12 8v8M9 12h6"/></svg>
        <span class="tool-shortcut-tag">⇧M</span>
      </button>

      <button class="tool-btn" data-tool="line" title="線段工具 (\)">
        <svg viewBox="0 0 24 24"><line x1="4" y1="20" x2="20" y2="4"/></svg>
        <span class="tool-shortcut-tag">\</span>
      </button>

      <button class="tool-btn" data-tool="rect" title="矩形工具 (M) — Shift畫正方形">
        <svg viewBox="0 0 24 24"><rect x="4" y="5" width="16" height="14" rx="1"/></svg>
        <span class="tool-shortcut-tag">M</span>
      </button>

      <button class="tool-btn" data-tool="ellipse" title="橢圓形工具 (L) — Shift畫正圓">
        <svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/></svg>
        <span class="tool-shortcut-tag">L</span>
      </button>

      <button class="tool-btn" data-tool="star" title="星形工具">
        <svg viewBox="0 0 24 24"><polygon points="12 2 15.09 8.26 22 9.27 17 14.14 18.18 21.02 12 17.77 5.82 21.02 7 14.14 2 9.27 8.91 8.26 12 2"/></svg>
      </button>

      <button class="tool-btn" data-tool="text" title="文字工具 (T) — 點擊畫布輸入文字，或點擊路徑建立路徑文字">
        <svg viewBox="0 0 24 24"><polyline points="4 7 4 4 20 4 20 7"/><line x1="9" y1="20" x2="15" y2="20"/><line x1="12" y1="4" x2="12" y2="20"/></svg>
        <span class="tool-shortcut-tag">T</span>
      </button>

      <button class="tool-btn" data-tool="gradient" title="漸層工具 (G) — 在物件上拖曳調整漸層方向">
        <svg viewBox="0 0 24 24"><rect x="3" y="4" width="18" height="16" rx="2"/><line x1="6" y1="17" x2="18" y2="7"/><circle cx="6" cy="17" r="1.5"/><circle cx="18" cy="7" r="1.5"/></svg>
        <span class="tool-shortcut-tag">G</span>
      </button>

      <button class="tool-btn" data-tool="eyedropper" title="滴管工具 (I)">
        <svg viewBox="0 0 24 24"><path d="M2 22l1-1h3l9-9"/><path d="M3 21v-3l9-9"/><path d="m15 6 3.4-3.4a2.1 2.1 0 1 1 3 3L18 9l.4.4a2.1 2.1 0 1 1-3 3l-3.8-3.8a2.1 2.1 0 1 1 3-3l.4.4Z"/></svg>
        <span class="tool-shortcut-tag">I</span>
      </button>

      <button class="tool-btn" data-tool="artboard" title="工作區域工具 (Shift+O) — 拖曳縮放工作區 / Alt+拖曳複製多個工作區">
        <svg viewBox="0 0 24 24"><rect x="6" y="6" width="12" height="12"/><line x1="6" y1="2" x2="6" y2="5"/><line x1="18" y1="2" x2="18" y2="5"/><line x1="2" y1="6" x2="5" y2="6"/><line x1="2" y1="18" x2="5" y2="18"/><line x1="19" y1="6" x2="22" y2="6"/><line x1="19" y1="18" x2="22" y2="18"/><line x1="6" y1="19" x2="6" y2="22"/><line x1="18" y1="19" x2="18" y2="22"/></svg>
        <span class="tool-shortcut-tag">⇧O</span>
      </button>

      <button class="tool-btn" data-tool="hand" title="手形平移工具 (H 或按住空白鍵)">
        <svg viewBox="0 0 24 24"><path d="M18 11V6a2 2 0 0 0-2-2v0a2 2 0 0 0-2 2v0"/><path d="M14 10V4a2 2 0 0 0-2-2v0a2 2 0 0 0-2 2v2"/><path d="M10 10.5V6a2 2 0 0 0-2-2v0a2 2 0 0 0-2 2v8"/><path d="M18 8a2 2 0 1 1 4 0v6a8 8 0 0 1-8 8h-2c-2.8 0-4.5-.86-5.99-2.34l-3.6-3.6a2 2 0 0 1 2.83-2.82L7 15"/></svg>
        <span class="tool-shortcut-tag">H</span>
      </button>

      <button class="tool-btn" data-tool="zoom" title="縮放工具 (Z — Alt點擊縮小)">
        <svg viewBox="0 0 24 24"><circle cx="11" cy="11" r="8"/><line x1="21" y1="21" x2="16.65" y2="16.65"/><line x1="11" y1="8" x2="11" y2="14"/><line x1="8" y1="11" x2="14" y2="11"/></svg>
        <span class="tool-shortcut-tag">Z</span>
      </button>

      <div class="divider-v" style="width:24px;height:1px;margin:4px 0;"></div>

      <!-- 填色與筆畫切換器 -->
      <div class="color-widget" title="X 切換焦點 / Shift+X 互換顏色">
        <div id="fillSwatchBox" class="swatch-box focused" title="填色 (Fill)"></div>
        <div id="strokeSwatchBox" class="swatch-box" title="筆畫 (Stroke)"></div>
      </div>

      <div class="mini-color-actions">
        <button class="mini-btn" id="btnDefaultColors" title="預設白底黑框 (D)">D</button>
        <button class="mini-btn" id="btnSwapColors" title="互換填色與筆畫 (Shift+X)">⇄</button>
      </div>
      <div class="mini-color-actions">
        <button class="mini-btn" id="btnSolidMode" title="純色填色 (<)">■</button>
        <button class="mini-btn" id="btnGradMode" title="漸層填色 (>)">▤</button>
        <button class="mini-btn" id="btnNoneColor" title="無色 (/)" style="color:#ff5e57;">/</button>
      </div>
    </div>

    <!-- 中央畫布區（含上方與左側動態尺標） -->
    <div class="canvas-container" id="canvasContainer">
      <div class="ruler-corner" id="rulerCorner" title="切換單位 (px / mm)">px</div>
      <canvas id="rulerTop" class="ruler-top"></canvas>
      <canvas id="rulerLeft" class="ruler-left"></canvas>

      <div class="canvas-viewport" id="viewport">
        <svg id="mainSvg" xmlns="http://www.w3.org/2000/svg">
          <defs id="svgDefs">
            <pattern id="gridPattern" width="20" height="20" patternUnits="userSpaceOnUse">
              <path d="M 20 0 L 0 0 0 20" fill="none" stroke="#e6e6e6" stroke-width="0.6" />
            </pattern>
          </defs>
          <g id="worldGroup">
            <!-- 多工作區域渲染層 (支援多個畫板背景、網格與出血線) -->
            <g id="artboardsLayer"></g>
            <!-- 向量與圖片作品層 -->
            <g id="artworkLayer"></g>
            <!-- 使用者拉出的參考線層 -->
            <g id="userGuidesLayer"></g>
            <!-- 選取框、錨點、貝茲桿、圓角小圓點、工作區控制點互動層 -->
            <g id="overlayLayer"></g>
            <!-- 智慧吸附參考線 -->
            <g id="guidesLayer"></g>
          </g>
        </svg>
      </div>
    </div>

    <!-- 右側專業屬性與浮動功能面板 -->
    <div class="inspector">
      <div class="panel-tabs">
        <div class="panel-tab active" data-tab="properties">屬性</div>
        <div class="panel-tab" data-tab="align-path">對齊/路徑</div>
        <div class="panel-tab" data-tab="typography">字元/段落</div>
        <div class="panel-tab" data-tab="layers">圖層/色票</div>
      </div>

      <!-- 頁籤 1：屬性 -->
      <div class="panel-content active" id="tab-properties">
        <!-- 1. 影像描圖面板 -->
        <div class="prop-section highlight-box" id="imageTraceProps" style="display:none;">
          <div class="prop-title" style="color:#ff9a00;">🖼️ 影像描圖 (點陣轉向量)</div>
          <p class="hint-text">目前為嵌入點陣原圖（可直接裁切遮罩或保持原圖匯出），若需編輯向量節點請點擊下方轉換：</p>
          <div class="input-group" style="margin-bottom:6px;">
            <label style="min-width:52px;">預設模式</label>
            <select id="selTracePreset" class="dark-select">
              <option value="bw">黑白 Logo (單色高對比)</option>
              <option value="color3">3 色簡約向量插畫</option>
              <option value="color6" selected>6 色標準向量插畫</option>
              <option value="color16">16 色高細節插畫</option>
            </select>
          </div>
          <div class="prop-grid" style="margin-bottom:6px;">
            <div class="input-group"><label>平滑</label><input type="number" id="inpTraceSmooth" value="1" min="0" max="5" step="0.5" /></div>
            <label class="chk-label"><input type="checkbox" id="chkTraceIgnoreWhite" checked /> 忽略白底</label>
          </div>
          <button class="menu-btn primary" id="btnExpandTrace" style="width:100%;justify-content:center;">✨ 展開為可編輯向量路徑</button>
        </div>

        <!-- 2. 工作區域設定 (支援預設收合頁序清單) -->
        <div class="prop-section" id="artboardProps">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
            <span class="prop-title" style="margin:0;">工作區域 (<span id="lblArtboardCount">1</span> 個畫板)</span>
            <button class="icon-action-btn" id="btnEditArtboards" title="切換工作區域編輯模式 (Shift+O)：可用滑鼠拖曳縮放或 Alt+拖曳複製">✂️ 編輯畫板</button>
          </div>
          <div style="display:flex;gap:4px;margin-bottom:6px;">
            <select id="selArtPreset" class="dark-select" style="flex:1;">
              <option value="A4" selected>A4 (210 × 297 mm)</option>
              <option value="A3">A3 (297 × 420 mm)</option>
              <option value="A5">A5 (148 × 210 mm)</option>
              <option value="B4">B4 JIS (257 × 364 mm)</option>
              <option value="B5">B5 JIS (182 × 257 mm)</option>
              <option value="CARD">名片 (90 × 54 mm)</option>
              <option value="IG">社群貼文 (1080 × 1080 px)</option>
              <option value="FHD">簡報螢幕 (1920 × 1080 px)</option>
              <option value="CUSTOM">自訂尺寸 (Custom)</option>
            </select>
            <button class="icon-action-btn" id="btnOrientPortrait" title="直向 (Portrait)">▯</button>
            <button class="icon-action-btn" id="btnOrientLandscape" title="橫向 (Landscape)">▭</button>
          </div>
          <div class="prop-grid" style="margin-bottom:6px;">
            <div class="input-group"><label>W</label><input type="number" id="inpArtW" value="210" step="1" /><span class="unit-tag">mm</span></div>
            <div class="input-group"><label>H</label><input type="number" id="inpArtH" value="297" step="1" /><span class="unit-tag">mm</span></div>
          </div>
          <div style="display:flex;gap:4px;margin-bottom:6px;">
            <button class="icon-action-btn" id="btnDuplicateArtboard" style="flex:1;" title="複製目前工作區（含內部物件）並排在右側">+ 複製工作區</button>
            <button class="icon-action-btn" id="btnDeleteArtboard" style="color:#ff6b6b;" title="刪除目前作用中的工作區">刪除</button>
          </div>

          <!-- 可收合的工作區域頁序清單（預設收合節省空間，點擊展開） -->
          <button type="button" id="btnToggleArtboardList" class="icon-action-btn" style="width:100%;text-align:left;display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
            <span id="lblActiveAbSummary">▸ 畫板順序：01 - 工作區域 1</span>
            <span style="font-size:10px;opacity:0.75;">展開調整</span>
          </button>
          <div id="artboardList" style="display:none;max-height:130px;overflow-y:auto;background:#1a1a1a;border:1px solid #333;border-radius:4px;padding:3px;margin-bottom:6px;"></div>

          <div style="display:flex;justify-content:space-between;align-items:center;">
            <label class="chk-label"><input type="checkbox" id="chkShowBleed" /> 顯示 3mm 印刷出血線</label>
            <select id="selUnit" class="dark-select" style="width:62px;">
              <option value="mm" selected>mm</option>
              <option value="px">px</option>
            </select>
          </div>
        </div>

        <!-- 3. 物件變形與幾何操作 -->
        <div class="prop-section" id="transformProps">
          <div class="prop-title">變形與鏡射 (Transform)</div>
          <div class="prop-grid" style="margin-bottom:6px;">
            <div class="input-group"><label>X</label><input type="number" id="inpX" step="1" /></div>
            <div class="input-group"><label>Y</label><input type="number" id="inpY" step="1" /></div>
            <div class="input-group"><label>W</label><input type="number" id="inpW" min="1" step="1" /></div>
            <div class="input-group"><label>H</label><input type="number" id="inpH" min="1" step="1" /></div>
            <div class="input-group"><label>↻</label><input type="number" id="inpRot" step="1" placeholder="0°" /></div>
            <div class="input-group"><label>圓角</label><input type="number" id="inpRx" min="0" step="1" placeholder="0" /></div>
          </div>
          <div class="action-grid">
            <button class="icon-action-btn" id="btnFlipH" title="水平鏡射翻轉">⇆ 水平</button>
            <button class="icon-action-btn" id="btnFlipV" title="垂直鏡射翻轉">⇅ 垂直</button>
            <button class="icon-action-btn" id="btnOutlineStroke" title="將筆畫粗細轉換為封閉外框面積">筆畫轉框</button>
            <button class="icon-action-btn" id="btnDupRepeat" title="再次變形/複製 (Ctrl+D)">重複 ⌘D</button>
          </div>
        </div>

        <!-- 4. 外觀與漸層編輯器 -->
        <div class="prop-section">
          <div class="prop-title">外觀與漸層 (Appearance)</div>
          <div class="color-row">
            <span>填色模式</span>
            <div style="display:flex;gap:4px;">
              <button class="icon-action-btn active-mini" id="btnFillTypeSolid">純色</button>
              <button class="icon-action-btn" id="btnFillTypeGrad">漸層</button>
              <button class="icon-action-btn" id="btnFillNone">無色</button>
            </div>
          </div>

          <div class="color-row" id="solidFillRow">
            <span>填色色碼</span>
            <div class="color-picker-wrap">
              <input type="color" id="inpFillColor" value="#ffffff" />
              <button class="icon-action-btn" id="btnSaveSwatch" title="將目前填色加入色票庫">+色票</button>
            </div>
          </div>

          <div id="gradientEditorBox" class="grad-editor-box" style="display:none;">
            <div style="display:flex;gap:4px;margin-bottom:6px;">
              <select id="selGradType" class="dark-select" style="flex:1;">
                <option value="linear">線性漸層 (Linear)</option>
                <option value="radial">放射狀漸層 (Radial)</option>
              </select>
              <div class="input-group" style="width:74px;"><label>∠</label><input type="number" id="inpGradAngle" value="0" step="15" /></div>
            </div>
            <div class="grad-slider-wrap">
              <div id="gradPreviewBar" class="grad-preview-bar" title="點擊下方空白處新增漸層色標；往下拖曳色標可刪除"></div>
              <div id="gradStopsTrack" class="grad-stops-track"></div>
            </div>
            <div style="display:flex;justify-content:space-between;align-items:center;margin-top:6px;">
              <span style="font-size:10px;color:#999;">點選色標改色 / 拖出刪除</span>
              <input type="color" id="inpGradStopColor" value="#2680eb" />
            </div>
          </div>

          <div class="color-row" style="margin-top:8px;">
            <span>筆畫 (Stroke)</span>
            <div class="color-picker-wrap">
              <input type="color" id="inpStrokeColor" value="#000000" />
              <button class="icon-action-btn" id="btnStrokeNone">無</button>
            </div>
          </div>
          <div class="prop-grid">
            <div class="input-group"><label>粗細</label><input type="number" id="inpStrokeWidth" value="2" min="0" step="0.5" /></div>
            <div class="input-group"><label>不透</label><input type="number" id="inpOpacity" value="100" min="0" max="100" /></div>
          </div>
          <div style="margin-top:6px;display:flex;gap:10px;">
            <label class="chk-label"><input type="checkbox" id="chkDashed" /> 虛線筆畫</label>
          </div>
        </div>
      </div>

      <!-- 頁籤 2：對齊與路徑管理員 -->
      <div class="panel-content" id="tab-align-path">
        <div class="prop-section">
          <div class="prop-title">對齊物件 (Align Objects)</div>
          <div class="align-6-grid">
            <button class="svg-icon-btn" data-align="left" title="水平靠左對齊">
              <svg viewBox="0 0 24 24"><line x1="4" y1="3" x2="4" y2="21"/><rect x="7" y="6" width="12" height="4"/><rect x="7" y="14" width="8" height="4"/></svg>
            </button>
            <button class="svg-icon-btn" data-align="centerH" title="水平置中對齊">
              <svg viewBox="0 0 24 24"><line x1="12" y1="3" x2="12" y2="21"/><rect x="6" y="6" width="12" height="4"/><rect x="8" y="14" width="8" height="4"/></svg>
            </button>
            <button class="svg-icon-btn" data-align="right" title="水平靠右對齊">
              <svg viewBox="0 0 24 24"><line x1="20" y1="3" x2="20" y2="21"/><rect x="5" y="6" width="12" height="4"/><rect x="9" y="14" width="8" height="4"/></svg>
            </button>
            <button class="svg-icon-btn" data-align="top" title="垂直靠上對齊">
              <svg viewBox="0 0 24 24"><line x1="3" y1="4" x2="21" y2="4"/><rect x="6" y="7" width="4" height="12"/><rect x="14" y="7" width="4" height="8"/></svg>
            </button>
            <button class="svg-icon-btn" data-align="centerV" title="垂直置中對齊">
              <svg viewBox="0 0 24 24"><line x1="3" y1="12" x2="21" y2="12"/><rect x="6" y="6" width="4" height="12"/><rect x="14" y="8" width="4" height="8"/></svg>
            </button>
            <button class="svg-icon-btn" data-align="bottom" title="垂直靠下對齊">
              <svg viewBox="0 0 24 24"><line x1="3" y1="20" x2="21" y2="20"/><rect x="6" y="5" width="4" height="12"/><rect x="14" y="9" width="4" height="8"/></svg>
            </button>
          </div>
        </div>

        <div class="prop-section">
          <div class="prop-title">均分物件 (Distribute Objects)</div>
          <div class="align-6-grid">
            <button class="svg-icon-btn" data-dist="top" title="垂直均分頂部">
              <svg viewBox="0 0 24 24"><line x1="3" y1="5" x2="21" y2="5"/><rect x="7" y="5" width="10" height="4"/><line x1="3" y1="14" x2="21" y2="14"/><rect x="6" y="14" width="12" height="4"/></svg>
            </button>
            <button class="svg-icon-btn" data-dist="centerV" title="垂直均分中心">
              <svg viewBox="0 0 24 24"><line x1="3" y1="7" x2="21" y2="7"/><rect x="7" y="5" width="10" height="4"/><line x1="3" y1="17" x2="21" y2="17"/><rect x="6" y="15" width="12" height="4"/></svg>
            </button>
            <button class="svg-icon-btn" data-dist="bottom" title="垂直均分底部">
              <svg viewBox="0 0 24 24"><line x1="3" y1="9" x2="21" y2="9"/><rect x="7" y="5" width="10" height="4"/><line x1="3" y1="19" x2="21" y2="19"/><rect x="6" y="15" width="12" height="4"/></svg>
            </button>
            <button class="svg-icon-btn" data-dist="left" title="水平均分左側">
              <svg viewBox="0 0 24 24"><line x1="5" y1="3" x2="5" y2="21"/><rect x="5" y="7" width="4" height="10"/><line x1="14" y1="3" x2="14" y2="21"/><rect x="14" y="6" width="4" height="12"/></svg>
            </button>
            <button class="svg-icon-btn" data-dist="centerH" title="水平均分中心">
              <svg viewBox="0 0 24 24"><line x1="7" y1="3" x2="7" y2="21"/><rect x="5" y="7" width="4" height="10"/><line x1="17" y1="3" x2="17" y2="21"/><rect x="15" y="6" width="4" height="12"/></svg>
            </button>
            <button class="svg-icon-btn" data-dist="right" title="水平均分右側">
              <svg viewBox="0 0 24 24"><line x1="9" y1="3" x2="9" y2="21"/><rect x="5" y="7" width="4" height="10"/><line x1="19" y1="3" x2="19" y2="21"/><rect x="15" y="6" width="4" height="12"/></svg>
            </button>
          </div>
        </div>

        <div class="prop-section">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
            <span class="prop-title" style="margin:0;">均分間距 & 對齊至</span>
          </div>
          <div style="display:flex;gap:4px;align-items:center;margin-bottom:8px;">
            <button class="svg-icon-btn" data-dist="spaceV" title="垂直均分間距" style="width:32px;">
              <svg viewBox="0 0 24 24"><rect x="6" y="4" width="12" height="4"/><path d="M12 9v6M10 11l2-2 2 2M10 13l2 2 2-2"/><rect x="6" y="16" width="12" height="4"/></svg>
            </button>
            <button class="svg-icon-btn" data-dist="spaceH" title="水平均分間距" style="width:32px;">
              <svg viewBox="0 0 24 24"><rect x="4" y="6" width="4" height="12"/><path d="M9 12h6M11 10l-2 2 2 2M13 10l2 2-2 2"/><rect x="16" y="6" width="4" height="12"/></svg>
            </button>
            <div class="input-group" style="flex:1;"><label>間距</label><input type="number" id="inpDistSpace" value="0" min="0" /></div>
          </div>
          <div class="color-row">
            <span>對齊基準 (Align To)：</span>
            <div style="display:flex;gap:4px;">
              <button class="icon-action-btn active-mini" data-alignto="artboard" title="對齊工作區域">畫板</button>
              <button class="icon-action-btn" data-alignto="selection" title="對齊選取範圍">選取</button>
              <button class="icon-action-btn" data-alignto="key" title="對齊關鍵物件 (先多選再點一下基準物件)">關鍵物件</button>
            </div>
          </div>
        </div>

        <div class="prop-section">
          <div class="prop-title">路徑管理員 (Pathfinder)</div>
          <div class="pathfinder-4-grid">
            <button class="pf-icon-btn" data-pf="unite" title="聯集 (Unite)：合併重疊形狀為單一外框">
              <svg viewBox="0 0 28 24"><path d="M4 4h11v5h9v11H13v-5H4z" fill="#e8e8e8" stroke="#fff" stroke-width="1"/></svg>
              <span>聯集</span>
            </button>
            <button class="pf-icon-btn" data-pf="subtract" title="減去上層 (Minus Front)：用上方物件挖空下方">
              <svg viewBox="0 0 28 24"><path d="M4 4h11v5h-2v6h2v5H4z" fill="#e8e8e8"/><rect x="13" y="9" width="11" height="11" fill="none" stroke="#aaa" stroke-dasharray="2 1"/></svg>
              <span>減去上層</span>
            </button>
            <button class="pf-icon-btn" data-pf="intersect" title="交集 (Intersect)：僅保留重疊區域">
              <svg viewBox="0 0 28 24"><rect x="4" y="4" width="11" height="11" fill="none" stroke="#888" stroke-dasharray="2 1"/><rect x="13" y="9" width="11" height="11" fill="none" stroke="#888" stroke-dasharray="2 1"/><rect x="13" y="9" width="2" height="6" fill="#e8e8e8"/></svg>
              <span>交集</span>
            </button>
            <button class="pf-icon-btn" data-pf="exclude" title="差集 (Exclude)：挖空重疊部分">
              <svg viewBox="0 0 28 24"><rect x="4" y="4" width="11" height="11" fill="#e8e8e8"/><rect x="13" y="9" width="11" height="11" fill="#e8e8e8"/><rect x="13" y="9" width="2" height="6" fill="#262626"/></svg>
              <span>差集</span>
            </button>
          </div>
        </div>

        <div class="prop-section">
          <div class="prop-title">排列順序 (Arrange)</div>
          <div class="action-grid">
            <button class="icon-action-btn" id="btnBringFront">最前</button>
            <button class="icon-action-btn" id="btnBringForward">前移</button>
            <button class="icon-action-btn" id="btnSendBackward">後移</button>
            <button class="icon-action-btn" id="btnSendBack">最後</button>
          </div>
        </div>
      </div>

      <!-- 頁籤 3：字元與段落面板 -->
      <div class="panel-content" id="tab-typography">
        <div class="prop-section">
          <div class="prop-title">字元設定 (Character)</div>
          <div class="input-group" style="margin-bottom:6px;">
            <label>內容</label>
            <input type="text" id="inpTextContent" placeholder="選取文字物件後在此編輯..." />
          </div>

          <div style="margin-bottom:6px;position:relative;">
            <div style="display:flex;justify-content:space-between;margin-bottom:3px;">
              <span style="color:var(--text-secondary);">字體家族 (懸停/滾動即時預覽)</span>
            </div>
            <input type="hidden" id="selFontFamily" value="'Noto Sans TC', sans-serif" />
            <button type="button" id="btnFontPicker" class="dark-select" style="width:100%;margin-bottom:6px;text-align:left;display:flex;justify-content:space-between;align-items:center;cursor:pointer;">
              <span id="lblCurrentFont" style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap;">思源黑體 (Noto Sans TC)</span>
              <span style="font-size:10px;opacity:0.7;">▼</span>
            </button>
            <div id="fontDropdownList" style="display:none;position:absolute;left:0;right:0;top:48px;max-height:280px;overflow-y:auto;background:#1e1e1e;border:1px solid #444;border-radius:4px;z-index:999;box-shadow:0 8px 24px rgba(0,0,0,0.6);"></div>

            <div style="display:flex;gap:4px;">
              <button class="icon-action-btn" id="btnLoadLocalFonts" style="flex:1;" title="讀取電腦內安裝的所有字型">讀取本機字體</button>
              <button class="icon-action-btn" id="btnImportFontFile" style="flex:1;" title="匯入 .ttf / .otf 字型檔永久存入資料庫">+ 匯入字型檔</button>
              <input type="file" id="fontFileInput" accept=".ttf,.otf,.woff,.woff2" style="display:none" />
            </div>
          </div>

          <div class="prop-grid" style="margin-bottom:6px;">
            <div class="input-group"><label>大小</label><input type="number" id="inpFontSize" value="32" min="6" /></div>
            <div class="input-group">
              <label>字重</label>
              <select id="selFontWeight" class="dark-select">
                <option value="300">細體 (300)</option>
                <option value="400" selected>標準 (400)</option>
                <option value="700">粗體 (700)</option>
                <option value="900">特粗 (900)</option>
              </select>
            </div>
            <div class="input-group"><label>字距</label><input type="number" id="inpLetterSpacing" value="0" step="1" title="字元間距 (Tracking)" /></div>
            <div class="input-group"><label>行距</label><input type="number" id="inpLineHeight" value="1.2" min="0.5" max="4" step="0.1" /></div>
          </div>
        </div>

        <div class="prop-section">
          <div class="prop-title">段落對齊與書寫方向 (Paragraph)</div>
          <div class="action-grid" style="margin-bottom:6px;">
            <button class="icon-action-btn" data-textalign="start" title="文字靠左/靠上對齊">靠左</button>
            <button class="icon-action-btn" data-textalign="middle" title="文字置中對齊">置中</button>
            <button class="icon-action-btn" data-textalign="end" title="文字靠右/靠下對齊">靠右</button>
            <button class="icon-action-btn" id="btnTextPathOffset" title="調整路徑文字起始偏移">+偏移</button>
          </div>
          <div style="display:flex;gap:4px;">
            <button class="icon-action-btn active-mini" data-writingmode="horizontal-tb" style="flex:1;" title="傳統橫向書寫">橫排文字 (→)</button>
            <button class="icon-action-btn" data-writingmode="vertical-rl" style="flex:1;" title="繁體中文直式書寫（由上而下、英數字正立）">直排文字 (↓)</button>
          </div>
        </div>

        <div class="prop-section">
          <div class="prop-title">進階文字向量功能</div>
          <button class="menu-btn" id="btnTextOnPath" style="width:100%;justify-content:center;border:1px solid #444;margin-bottom:6px;">〰️ 將文字沿著選取的路徑排列</button>
          <button class="menu-btn primary" id="btnCreateOutlines" style="width:100%;justify-content:center;" title="Ctrl + Shift + O">✒️ 建立外框 (文字轉貝茲向量路徑)</button>
        </div>
      </div>

      <!-- 頁籤 4：圖層與全域色票庫 -->
      <div class="panel-content" id="tab-layers">
        <div class="prop-section">
          <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:6px;">
            <span class="prop-title" style="margin:0;">色票資料庫 (Swatches)</span>
            <span style="font-size:10px;color:#888;">點擊套用顏色</span>
          </div>
          <div id="swatchesGrid" class="swatches-grid"></div>
        </div>

        <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
          <span class="prop-title" style="margin:0;">圖層順序 (Layers)</span>
          <button class="icon-action-btn" id="btnDeleteSelected" style="color:#ff6b6b;">刪除</button>
        </div>
        <div id="layersList"></div>
      </div>
    </div>
  </div>

  <!-- 底部狀態列 -->
  <div class="statusbar">
    <span id="statusTool">工具: 選取工具 (V)</span>
    <span id="statusCoords">X: 0, Y: 0</span>
    <span id="statusHint" style="color:#888;">提示：Alt+滾輪縮放畫布 / Ctrl+滾輪左右橫移畫布；Shift+O 編輯或 Alt+拖曳複製工作區</span>
  </div>

  <!-- 多格式匯出視窗 -->
  <div class="modal-backdrop" id="exportModal">
    <div class="modal-box" style="width:420px;">
      <div class="modal-header">
        <span>匯出設計作品 (Export As)</span>
        <button class="menu-btn" id="btnCloseExport">✕</button>
      </div>
      <div style="padding:16px;display:flex;flex-direction:column;gap:12px;">
        <div class="input-group">
          <label style="min-width:64px;">檔案名稱</label>
          <input type="text" id="inpExportName" value="VectorStudio_作品" />
        </div>
        <div class="input-group">
          <label style="min-width:64px;">匯出格式</label>
          <select id="selExportFormat" class="dark-select">
            <option value="svg">SVG 向量圖檔 (.svg — 無限放大不失真)</option>
            <option value="pdf">PDF 印刷向量文件 (.pdf — 依工作區尺寸輸出)</option>
            <option value="png">PNG 透明背景點陣圖 (.png)</option>
            <option value="jpg">JPG 白底高畫質點陣圖 (.jpg)</option>
            <option value="webp">WebP 網頁高壓縮圖檔 (.webp)</option>
          </select>
        </div>
        <div class="input-group" id="exportScaleRow">
          <label style="min-width:64px;">解析度倍率</label>
          <select id="selExportScale" class="dark-select">
            <option value="1">1x 標準螢幕畫質 (96 DPI)</option>
            <option value="2" selected>2x 高清視網膜畫質 (192 DPI)</option>
            <option value="3.125">3.125x 商業印刷畫質 (300 DPI)</option>
          </select>
        </div>
        <button class="menu-btn primary" id="btnConfirmExport" style="justify-content:center;padding:8px;">立即下載匯出檔案</button>
      </div>
    </div>
  </div>

  <!-- Adobe Illustrator 快捷鍵一覽視窗 -->
  <div class="modal-backdrop" id="shortcutsModal">
    <div class="modal-box">
      <div class="modal-header">
        <span>Adobe Illustrator 快捷鍵對照表</span>
        <button class="menu-btn" id="btnCloseShortcuts">✕</button>
      </div>
      <div class="modal-body">
        <div class="shortcut-row"><span>選取 / 直接選取</span><span><kbd>V</kbd> / <kbd>A</kbd></span></div>
        <div class="shortcut-row"><span>鋼筆 / 鉛筆工具</span><span><kbd>P</kbd> / <kbd>N</kbd></span></div>
        <div class="shortcut-row"><span>形狀建立程式 (合併/削去)</span><kbd>Shift + M</kbd></div>
        <div class="shortcut-row"><span>工作區域工具 (縮放/複製畫板)</span><kbd>Shift + O</kbd></div>
        <div class="shortcut-row"><span>矩形 / 橢圓 / 線段</span><span><kbd>M</kbd> / <kbd>L</kbd> / <kbd>\</kbd></span></div>
        <div class="shortcut-row"><span>文字 / 漸層 / 滴管</span><span><kbd>T</kbd> / <kbd>G</kbd> / <kbd>I</kbd></span></div>
        <div class="shortcut-row"><span>放大縮小畫布 (Ai 原生滾輪)</span><kbd>Alt + 滾輪</kbd></div>
        <div class="shortcut-row"><span>左右水平捲動畫布 (Ai 原生滾輪)</span><kbd>Ctrl + 滾輪</kbd></div>
        <div class="shortcut-row"><span>手形平移 / 縮放工具</span><span><kbd>H</kbd> (<kbd>Space</kbd>) / <kbd>Z</kbd></span></div>
        <div class="shortcut-row"><span>Alt + 拖曳物件/畫板</span><kbd>原地複製物件或工作區</kbd></div>
        <div class="shortcut-row"><span>Shift + 拖曳物件</span><kbd>鎖定 X/Y/45° 軸向</kbd></div>
        <div class="shortcut-row"><span>再次變形 / 重複複製</span><kbd>Ctrl + D</kbd></div>
        <div class="shortcut-row"><span>群組 / 解散群組</span><span><kbd>Ctrl + G</kbd> / <kbd>Shift+G</kbd></span></div>
        <div class="shortcut-row"><span>製作 / 釋放剪裁遮罩</span><span><kbd>Ctrl + 7</kbd> / <kbd>Alt+7</kbd></span></div>
        <div class="shortcut-row"><span>文字建立外框 (轉路徑)</span><kbd>Ctrl + Shift + O</kbd></div>
        <div class="shortcut-row"><span>顯示/隱藏尺標</span><kbd>Ctrl + R</kbd></div>
        <div class="shortcut-row"><span>智慧參考線開關</span><kbd>Ctrl + U</kbd></div>
        <div class="shortcut-row"><span>外框線骨架檢視</span><kbd>Ctrl + Y</kbd></div>
        <div class="shortcut-row"><span>切換填色/筆畫 / 互換</span><span><kbd>X</kbd> / <kbd>Shift + X</kbd></span></div>
        <div class="shortcut-row"><span>預設白底黑框 / 無色</span><span><kbd>D</kbd> / <kbd>/</kbd></span></div>
      </div>
    </div>
  </div>

  <!-- 依序載入主控核心與獨立功能模組 (保證無跨網域問題) -->
  <script src="js/core.js"></script>
  <script src="js/artboard.js"></script>
  <script src="js/tools.js"></script>
  <script src="js/gradient.js"></script>
  <script src="js/align.js"></script>
  <script src="js/typography.js"></script>
  <script src="js/trace.js"></script>
  <script src="js/shortcuts.js"></script>
  <script src="js/io.js"></script>
  <script src="js/draft.js"></script>
</body>
</html>
