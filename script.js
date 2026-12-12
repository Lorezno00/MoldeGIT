/**
 * ==========================================================================
 * 3D NEGATIVE SPACE TYPE TOOL — ENGINE & ARCHITECTURAL 3D UI
 * ==========================================================================
 */

const DEFAULT_FONT_ENTRIES = [
  {
    id: 'default-rom-regular',
    name: 'ABCROMTrial-Regular.otf',
    sizeLabel: 'Default',
    localPath: './fonts/ROM/ABC ROM/ABCROMTrial-Regular.otf',
    fallbackUrl: 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/inter/Inter%5Bopsz%2Cwght%5D.ttf'
  },
  {
    id: 'default-synt-regular',
    name: 'ABCSyntTrial-Regular.otf',
    sizeLabel: 'Default',
    localPath: './fonts/Synt/ABC Synt/ABCSyntTrial-Regular.otf',
    fallbackUrl: null
  },
  {
    id: 'default-asfalt-regular',
    name: 'ABCAsfaltTrial-Regular.otf',
    sizeLabel: 'Default',
    localPath: './fonts/Asfalt/ABC Asfalt/ABCAsfaltTrial-Regular.otf',
    fallbackUrl: null
  },
  {
    id: 'default-stefan-simple',
    name: 'ABCStefanTrial-Simple.otf',
    sizeLabel: 'Default',
    localPath: './fonts/Stefan/ABC Stefan/ABCStefanTrial-Simple.otf',
    fallbackUrl: null
  }
];

const fontDrawers = [];
let activeFontId = null;
let dynamicFontStyleEl = null;

// ==========================================================================
// LIGHT DIRECTION PRESETS (4 Diagonal Directions for High Contrast Mode)
// ==========================================================================
const LIGHT_DIRECTIONS = [
  { id: 'tl', arrow: '↖', angleDeg: 225, icon: './icons/SVG/view/lightUpLeft.svg',    lx: -0.35, ly:  0.88, lz: 0.32, label: 'Top-Left' },
  { id: 'tr', arrow: '↗', angleDeg: 315, icon: './icons/SVG/view/lightUpRight.svg',   lx:  0.35, ly:  0.88, lz: 0.32, label: 'Top-Right' },
  { id: 'br', arrow: '↘', angleDeg: 45,  icon: './icons/SVG/view/lightDownRight.svg', lx:  0.35, ly: -0.88, lz: 0.32, label: 'Bottom-Right' },
  { id: 'bl', arrow: '↙', angleDeg: 135, icon: './icons/SVG/view/lightDownLeft.svg',  lx: -0.35, ly: -0.88, lz: 0.32, label: 'Bottom-Left' }
];

// ==========================================================================
// TYPOGRAPHIC POINTS (`pt`) CONVERSION & RANGES
// ==========================================================================
const PT_TO_PX = 96 / 72;

const PARAM_RANGES_PT = {
  blockWidth:   { minPt: 50,   maxPt: 250, stepPt: 1 },
  depth:        { minPt: -350, maxPt: 350, stepPt: 1 },
  blockSpacing: { minPt: 0,    maxPt: 100, stepPt: 1 },
  lineSpacing:  { minPt: 0,    maxPt: 200, stepPt: 1 },
  strokeWidth:  { minPt: 0.25, maxPt: 5,   stepPt: 0.25 },
  fontSize:     { minPt: 32,   maxPt: 200, stepPt: 1 }
};

function ptToScenePx(ptVal) {
  return ptVal * PT_TO_PX;
}

function scenePxToPt(pxVal) {
  return pxVal / PT_TO_PX;
}

function formatPt(ptVal, isStroke = false) {
  if (isStroke) {
    return `${Number(ptVal.toFixed(2))}pt`;
  }
  return `${Math.round(ptVal * 10) / 10}pt`;
}

function formatTaperValue(taper) {
  if (taper > 0) return `+${taper}%`;
  return `${taper}%`;
}

function formatFileSize(bytes) {
  if (!bytes || bytes <= 0) return 'OTF';
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))}KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1)}MB`;
}

const DEFAULT_STATE = {
  text: 'MOLD.ER',
  viewMode: 'orthogonal', // 'orthogonal' | 'perspective'
  colorMode: 'flat',      // 'flat' (Outline) | 'grayscale' | 'bw' (High Contrast)
  lightDirIndex: 0,       // 0: ↖, 1: ↗, 2: ↘, 3: ↙
  bgMode: 'white',        // 'white' (Positive) | 'black' (Negative)
  exportFormat: 'png',    // 'png' | 'pdf' | 'svg' | 'obj' | 'jpg'
  blockWidth: 112,        // pt
  depth: 64,              // pt
  twist: 0,               // deg (-180..180)
  taper: 0,               // % (-90..90)
  direction: 50,          // deg (0..360)
  blockSpacing: 0,        // pt (2b: Type Spacing — 0 di default per blocco unito)
  lineSpacing: 50,        // pt (2c: Type Interline)
  strokeWidth: 0.75,      // pt (2d: General Stroke)
  fontSize: 116           // pt (2a: Type Size)
};

const state = { ...DEFAULT_STATE };

// ==========================================================================
// SELECTION & LOCAL OVERRIDES STATE
// ==========================================================================
const blockOverrides = new Map();
const pieceOverrides = new Map();

const selection = {
  mode: 'none', // 'none' | 'block' | 'piece'
  blocks: new Set(),
  pieces: new Set(),
  activeBlock: null,
  activePiece: null
};

let pickableMeshes = [];
const pieceInfoRegistry = new Map();
const blockGroupLabelRegistry = new Map();

function getActiveFontDrawer() {
  return fontDrawers.find((d) => d.id === activeFontId) || null;
}

function getActiveFontObj() {
  const found = getActiveFontDrawer();
  return found ? found.fontObj : null;
}

function getActiveFontName() {
  const found = getActiveFontDrawer();
  return found ? found.name.replace(/\.[^/.]+$/, '') : 'No-Font';
}

function applyActiveFontToTextWell() {
  if (!deckTextEditorEl) return;
  const drawer = getActiveFontDrawer();
  if (!drawer || !drawer.fontFaceFamily) {
    deckTextEditorEl.style.fontFamily = '"Inter", sans-serif';
    return;
  }
  deckTextEditorEl.style.fontFamily = `"${drawer.fontFaceFamily}", "Inter", sans-serif`;
}

function registerWebFontFace(fontId, fontUrlOrBlobUrl) {
  if (!dynamicFontStyleEl) {
    dynamicFontStyleEl = document.createElement('style');
    dynamicFontStyleEl.id = 'molder-dynamic-fonts';
    document.head.appendChild(dynamicFontStyleEl);
  }
  const familyName = `MolderUserFont_${fontId.replace(/[^a-zA-Z0-9_-]/g, '_')}`;
  dynamicFontStyleEl.textContent += `
    @font-face {
      font-family: "${familyName}";
      src: url("${fontUrlOrBlobUrl}");
      font-display: swap;
    }
  `;
  return familyName;
}

function makePieceKey(charIdx, pieceIdx) {
  return `${charIdx}:${pieceIdx}`;
}

function parsePieceKey(key) {
  const [c, p] = key.split(':').map(Number);
  return { charIdx: c, pieceIdx: p };
}

function hasActiveSelection() {
  return (
    (selection.mode === 'block' && selection.blocks.size > 0) ||
    (selection.mode === 'piece' && selection.pieces.size > 0)
  );
}

function isPieceSelected(charIdx, pieceIdx) {
  if (selection.mode === 'block') return selection.blocks.has(charIdx);
  if (selection.mode === 'piece') return selection.pieces.has(makePieceKey(charIdx, pieceIdx));
  return false;
}

function clearSelection(shouldSync = true) {
  selection.mode = 'none';
  selection.blocks.clear();
  selection.pieces.clear();
  selection.activeBlock = null;
  selection.activePiece = null;
  if (shouldSync) {
    syncControlsUI();
    updateSelectionMaterials();
    renderScene();
  }
}

function selectSingleBlockGroup(charIndices) {
  const list = Array.isArray(charIndices) && charIndices.length > 0 ? charIndices : [charIndices];
  selection.mode = 'block';
  selection.blocks.clear();
  selection.pieces.clear();
  list.forEach((idx) => selection.blocks.add(idx));
  selection.activeBlock = list[0];
  selection.activePiece = null;
  syncControlsUI();
  updateSelectionMaterials();
  renderScene();
}

function toggleBlockGroupInSelection(charIndices) {
  const list = Array.isArray(charIndices) && charIndices.length > 0 ? charIndices : [charIndices];
  if (selection.mode !== 'block') {
    const nextBlocks = new Set();
    selection.pieces.forEach((k) => {
      const primaryIdx = parsePieceKey(k).charIdx;
      const meta = blockGroupLabelRegistry.get(primaryIdx);
      if (meta && meta.charIndices) meta.charIndices.forEach((ci) => nextBlocks.add(ci));
      else nextBlocks.add(primaryIdx);
    });
    selection.mode = 'block';
    selection.pieces.clear();
    selection.blocks = nextBlocks;
  }

  const alreadySelected = list.every((idx) => selection.blocks.has(idx));
  if (alreadySelected) {
    list.forEach((idx) => selection.blocks.delete(idx));
    if (selection.blocks.size === 0) {
      clearSelection(true);
      return;
    }
    if (list.includes(selection.activeBlock)) {
      selection.activeBlock = Array.from(selection.blocks)[0];
    }
  } else {
    list.forEach((idx) => selection.blocks.add(idx));
    selection.activeBlock = list[0];
  }

  syncControlsUI();
  updateSelectionMaterials();
  renderScene();
}

function selectSinglePiece(charIdx, pieceIdx) {
  const key = makePieceKey(charIdx, pieceIdx);
  selection.mode = 'piece';
  selection.blocks.clear();
  selection.pieces.clear();
  selection.pieces.add(key);
  selection.activeBlock = charIdx;
  selection.activePiece = key;
  syncControlsUI();
  updateSelectionMaterials();
  renderScene();
}

function togglePieceInSelection(charIdx, pieceIdx) {
  const key = makePieceKey(charIdx, pieceIdx);
  if (selection.mode !== 'piece') {
    selection.mode = 'piece';
    selection.blocks.clear();
    selection.pieces.clear();
  }

  if (selection.pieces.has(key)) {
    selection.pieces.delete(key);
    if (selection.pieces.size === 0) {
      clearSelection(true);
      return;
    }
    if (selection.activePiece === key) {
      const last = Array.from(selection.pieces).pop();
      selection.activePiece = last;
      selection.activeBlock = parsePieceKey(last).charIdx;
    }
  } else {
    selection.pieces.add(key);
    selection.activePiece = key;
    selection.activeBlock = charIdx;
  }

  syncControlsUI();
  updateSelectionMaterials();
  renderScene();
}

function resetSelectedOverrides() {
  if (!hasActiveSelection()) return;

  if (selection.mode === 'block') {
    selection.blocks.forEach((charIdx) => {
      blockOverrides.delete(charIdx);
      for (const key of Array.from(pieceOverrides.keys())) {
        if (parsePieceKey(key).charIdx === charIdx) pieceOverrides.delete(key);
      }
    });
  } else if (selection.mode === 'piece') {
    selection.pieces.forEach((key) => pieceOverrides.delete(key));
  }

  enforceBlockWidthConstraints();
  rebuildScene();
}

function pruneStaleOverrides() {
  const maxLen = state.text.length;
  for (const charIdx of Array.from(blockOverrides.keys())) {
    if (charIdx >= maxLen || /\s/.test(state.text[charIdx])) blockOverrides.delete(charIdx);
  }
  for (const key of Array.from(pieceOverrides.keys())) {
    const { charIdx } = parsePieceKey(key);
    if (charIdx >= maxLen || /\s/.test(state.text[charIdx])) pieceOverrides.delete(key);
  }
  if (selection.mode === 'block') {
    for (const charIdx of Array.from(selection.blocks)) {
      if (charIdx >= maxLen || /\s/.test(state.text[charIdx])) selection.blocks.delete(charIdx);
    }
    if (selection.blocks.size === 0) clearSelection(false);
  } else if (selection.mode === 'piece') {
    for (const key of Array.from(selection.pieces)) {
      const { charIdx } = parsePieceKey(key);
      if (charIdx >= maxLen || /\s/.test(state.text[charIdx])) selection.pieces.delete(key);
    }
    if (selection.pieces.size === 0) clearSelection(false);
  }
}

function getEffectiveBlockParams(charIdx) {
  const bOv = blockOverrides.get(charIdx);
  const ch = state.text[charIdx] || '';

  let effectiveWidth = state.blockWidth;
  if (bOv && bOv.blockWidth !== undefined) {
    effectiveWidth = bOv.blockWidth;
  } else if (isPunctuationChar(ch)) {
    const punctWidthPt = getDefaultPunctuationWidthPt(ch);
    if (punctWidthPt !== null) {
      effectiveWidth = Math.min(state.blockWidth, punctWidthPt);
    }
  }

  return {
    blockWidth: effectiveWidth,
    depth:      bOv && bOv.depth !== undefined ? bOv.depth : state.depth,
    twist:      bOv && bOv.twist !== undefined ? bOv.twist : state.twist,
    taper:      bOv && bOv.taper !== undefined ? bOv.taper : state.taper
  };
}

function getEffectivePieceParams(charIdx, pieceIdx) {
  const base = getEffectiveBlockParams(charIdx);
  const key = makePieceKey(charIdx, pieceIdx);
  const pOv = pieceOverrides.get(key);
  const info = pieceInfoRegistry.get(key);
  const defaultPieceWidthPt = info ? info.baseWidthPt : base.blockWidth;

  return {
    blockWidth: base.blockWidth,
    widthPt:    pOv && pOv.widthPt !== undefined ? pOv.widthPt : defaultPieceWidthPt,
    depth:      pOv && pOv.depth !== undefined   ? pOv.depth   : base.depth,
    twist:      pOv && pOv.twist !== undefined   ? pOv.twist   : base.twist,
    taper:      pOv && pOv.taper !== undefined   ? pOv.taper   : base.taper,
    hasLocalPieceTransform: Boolean(
      pOv && (pOv.widthPt !== undefined || pOv.twist !== undefined || pOv.taper !== undefined)
    )
  };
}

function applyLocalParamChange(paramName, value) {
  if (selection.mode === 'block') {
    selection.blocks.forEach((charIdx) => {
      const ov = blockOverrides.get(charIdx) || {};
      ov[paramName] = value;
      blockOverrides.set(charIdx, ov);

      const pieceKeyProp = paramName === 'blockWidth' ? 'widthPt' : paramName;
      for (const [key, pOv] of pieceOverrides.entries()) {
        if (parsePieceKey(key).charIdx === charIdx && pOv[pieceKeyProp] !== undefined) {
          delete pOv[pieceKeyProp];
          if (Object.keys(pOv).length === 0) pieceOverrides.delete(key);
        }
      }
    });
  } else if (selection.mode === 'piece') {
    const pieceKeyProp = paramName === 'blockWidth' ? 'widthPt' : paramName;
    selection.pieces.forEach((key) => {
      const ov = pieceOverrides.get(key) || {};
      ov[pieceKeyProp] = value;
      pieceOverrides.set(key, ov);
    });
  }
}

let cursorBlinkVisible = true;
let cursorBlinkTimer = null;
let activeCursorGroup = null;

const fontMetricsCache = new Map();
const glyphBooleanCache = new Map();

// ==========================================================================
// DOM REFERENCES
// ==========================================================================
const stageEl = document.getElementById('stageContainer');
const deckPanelEl = document.getElementById('deckPanel');
const deckResizerEl = document.getElementById('deckResizer');
const hiddenTextInputEl = document.getElementById('hiddenTextInput');
const emptyCanvasHintEl = document.getElementById('emptyCanvasHint');
const hudEl = document.getElementById('stageHud');
const navHintEl = document.getElementById('navHint');
const zoomTrackEl = document.getElementById('zoomTrack');
const thumbZoomEl = document.getElementById('thumbZoom');
const valZoomEl = document.getElementById('valZoom');

const fontDropWellEl = document.getElementById('fontDropWell');
const fontDrawersListEl = document.getElementById('fontDrawersList');
const fontFileInputEl = document.getElementById('fontFileInput');

const textDropWellEl = document.getElementById('textDropWell');
const deckTextEditorEl = document.getElementById('deckTextEditor');

const trackEls = {
  fontSize:     document.querySelector('.h-cube-track[data-param="fontSize"]'),
  blockSpacing: document.querySelector('.h-cube-track[data-param="blockSpacing"]'),
  lineSpacing:  document.querySelector('.h-cube-track[data-param="lineSpacing"]'),
  strokeWidth:  document.querySelector('.h-cube-track[data-param="strokeWidth"]'),
  blockWidth:   document.querySelector('.v-cube-track[data-param="blockWidth"]'),
  depth:        document.querySelector('.v-cube-track[data-param="depth"]'),
  taper:        document.querySelector('.v-cube-track[data-param="taper"]'),
  twist:        document.querySelector('.v-cube-track[data-param="twist"]')
};

const valSizeEl = document.getElementById('valSize');
const valSpacingEl = document.getElementById('valSpacing');
const valLineSpacingEl = document.getElementById('valLineSpacing');
const valStrokeEl = document.getElementById('valStroke');

const valWidthEl = document.getElementById('valWidth');
const valDepthEl = document.getElementById('valDepth');
const valTaperEl = document.getElementById('valTaper');
const valTwistEl = document.getElementById('valTwist');

const elevatorSwitchEl = document.getElementById('elevatorSwitch');
const btnViewOrthoEl = document.getElementById('btnViewOrtho');
const btnViewPerspEl = document.getElementById('btnViewPersp');
const directionDialEl = document.getElementById('directionDial');
const knob3dSvgEl = document.getElementById('knob3dSvg');
const valDirectionEl = document.getElementById('valDirection');

const lightDirectionDialEl = document.getElementById('lightDirectionDial');
const lightKnob3dSvgEl = document.getElementById('lightKnob3dSvg');
const lightDirIconEl = document.getElementById('lightDirIcon');
const gizmoWellEl = document.getElementById('gizmoWell');
const gizmo3dSvgEl = document.getElementById('gizmo3dSvg');
const gizmoAxesColEl = document.getElementById('gizmoAxesCol');
const btnSnapAxisXEl = document.getElementById('btnSnapAxisX');
const btnSnapAxisYEl = document.getElementById('btnSnapAxisY');
const btnSnapAxisZEl = document.getElementById('btnSnapAxisZ');
const valAxisXEl = document.getElementById('valAxisX');
const valAxisYEl = document.getElementById('valAxisY');
const valAxisZEl = document.getElementById('valAxisZ');
const aspectButtons = document.querySelectorAll('#aspectControls .latch-row');
const btnExportEl = document.getElementById('btnExport');
const exportFormatButtons = document.querySelectorAll('#exportFormatControls .format-latch');

const btnClearSelectionEl = document.getElementById('btnClearSelection');
const btnToggleTypingEl = document.getElementById('btnToggleTyping');
const btnToggleBgEl = document.getElementById('btnToggleBg');
const bgBtnLabelEl = document.getElementById('bgBtnLabel');
const btnResetViewEl = document.getElementById('btnResetView');
const btnResetParamsEl = document.getElementById('btnResetParams');

const aboutWrapperEl = document.getElementById('aboutWrapper');
const btnAboutEl = document.getElementById('btnAbout');
const aboutDropdownEl = document.getElementById('aboutDropdown');

// ==========================================================================
// THREE.JS SCENE & UNIFORM LINE + SMOOTH SHADING SHADERS
// ==========================================================================
const renderer = new THREE.WebGLRenderer({
  antialias: true,
  alpha: true,
  preserveDrawingBuffer: true
});
renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, 2));
renderer.setClearColor(0xffffff, 1);
stageEl.appendChild(renderer.domElement);

const scene = new THREE.Scene();
scene.background = new THREE.Color(0xffffff);

const rootGroup = new THREE.Group();
scene.add(rootGroup);

const orthoCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, -2000, 2000);
const perspCamera = new THREE.PerspectiveCamera(38, 1, 35, 4500);

const SOLID_VERTEX_SHADER = `
  attribute vec3 aFaceNormal;
  attribute float aFaceType; // 0 = wall, 1 = front, 2 = back

  varying vec3 vNormalObj;
  varying float vFaceType;

  void main() {
    vNormalObj = aFaceNormal;
    vFaceType = aFaceType;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SOLID_FRAGMENT_SHADER = `
  uniform int uColorMode;     // 0 = flat, 1 = grayscale, 2 = bw
  uniform int uIsDarkBg;      // 0 = white bg, 1 = black bg
  uniform vec3 uLightDir;

  varying vec3 vNormalObj;
  varying float vFaceType;

  void main() {
    float tone = 1.0;

    if (uColorMode == 0) {
      tone = (uIsDarkBg == 1) ? 0.0 : 1.0;
    } else {
      vec3 n = normalize(vNormalObj);
      vec3 l = normalize(uLightDir);
      float d = dot(n, l);

      if (uColorMode == 2) {
        if (vFaceType > 0.5 && vFaceType < 1.5) {
          tone = 1.0;
        } else if (vFaceType > 1.5) {
          tone = 0.0;
        } else {
          float aa = fwidth(d) * 0.75;
          tone = smoothstep(0.04 - aa, 0.04 + aa, d);
        }
      } else {
        if (vFaceType > 0.5 && vFaceType < 1.5) {
          tone = 1.0;
        } else if (vFaceType > 1.5) {
          tone = 0.08;
        } else {
          float normD = clamp((d + 1.0) * 0.5, 0.0, 1.0);
          tone = 0.10 + 0.78 * pow(normD, 1.35);
        }
      }

      if (uIsDarkBg == 1) {
        tone = 1.0 - tone;
      }
    }

    gl_FragColor = vec4(vec3(tone), 1.0);
  }
`;

const sharedSolidMaterial = new THREE.ShaderMaterial({
  uniforms: {
    uColorMode: { value: 0 },
    uIsDarkBg:  { value: 0 },
    uLightDir:  { value: new THREE.Vector3(-0.35, 0.88, 0.32).normalize() }
  },
  vertexShader: SOLID_VERTEX_SHADER,
  fragmentShader: SOLID_FRAGMENT_SHADER,
  side: THREE.FrontSide,
  depthTest: true,
  depthWrite: true,
  polygonOffset: true,
  polygonOffsetFactor: 0.5,
  polygonOffsetUnits: 0.5
});

// Generous depth bias on visible edges so grazing curved silhouettes never get
// clipped/dashed by their own adjacent curved triangles.
const LINE_VERTEX_SHADER = `
  uniform float uStrokeWidth;
  uniform vec2 uResolution;

  attribute vec3 aOtherPos;
  attribute float aSide;
  attribute float aEnd;

  varying vec2 vUv;
  varying float vSegLen;
  varying float vHalfWidth;

  void main() {
    vec4 viewThis = modelViewMatrix * vec4(position, 1.0);
    vec4 viewOther = modelViewMatrix * vec4(aOtherPos, 1.0);

    float strokeScale = clamp(uStrokeWidth / 2.0, 0.7, 2.2);

    if (projectionMatrix[3][3] < 0.5) {
      float perspBias = 0.55 + 0.22 * strokeScale;
      viewThis.xyz += normalize(-viewThis.xyz) * perspBias;
      viewOther.xyz += normalize(-viewOther.xyz) * perspBias;
    }

    vec4 clipThis = projectionMatrix * viewThis;
    vec4 clipOther = projectionMatrix * viewOther;

    if (projectionMatrix[3][3] >= 0.5) {
      float orthoBias = 0.00028 + 0.00009 * strokeScale;
      clipThis.z -= orthoBias;
      clipOther.z -= orthoBias;
    }

    vec2 ndcThis = clipThis.xy / clipThis.w;
    vec2 ndcOther = clipOther.xy / clipOther.w;

    vec2 pxThis = (ndcThis * 0.5 + 0.5) * uResolution;
    vec2 pxOther = (ndcOther * 0.5 + 0.5) * uResolution;

    vec2 diff = (aEnd < 0.0) ? (pxOther - pxThis) : (pxThis - pxOther);
    float segLen = length(diff);
    vec2 dir = segLen > 0.0001 ? (diff / segLen) : vec2(1.0, 0.0);
    vec2 normal = vec2(-dir.y, dir.x);

    float halfW = max(0.35, uStrokeWidth * 0.5);
    float pad = halfW + 0.75;

    vec2 offsetPx = dir * (aEnd * pad) + normal * (aSide * pad);
    vec2 finalPx = pxThis + offsetPx;

    vec2 finalNdc = (finalPx / uResolution) * 2.0 - 1.0;
    gl_Position = vec4(finalNdc * clipThis.w, clipThis.z, clipThis.w);

    vUv = vec2((aEnd < 0.0) ? -pad : (segLen + pad), aSide * pad);
    vSegLen = segLen;
    vHalfWidth = halfW;
  }
`;

const LINE_FRAGMENT_SHADER = `
  uniform vec3 uColor;
  varying vec2 vUv;
  varying float vSegLen;
  varying float vHalfWidth;

  void main() {
    float clampedX = clamp(vUv.x, 0.0, vSegLen);
    float dist = length(vUv - vec2(clampedX, 0.0));
    float alpha = 1.0 - smoothstep(vHalfWidth - 0.45, vHalfWidth + 0.45, dist);
    if (alpha <= 0.02) discard;
    gl_FragColor = vec4(uColor, alpha);
  }
`;

const sharedLineMaterial = new THREE.ShaderMaterial({
  uniforms: {
    uStrokeWidth: { value: 2.0 },
    uResolution: { value: new THREE.Vector2(1, 1) },
    uColor: { value: new THREE.Color(0x111111) }
  },
  vertexShader: LINE_VERTEX_SHADER,
  fragmentShader: LINE_FRAGMENT_SHADER,
  side: THREE.DoubleSide,
  transparent: true,
  depthTest: true,
  depthWrite: false
});

const selectedLineMaterial = new THREE.ShaderMaterial({
  uniforms: {
    uStrokeWidth: { value: 2.8 },
    uResolution: { value: new THREE.Vector2(1, 1) },
    uColor: { value: new THREE.Color(0xff6a00) }
  },
  vertexShader: LINE_VERTEX_SHADER,
  fragmentShader: LINE_FRAGMENT_SHADER,
  side: THREE.DoubleSide,
  transparent: true,
  depthTest: true,
  depthWrite: false
});

function syncSolidShaderUniforms() {
  const isBlack = state.bgMode === 'black';
  const modeInt = state.colorMode === 'bw' ? 2 : state.colorMode === 'grayscale' ? 1 : 0;
  const activeLight = LIGHT_DIRECTIONS[state.lightDirIndex] || LIGHT_DIRECTIONS[0];

  sharedSolidMaterial.uniforms.uColorMode.value = modeInt;
  sharedSolidMaterial.uniforms.uIsDarkBg.value = isBlack ? 1 : 0;
  sharedSolidMaterial.uniforms.uLightDir.value.set(activeLight.lx, activeLight.ly, activeLight.lz).normalize();
}

function applyCanvasTheme() {
  const isBlack = state.bgMode === 'black';
  const isBW = state.colorMode === 'bw';
  const bgHex = isBlack ? 0x000000 : 0xffffff;
  const strokeHex = isBW
    ? (isBlack ? 0xffffff : 0x000000)
    : (isBlack ? 0xeeeeee : 0x111111);

  renderer.setClearColor(bgHex, 1);
  scene.background.setHex(bgHex);
  sharedLineMaterial.uniforms.uColor.value.setHex(strokeHex);
  syncSolidShaderUniforms();

  stageEl.classList.toggle('bg-black', isBlack);
  document.body.classList.toggle('bg-black', isBlack);
  document.body.classList.toggle('bg-white', !isBlack);

  if (btnToggleBgEl) {
    btnToggleBgEl.classList.toggle('active', isBlack);
  }
  if (bgBtnLabelEl) {
    bgBtnLabelEl.textContent = 'POS \\ NEG';
  }
}

function updateSelectionMaterials() {
  rootGroup.children.forEach((pieceGroup) => {
    const linesMesh = pieceGroup.children[1];
    if (!linesMesh || linesMesh.userData.charIdx === undefined) return;
    const { charIdx, pieceIdx } = linesMesh.userData;
    linesMesh.material = isPieceSelected(charIdx, pieceIdx)
      ? selectedLineMaterial
      : sharedLineMaterial;
  });
}

function populateUniformLinesGeometry(geom, flatSegments) {
  const numSegs = Math.floor(flatSegments.length / 6);

  if (numSegs === 0) {
    geom.setAttribute('position', new THREE.Float32BufferAttribute([], 3));
    geom.setAttribute('aOtherPos', new THREE.Float32BufferAttribute([], 3));
    geom.setAttribute('aSide', new THREE.Float32BufferAttribute([], 1));
    geom.setAttribute('aEnd', new THREE.Float32BufferAttribute([], 1));
    geom.setIndex([]);
    geom.setDrawRange(0, 0);
    return;
  }

  const positions = new Float32Array(numSegs * 4 * 3);
  const otherPositions = new Float32Array(numSegs * 4 * 3);
  const sides = new Float32Array(numSegs * 4);
  const ends = new Float32Array(numSegs * 4);
  const indices = new Uint32Array(numSegs * 6);

  for (let s = 0; s < numSegs; s++) {
    const sBase = s * 6;
    const x0 = flatSegments[sBase];
    const y0 = flatSegments[sBase + 1];
    const z0 = flatSegments[sBase + 2];
    const x1 = flatSegments[sBase + 3];
    const y1 = flatSegments[sBase + 4];
    const z1 = flatSegments[sBase + 5];

    const vBase = s * 4;
    const pBase = vBase * 3;

    const pts = [
      [x0, y0, z0, x1, y1, z1, -1, -1],
      [x0, y0, z0, x1, y1, z1,  1, -1],
      [x1, y1, z1, x0, y0, z0, -1,  1],
      [x1, y1, z1, x0, y0, z0,  1,  1]
    ];

    for (let k = 0; k < 4; k++) {
      const idx3 = pBase + k * 3;
      positions[idx3] = pts[k][0];
      positions[idx3 + 1] = pts[k][1];
      positions[idx3 + 2] = pts[k][2];

      otherPositions[idx3] = pts[k][3];
      otherPositions[idx3 + 1] = pts[k][4];
      otherPositions[idx3 + 2] = pts[k][5];

      sides[vBase + k] = pts[k][6];
      ends[vBase + k] = pts[k][7];
    }

    const iBase = s * 6;
    indices[iBase] = vBase;
    indices[iBase + 1] = vBase + 1;
    indices[iBase + 2] = vBase + 2;
    indices[iBase + 3] = vBase + 2;
    indices[iBase + 4] = vBase + 1;
    indices[iBase + 5] = vBase + 3;
  }

  geom.setAttribute('position', new THREE.BufferAttribute(positions, 3));
  geom.setAttribute('aOtherPos', new THREE.BufferAttribute(otherPositions, 3));
  geom.setAttribute('aSide', new THREE.BufferAttribute(sides, 1));
  geom.setAttribute('aEnd', new THREE.BufferAttribute(ends, 1));
  geom.setIndex(new THREE.BufferAttribute(indices, 1));
  geom.setDrawRange(0, numSegs * 6);
  geom.computeBoundingSphere();
}

const cameraRig = {
  orthoPanX: 0,
  orthoPanY: 0,
  orthoZoom: 1,
  target: new THREE.Vector3(0, 0, -40),
  radius: 780,
  theta: 0.42,
  phi: 1.32,
  roll: 0
};

function resetCameraRig() {
  cameraRig.orthoPanX = 0;
  cameraRig.orthoPanY = 0;
  cameraRig.orthoZoom = 1;
  cameraRig.target.set(0, 0, -ptToScenePx(state.depth) * 0.5);
  cameraRig.radius = 780;
  cameraRig.theta = 0.42;
  cameraRig.phi = 1.32;
  cameraRig.roll = 0;
}

// ==========================================================================
// 1. FONT DRAG & DROP + 3D DRAWERS
// ==========================================================================
function loadFontFromUrl(url) {
  return new Promise((resolve, reject) => {
    opentype.load(url, (err, font) => {
      if (err || !font) reject(err || new Error('Font load error'));
      else resolve(font);
    });
  });
}

async function initDefaultFonts() {
  for (const entry of DEFAULT_FONT_ENTRIES) {
    let loadedObj = null;
    let loadedUrl = null;
    try {
      loadedObj = await loadFontFromUrl(entry.localPath);
      loadedUrl = entry.localPath;
    } catch (_) {
      if (entry.fallbackUrl) {
        try {
          loadedObj = await loadFontFromUrl(entry.fallbackUrl);
          loadedUrl = entry.fallbackUrl;
        } catch (err) {
          console.error(`Failed to load default font (${entry.name}):`, err);
        }
      }
    }

    if (loadedObj) {
      const fontFaceFamily = registerWebFontFace(entry.id, loadedUrl);
      fontDrawers.push({
        id: entry.id,
        name: entry.name,
        sizeLabel: entry.sizeLabel,
        fontObj: loadedObj,
        fontFaceFamily
      });
    }
  }

  if (fontDrawers.length > 0) {
    activeFontId = fontDrawers[0].id;
  }

  renderFontDrawers();
  applyActiveFontToTextWell();
}

async function addUploadedFontFiles(fileList) {
  if (!fileList || fileList.length === 0) return;

  for (const file of Array.from(fileList)) {
    if (!/\.(otf|ttf|woff)$/i.test(file.name)) continue;
    try {
      const buffer = await file.arrayBuffer();
      const parsedFont = opentype.parse(buffer);
      const id = `font-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`;
      const blobUrl = URL.createObjectURL(file);
      const fontFaceFamily = registerWebFontFace(id, blobUrl);

      fontDrawers.unshift({
        id,
        name: file.name,
        sizeLabel: formatFileSize(file.size),
        fontObj: parsedFont,
        fontFaceFamily,
        blobUrl
      });
      activeFontId = id;
    } catch (err) {
      console.warn(`Invalid font file skipped: ${file.name}`, err);
    }
  }

  fontMetricsCache.clear();
  glyphBooleanCache.clear();
  renderFontDrawers();
  applyActiveFontToTextWell();
  enforceBlockWidthConstraints();
  rebuildScene();
}

function selectFontDrawer(id) {
  if (activeFontId === id) return;
  activeFontId = id;
  renderFontDrawers();
  applyActiveFontToTextWell();
  enforceBlockWidthConstraints();
  rebuildScene();
}

function removeFontDrawer(id) {
  const idx = fontDrawers.findIndex((d) => d.id === id);
  if (idx === -1) return;
  const [removed] = fontDrawers.splice(idx, 1);
  if (removed && removed.blobUrl) {
    URL.revokeObjectURL(removed.blobUrl);
  }

  if (activeFontId === id) {
    activeFontId = fontDrawers.length > 0 ? fontDrawers[0].id : null;
  }

  renderFontDrawers();
  applyActiveFontToTextWell();
  enforceBlockWidthConstraints();
  rebuildScene();
}

function renderFontDrawers() {
  if (!fontDrawersListEl) return;
  fontDrawersListEl.innerHTML = '';

  fontDrawers.forEach((drawer) => {
    const isActive = drawer.id === activeFontId;
    const item = document.createElement('div');
    item.className = `font-drawer-3d ${isActive ? 'active' : ''}`;
    item.title = `${drawer.name} (${drawer.sizeLabel})`;

    const face = document.createElement('div');
    face.className = 'drawer-face';

    const glyphSpan = document.createElement('span');
    glyphSpan.className = 'drawer-glyph';
    glyphSpan.textContent = 'T';

    const titleSpan = document.createElement('span');
    titleSpan.className = 'drawer-title';
    titleSpan.textContent = `${drawer.name} - ${drawer.sizeLabel}`;

    const closeBtn = document.createElement('button');
    closeBtn.type = 'button';
    closeBtn.className = 'drawer-close';
    closeBtn.setAttribute('aria-label', `Remove ${drawer.name}`);
    closeBtn.textContent = '×';
    closeBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      removeFontDrawer(drawer.id);
    });

    face.append(glyphSpan, titleSpan, closeBtn);

    const rightFace = document.createElement('span');
    rightFace.className = 'drawer-right';

    const bottomFace = document.createElement('span');
    bottomFace.className = 'drawer-bottom';

    item.append(face, rightFace, bottomFace);
    item.addEventListener('click', () => selectFontDrawer(drawer.id));

    fontDrawersListEl.appendChild(item);
  });
}

function initFontDropZone() {
  if (!fontDropWellEl) return;

  ['dragenter', 'dragover'].forEach((evtName) => {
    fontDropWellEl.addEventListener(evtName, (e) => {
      e.preventDefault();
      e.stopPropagation();
      fontDropWellEl.classList.add('drag-over');
    });
  });

  ['dragleave', 'drop'].forEach((evtName) => {
    fontDropWellEl.addEventListener(evtName, (e) => {
      e.preventDefault();
      e.stopPropagation();
      fontDropWellEl.classList.remove('drag-over');
    });
  });

  fontDropWellEl.addEventListener('drop', (e) => {
    const files = e.dataTransfer?.files;
    if (files && files.length > 0) {
      addUploadedFontFiles(files);
    }
  });

  fontDropWellEl.addEventListener('click', (e) => {
    if (e.target.closest('.font-drawer-3d')) return;
    if (fontFileInputEl) fontFileInputEl.click();
  });

  if (fontFileInputEl) {
    fontFileInputEl.addEventListener('change', (e) => {
      addUploadedFontFiles(e.target.files);
      fontFileInputEl.value = '';
    });
  }
}

// ==========================================================================
// 1B. DECK TEXT WELL (LIVE SYNC WITH CANVAS TYPING)
// ==========================================================================
function syncDeckTextEditorFromState() {
  if (!deckTextEditorEl) return;
  if (document.activeElement === deckTextEditorEl) return;
  if (deckTextEditorEl.innerText !== state.text) {
    deckTextEditorEl.innerText = state.text;
  }
}

function initDeckTextWell() {
  if (!deckTextEditorEl || !textDropWellEl) return;

  textDropWellEl.addEventListener('click', (e) => {
    if (e.target !== deckTextEditorEl) {
      deckTextEditorEl.focus();
    }
  });

  deckTextEditorEl.addEventListener('focus', () => {
    if (hasActiveSelection()) clearSelection(true);
  });

  deckTextEditorEl.addEventListener('input', () => {
    const raw = deckTextEditorEl.innerText.replace(/\r\n/g, '\n');
    state.text = raw;
    hiddenTextInputEl.value = raw;
    hiddenTextInputEl.selectionStart = raw.length;
    hiddenTextInputEl.selectionEnd = raw.length;

    pruneStaleOverrides();
    enforceBlockWidthConstraints();
    rebuildScene();
  });

  deckTextEditorEl.addEventListener('paste', (e) => {
    e.preventDefault();
    const plain = (e.clipboardData || window.clipboardData).getData('text/plain');
    document.execCommand('insertText', false, plain);
  });

  deckTextEditorEl.addEventListener('keydown', (e) => {
    e.stopPropagation();
    if (e.key === 'Escape') {
      deckTextEditorEl.blur();
    }
  });
}

// ==========================================================================
// RESIZABLE BOTTOM CONSOLE HEIGHT
// ==========================================================================
function initPanelHeightResizer() {
  if (!deckResizerEl || !deckPanelEl) return;

  let isDragging = false;
  let startY = 0;
  let startHeight = 0;

  deckResizerEl.addEventListener('pointerdown', (e) => {
    isDragging = true;
    startY = e.clientY;
    startHeight = deckPanelEl.getBoundingClientRect().height;
    deckPanelEl.classList.add('resizing');
    deckResizerEl.setPointerCapture(e.pointerId);
    document.body.style.cursor = 'ns-resize';
  });

  deckResizerEl.addEventListener('pointermove', (e) => {
    if (!isDragging) return;
    const deltaY = startY - e.clientY;
    const minH = 266;
    const maxH = Math.max(minH, Math.floor(window.innerHeight * 0.40));
    const nextH = Math.min(maxH, Math.max(minH, startHeight + deltaY));
    deckPanelEl.style.height = `${nextH}px`;
    updateAll3DSliderThumbs();
    handleResize();
  });

  const stopDrag = () => {
    if (!isDragging) return;
    isDragging = false;
    deckPanelEl.classList.remove('resizing');
    document.body.style.cursor = '';
    updateAll3DSliderThumbs();
    handleResize();
  };

  deckResizerEl.addEventListener('pointerup', stopDrag);
  deckResizerEl.addEventListener('pointercancel', stopDrag);
}

// ==========================================================================
// INTERACTIVE 3D CUBE SLIDERS
// ==========================================================================
function getSliderSpec(paramName) {
  switch (paramName) {
    case 'fontSize':
      return {
        orientation: 'horizontal',
        min: PARAM_RANGES_PT.fontSize.minPt,
        max: PARAM_RANGES_PT.fontSize.maxPt,
        step: PARAM_RANGES_PT.fontSize.stepPt,
        get: () => state.fontSize,
        set: (v) => {
          state.fontSize = v;
          if (valSizeEl) valSizeEl.textContent = formatPt(v, false);
          enforceBlockWidthConstraints();
          rebuildScene();
        }
      };
    case 'blockSpacing':
      return {
        orientation: 'horizontal',
        min: PARAM_RANGES_PT.blockSpacing.minPt,
        max: PARAM_RANGES_PT.blockSpacing.maxPt,
        step: PARAM_RANGES_PT.blockSpacing.stepPt,
        get: () => state.blockSpacing,
        set: (v) => {
          state.blockSpacing = v <= 0.0001 ? 0 : v;
          if (valSpacingEl) valSpacingEl.textContent = formatPt(state.blockSpacing, false);
          rebuildScene();
        }
      };
    case 'lineSpacing':
      return {
        orientation: 'horizontal',
        min: PARAM_RANGES_PT.lineSpacing.minPt,
        max: PARAM_RANGES_PT.lineSpacing.maxPt,
        step: PARAM_RANGES_PT.lineSpacing.stepPt,
        get: () => state.lineSpacing,
        set: (v) => {
          state.lineSpacing = v <= 0.0001 ? 0 : v;
          if (valLineSpacingEl) valLineSpacingEl.textContent = formatPt(state.lineSpacing, false);
          rebuildScene();
        }
      };
    case 'strokeWidth':
      return {
        orientation: 'horizontal',
        min: PARAM_RANGES_PT.strokeWidth.minPt,
        max: PARAM_RANGES_PT.strokeWidth.maxPt,
        step: PARAM_RANGES_PT.strokeWidth.stepPt,
        get: () => state.strokeWidth,
        set: (v) => {
          state.strokeWidth = Math.min(PARAM_RANGES_PT.strokeWidth.maxPt, v);
          if (valStrokeEl) valStrokeEl.textContent = formatPt(state.strokeWidth, true);
          renderScene();
        }
      };
    case 'blockWidth':
      return {
        orientation: 'vertical',
        min: PARAM_RANGES_PT.blockWidth.minPt,
        max: PARAM_RANGES_PT.blockWidth.maxPt,
        step: PARAM_RANGES_PT.blockWidth.stepPt,
        get: () => {
          if (selection.mode === 'block' && selection.activeBlock !== null) {
            return getEffectiveBlockParams(selection.activeBlock).blockWidth;
          }
          if (selection.mode === 'piece' && selection.activePiece !== null) {
            const { charIdx, pieceIdx } = parsePieceKey(selection.activePiece);
            return getEffectivePieceParams(charIdx, pieceIdx).widthPt;
          }
          return state.blockWidth;
        },
        set: (v) => {
          const valPt = Math.max(PARAM_RANGES_PT.blockWidth.minPt, v);
          if (hasActiveSelection()) applyLocalParamChange('blockWidth', valPt);
          else state.blockWidth = valPt;
          if (valWidthEl) valWidthEl.textContent = formatPt(valPt, false);
          rebuildScene();
        }
      };
    case 'depth':
      return {
        orientation: 'vertical',
        min: PARAM_RANGES_PT.depth.minPt,
        max: PARAM_RANGES_PT.depth.maxPt,
        step: PARAM_RANGES_PT.depth.stepPt,
        get: () => {
          if (selection.mode === 'block' && selection.activeBlock !== null) {
            return getEffectiveBlockParams(selection.activeBlock).depth;
          }
          if (selection.mode === 'piece' && selection.activePiece !== null) {
            const { charIdx, pieceIdx } = parsePieceKey(selection.activePiece);
            return getEffectivePieceParams(charIdx, pieceIdx).depth;
          }
          return state.depth;
        },
        set: (v) => {
          const valPt = Math.abs(v) <= 0.0001 ? 0 : v;
          if (hasActiveSelection()) applyLocalParamChange('depth', valPt);
          else state.depth = valPt;
          if (valDepthEl) valDepthEl.textContent = formatPt(valPt, false);
          rebuildScene();
        }
      };
    case 'taper':
      return {
        orientation: 'vertical',
        min: -90,
        max: 90,
        step: 1,
        get: () => {
          if (selection.mode === 'block' && selection.activeBlock !== null) {
            return getEffectiveBlockParams(selection.activeBlock).taper;
          }
          if (selection.mode === 'piece' && selection.activePiece !== null) {
            const { charIdx, pieceIdx } = parsePieceKey(selection.activePiece);
            return getEffectivePieceParams(charIdx, pieceIdx).taper;
          }
          return state.taper;
        },
        set: (v) => {
          const valPct = Math.round(v);
          if (hasActiveSelection()) applyLocalParamChange('taper', valPct);
          else state.taper = valPct;
          if (valTaperEl) valTaperEl.textContent = formatTaperValue(valPct);
          rebuildScene();
        }
      };
    case 'twist':
      return {
        orientation: 'vertical',
        min: -180,
        max: 180,
        step: 1,
        get: () => {
          if (selection.mode === 'block' && selection.activeBlock !== null) {
            return getEffectiveBlockParams(selection.activeBlock).twist;
          }
          if (selection.mode === 'piece' && selection.activePiece !== null) {
            const { charIdx, pieceIdx } = parsePieceKey(selection.activePiece);
            return getEffectivePieceParams(charIdx, pieceIdx).twist;
          }
          return state.twist;
        },
        set: (v) => {
          const valDeg = Math.round(v);
          if (hasActiveSelection()) applyLocalParamChange('twist', valDeg);
          else state.twist = valDeg;
          if (valTwistEl) valTwistEl.textContent = `${valDeg}°`;
          rebuildScene();
        }
      };
    default:
      return null;
  }
}

const CUBE_CENTER_OFFSET_PX = -11;
const SLIDER_SNAP_RATIOS = [0, 0.25, 0.5, 0.75, 1];
const SLIDER_SNAP_THRESHOLD = 0.035;

function positionCubeThumb(paramName, forcedRatio = null) {
  const trackEl = trackEls[paramName];
  const spec = getSliderSpec(paramName);
  if (!trackEl || !spec) return;

  const thumb = trackEl.querySelector('.cube-thumb');
  if (!thumb) return;

  let ratio = forcedRatio;
  if (ratio === null) {
    const val = spec.get();
    ratio = spec.max > spec.min ? Math.min(1, Math.max(0, (val - spec.min) / (spec.max - spec.min))) : 0;
    for (const snapR of SLIDER_SNAP_RATIOS) {
      if (Math.abs(ratio - snapR) <= 0.022) {
        ratio = snapR;
        break;
      }
    }
  }

  if (spec.orientation === 'horizontal') {
    const barWidth = Math.max(1, trackEl.clientWidth);
    thumb.style.left = `${ratio * barWidth + CUBE_CENTER_OFFSET_PX}px`;
  } else {
    const barHeight = Math.max(1, trackEl.clientHeight);
    thumb.style.top = `${(1 - ratio) * barHeight + CUBE_CENTER_OFFSET_PX}px`;
  }
}

function updateAll3DSliderThumbs() {
  Object.keys(trackEls).forEach((name) => positionCubeThumb(name));
}

function initCustom3DSliders() {
  Object.entries(trackEls).forEach(([paramName, trackEl]) => {
    if (!trackEl) return;
    const thumb = trackEl.querySelector('.cube-thumb');
    let isDragging = false;

    const applyPointerPosition = (clientX, clientY, disableSnap = false) => {
      const spec = getSliderSpec(paramName);
      if (!spec) return;

      const rect = trackEl.getBoundingClientRect();
      let ratio = 0;
      let snappedRatio = null;

      if (spec.orientation === 'horizontal') {
        const barWidth = Math.max(1, rect.width);
        const relX = clientX - rect.left;
        ratio = Math.min(1, Math.max(0, relX / barWidth));
      } else {
        const barHeight = Math.max(1, rect.height);
        const relY = clientY - rect.top;
        ratio = 1 - Math.min(1, Math.max(0, relY / barHeight));
      }

      if (!disableSnap) {
        for (const snapR of SLIDER_SNAP_RATIOS) {
          if (Math.abs(ratio - snapR) <= SLIDER_SNAP_THRESHOLD) {
            ratio = snapR;
            snappedRatio = snapR;
            break;
          }
        }
      }

      const rawVal = spec.min + ratio * (spec.max - spec.min);
      const stepped = Math.round(rawVal / spec.step) * spec.step;
      const clamped = Math.min(spec.max, Math.max(spec.min, Number(stepped.toFixed(4))));

      spec.set(clamped);
      positionCubeThumb(paramName, snappedRatio);
    };

    const stopDrag = (e) => {
      if (!isDragging) return;
      isDragging = false;
      if (e && e.pointerId !== undefined && trackEl.hasPointerCapture(e.pointerId)) {
        trackEl.releasePointerCapture(e.pointerId);
      }
    };

    trackEl.addEventListener('pointerdown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      isDragging = true;
      trackEl.setPointerCapture(e.pointerId);
      applyPointerPosition(e.clientX, e.clientY, e.altKey);
    });

    trackEl.addEventListener('pointermove', (e) => {
      if (!isDragging) return;
      if ((e.buttons & 1) === 0) {
        stopDrag(e);
        return;
      }
      applyPointerPosition(e.clientX, e.clientY, e.altKey);
    });

    trackEl.addEventListener('pointerup', stopDrag);
    trackEl.addEventListener('pointercancel', stopDrag);
    trackEl.addEventListener('lostpointercapture', () => {
      isDragging = false;
    });
    window.addEventListener('blur', () => {
      isDragging = false;
    });

    if (thumb) {
      thumb.addEventListener('keydown', (e) => {
        const spec = getSliderSpec(paramName);
        if (!spec) return;

        let dir = 0;
        if (e.key === 'ArrowRight' || e.key === 'ArrowUp') dir = 1;
        else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') dir = -1;
        else return;

        e.preventDefault();
        const mult = e.shiftKey ? 10 : 1;
        const next = Math.min(spec.max, Math.max(spec.min, spec.get() + dir * spec.step * mult));
        spec.set(Number(next.toFixed(4)));
        positionCubeThumb(paramName);
      });
    }
  });
}

// ==========================================================================
// 4B. TRUE 3D ORTHOGRAPHIC HINGED BRICK ROTARY KNOB (1:1 MATCH WITH STAGE)
// ==========================================================================
const SNAP_ANGLES = [0, 45, 90, 135, 180, 225, 270, 315, 360];
const SNAP_THRESHOLD_DEG = 5.5;

function renderTrue3DKnob(angleDeg, isActive3D, targetSvgEl = knob3dSvgEl, isCardinalTicks = true) {
  if (!targetSvgEl) return;

  const extAngle = (45 * Math.PI) / 180;
  const extX = Math.cos(extAngle);
  const extY = Math.sin(extAngle);

  const halfW = 4.0;
  const backLen = 4.0;
  const frontLen = 17.0;
  const maxDepthZ = 6.0;
  const depthZ = isActive3D ? maxDepthZ : 0.0;
  const frontZ = isActive3D ? 0.0 : -maxDepthZ;

  const baseCenterX = 27.0;
  const baseCenterY = 27.0;
  const pivotX = baseCenterX - maxDepthZ * extX;
  const pivotY = baseCenterY - maxDepthZ * extY;

  const tickAngles = isCardinalTicks ? [0, 90, 180, 270] : [45, 135, 225, 315];
  const ticksMarkup = isActive3D
    ? tickAngles
        .map((deg) => {
          const rad = (deg * Math.PI) / 180;
          const ux = Math.cos(rad);
          const uy = Math.sin(rad);
          const px = -uy;
          const py = ux;

          const midX = baseCenterX + ux * frontLen;
          const midY = baseCenterY + uy * frontLen;

          const x1 = (midX - px * halfW).toFixed(2);
          const y1 = (midY - py * halfW).toFixed(2);
          const x2 = (midX + px * halfW).toFixed(2);
          const y2 = (midY + py * halfW).toFixed(2);

          return `<line x1="${x1}" y1="${y1}" x2="${x2}" y2="${y2}" vector-effect="non-scaling-stroke" />`;
        })
        .join('')
    : '';

  const theta = (angleDeg * Math.PI) / 180;
  const dirScreenX = Math.cos(theta);
  const dirScreenY = Math.sin(theta);

  const perpScreenX = -dirScreenY;
  const perpScreenY = dirScreenX;

  const frontBase2D = [
    [
      pivotX - dirScreenX * backLen - perpScreenX * halfW,
      pivotY - dirScreenY * backLen - perpScreenY * halfW
    ],
    [
      pivotX + dirScreenX * frontLen - perpScreenX * halfW,
      pivotY + dirScreenY * frontLen - perpScreenY * halfW
    ],
    [
      pivotX + dirScreenX * frontLen + perpScreenX * halfW,
      pivotY + dirScreenY * frontLen + perpScreenY * halfW
    ],
    [
      pivotX - dirScreenX * backLen + perpScreenX * halfW,
      pivotY - dirScreenY * backLen + perpScreenY * halfW
    ]
  ];

  const shiftFront = maxDepthZ - Math.abs(frontZ);
  const f2D = frontBase2D.map(([x, y]) => [
    x + (maxDepthZ - shiftFront) * extX,
    y + (maxDepthZ - shiftFront) * extY
  ]);
  const b2D = frontBase2D.map(([x, y]) => [
    x + maxDepthZ * extX,
    y + maxDepthZ * extY
  ]);

  const fmtPts = (pts) => pts.map((p) => `${p[0].toFixed(2)},${p[1].toFixed(2)}`).join(' ');

  let svgMarkup = ticksMarkup;

  if (depthZ > 0.001) {
    const edges = [
      [0, 1],
      [1, 2],
      [2, 3],
      [3, 0]
    ];

    edges.forEach(([i, j]) => {
      const dx = f2D[j][0] - f2D[i][0];
      const dy = f2D[j][1] - f2D[i][1];
      const nx = dy;
      const ny = -dx;
      const dot = nx * extX + ny * extY;

      if (dot > 0.001) {
        const len = Math.hypot(nx, ny) || 1;
        const shadeClass =
          Math.abs(nx / len) >= Math.abs(ny / len) ? 'knob-face-right' : 'knob-face-bottom';
        svgMarkup += `<polygon class="${shadeClass}" points="${fmtPts([f2D[i], f2D[j], b2D[j], b2D[i]])}" />`;
      }
    });
  }

  const frontClass = isActive3D ? 'knob-face-front' : 'knob-face-pressed';
  svgMarkup += `<polygon class="${frontClass}" points="${fmtPts(f2D)}" />`;

  targetSvgEl.innerHTML = svgMarkup;
}

function updateDirectionBrickVisual() {
  if (!directionDialEl) return;

  const isOrtho = state.viewMode === 'orthogonal';
  directionDialEl.classList.toggle('is-flattened', !isOrtho);
  directionDialEl.setAttribute('aria-disabled', String(!isOrtho));

  const rotaryColEl = directionDialEl.closest('.rotary-col');
  if (rotaryColEl) {
    rotaryColEl.classList.toggle('is-flattened', !isOrtho);
  }

  renderTrue3DKnob(state.direction, isOrtho);

  if (valDirectionEl) {
    valDirectionEl.textContent = `${Math.round(state.direction)}°`;
  }
}

function initDirectionRotaryKnob() {
  if (!directionDialEl) return;

  let isRotating = false;

  const computeAngleFromPointer = (clientX, clientY, disableSnap = false) => {
    const rect = directionDialEl.getBoundingClientRect();
    const cx = rect.left + rect.width * (25 / 54);
    const cy = rect.top + rect.height * (23.5 / 58);
    const dx = clientX - cx;
    const dy = clientY - cy;

    let deg = (Math.atan2(dy, dx) * 180) / Math.PI;
    if (deg < 0) deg += 360;

    if (!disableSnap) {
      for (const snap of SNAP_ANGLES) {
        if (Math.abs(deg - snap) <= SNAP_THRESHOLD_DEG) {
          deg = snap === 360 ? 0 : snap;
          break;
        }
      }
    }

    return Math.round(deg) % 360;
  };

  const endRotate = (e) => {
    if (!isRotating) return;
    isRotating = false;
    if (e && e.pointerId !== undefined && directionDialEl.hasPointerCapture(e.pointerId)) {
      directionDialEl.releasePointerCapture(e.pointerId);
    }
  };

  directionDialEl.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || state.viewMode !== 'orthogonal') return;
    e.preventDefault();
    isRotating = true;
    directionDialEl.setPointerCapture(e.pointerId);
    state.direction = computeAngleFromPointer(e.clientX, e.clientY, e.altKey);
    updateDirectionBrickVisual();
    renderScene();
  });

  directionDialEl.addEventListener('pointermove', (e) => {
    if (!isRotating || state.viewMode !== 'orthogonal') return;
    if ((e.buttons & 1) === 0) {
      endRotate(e);
      return;
    }
    state.direction = computeAngleFromPointer(e.clientX, e.clientY, e.altKey);
    updateDirectionBrickVisual();
    renderScene();
  });

  directionDialEl.addEventListener('pointerup', endRotate);
  directionDialEl.addEventListener('pointercancel', endRotate);
  directionDialEl.addEventListener('lostpointercapture', () => {
    isRotating = false;
  });
  window.addEventListener('blur', () => {
    isRotating = false;
  });

  directionDialEl.addEventListener('keydown', (e) => {
    if (state.viewMode !== 'orthogonal') return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowUp') {
      e.preventDefault();
      state.direction = (state.direction + (e.shiftKey ? 45 : 5)) % 360;
      updateDirectionBrickVisual();
      renderScene();
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowDown') {
      e.preventDefault();
      state.direction = (state.direction - (e.shiftKey ? 45 : 5) + 360) % 360;
      updateDirectionBrickVisual();
      renderScene();
    }
  });
}

// ==========================================================================
// 4C. 3D LIGHT DIRECTION ROTARY KNOB (GRAYSCALE & HIGH CONTRAST, 4 CORNERS)
// ==========================================================================
function isLightControlEnabled() {
  return state.colorMode === 'grayscale' || state.colorMode === 'bw';
}

function updateLightDirectionUI() {
  if (!lightDirectionDialEl) return;

  const isEnabled = isLightControlEnabled();
  const currentLight = LIGHT_DIRECTIONS[state.lightDirIndex] || LIGHT_DIRECTIONS[0];

  lightDirectionDialEl.classList.toggle('is-flattened', !isEnabled);
  lightDirectionDialEl.setAttribute('aria-disabled', String(!isEnabled));
  lightDirectionDialEl.title = isEnabled
    ? `Light Direction: ${currentLight.label}`
    : 'Light Direction (active in Grayscale & High Contrast modes)';

  const lightColEl = lightDirectionDialEl.closest('.light-dir-col');
  if (lightColEl) {
    lightColEl.classList.toggle('is-flattened', !isEnabled);
  }

  if (lightDirIconEl) {
    lightDirIconEl.src = currentLight.icon;
    lightDirIconEl.alt = `Light Direction: ${currentLight.label}`;
  }

  renderTrue3DKnob(currentLight.angleDeg, isEnabled, lightKnob3dSvgEl, false);
}

function initLightDirectionButton() {
  if (!lightDirectionDialEl) return;

  let isRotating = false;

  const setLightIndex = (nextIdx) => {
    if (!isLightControlEnabled()) return;
    if (state.lightDirIndex === nextIdx) return;
    state.lightDirIndex = nextIdx;
    syncSolidShaderUniforms();
    updateLightDirectionUI();
    renderScene();
  };

  const computeSnappedLightIndex = (clientX, clientY) => {
    const rect = lightDirectionDialEl.getBoundingClientRect();
    const cx = rect.left + rect.width * 0.5;
    const cy = rect.top + rect.height * 0.5;
    const dx = clientX - cx;
    const dy = clientY - cy;

    if (dx < 0 && dy < 0) return 0; // Top-Left (225°) -> lightUpLeft.svg
    if (dx >= 0 && dy < 0) return 1; // Top-Right (315°) -> lightUpRight.svg
    if (dx >= 0 && dy >= 0) return 2; // Bottom-Right (45°) -> lightDownRight.svg
    return 3; // Bottom-Left (135°) -> lightDownLeft.svg
  };

  const endRotate = (e) => {
    if (!isRotating) return;
    isRotating = false;
    if (e && e.pointerId !== undefined && lightDirectionDialEl.hasPointerCapture(e.pointerId)) {
      lightDirectionDialEl.releasePointerCapture(e.pointerId);
    }
  };

  lightDirectionDialEl.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || !isLightControlEnabled()) return;
    e.preventDefault();
    isRotating = true;
    lightDirectionDialEl.setPointerCapture(e.pointerId);
    setLightIndex(computeSnappedLightIndex(e.clientX, e.clientY));
  });

  lightDirectionDialEl.addEventListener('pointermove', (e) => {
    if (!isRotating || !isLightControlEnabled()) return;
    if ((e.buttons & 1) === 0) {
      endRotate(e);
      return;
    }
    setLightIndex(computeSnappedLightIndex(e.clientX, e.clientY));
  });

  lightDirectionDialEl.addEventListener('pointerup', endRotate);
  lightDirectionDialEl.addEventListener('pointercancel', endRotate);
  lightDirectionDialEl.addEventListener('lostpointercapture', () => {
    isRotating = false;
  });
  window.addEventListener('blur', () => {
    isRotating = false;
  });

  lightDirectionDialEl.addEventListener('keydown', (e) => {
    if (!isLightControlEnabled()) return;
    if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
      e.preventDefault();
      setLightIndex((state.lightDirIndex + 1) % LIGHT_DIRECTIONS.length);
    } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
      e.preventDefault();
      setLightIndex((state.lightDirIndex - 1 + LIGHT_DIRECTIONS.length) % LIGHT_DIRECTIONS.length);
    }
  });
}

// ==========================================================================
// 6-TOP. 3D TRI-AXIS COMPASS GIZMO (PERSPECTIVE ONLY, COVERED IN ORTHOGONAL)
// ==========================================================================
function render3DCompassGizmo() {
  if (!gizmo3dSvgEl || !gizmoWellEl) return;

  const isOrtho = state.viewMode === 'orthogonal';
  gizmoWellEl.classList.toggle('is-flattened', isOrtho);
  gizmoWellEl.setAttribute('aria-disabled', String(isOrtho));
  gizmoWellEl.title = isOrtho
    ? '3D Compass Gizmo (Active in Perspective mode)'
    : 'Drag to orbit 3D view';

  const wellW = Math.max(1, gizmoWellEl.clientWidth);
  const wellH = Math.max(1, gizmoWellEl.clientHeight);
  gizmo3dSvgEl.setAttribute('viewBox', `0 0 ${wellW} ${wellH}`);

  updateGizmoAxesUI();
  updateZoomSliderUI();

  const theta = cameraRig.theta;
  const phi   = cameraRig.phi;

  const sinPhi = Math.sin(phi);
  const cosPhi = Math.cos(phi);
  const sinTheta = Math.sin(theta);
  const cosTheta = Math.cos(theta);

  const fx = sinPhi * sinTheta;
  const fy = cosPhi;
  const fz = sinPhi * cosTheta;

  const rx = cosTheta;
  const ry = 0;
  const rz = -sinTheta;

  const ux = -(ry * fz - rz * fy);
  const uy = -(rz * fx - rx * fz);
  const uz = -(rx * fy - ry * fx);

  const cosR = Math.cos(cameraRig.roll);
  const sinR = Math.sin(cameraRig.roll);
  const rRollX = rx * cosR + ux * sinR;
  const rRollY = ry * cosR + uy * sinR;
  const rRollZ = rz * cosR + uz * sinR;
  const uRollX = -rx * sinR + ux * cosR;
  const uRollY = -ry * sinR + uy * cosR;
  const uRollZ = -rz * sinR + uz * cosR;

  const s = 12.0;
  const voxels = [
    [0, 0, 0],
    [1, 0, 0], [2, 0, 0],
    [0, 1, 0], [0, 2, 0],
    [0, 0, 1], [0, 0, 2]
  ];

  const occupied = new Set(voxels.map(([vx, vy, vz]) => `${vx},${vy},${vz}`));
  const hasVoxel = (vx, vy, vz) => occupied.has(`${vx},${vy},${vz}`);

  const pivot = [s * 1.15, s * 1.15, s * 1.15];
  const cx = wellW * 0.5;
  const cy = wellH * 0.5 + 3;

  const projectVertex = ([x, y, z]) => {
    const dx = x - pivot[0];
    const dy = y - pivot[1];
    const dz = z - pivot[2];
    const sx = dx * rRollX + dy * rRollY + dz * rRollZ;
    const sy = dx * uRollX + dy * uRollY + dz * uRollZ;
    const depth = dx * fx + dy * fy + dz * fz;
    return { x: cx + sx, y: cy - sy, depth };
  };

  const lx = -0.35, ly = 0.85, lz = 0.42;
  const lLen = Math.hypot(lx, ly, lz);

  const faceDefs = [
    { dir: [ 1,  0,  0], idx: [1, 2, 6, 5] },
    { dir: [-1,  0,  0], idx: [0, 4, 7, 3] },
    { dir: [ 0,  1,  0], idx: [3, 7, 6, 2] },
    { dir: [ 0, -1,  0], idx: [0, 1, 5, 4] },
    { dir: [ 0,  0,  1], idx: [4, 5, 6, 7] },
    { dir: [ 0,  0, -1], idx: [0, 3, 2, 1] }
  ];

  const renderPrimitives = [];

  voxels.forEach(([gx, gy, gz]) => {
    const x0 = gx * s, x1 = (gx + 1) * s;
    const y0 = gy * s, y1 = (gy + 1) * s;
    const z0 = gz * s, z1 = (gz + 1) * s;

    const localCorners = [
      [0, 0, 0], [1, 0, 0], [1, 1, 0], [0, 1, 0],
      [0, 0, 1], [1, 0, 1], [1, 1, 1], [0, 1, 1]
    ];

    const v = [
      [x0, y0, z0], [x1, y0, z0], [x1, y1, z0], [x0, y1, z0],
      [x0, y0, z1], [x1, y0, z1], [x1, y1, z1], [x0, y1, z1]
    ];

    faceDefs.forEach(({ dir: [nx, ny, nz], idx }) => {
      if (hasVoxel(gx + nx, gy + ny, gz + nz)) return;

      const facing = nx * fx + ny * fy + nz * fz;
      if (facing <= 0.001) return;

      const proj = idx.map((vi) => projectVertex(v[vi]));
      const avgDepth = proj.reduce((acc, p) => acc + p.depth, 0) / 4;

      const dotL = (nx * lx + ny * ly + nz * lz) / lLen;
      let shadeClass = 'gizmo-face-mid';
      if (dotL > 0.35) shadeClass = 'gizmo-face-light';
      else if (dotL < -0.25) shadeClass = 'gizmo-face-dark';

      const pts = proj.map((p) => `${p.x.toFixed(2)},${p.y.toFixed(2)}`).join(' ');
      let faceSvg = `<polygon class="${shadeClass}" points="${pts}" stroke="none" />`;

      for (let e = 0; e < 4; e++) {
        const cA = localCorners[idx[e]];
        const cB = localCorners[idx[(e + 1) % 4]];
        const ex = cB[0] - cA[0];
        const ey = cB[1] - cA[1];
        const ez = cB[2] - cA[2];

        const ox = Math.round(ey * nz - ez * ny);
        const oy = Math.round(ez * nx - ex * nz);
        const oz = Math.round(ex * ny - ey * nx);

        const hasSameLevelNeighbor = hasVoxel(gx + ox, gy + oy, gz + oz);
        const hasUpperStepWall = hasVoxel(gx + ox + nx, gy + oy + ny, gz + oz + nz);
        const isSmoothContinuation = hasSameLevelNeighbor && !hasUpperStepWall;

        if (!isSmoothContinuation) {
          const pA = proj[e];
          const pB = proj[(e + 1) % 4];
          faceSvg += `<line x1="${pA.x.toFixed(2)}" y1="${pA.y.toFixed(2)}" x2="${pB.x.toFixed(2)}" y2="${pB.y.toFixed(2)}" vector-effect="non-scaling-stroke" />`;
        }
      }

      renderPrimitives.push({ avgDepth, svg: faceSvg });
    });
  });

  renderPrimitives.sort((a, b) => a.avgDepth - b.avgDepth);
  gizmo3dSvgEl.innerHTML = renderPrimitives.map((item) => item.svg).join('');
}

function init3DCompassGizmo() {
  if (!gizmoWellEl) return;

  let isOrbitingGizmo = false;
  let lastX = 0;
  let lastY = 0;

  const endOrbit = (e) => {
    if (!isOrbitingGizmo) return;
    isOrbitingGizmo = false;
    if (e && e.pointerId !== undefined && gizmoWellEl.hasPointerCapture(e.pointerId)) {
      gizmoWellEl.releasePointerCapture(e.pointerId);
    }
  };

  gizmoWellEl.addEventListener('pointerdown', (e) => {
    if (e.button !== 0 || state.viewMode !== 'perspective') return;
    e.preventDefault();
    isOrbitingGizmo = true;
    lastX = e.clientX;
    lastY = e.clientY;
    gizmoWellEl.setPointerCapture(e.pointerId);
  });

  gizmoWellEl.addEventListener('pointermove', (e) => {
    if (!isOrbitingGizmo || state.viewMode !== 'perspective') return;
    if ((e.buttons & 1) === 0) {
      endOrbit(e);
      return;
    }
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;

    orbitPerspective(dx * 1.4, dy * 1.4);
    renderScene();
  });

  gizmoWellEl.addEventListener('pointerup', endOrbit);
  gizmoWellEl.addEventListener('pointercancel', endOrbit);
  gizmoWellEl.addEventListener('lostpointercapture', () => {
    isOrbitingGizmo = false;
  });
}

function normalizeAngleDeg180(deg) {
  let d = Math.round(deg) % 360;
  if (d > 180) d -= 360;
  if (d <= -180) d += 360;
  return Object.is(d, -0) ? 0 : d;
}

function getCameraAxisAnglesDeg() {
  const xDeg = normalizeAngleDeg180(((Math.PI * 0.5 - cameraRig.phi) * 180) / Math.PI);
  const yDeg = normalizeAngleDeg180((cameraRig.theta * 180) / Math.PI);
  const zDeg = normalizeAngleDeg180((cameraRig.roll * 180) / Math.PI);
  return { xDeg, yDeg, zDeg };
}

function updateGizmoAxesUI() {
  const isOrtho = state.viewMode === 'orthogonal';

  if (gizmoAxesColEl) {
    gizmoAxesColEl.classList.toggle('is-flattened', isOrtho);
  }

  [btnSnapAxisXEl, btnSnapAxisYEl, btnSnapAxisZEl].forEach((btn) => {
    if (!btn) return;
    btn.disabled = isOrtho;
    btn.setAttribute('aria-disabled', String(isOrtho));
  });

  if (isOrtho) return;

  const { xDeg, yDeg, zDeg } = getCameraAxisAnglesDeg();
  if (valAxisXEl && !valAxisXEl.querySelector('input')) valAxisXEl.textContent = `${xDeg}°`;
  if (valAxisYEl && !valAxisYEl.querySelector('input')) valAxisYEl.textContent = `${yDeg}°`;
  if (valAxisZEl && !valAxisZEl.querySelector('input')) valAxisZEl.textContent = `${zDeg}°`;
}

function snapCameraToAxis(axis) {
  if (state.viewMode !== 'perspective') return;

  if (axis === 'x') {
    cameraRig.theta = Math.PI * 0.5;
    cameraRig.phi = Math.PI * 0.5;
    cameraRig.roll = 0;
  } else if (axis === 'y') {
    cameraRig.theta = 0;
    cameraRig.phi = 0.08;
    cameraRig.roll = 0;
  } else if (axis === 'z') {
    cameraRig.theta = 0;
    cameraRig.phi = Math.PI * 0.5;
    cameraRig.roll = 0;
  }

  renderScene();
}

function bindAxisValueClickToZeroAndEdit(valEl, spec) {
  if (!valEl) return;

  valEl.addEventListener('click', (e) => {
    e.stopPropagation();
    if (state.viewMode !== 'perspective') return;
    if (valEl.querySelector('input')) return;
    spec.applyValue(0);
  });

  valEl.addEventListener('dblclick', (e) => {
    e.stopPropagation();
    if (state.viewMode !== 'perspective') return;
    if (valEl.querySelector('input')) return;

    const currentVal = spec.getValue();
    const prevText = valEl.textContent;

    const input = document.createElement('input');
    input.type = 'text';
    input.inputMode = 'decimal';
    input.className = 'slider-val-input';
    input.value = String(currentVal);

    const syncInputWidth = () => {
      input.style.width = `${Math.max(1, input.value.length)}ch`;
    };
    syncInputWidth();
    input.addEventListener('input', syncInputWidth);

    valEl.textContent = '';
    valEl.appendChild(input);
    input.focus();
    input.select();

    let finished = false;
    const finishEdit = (commit) => {
      if (finished) return;
      finished = true;
      if (!commit) {
        valEl.textContent = prevText;
        return;
      }
      const parsed = parseFloat(input.value.trim().replace(',', '.').replace(/°$/i, ''));
      if (Number.isNaN(parsed)) {
        valEl.textContent = prevText;
        return;
      }
      const { min, max } = spec.getBounds();
      const clamped = Math.round(Math.min(max, Math.max(min, parsed)));
      spec.applyValue(clamped);
    };

    input.addEventListener('keydown', (ev) => {
      ev.stopPropagation();
      if (ev.key === 'Enter') {
        ev.preventDefault();
        finishEdit(true);
      } else if (ev.key === 'Escape') {
        ev.preventDefault();
        finishEdit(false);
      }
    });

    input.addEventListener('blur', () => finishEdit(true));
  });
}

function initGizmoAxisControls() {
  const axisButtons = [
    { el: btnSnapAxisXEl, axis: 'x' },
    { el: btnSnapAxisYEl, axis: 'y' },
    { el: btnSnapAxisZEl, axis: 'z' }
  ];

  axisButtons.forEach(({ el, axis }) => {
    if (!el) return;
    el.addEventListener('click', () => {
      if (state.viewMode !== 'perspective') return;
      el.classList.add('is-snapping');
      snapCameraToAxis(axis);
      setTimeout(() => el.classList.remove('is-snapping'), 140);
    });
  });

  bindAxisValueClickToZeroAndEdit(valAxisXEl, {
    getValue: () => getCameraAxisAnglesDeg().xDeg,
    getBounds: () => ({ min: -85, max: 85 }),
    applyValue: (deg) => {
      cameraRig.phi = Math.PI * 0.5 - (deg * Math.PI) / 180;
      renderScene();
    }
  });

  bindAxisValueClickToZeroAndEdit(valAxisYEl, {
    getValue: () => getCameraAxisAnglesDeg().yDeg,
    getBounds: () => ({ min: -180, max: 180 }),
    applyValue: (deg) => {
      cameraRig.theta = (deg * Math.PI) / 180;
      renderScene();
    }
  });

  bindAxisValueClickToZeroAndEdit(valAxisZEl, {
    getValue: () => getCameraAxisAnglesDeg().zDeg,
    getBounds: () => ({ min: -180, max: 180 }),
    applyValue: (deg) => {
      cameraRig.roll = (deg * Math.PI) / 180;
      renderScene();
    }
  });
}

const ZOOM_MIN_PCT = 25;
const ZOOM_MAX_PCT = 300;
const DEFAULT_PERSP_RADIUS = 780;

function getViewZoomPct() {
  if (state.viewMode === 'orthogonal') {
    return Math.round(cameraRig.orthoZoom * 100);
  }
  return Math.round((DEFAULT_PERSP_RADIUS / Math.max(140, cameraRig.radius)) * 100);
}

function setViewZoomPct(pct) {
  const clamped = Math.min(ZOOM_MAX_PCT, Math.max(ZOOM_MIN_PCT, pct));
  if (state.viewMode === 'orthogonal') {
    cameraRig.orthoZoom = clamped / 100;
  } else {
    cameraRig.radius = Math.min(3500, Math.max(140, (DEFAULT_PERSP_RADIUS * 100) / clamped));
  }
  updateZoomSliderUI();
  renderScene();
}

function updateZoomSliderUI() {
  const pct = getViewZoomPct();
  if (valZoomEl && !valZoomEl.querySelector('input')) {
    valZoomEl.textContent = `${pct}%`;
  }
  if (zoomTrackEl && thumbZoomEl) {
    const ratio = Math.min(1, Math.max(0, (pct - ZOOM_MIN_PCT) / (ZOOM_MAX_PCT - ZOOM_MIN_PCT)));
    const barW = Math.max(1, zoomTrackEl.clientWidth);
    thumbZoomEl.style.left = `${ratio * barW + CUBE_CENTER_OFFSET_PX}px`;
  }
}

function initZoomSlider() {
  if (!zoomTrackEl) return;
  let isDragging = false;

  const applyAtX = (clientX) => {
    const rect = zoomTrackEl.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / Math.max(1, rect.width)));
    const rawPct = ZOOM_MIN_PCT + ratio * (ZOOM_MAX_PCT - ZOOM_MIN_PCT);
    const snapped = Math.abs(rawPct - 100) <= 5 ? 100 : Math.round(rawPct);
    setViewZoomPct(snapped);
  };

  zoomTrackEl.addEventListener('pointerdown', (e) => {
    if (e.button !== 0) return;
    e.preventDefault();
    isDragging = true;
    zoomTrackEl.setPointerCapture(e.pointerId);
    applyAtX(e.clientX);
  });

  zoomTrackEl.addEventListener('pointermove', (e) => {
    if (!isDragging) return;
    if ((e.buttons & 1) === 0) {
      isDragging = false;
      return;
    }
    applyAtX(e.clientX);
  });

  const stopZoomDrag = (e) => {
    if (!isDragging) return;
    isDragging = false;
    if (e && e.pointerId !== undefined && zoomTrackEl.hasPointerCapture(e.pointerId)) {
      zoomTrackEl.releasePointerCapture(e.pointerId);
    }
  };

  zoomTrackEl.addEventListener('pointerup', stopZoomDrag);
  zoomTrackEl.addEventListener('pointercancel', stopZoomDrag);

  makeInlineEditableValue(valZoomEl, {
    getValue: () => getViewZoomPct(),
    getBounds: () => ({ min: ZOOM_MIN_PCT, max: ZOOM_MAX_PCT, step: 1, decimals: 0 }),
    applyValue: (pct) => setViewZoomPct(pct)
  });
}

// ==========================================================================
// 2D GLYPH NEGATIVE SPACE BOOLEAN ENGINE
// ==========================================================================
const CLIPPER_SCALE = 1000;

function isPunctuationChar(char) {
  return /^[.,:;!?'"‘’“”\-–—_·•/\\()\[\]{}*+=@#&%¡¿…]$/.test(char);
}

function sampleGlyphContours(path, curveSteps = 44) {
  const contours = [];
  let current = [];
  let cx = 0;
  let cy = 0;

  for (const cmd of path.commands) {
    if (cmd.type === 'M') {
      if (current.length >= 3) contours.push(current);
      cx = cmd.x;
      cy = -cmd.y;
      current = [{ X: Math.round(cx * CLIPPER_SCALE), Y: Math.round(cy * CLIPPER_SCALE) }];
    } else if (cmd.type === 'L') {
      cx = cmd.x;
      cy = -cmd.y;
      current.push({ X: Math.round(cx * CLIPPER_SCALE), Y: Math.round(cy * CLIPPER_SCALE) });
    } else if (cmd.type === 'Q') {
      const x0 = cx, y0 = cy;
      const x1 = cmd.x1, y1 = -cmd.y1;
      const x2 = cmd.x, y2 = -cmd.y;
      for (let i = 1; i <= curveSteps; i++) {
        const t = i / curveSteps;
        const mt = 1 - t;
        const px = mt * mt * x0 + 2 * mt * t * x1 + t * t * x2;
        const py = mt * mt * y0 + 2 * mt * t * y1 + t * t * y2;
        current.push({ X: Math.round(px * CLIPPER_SCALE), Y: Math.round(py * CLIPPER_SCALE) });
      }
      cx = x2;
      cy = y2;
    } else if (cmd.type === 'C') {
      const x0 = cx, y0 = cy;
      const x1 = cmd.x1, y1 = -cmd.y1;
      const x2 = cmd.x2, y2 = -cmd.y2;
      const x3 = cmd.x, y3 = -cmd.y;
      for (let i = 1; i <= curveSteps; i++) {
        const t = i / curveSteps;
        const mt = 1 - t;
        const px =
          mt * mt * mt * x0 +
          3 * mt * mt * t * x1 +
          3 * mt * t * t * x2 +
          t * t * t * x3;
        const py =
          mt * mt * mt * y0 +
          3 * mt * mt * t * y1 +
          3 * mt * t * t * y2 +
          t * t * t * y3;
        current.push({ X: Math.round(px * CLIPPER_SCALE), Y: Math.round(py * CLIPPER_SCALE) });
      }
      cx = x3;
      cy = y3;
    } else if (cmd.type === 'Z') {
      if (current.length >= 3) contours.push(current);
      current = [];
    }
  }
  if (current.length >= 3) contours.push(current);

  return contours;
}

function getPolysBounds(polys) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (const poly of polys) {
    for (const pt of poly) {
      if (pt.X < minX) minX = pt.X;
      if (pt.X > maxX) maxX = pt.X;
      if (pt.Y < minY) minY = pt.Y;
      if (pt.Y > maxY) maxY = pt.Y;
    }
  }
  return { minX, maxX, minY, maxY };
}

function medianValue(arr) {
  if (arr.length === 0) return 0;
  const sorted = [...arr].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 !== 0 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function measureRingCrownThickness(font, char, fontSizePx) {
  const glyph = font.charToGlyph(char);
  if (!glyph || glyph.index === 0) return null;

  const raw = sampleGlyphContours(glyph.getPath(0, 0, fontSizePx), 14);
  if (raw.length < 2) return null;

  const simplified = ClipperLib.Clipper.SimplifyPolygons(
    raw,
    ClipperLib.PolyFillType.pftNonZero
  );
  if (simplified.length < 2) return null;

  const byArea = simplified
    .map((poly) => ({ poly, area: Math.abs(ClipperLib.Clipper.Area(poly)) }))
    .sort((a, b) => b.area - a.area);

  const outerBounds = getPolysBounds([byArea[0].poly]);
  const innerBounds = getPolysBounds([byArea[1].poly]);

  const topCrown = outerBounds.maxY - innerBounds.maxY;
  const bottomCrown = innerBounds.minY - outerBounds.minY;

  if (topCrown > 0 && bottomCrown > 0) {
    return { topCrown, bottomCrown };
  }
  return null;
}

function getFontBlockMetrics(font, fontSizePx) {
  const cacheKey = `${activeFontId}|${fontSizePx.toFixed(2)}`;
  if (fontMetricsCache.has(cacheKey)) {
    return fontMetricsCache.get(cacheKey);
  }

  const upperChars = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('');
  const upperMinYs = [];
  const upperMaxYs = [];
  const upperWidths = [];

  for (const ch of upperChars) {
    const g = font.charToGlyph(ch);
    if (!g || g.index === 0) continue;
    const raw = sampleGlyphContours(g.getPath(0, 0, fontSizePx), 10);
    if (raw.length === 0) continue;
    const b = getPolysBounds(raw);
    upperWidths.push(b.maxX - b.minX);
    if (ch !== 'Q' && ch !== 'J') {
      upperMinYs.push(b.minY);
      upperMaxYs.push(b.maxY);
    }
  }

  if (upperMinYs.length === 0) {
    for (const ch of 'acemnorsuvwxz'.split('')) {
      const g = font.charToGlyph(ch);
      if (!g || g.index === 0) continue;
      const raw = sampleGlyphContours(g.getPath(0, 0, fontSizePx), 10);
      if (raw.length === 0) continue;
      const b = getPolysBounds(raw);
      upperWidths.push(b.maxX - b.minX);
      upperMinYs.push(b.minY);
      upperMaxYs.push(b.maxY);
    }
  }

  const baseMinY = upperMinYs.length > 0 ? medianValue(upperMinYs) : 0;
  const capMaxY = upperMaxYs.length > 0 ? medianValue(upperMaxYs) : fontSizePx * 0.72 * CLIPPER_SCALE;
  const capHeight = Math.max(10 * CLIPPER_SCALE, capMaxY - baseMinY);

  const upperRing = measureRingCrownThickness(font, 'O', fontSizePx);
  const defaultTrim = capHeight * 0.068;
  const trimTop = upperRing
    ? Math.min(capHeight * 0.095, Math.max(capHeight * 0.045, upperRing.topCrown * 0.48))
    : defaultTrim;
  const trimBottom = upperRing
    ? Math.min(capHeight * 0.095, Math.max(capHeight * 0.045, upperRing.bottomCrown * 0.48))
    : defaultTrim;

  const upperBlockTop = capMaxY - trimTop;
  const upperBlockBottom = baseMinY + trimBottom;

  const lowerRing = measureRingCrownThickness(font, 'o', fontSizePx);
  const lowerTrimRatio = lowerRing
    ? Math.min(0.11, Math.max(0.055, (lowerRing.topCrown * 0.48) / (capHeight * 0.7)))
    : 0.075;

  const fallbackGlyphWidth =
    upperWidths.length > 0 ? medianValue(upperWidths) : fontSizePx * 0.55 * CLIPPER_SCALE;
  const minSidePadding = Math.max(5 * CLIPPER_SCALE, Math.round(fontSizePx * 0.075 * CLIPPER_SCALE));

  const metrics = {
    upperBlockTop,
    upperBlockBottom,
    upperBlockHeight: upperBlockTop - upperBlockBottom,
    lowerTrimRatio,
    fallbackGlyphWidth,
    minSidePadding,
    glyphWidthCache: new Map()
  };

  fontMetricsCache.set(cacheKey, metrics);
  return metrics;
}

function getGlyphInkWidthClipper(font, char, fontSizePx, metrics) {
  if (metrics.glyphWidthCache.has(char)) {
    return metrics.glyphWidthCache.get(char);
  }

  const g = font.charToGlyph(char);
  if (!g || g.index === 0) {
    metrics.glyphWidthCache.set(char, 0);
    return 0;
  }

  const raw = sampleGlyphContours(g.getPath(0, 0, fontSizePx), 10);
  if (raw.length === 0) {
    metrics.glyphWidthCache.set(char, 0);
    return 0;
  }

  const b = getPolysBounds(raw);
  const width = Math.max(0, b.maxX - b.minX);
  metrics.glyphWidthCache.set(char, width);
  return width;
}

function getDefaultPunctuationWidthPt(char) {
  const activeFont = getActiveFontObj();
  if (!activeFont) return null;

  const fontSizePx = ptToScenePx(state.fontSize);
  const metrics = getFontBlockMetrics(activeFont, fontSizePx);
  const inkW = getGlyphInkWidthClipper(activeFont, char, fontSizePx, metrics);
  const baseInk = inkW > 0 ? inkW : metrics.fallbackGlyphWidth * 0.25;
  const sidePad = Math.max(metrics.minSidePadding * 1.45, baseInk * 0.55);
  const targetPx = (baseInk + sidePad * 2) / CLIPPER_SCALE;
  return Math.max(14, Math.round(scenePxToPt(targetPx) * 2) / 2);
}

function getMinBlockWidthPtForChars(chars) {
  const activeFont = getActiveFontObj();
  if (!activeFont) return 45;

  const fontSizePx = ptToScenePx(state.fontSize);
  const metrics = getFontBlockMetrics(activeFont, fontSizePx);

  let widestGlyphClipper = 0;
  for (const ch of chars) {
    if (ch === '\n' || ch === ' ' || ch === '\t') continue;
    const w = getGlyphInkWidthClipper(activeFont, ch, fontSizePx, metrics);
    if (w > widestGlyphClipper) {
      widestGlyphClipper = w;
    }
  }

  if (widestGlyphClipper <= 0) {
    widestGlyphClipper = metrics.fallbackGlyphWidth;
  }

  const minBlockWidthPx = (widestGlyphClipper + metrics.minSidePadding * 2) / CLIPPER_SCALE;
  const rawMinPt = scenePxToPt(minBlockWidthPx);
  return Math.ceil(rawMinPt * 2) / 2;
}

function getMinBlockWidthPt() {
  const nonPunctChars = Array.from(state.text).filter((ch) => !isPunctuationChar(ch));
  const pool = nonPunctChars.length > 0 ? nonPunctChars : Array.from(state.text);
  return getMinBlockWidthPtForChars(pool);
}

function enforceBlockWidthConstraints() {
  const globalMinPt = getMinBlockWidthPt();
  const maxPt = Math.max(260, Math.ceil(globalMinPt + 150));

  if (state.blockWidth < globalMinPt) {
    state.blockWidth = globalMinPt;
  } else if (state.blockWidth > maxPt) {
    state.blockWidth = maxPt;
  }

  blockOverrides.forEach((ov, charIdx) => {
    if (ov.blockWidth !== undefined && charIdx < state.text.length) {
      const charMinPt = getMinBlockWidthPtForChars([state.text[charIdx]]);
      if (ov.blockWidth < charMinPt) ov.blockWidth = charMinPt;
    }
  });

  let sliderMinPt = globalMinPt;
  let displayWidthPt = state.blockWidth;

  if (selection.mode === 'block' && selection.activeBlock !== null) {
    const selChars = Array.from(selection.blocks).map((idx) => state.text[idx] || '');
    sliderMinPt = getMinBlockWidthPtForChars(selChars);
    displayWidthPt = getEffectiveBlockParams(selection.activeBlock).blockWidth;
  } else if (selection.mode === 'piece' && selection.activePiece !== null) {
    sliderMinPt = 8;
    const { charIdx, pieceIdx } = parsePieceKey(selection.activePiece);
    displayWidthPt = getEffectivePieceParams(charIdx, pieceIdx).widthPt;
  }

  PARAM_RANGES_PT.blockWidth.minPt = sliderMinPt;
  PARAM_RANGES_PT.blockWidth.maxPt = maxPt;

  if (valWidthEl) valWidthEl.textContent = formatPt(displayWidthPt, false);
  positionCubeThumb('blockWidth');
}

function cleanRing(ring) {
  const out = [];
  for (let i = 0; i < ring.length; i++) {
    const p = ring[i];
    const prev = out[out.length - 1];
    if (!prev || prev[0] !== p.X / CLIPPER_SCALE || prev[1] !== p.Y / CLIPPER_SCALE) {
      out.push([p.X / CLIPPER_SCALE, p.Y / CLIPPER_SCALE]);
    }
  }
  if (out.length > 2) {
    const first = out[0];
    const last = out[out.length - 1];
    if (first[0] === last[0] && first[1] === last[1]) {
      out.pop();
    }
  }
  return out;
}

function removeCollinearPoints(ring) {
  const n = ring.length;
  if (n < 4) return ring;

  const filtered = [];
  for (let i = 0; i < n; i++) {
    const prev = ring[(i - 1 + n) % n];
    const curr = ring[i];
    const next = ring[(i + 1) % n];

    const v1x = curr[0] - prev[0];
    const v1y = curr[1] - prev[1];
    const v2x = next[0] - curr[0];
    const v2y = next[1] - curr[1];

    const len1 = Math.hypot(v1x, v1y);
    const len2 = Math.hypot(v2x, v2y);

    if (len1 < 1e-6 || len2 < 1e-6) continue;

    const cross = Math.abs(v1x * v2y - v1y * v2x) / (len1 * len2);
    const dot = (v1x * v2x + v1y * v2y) / (len1 * len2);

    if (cross < 1e-4 && dot > 0.9999) {
      continue;
    }
    filtered.push(curr);
  }

  return filtered.length >= 3 ? filtered : ring;
}

function extractPiecesFromPolyTree(polyTree) {
  const pieces = [];
  function collect(node) {
    const children = node.Childs();
    for (const child of children) {
      if (!child.IsHole()) {
        const outer = removeCollinearPoints(cleanRing(child.Contour()));
        const holes = [];
        for (const holeNode of child.Childs()) {
          if (holeNode.IsHole()) {
            const hRing = removeCollinearPoints(cleanRing(holeNode.Contour()));
            if (hRing.length >= 3) holes.push(hRing);
            collect(holeNode);
          }
        }
        if (outer.length >= 3) {
          pieces.push({ outer, holes });
        }
      }
    }
  }
  collect(polyTree);
  return pieces;
}

function computeRingBounds2D(ring) {
  let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
  for (let i = 0; i < ring.length; i++) {
    const x = ring[i][0];
    const y = ring[i][1];
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  }
  return {
    minX,
    maxX,
    minY,
    maxY,
    width: Math.max(0.001, maxX - minX),
    height: Math.max(0.001, maxY - minY),
    cx: (minX + maxX) * 0.5,
    cy: (minY + maxY) * 0.5
  };
}

function getGlyphNegativeProfile(font, char, fontSizePx, blockWidthPx) {
  const cacheKey = `${activeFontId}|${char}|${fontSizePx.toFixed(2)}|${blockWidthPx.toFixed(2)}`;
  if (glyphBooleanCache.has(cacheKey)) {
    return glyphBooleanCache.get(cacheKey);
  }

  const metrics = getFontBlockMetrics(font, fontSizePx);
  const blockW = Math.max(4 * CLIPPER_SCALE, Math.round(blockWidthPx * CLIPPER_SCALE));
  const glyph = font.charToGlyph(char);
  const path = glyph.getPath(0, 0, fontSizePx);
  const rawContours = sampleGlyphContours(path, 44);

  if (rawContours.length === 0) {
    const emptyData = {
      isSpace: true,
      width: (blockW * 0.65) / CLIPPER_SCALE,
      height: metrics.upperBlockHeight / CLIPPER_SCALE,
      baselineOffset: metrics.upperBlockBottom / CLIPPER_SCALE,
      pieces: []
    };
    glyphBooleanCache.set(cacheKey, emptyData);
    return emptyData;
  }

  const simplifiedGlyph = ClipperLib.Clipper.SimplifyPolygons(
    rawContours,
    ClipperLib.PolyFillType.pftNonZero
  );

  const gBounds = getPolysBounds(simplifiedGlyph);
  const glyphCenterX = (gBounds.minX + gBounds.maxX) / 2;

  const rectMinX = Math.round(glyphCenterX - blockW / 2);
  const rectMaxX = Math.round(glyphCenterX + blockW / 2);

  const isPunctuation = isPunctuationChar(char);
  const isLowercaseOrSmall =
    !isPunctuation &&
    ((char >= 'a' && char <= 'z') ||
      (gBounds.maxY - gBounds.minY) < metrics.upperBlockHeight * 0.85);

  let rectMinY;
  let rectMaxY;

  if (isPunctuation) {
    rectMinY = Math.round(metrics.upperBlockBottom);
    rectMaxY = Math.round(metrics.upperBlockTop);
  } else if (isLowercaseOrSmall) {
    const gHeight = gBounds.maxY - gBounds.minY;
    const trim = Math.max(2 * CLIPPER_SCALE, Math.round(gHeight * metrics.lowerTrimRatio));
    rectMinY = Math.round(gBounds.minY + trim);
    rectMaxY = Math.round(gBounds.maxY - trim);

    if (rectMaxY - rectMinY < 8 * CLIPPER_SCALE) {
      rectMinY = Math.round(gBounds.minY + gHeight * 0.15);
      rectMaxY = Math.round(gBounds.maxY - gHeight * 0.15);
    }
  } else {
    rectMinY = Math.round(metrics.upperBlockBottom);
    rectMaxY = Math.round(metrics.upperBlockTop);
  }

  const rectPoly = [
    { X: rectMinX, Y: rectMinY },
    { X: rectMaxX, Y: rectMinY },
    { X: rectMaxX, Y: rectMaxY },
    { X: rectMinX, Y: rectMaxY }
  ];

  const clipper = new ClipperLib.Clipper();
  clipper.AddPath(rectPoly, ClipperLib.PolyType.ptSubject, true);
  clipper.AddPaths(simplifiedGlyph, ClipperLib.PolyType.ptClip, true);

  const polyTree = new ClipperLib.PolyTree();
  clipper.Execute(
    ClipperLib.ClipType.ctDifference,
    polyTree,
    ClipperLib.PolyFillType.pftNonZero,
    ClipperLib.PolyFillType.pftNonZero
  );

  const pieces = extractPiecesFromPolyTree(polyTree);

  const offsetX = rectMinX / CLIPPER_SCALE;
  const offsetY = rectMinY / CLIPPER_SCALE;
  const width = (rectMaxX - rectMinX) / CLIPPER_SCALE;
  const height = (rectMaxY - rectMinY) / CLIPPER_SCALE;

  const normalizedPieces = pieces.map((piece) => {
    const outer = piece.outer.map(([x, y]) => [x - offsetX, y - offsetY]);
    const holes = piece.holes.map((h) => h.map(([x, y]) => [x - offsetX, y - offsetY]));
    return {
      outer,
      holes,
      bounds: computeRingBounds2D(outer)
    };
  });

  const result = {
    isSpace: false,
    width,
    height,
    baselineOffset: offsetY,
    pieces: normalizedPieces
  };

  glyphBooleanCache.set(cacheKey, result);
  return result;
}

function mergeProfileRun(run) {
  if (run.length === 1) return run[0];

  const runOffsets = [];
  let totalWidth = 0;
  let minBaseline = Infinity;
  let maxTop = -Infinity;

  for (const p of run) {
    runOffsets.push(totalWidth);
    totalWidth += p.width;
    if (p.baselineOffset < minBaseline) minBaseline = p.baselineOffset;
    if (p.baselineOffset + p.height > maxTop) maxTop = p.baselineOffset + p.height;
  }

  const clipper = new ClipperLib.Clipper();

  for (let k = 0; k < run.length; k++) {
    const p = run[k];
    const offX = runOffsets[k];
    const offY = p.baselineOffset;

    for (const piece of p.pieces) {
      const outerPath = piece.outer.map(([x, y]) => ({
        X: Math.round((offX + x) * CLIPPER_SCALE),
        Y: Math.round((offY + y) * CLIPPER_SCALE)
      }));
      clipper.AddPath(outerPath, ClipperLib.PolyType.ptSubject, true);

      for (const hole of piece.holes) {
        const holePath = hole.map(([x, y]) => ({
          X: Math.round((offX + x) * CLIPPER_SCALE),
          Y: Math.round((offY + y) * CLIPPER_SCALE)
        }));
        clipper.AddPath(holePath, ClipperLib.PolyType.ptSubject, true);
      }
    }
  }

  const polyTree = new ClipperLib.PolyTree();
  clipper.Execute(
    ClipperLib.ClipType.ctUnion,
    polyTree,
    ClipperLib.PolyFillType.pftNonZero,
    ClipperLib.PolyFillType.pftNonZero
  );

  const mergedPieces = extractPiecesFromPolyTree(polyTree);

  const normalizedPieces = mergedPieces.map((piece) => {
    const outer = piece.outer.map(([x, y]) => [x, y - minBaseline]);
    const holes = piece.holes.map((h) => h.map(([x, y]) => [x, y - minBaseline]));
    return {
      outer,
      holes,
      bounds: computeRingBounds2D(outer)
    };
  });

  const charIndices = run.map((r) => r.primaryCharIdx);
  const label = run.map((r) => r.label).join('');

  return {
    isSpace: false,
    width: totalWidth,
    height: maxTop - minBaseline,
    baselineOffset: minBaseline,
    pieces: normalizedPieces,
    primaryCharIdx: charIndices[0],
    charIndices,
    label
  };
}

function coalesceLineProfiles(profiles, spacingPt) {
  if (spacingPt > 0) return profiles;

  const mergedList = [];
  let currentRun = [];

  for (const profile of profiles) {
    if (profile.isSpace) {
      if (currentRun.length > 0) {
        mergedList.push(mergeProfileRun(currentRun));
        currentRun = [];
      }
      mergedList.push(profile);
    } else {
      currentRun.push(profile);
    }
  }

  if (currentRun.length > 0) {
    mergedList.push(mergeProfileRun(currentRun));
  }

  return mergedList;
}

// ==========================================================================
// 3D EXTRUSION, TAPER, TWIST & DYNAMIC SILHOUETTE EDGES
// ==========================================================================
function evalTransformedPoint(x, y, t, cx, cy, depthPx, frontScale, backScale, twistRad, scaleX = 1) {
  const scale = frontScale + (backScale - frontScale) * t;
  const angle = twistRad * t;
  const dx = (x - cx) * scaleX * scale;
  const dy = (y - cy) * scale;
  const z = -t * depthPx;

  if (Math.abs(angle) < 1e-7) {
    return [cx + dx, cy + dy, z];
  }

  const cosA = Math.cos(angle);
  const sinA = Math.sin(angle);
  return [
    cx + dx * cosA - dy * sinA,
    cy + dx * sinA + dy * cosA,
    z
  ];
}

function computeQuadOutwardNormal(p00, p01, p11, p10, isForward = false) {
  const d1x = p11[0] - p00[0];
  const d1y = p11[1] - p00[1];
  const d1z = p11[2] - p00[2];

  const d2x = p10[0] - p01[0];
  const d2y = p10[1] - p01[1];
  const d2z = p10[2] - p01[2];

  const sign = isForward ? -1 : 1;
  const nx = (d1y * d2z - d1z * d2y) * sign;
  const ny = (d1z * d2x - d1x * d2z) * sign;
  const nz = (d1x * d2y - d1y * d2x) * sign;
  const len = Math.hypot(nx, ny, nz) || 1;
  return [nx / len, ny / len, nz / len];
}

function normalizeVec3(ax, ay, az) {
  const len = Math.hypot(ax, ay, az) || 1;
  return [ax / len, ay / len, az / len];
}

function buildSinglePieceMeshGroup(piece, blockWidthPx, blockHeightPx, posX, posY, primaryCharIdx, charIndices, pieceIdx) {
  const group = new THREE.Group();
  group.position.set(posX, posY, 0);

  const pParams = getEffectivePieceParams(primaryCharIdx, pieceIdx);
  const depthPx = ptToScenePx(pParams.depth);
  const hasDepth = Math.abs(depthPx) > 0.001;
  const isForward = depthPx < 0;

  const pBounds = piece.bounds || computeRingBounds2D(piece.outer);
  const scaleX = pParams.hasLocalPieceTransform
    ? ptToScenePx(pParams.widthPt) / pBounds.width
    : 1.0;

  const cx = pParams.hasLocalPieceTransform ? pBounds.cx : blockWidthPx * 0.5;
  const cy = pParams.hasLocalPieceTransform ? pBounds.cy : blockHeightPx * 0.5;

  const frontScale = pParams.taper > 0 ? 1 - pParams.taper / 100 : 1;
  const backScale = pParams.taper < 0 ? 1 - Math.abs(pParams.taper) / 100 : 1;
  const twistRad = (pParams.twist * Math.PI) / 180;

  const hasTwist = Math.abs(pParams.twist) >= 0.001;
  const hasTaper = Math.abs(pParams.taper) >= 0.001;
  const numSlices = !hasDepth
    ? 1
    : hasTwist
    ? Math.max(24, Math.min(96, Math.ceil(Math.abs(pParams.twist) / 1.8) + (hasTaper ? 12 : 0)))
    : 1;

  const positions = [];
  const faceNormals = [];
  const faceTypes = [];
  const flatLoops = [];
  const ringOutlineData = [];

  const pushTri = (a, b, c, na, nb, nc, fType) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    faceNormals.push(na[0], na[1], na[2], nb[0], nb[1], nb[2], nc[0], nc[1], nc[2]);
    faceTypes.push(fType, fType, fType);
  };

  const frontNorm = [0, 0, 1];
  const backNorm = [0, 0, -1];
  const cornerCosThreshold = Math.cos((26 * Math.PI) / 180);

  const flatCoords = [];
  const holeIndices = [];

  for (const [x, y] of piece.outer) {
    flatCoords.push(x, y);
  }
  for (const hole of piece.holes) {
    holeIndices.push(flatCoords.length / 2);
    for (const [x, y] of hole) {
      flatCoords.push(x, y);
    }
  }

  const triIndices = earcut(flatCoords, holeIndices, 2);
  for (let i = 0; i < triIndices.length; i += 3) {
    const i0 = triIndices[i] * 2;
    const i1 = triIndices[i + 1] * 2;
    const i2 = triIndices[i + 2] * 2;

    const x0 = flatCoords[i0], y0 = flatCoords[i0 + 1];
    const x1 = flatCoords[i1], y1 = flatCoords[i1 + 1];
    const x2 = flatCoords[i2], y2 = flatCoords[i2 + 1];

    const f0 = evalTransformedPoint(x0, y0, 0, cx, cy, depthPx, frontScale, backScale, twistRad, scaleX);
    const f1 = evalTransformedPoint(x1, y1, 0, cx, cy, depthPx, frontScale, backScale, twistRad, scaleX);
    const f2 = evalTransformedPoint(x2, y2, 0, cx, cy, depthPx, frontScale, backScale, twistRad, scaleX);

    if (!hasDepth) {
      pushTri(f0, f1, f2, frontNorm, frontNorm, frontNorm, 1.0);
    } else {
      const b0 = evalTransformedPoint(x0, y0, 1, cx, cy, depthPx, frontScale, backScale, twistRad, scaleX);
      const b1 = evalTransformedPoint(x1, y1, 1, cx, cy, depthPx, frontScale, backScale, twistRad, scaleX);
      const b2 = evalTransformedPoint(x2, y2, 1, cx, cy, depthPx, frontScale, backScale, twistRad, scaleX);

      if (isForward) {
        pushTri(f0, f2, f1, backNorm, backNorm, backNorm, 2.0);
        pushTri(b0, b1, b2, frontNorm, frontNorm, frontNorm, 1.0);
      } else {
        pushTri(f0, f1, f2, frontNorm, frontNorm, frontNorm, 1.0);
        pushTri(b0, b2, b1, backNorm, backNorm, backNorm, 2.0);
      }
    }
  }

  const rings = [piece.outer, ...piece.holes];
  for (const ring of rings) {
    const m = ring.length;
    if (m < 3) continue;

    if (!hasDepth) {
      const loopPts = new Array(m);
      for (let i = 0; i < m; i++) {
        loopPts[i] = evalTransformedPoint(
          ring[i][0],
          ring[i][1],
          0,
          cx,
          cy,
          0,
          frontScale,
          backScale,
          0,
          scaleX
        );
      }
      flatLoops.push(loopPts);
      continue;
    }

    const edgeDir2D = new Array(m);
    for (let i = 0; i < m; i++) {
      const nextIdx = (i + 1) % m;
      const dx = (ring[nextIdx][0] - ring[i][0]) * scaleX;
      const dy = ring[nextIdx][1] - ring[i][1];
      const len = Math.hypot(dx, dy) || 1;
      edgeDir2D[i] = [dx / len, dy / len];
    }

    const isCornerVertex = new Array(m);
    for (let i = 0; i < m; i++) {
      const prevIdx = (i - 1 + m) % m;
      const d0 = edgeDir2D[prevIdx];
      const d1 = edgeDir2D[i];
      const dot2D = d0[0] * d1[0] + d0[1] * d1[1];
      isCornerVertex[i] = dot2D < cornerCosThreshold;
    }

    const sliceRings = new Array(numSlices + 1);
    for (let s = 0; s <= numSlices; s++) {
      const t = s / numSlices;
      const pts = new Array(m);
      for (let i = 0; i < m; i++) {
        pts[i] = evalTransformedPoint(
          ring[i][0],
          ring[i][1],
          t,
          cx,
          cy,
          depthPx,
          frontScale,
          backScale,
          twistRad,
          scaleX
        );
      }
      sliceRings[s] = pts;
    }

    const sliceNormals = new Array(numSlices);
    for (let s = 0; s < numSlices; s++) {
      const currRing = sliceRings[s];
      const nextRing = sliceRings[s + 1];
      const normals = new Array(m);

      for (let i = 0; i < m; i++) {
        const nextIdx = (i + 1) % m;
        const p00 = currRing[i];
        const p10 = currRing[nextIdx];
        const p01 = nextRing[i];
        const p11 = nextRing[nextIdx];

        normals[i] = computeQuadOutwardNormal(p00, p01, p11, p10, isForward);
      }
      sliceNormals[s] = normals;
    }

    const cornerLeftNormals = new Array(numSlices + 1);
    const cornerRightNormals = new Array(numSlices + 1);

    for (let s = 0; s <= numSlices; s++) {
      const edgeNormAtS = new Array(m);
      for (let i = 0; i < m; i++) {
        if (s === 0) {
          edgeNormAtS[i] = sliceNormals[0][i];
        } else if (s === numSlices) {
          edgeNormAtS[i] = sliceNormals[numSlices - 1][i];
        } else {
          const nPrev = sliceNormals[s - 1][i];
          const nNext = sliceNormals[s][i];
          edgeNormAtS[i] = normalizeVec3(
            nPrev[0] + nNext[0],
            nPrev[1] + nNext[1],
            nPrev[2] + nNext[2]
          );
        }
      }

      const leftArr = new Array(m);
      const rightArr = new Array(m);
      for (let i = 0; i < m; i++) {
        const prevIdx = (i - 1 + m) % m;
        const nL = edgeNormAtS[prevIdx];
        const nR = edgeNormAtS[i];

        if (isCornerVertex[i]) {
          leftArr[i] = nL;
          rightArr[i] = nR;
        } else {
          const avg = normalizeVec3(nL[0] + nR[0], nL[1] + nR[1], nL[2] + nR[2]);
          leftArr[i] = avg;
          rightArr[i] = avg;
        }
      }
      cornerLeftNormals[s] = leftArr;
      cornerRightNormals[s] = rightArr;
    }

    for (let s = 0; s < numSlices; s++) {
      const currRing = sliceRings[s];
      const nextRing = sliceRings[s + 1];
      const currRightN = cornerRightNormals[s];
      const currLeftN = cornerLeftNormals[s];
      const nextRightN = cornerRightNormals[s + 1];
      const nextLeftN = cornerLeftNormals[s + 1];

      for (let i = 0; i < m; i++) {
        const nextIdx = (i + 1) % m;
        const p00 = currRing[i];
        const p10 = currRing[nextIdx];
        const p01 = nextRing[i];
        const p11 = nextRing[nextIdx];

        const n00 = currRightN[i];
        const n10 = currLeftN[nextIdx];
        const n01 = nextRightN[i];
        const n11 = nextLeftN[nextIdx];

        if (isForward) {
          pushTri(p00, p11, p01, n00, n11, n01, 0.0);
          pushTri(p00, p10, p11, n00, n10, n11, 0.0);
        } else {
          pushTri(p00, p01, p11, n00, n01, n11, 0.0);
          pushTri(p00, p11, p10, n00, n11, n10, 0.0);
        }
      }
    }

    ringOutlineData.push({
      m,
      numSlices,
      isCornerVertex,
      sliceRings,
      cornerLeftNormals,
      cornerRightNormals
    });
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('aFaceNormal', new THREE.Float32BufferAttribute(faceNormals, 3));
  geom.setAttribute('aFaceType', new THREE.Float32BufferAttribute(faceTypes, 1));
  geom.computeBoundingSphere();

  const mesh = new THREE.Mesh(geom, sharedSolidMaterial);
  mesh.userData = {
    isPickablePiece: true,
    charIdx: primaryCharIdx,
    charIndices,
    pieceIdx
  };
  group.add(mesh);
  pickableMeshes.push(mesh);

  const linesGeom = new THREE.BufferGeometry();
  const activeLineMat = isPieceSelected(primaryCharIdx, pieceIdx)
    ? selectedLineMaterial
    : sharedLineMaterial;

  const linesMesh = new THREE.Mesh(linesGeom, activeLineMat);
  linesMesh.frustumCulled = false;
  linesMesh.userData = {
    charIdx: primaryCharIdx,
    charIndices,
    pieceIdx,
    hasDepth,
    isForward,
    flatLoops,
    ringOutlineData,
    depthPx,
    posX,
    posY
  };
  group.add(linesMesh);

  return group;
}

function buildCursorCubeGroup(cubeSize, posX, posY, posZ, depthPx) {
  const group = new THREE.Group();
  group.position.set(posX, posY, posZ);

  const hasDepth = Math.abs(depthPx) > 0.001;
  const isForward = depthPx < 0;
  const positions = [];
  const faceNormals = [];
  const faceTypes = [];
  const flatLoops = [];
  const ringOutlineData = [];

  const pushTri = (a, b, c, norm, fType) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    faceNormals.push(norm[0], norm[1], norm[2], norm[0], norm[1], norm[2], norm[0], norm[1], norm[2]);
    faceTypes.push(fType, fType, fType);
  };

  const frontNorm = [0, 0, 1];
  const backNorm = [0, 0, -1];
  const ring = [
    [0, 0],
    [cubeSize, 0],
    [cubeSize, cubeSize],
    [0, cubeSize]
  ];

  if (!hasDepth) {
    pushTri([0, 0, 0], [cubeSize, 0, 0], [cubeSize, cubeSize, 0], frontNorm, 1.0);
    pushTri([0, 0, 0], [cubeSize, cubeSize, 0], [0, cubeSize, 0], frontNorm, 1.0);
    flatLoops.push(ring.map(([x, y]) => [x, y, 0]));
  } else {
    const z1 = -depthPx;
    if (isForward) {
      pushTri([0, 0, 0], [cubeSize, cubeSize, 0], [cubeSize, 0, 0], backNorm, 2.0);
      pushTri([0, 0, 0], [0, cubeSize, 0], [cubeSize, cubeSize, 0], backNorm, 2.0);
      pushTri([0, 0, z1], [cubeSize, 0, z1], [cubeSize, cubeSize, z1], frontNorm, 1.0);
      pushTri([0, 0, z1], [cubeSize, cubeSize, z1], [0, cubeSize, z1], frontNorm, 1.0);
    } else {
      pushTri([0, 0, 0], [cubeSize, 0, 0], [cubeSize, cubeSize, 0], frontNorm, 1.0);
      pushTri([0, 0, 0], [cubeSize, cubeSize, 0], [0, cubeSize, 0], frontNorm, 1.0);
      pushTri([0, 0, z1], [cubeSize, cubeSize, z1], [cubeSize, 0, z1], backNorm, 2.0);
      pushTri([0, 0, z1], [0, cubeSize, z1], [cubeSize, cubeSize, z1], backNorm, 2.0);
    }

    const fRing = ring.map(([x, y]) => [x, y, 0]);
    const bRing = ring.map(([x, y]) => [x, y, z1]);
    const normals = [
      [0, -1, 0],
      [1, 0, 0],
      [0, 1, 0],
      [-1, 0, 0]
    ];

    for (let i = 0; i < 4; i++) {
      const next = (i + 1) % 4;
      const n = normals[i];
      if (isForward) {
        pushTri(fRing[i], bRing[next], bRing[i], n, 0.0);
        pushTri(fRing[i], fRing[next], bRing[next], n, 0.0);
      } else {
        pushTri(fRing[i], bRing[i], bRing[next], n, 0.0);
        pushTri(fRing[i], bRing[next], fRing[next], n, 0.0);
      }
    }

    const leftN = [normals[3], normals[0], normals[1], normals[2]];
    const rightN = [normals[0], normals[1], normals[2], normals[3]];
    ringOutlineData.push({
      m: 4,
      numSlices: 1,
      isCornerVertex: [true, true, true, true],
      sliceRings: [fRing, bRing],
      cornerLeftNormals: [leftN, leftN],
      cornerRightNormals: [rightN, rightN]
    });
  }

  const geom = new THREE.BufferGeometry();
  geom.setAttribute('position', new THREE.Float32BufferAttribute(positions, 3));
  geom.setAttribute('aFaceNormal', new THREE.Float32BufferAttribute(faceNormals, 3));
  geom.setAttribute('aFaceType', new THREE.Float32BufferAttribute(faceTypes, 1));

  group.add(new THREE.Mesh(geom, sharedSolidMaterial));

  const linesMesh = new THREE.Mesh(new THREE.BufferGeometry(), sharedLineMaterial);
  linesMesh.frustumCulled = false;
  linesMesh.userData = {
    hasDepth,
    isForward,
    flatLoops,
    ringOutlineData,
    depthPx,
    posX,
    posY
  };
  group.add(linesMesh);
  return group;
}

function lerpPoint3(a, b, alpha) {
  return [
    a[0] + (b[0] - a[0]) * alpha,
    a[1] + (b[1] - a[1]) * alpha,
    a[2] + (b[2] - a[2]) * alpha
  ];
}

function updateDynamicVisibleEdges() {
  const dirRad = (state.direction * Math.PI) / 180;
  const orthoVx = Math.cos(dirRad);
  const orthoVy = -Math.sin(dirRad);
  const orthoVz = 1.0;

  const isOrtho = state.viewMode === 'orthogonal';
  const camX = perspCamera.position.x;
  const camY = perspCamera.position.y;
  const camZ = perspCamera.position.z;

  rootGroup.children.forEach((pieceGroup) => {
    if (!pieceGroup.visible) return;
    const linesMesh = pieceGroup.children[1];
    if (!linesMesh || !linesMesh.userData.ringOutlineData) return;

    const {
      hasDepth,
      isForward,
      flatLoops,
      ringOutlineData,
      depthPx,
      posX,
      posY
    } = linesMesh.userData;

    const segments = [];

    if (!hasDepth) {
      for (let l = 0; l < flatLoops.length; l++) {
        const pts = flatLoops[l];
        const m = pts.length;
        for (let i = 0; i < m; i++) {
          const a = pts[i];
          const b = pts[(i + 1) % m];
          segments.push(a[0], a[1], a[2], b[0], b[1], b[2]);
        }
      }
      linesMesh.userData.lastVisibleSegments = segments;
      populateUniformLinesGeometry(linesMesh.geometry, segments);
      return;
    }

    const evalFacing = (pt, norm) => {
      if (isOrtho) {
        return norm[0] * orthoVx + norm[1] * orthoVy + norm[2] * orthoVz;
      }
      const vx = camX - (posX + pt[0]);
      const vy = camY - (posY + pt[1]);
      const vz = camZ - pt[2];
      return norm[0] * vx + norm[1] * vy + norm[2] * vz;
    };

    const cap0Visible = isForward
      ? (isOrtho ? false : camZ < 0)
      : (isOrtho ? true : camZ > 0);
    const cap1Visible = isForward
      ? (isOrtho ? true : camZ > -depthPx)
      : (isOrtho ? false : camZ < -depthPx);

    for (let r = 0; r < ringOutlineData.length; r++) {
      const {
        m,
        numSlices,
        isCornerVertex,
        sliceRings,
        cornerLeftNormals,
        cornerRightNormals
      } = ringOutlineData[r];

      // Cap 0 (z = 0)
      const cap0Ring = sliceRings[0];
      const cap0RightN = cornerRightNormals[0];
      const cap0LeftN = cornerLeftNormals[0];

      for (let i = 0; i < m; i++) {
        const nextIdx = (i + 1) % m;
        const p0 = cap0Ring[i];
        const p1 = cap0Ring[nextIdx];

        if (cap0Visible) {
          segments.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2]);
        } else {
          const d0 = evalFacing(p0, cap0RightN[i]);
          const d1 = evalFacing(p1, cap0LeftN[nextIdx]);
          const v0 = d0 > 0;
          const v1 = d1 > 0;
          if (v0 && v1) {
            segments.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2]);
          } else if (v0 !== v1) {
            const alpha = d0 / (d0 - d1);
            const pMid = lerpPoint3(p0, p1, alpha);
            if (v0) {
              segments.push(p0[0], p0[1], p0[2], pMid[0], pMid[1], pMid[2]);
            } else {
              segments.push(pMid[0], pMid[1], pMid[2], p1[0], p1[1], p1[2]);
            }
          }
        }
      }

      // Cap 1 (z = -depthPx)
      const cap1Ring = sliceRings[numSlices];
      const cap1RightN = cornerRightNormals[numSlices];
      const cap1LeftN = cornerLeftNormals[numSlices];

      for (let i = 0; i < m; i++) {
        const nextIdx = (i + 1) % m;
        const p0 = cap1Ring[i];
        const p1 = cap1Ring[nextIdx];

        if (cap1Visible) {
          segments.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2]);
        } else {
          const d0 = evalFacing(p0, cap1RightN[i]);
          const d1 = evalFacing(p1, cap1LeftN[nextIdx]);
          const v0 = d0 > 0;
          const v1 = d1 > 0;
          if (v0 && v1) {
            segments.push(p0[0], p0[1], p0[2], p1[0], p1[1], p1[2]);
          } else if (v0 !== v1) {
            const alpha = d0 / (d0 - d1);
            const pMid = lerpPoint3(p0, p1, alpha);
            if (v0) {
              segments.push(p0[0], p0[1], p0[2], pMid[0], pMid[1], pMid[2]);
            } else {
              segments.push(pMid[0], pMid[1], pMid[2], p1[0], p1[1], p1[2]);
            }
          }
        }
      }

      // Sharp corner longitudinal edges
      for (let i = 0; i < m; i++) {
        if (!isCornerVertex[i]) continue;

        for (let s = 0; s < numSlices; s++) {
          const a = sliceRings[s][i];
          const b = sliceRings[s + 1][i];

          const dL0 = evalFacing(a, cornerLeftNormals[s][i]);
          const dR0 = evalFacing(a, cornerRightNormals[s][i]);
          const dL1 = evalFacing(b, cornerLeftNormals[s + 1][i]);
          const dR1 = evalFacing(b, cornerRightNormals[s + 1][i]);

          const vis0 = dL0 > 0 || dR0 > 0;
          const vis1 = dL1 > 0 || dR1 > 0;

          if (!vis0 && !vis1) continue;

          if (vis0 && vis1) {
            segments.push(a[0], a[1], a[2], b[0], b[1], b[2]);
          } else {
            const m0 = Math.max(dL0, dR0);
            const m1 = Math.max(dL1, dR1);
            const denom = m0 - m1;
            const alpha = Math.abs(denom) > 1e-7 ? Math.max(0, Math.min(1, m0 / denom)) : 0.5;
            const pMid = lerpPoint3(a, b, alpha);
            if (vis0) {
              segments.push(a[0], a[1], a[2], pMid[0], pMid[1], pMid[2]);
            } else {
              segments.push(pMid[0], pMid[1], pMid[2], b[0], b[1], b[2]);
            }
          }
        }
      }

      // Smooth curved surface horizon silhouette contours (skip flat straight walls between two corners)
      for (let s = 0; s < numSlices; s++) {
        const currRing = sliceRings[s];
        const nextRing = sliceRings[s + 1];
        const currRightN = cornerRightNormals[s];
        const currLeftN = cornerLeftNormals[s];
        const nextRightN = cornerRightNormals[s + 1];
        const nextLeftN = cornerLeftNormals[s + 1];

        for (let i = 0; i < m; i++) {
          const nextIdx = (i + 1) % m;
          // If both endpoints are sharp corners, this strip is a flat planar wall bounded by corner edges
          if (isCornerVertex[i] && isCornerVertex[nextIdx]) continue;

          const p00 = currRing[i];
          const p10 = currRing[nextIdx];
          const p01 = nextRing[i];
          const p11 = nextRing[nextIdx];

          const d00 = evalFacing(p00, currRightN[i]);
          const d10 = evalFacing(p10, currLeftN[nextIdx]);
          const d01 = evalFacing(p01, nextRightN[i]);
          const d11 = evalFacing(p11, nextLeftN[nextIdx]);

          const v00 = d00 > 0;
          const v10 = d10 > 0;
          const v01 = d01 > 0;
          const v11 = d11 > 0;

          if (v00 === v10 && v00 === v01 && v00 === v11) continue;

          const horizonEps = 0.015;
          if (
            Math.abs(d00) < horizonEps &&
            Math.abs(d10) < horizonEps &&
            Math.abs(d01) < horizonEps &&
            Math.abs(d11) < horizonEps
          ) {
            continue;
          }

          // Ignore grazing zero-crossings that sit right on top of a sharp corner edge
          const eps = 1e-4;
          if (isCornerVertex[i] && Math.abs(d00) < eps && Math.abs(d01) < eps) continue;
          if (isCornerVertex[nextIdx] && Math.abs(d10) < eps && Math.abs(d11) < eps) continue;

          const topCross = v00 !== v10 ? lerpPoint3(p00, p10, d00 / (d00 - d10)) : null;
          const rightCross = v10 !== v11 ? lerpPoint3(p10, p11, d10 / (d10 - d11)) : null;
          const botCross = v01 !== v11 ? lerpPoint3(p01, p11, d01 / (d01 - d11)) : null;
          const leftCross = v00 !== v01 ? lerpPoint3(p00, p01, d00 / (d00 - d01)) : null;

          const crossings = [];
          if (topCross) crossings.push(topCross);
          if (rightCross) crossings.push(rightCross);
          if (botCross) crossings.push(botCross);
          if (leftCross) crossings.push(leftCross);

          if (crossings.length === 2) {
            const c0 = crossings[0];
            const c1 = crossings[1];
            segments.push(c0[0], c0[1], c0[2], c1[0], c1[1], c1[2]);
          } else if (crossings.length === 4) {
            const dCenter = 0.25 * (d00 + d10 + d01 + d11);
            if ((dCenter > 0) === v00) {
              segments.push(
                topCross[0], topCross[1], topCross[2],
                rightCross[0], rightCross[1], rightCross[2],
                botCross[0], botCross[1], botCross[2],
                leftCross[0], leftCross[1], leftCross[2]
              );
            } else {
              segments.push(
                topCross[0], topCross[1], topCross[2],
                leftCross[0], leftCross[1], leftCross[2],
                botCross[0], botCross[1], botCross[2],
                rightCross[0], rightCross[1], rightCross[2]
              );
            }
          }
        }
      }
    }

    linesMesh.userData.lastVisibleSegments = segments;
    populateUniformLinesGeometry(linesMesh.geometry, segments);
  });
}

function isCanvasTypingActive() {
  return document.activeElement === hiddenTextInputEl;
}

function updateEmptyCanvasHint() {
  if (!emptyCanvasHintEl) return;
  const showHint = state.text.length === 0 && !isCanvasTypingActive();
  emptyCanvasHintEl.classList.toggle('hidden', !showHint);
}

function resetCursorBlink() {
  cursorBlinkVisible = true;
  if (cursorBlinkTimer) clearInterval(cursorBlinkTimer);

  cursorBlinkTimer = setInterval(() => {
    if (!isCanvasTypingActive()) return;
    cursorBlinkVisible = !cursorBlinkVisible;
    renderScene();
  }, 530);
}

function rebuildScene() {
  while (rootGroup.children.length > 0) {
    const child = rootGroup.children.pop();
    child.traverse((obj) => {
      if (obj.geometry) obj.geometry.dispose();
      if (
        obj.material &&
        obj.material !== sharedLineMaterial &&
        obj.material !== selectedLineMaterial &&
        obj.material !== sharedSolidMaterial
      ) {
        obj.material.dispose();
      }
    });
  }
  activeCursorGroup = null;
  pickableMeshes = [];
  pieceInfoRegistry.clear();
  blockGroupLabelRegistry.clear();

  updateEmptyCanvasHint();

  const activeFont = getActiveFontObj();
  if (!activeFont) {
    renderScene();
    return;
  }

  const fontSizePx = ptToScenePx(state.fontSize);
  const blockSpacingPx = ptToScenePx(state.blockSpacing);
  const lineSpacingPx = ptToScenePx(state.lineSpacing);
  const globalDepthPx = ptToScenePx(state.depth);

  const metrics = getFontBlockMetrics(activeFont, fontSizePx);
  const fullBlockHeight = metrics.upperBlockHeight / CLIPPER_SCALE;
  const fullBlockBaselineOffset = metrics.upperBlockBottom / CLIPPER_SCALE;

  const caretIndex = Math.max(
    0,
    Math.min(state.text.length, hiddenTextInputEl.selectionEnd ?? state.text.length)
  );

  const rawLines = state.text.split('\n');
  let runningCharOffset = 0;

  const linesData = rawLines.map((lineText) => {
    const chars = Array.from(lineText);
    let codeUnitOffset = runningCharOffset;

    const rawProfiles = chars.map((ch) => {
      const charIdx = codeUnitOffset;
      codeUnitOffset += ch.length;

      const eff = getEffectiveBlockParams(charIdx);
      const charBlockWidthPx = ptToScenePx(eff.blockWidth);
      const profile = getGlyphNegativeProfile(activeFont, ch, fontSizePx, charBlockWidthPx);

      return {
        ...profile,
        primaryCharIdx: charIdx,
        charIndices: [charIdx],
        label: ch
      };
    });

    const profiles = coalesceLineProfiles(rawProfiles, state.blockSpacing);

    for (const profile of profiles) {
      if (!profile.isSpace) {
        for (const ci of profile.charIndices) {
          blockGroupLabelRegistry.set(ci, {
            label: profile.label,
            charIndices: profile.charIndices
          });
        }
        if (
          selection.mode === 'block' &&
          profile.charIndices.some((ci) => selection.blocks.has(ci))
        ) {
          profile.charIndices.forEach((ci) => selection.blocks.add(ci));
        }

        profile.pieces.forEach((piece, pieceIdx) => {
          const b = piece.bounds || computeRingBounds2D(piece.outer);
          pieceInfoRegistry.set(makePieceKey(profile.primaryCharIdx, pieceIdx), {
            charIdx: profile.primaryCharIdx,
            charIndices: profile.charIndices,
            pieceIdx,
            label: profile.label,
            baseWidthPt: scenePxToPt(b.width)
          });
        });
      }
    }

    const totalW =
      profiles.reduce((acc, p) => acc + p.width, 0) +
      Math.max(0, profiles.length - 1) * blockSpacingPx;

    let maxTopAboveZero = fullBlockBaselineOffset + fullBlockHeight;
    let minBottomBelowZero = fullBlockBaselineOffset;
    for (const p of profiles) {
      const top = p.baselineOffset + p.height;
      const bottom = p.baselineOffset;
      if (top > maxTopAboveZero) maxTopAboveZero = top;
      if (bottom < minBottomBelowZero) minBottomBelowZero = bottom;
    }

    const lineSpan = Math.max(fullBlockHeight, maxTopAboveZero - minBottomBelowZero);
    const lineStartChar = runningCharOffset;
    const lineEndChar = lineStartChar + lineText.length;
    runningCharOffset = lineEndChar + 1;

    return {
      chars,
      rawProfiles,
      profiles,
      totalW,
      maxTopAboveZero,
      minBottomBelowZero,
      lineSpan,
      lineStartChar,
      lineEndChar
    };
  });

  const totalHeight =
    linesData.reduce((acc, l) => acc + l.lineSpan, 0) + Math.max(0, linesData.length - 1) * lineSpacingPx;

  let cursorTopY = totalHeight / 2;

  for (const line of linesData) {
    const baselineY = cursorTopY - line.maxTopAboveZero;
    let cursorX = -line.totalW / 2;

    for (const profile of line.profiles) {
      if (!profile.isSpace) {
        const blockY = baselineY + profile.baselineOffset;
        for (let pieceIdx = 0; pieceIdx < profile.pieces.length; pieceIdx++) {
          const piece = profile.pieces[pieceIdx];
          const pieceGroup = buildSinglePieceMeshGroup(
            piece,
            profile.width,
            profile.height,
            cursorX,
            blockY,
            profile.primaryCharIdx,
            profile.charIndices,
            pieceIdx
          );
          rootGroup.add(pieceGroup);
        }
      }
      cursorX += profile.width + blockSpacingPx;
    }

    if (caretIndex >= line.lineStartChar && caretIndex <= line.lineEndChar) {
      const colIndex = caretIndex - line.lineStartChar;
      let caretX;
      let caretZ = 0;

      if (line.chars.length === 0) {
        caretX = -fullBlockHeight * 0.5;
      } else {
        caretX = -line.totalW / 2;
        for (let i = 0; i < colIndex && i < line.rawProfiles.length; i++) {
          caretX += line.rawProfiles[i].width + blockSpacingPx;
        }
        if (state.blockSpacing === 0 && colIndex < line.chars.length) {
          caretZ = 1.0;
        }
      }

      const caretY = baselineY + fullBlockBaselineOffset;
      activeCursorGroup = buildCursorCubeGroup(
        fullBlockHeight,
        caretX,
        caretY,
        caretZ,
        globalDepthPx
      );
      activeCursorGroup.visible = isCanvasTypingActive() && cursorBlinkVisible;
      rootGroup.add(activeCursorGroup);
    }

    cursorTopY -= line.lineSpan + lineSpacingPx;
  }

  syncControlsUI();
  renderScene();
}

function updateCameras() {
  const width = stageEl.clientWidth || 1;
  const height = stageEl.clientHeight || 1;

  if (state.viewMode === 'orthogonal') {
    const halfW = width / (2 * cameraRig.orthoZoom);
    const halfH = height / (2 * cameraRig.orthoZoom);
    const dirRad = (state.direction * Math.PI) / 180;
    const cosD = Math.cos(dirRad);
    const sinD = Math.sin(dirRad);
    const zRange = 2000;

    orthoCamera.position.set(0, 0, 0);
    orthoCamera.rotation.set(0, 0, 0);
    orthoCamera.updateMatrixWorld(true);
    orthoCamera.matrixWorldInverse.identity();

    orthoCamera.projectionMatrix.set(
      1 / halfW, 0,         -cosD / halfW, -cameraRig.orthoPanX / halfW,
      0,         1 / halfH,  sinD / halfH, -cameraRig.orthoPanY / halfH,
      0,         0,         -2 / zRange,    0,
      0,         0,          0,             1
    );
    orthoCamera.projectionMatrixInverse.copy(orthoCamera.projectionMatrix).invert();
  } else {
    perspCamera.aspect = width / height;
    perspCamera.updateProjectionMatrix();

    const sinPhi = Math.sin(cameraRig.phi);
    const cosPhi = Math.cos(cameraRig.phi);
    const sinTheta = Math.sin(cameraRig.theta);
    const cosTheta = Math.cos(cameraRig.theta);

    perspCamera.position.set(
      cameraRig.target.x + cameraRig.radius * sinPhi * sinTheta,
      cameraRig.target.y + cameraRig.radius * cosPhi,
      cameraRig.target.z + cameraRig.radius * sinPhi * cosTheta
    );
    perspCamera.up.set(Math.sin(cameraRig.roll), Math.cos(cameraRig.roll), 0);
    perspCamera.lookAt(cameraRig.target);
  }
}

const drawingBufferSize = new THREE.Vector2();

function getSelectionSummaryLabel() {
  if (selection.mode === 'block' && selection.blocks.size > 0) {
    const firstIdx = Array.from(selection.blocks)[0];
    const meta = blockGroupLabelRegistry.get(firstIdx);
    if (
      meta &&
      meta.charIndices.length === selection.blocks.size &&
      meta.charIndices.every((i) => selection.blocks.has(i))
    ) {
      return `BLOCK "${meta.label}"`;
    }
    return `${selection.blocks.size} BLOCKS`;
  }
  if (selection.mode === 'piece' && selection.pieces.size > 0) {
    if (selection.pieces.size === 1) {
      const key = Array.from(selection.pieces)[0];
      const { charIdx, pieceIdx } = parsePieceKey(key);
      const meta = blockGroupLabelRegistry.get(charIdx);
      const lbl = meta ? meta.label : '';
      return `PIECE "${lbl}" #${pieceIdx + 1}`;
    }
    return `${selection.pieces.size} PIECES`;
  }
  return null;
}

function renderScene() {
  if (activeCursorGroup) {
    activeCursorGroup.visible = isCanvasTypingActive() && cursorBlinkVisible;
  }

  updateCameras();
  updateDynamicVisibleEdges();
  render3DCompassGizmo();

  renderer.getDrawingBufferSize(drawingBufferSize);
  const effectiveZoom = state.viewMode === 'orthogonal' ? cameraRig.orthoZoom : 1;
  const strokePx = Math.min(6, ptToScenePx(state.strokeWidth));
  const pixelRatio = renderer.getPixelRatio();

  sharedLineMaterial.uniforms.uResolution.value.copy(drawingBufferSize);
  sharedLineMaterial.uniforms.uStrokeWidth.value = strokePx * pixelRatio * effectiveZoom;

  selectedLineMaterial.uniforms.uResolution.value.copy(drawingBufferSize);
  selectedLineMaterial.uniforms.uStrokeWidth.value = (strokePx + 0.85) * pixelRatio * effectiveZoom;

  const activeCamera = state.viewMode === 'orthogonal' ? orthoCamera : perspCamera;
  renderer.render(scene, activeCamera);

  if (hudEl) {
    const fontName = getActiveFontName().toUpperCase();
    const modeLabel = state.viewMode === 'orthogonal' ? 'ORTHOGONAL' : '3D PERSPECTIVE';

    let activeW = state.blockWidth;
    let activeD = state.depth;
    let activeTw = state.twist;
    let activeTp = state.taper;

    if (selection.mode === 'block' && selection.activeBlock !== null) {
      const eff = getEffectiveBlockParams(selection.activeBlock);
      activeW = eff.blockWidth;
      activeD = eff.depth;
      activeTw = eff.twist;
      activeTp = eff.taper;
    } else if (selection.mode === 'piece' && selection.activePiece !== null) {
      const { charIdx, pieceIdx } = parsePieceKey(selection.activePiece);
      const eff = getEffectivePieceParams(charIdx, pieceIdx);
      activeW = eff.widthPt;
      activeD = eff.depth;
      activeTw = eff.twist;
      activeTp = eff.taper;
    }

    const selLabel = getSelectionSummaryLabel();
    const selInfo = selLabel ? `  ·  SEL ${selLabel}` : '';
    const twistInfo = activeTw !== 0 ? `  ·  TWIST ${activeTw}°` : '';
    const taperInfo = activeTp !== 0 ? `  ·  TAPER ${formatTaperValue(activeTp)}` : '';
    const dirInfo = state.viewMode === 'orthogonal' ? `  ·  DIR ${state.direction}°` : '';
    const currentLight = LIGHT_DIRECTIONS[state.lightDirIndex] || LIGHT_DIRECTIONS[0];
    const aspectInfo =
      state.colorMode === 'bw'
        ? `  ·  HIGH CONTRAST ${currentLight.arrow}`
        : state.colorMode === 'grayscale'
        ? '  ·  GRAYSCALE'
        : '  ·  OUTLINE';
    hudEl.textContent = `${fontName}  ·  ${modeLabel}${selInfo}  ·  W ${formatPt(activeW)}  ·  D ${formatPt(activeD)}${twistInfo}${taperInfo}${dirInfo}${aspectInfo}`;
  }
}

// ==========================================================================
// EXPORT ENGINE (.PNG, .JPG, .SVG, .PDF, .OBJ — GPU Z-BUFFER EXACT OCCLUSION)
// ==========================================================================
function triggerDownload(blobOrUrl, filename) {
  const link = document.createElement('a');
  link.download = filename;
  if (typeof blobOrUrl === 'string') {
    link.href = blobOrUrl;
    link.click();
  } else {
    const url = URL.createObjectURL(blobOrUrl);
    link.href = url;
    link.click();
    setTimeout(() => URL.revokeObjectURL(url), 1500);
  }
}

const DEPTH_VERTEX_SHADER = `
  varying float vClipZ;
  void main() {
    vec4 clipPos = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
    gl_Position = clipPos;
    vClipZ = clipPos.z / clipPos.w;
  }
`;

const DEPTH_FRAGMENT_SHADER = `
  varying float vClipZ;
  void main() {
    float d = clamp(vClipZ * 0.5 + 0.5, 0.0, 1.0);
    vec3 enc = fract(vec3(1.0, 255.0, 65025.0) * d);
    enc -= enc.yzx * vec3(1.0 / 255.0, 1.0 / 255.0, 0.0);
    gl_FragColor = vec4(enc, 1.0);
  }
`;

const gpuDepthMaterial = new THREE.ShaderMaterial({
  vertexShader: DEPTH_VERTEX_SHADER,
  fragmentShader: DEPTH_FRAGMENT_SHADER,
  side: THREE.FrontSide,
  depthTest: true,
  depthWrite: true,
  polygonOffset: true,
  polygonOffsetFactor: 1.0,
  polygonOffsetUnits: 1.0
});

function decodePackedDepth24(r, g, b) {
  return (r / 255.0) + (g / 65025.0) + (b / 16581375.0);
}

function collectProjected2DExportData() {
  const width = stageEl.clientWidth || 1000;
  const height = stageEl.clientHeight || 700;
  const isOrtho = state.viewMode === 'orthogonal';
  const activeCamera = isOrtho ? orthoCamera : perspCamera;
  activeCamera.updateMatrixWorld(true);
  rootGroup.updateMatrixWorld(true);

  const depthScale = 2;
  const rtW = Math.max(1, Math.round(width * depthScale));
  const rtH = Math.max(1, Math.round(height * depthScale));
  const renderTarget = new THREE.WebGLRenderTarget(rtW, rtH, {
    minFilter: THREE.NearestFilter,
    magFilter: THREE.NearestFilter,
    format: THREE.RGBAFormat,
    type: THREE.UnsignedByteType,
    depthBuffer: true
  });

  const savedMaterials = [];
  const hiddenLines = [];
  rootGroup.children.forEach((pieceGroup) => {
    if (!pieceGroup.visible || pieceGroup === activeCursorGroup) return;
    const solidMesh = pieceGroup.children[0];
    const linesMesh = pieceGroup.children[1];
    if (solidMesh) {
      savedMaterials.push({ mesh: solidMesh, mat: solidMesh.material });
      solidMesh.material = gpuDepthMaterial;
    }
    if (linesMesh && linesMesh.visible) {
      hiddenLines.push(linesMesh);
      linesMesh.visible = false;
    }
  });

  const prevTarget = renderer.getRenderTarget();
  const prevBg = scene.background;
  const prevClearCol = new THREE.Color();
  renderer.getClearColor(prevClearCol);
  const prevClearAlpha = renderer.getClearAlpha();

  scene.background = null;
  renderer.setClearColor(0xffffff, 1);
  renderer.setRenderTarget(renderTarget);
  renderer.clear();
  renderer.render(scene, activeCamera);

  const depthPixels = new Uint8Array(rtW * rtH * 4);
  renderer.readRenderTargetPixels(renderTarget, 0, 0, rtW, rtH, depthPixels);

  renderer.setRenderTarget(prevTarget);
  scene.background = prevBg;
  renderer.setClearColor(prevClearCol, prevClearAlpha);
  savedMaterials.forEach(({ mesh, mat }) => {
    mesh.material = mat;
  });
  hiddenLines.forEach((lm) => {
    lm.visible = true;
  });
  renderTarget.dispose();

  const vWorld = new THREE.Vector3();
  const vProj = new THREE.Vector3();

  const projectPt = (localX, localY, localZ, matrixWorld) => {
    vWorld.set(localX, localY, localZ).applyMatrix4(matrixWorld);
    vProj.copy(vWorld).project(activeCamera);
    return [
      ((vProj.x + 1) * 0.5) * width,
      ((1 - vProj.y) * 0.5) * height,
      Math.max(0, Math.min(1, vProj.z * 0.5 + 0.5))
    ];
  };

  const isPointVisibleInGpuZ = (sx, sy, ndcDepth01) => {
    const px = Math.round(sx * depthScale);
    const py = Math.round((height - sy) * depthScale);
    if (px < 0 || px >= rtW || py < 0 || py >= rtH) return true;

    let minNearbyDepth = 1.0;
    for (let oy = -1; oy <= 1; oy++) {
      const ny = py + oy;
      if (ny < 0 || ny >= rtH) continue;
      for (let ox = -1; ox <= 1; ox++) {
        const nx = px + ox;
        if (nx < 0 || nx >= rtW) continue;
        const idx = (ny * rtW + nx) * 4;
        const d = decodePackedDepth24(depthPixels[idx], depthPixels[idx + 1], depthPixels[idx + 2]);
        if (d < minNearbyDepth) minNearbyDepth = d;
      }
    }

    if (minNearbyDepth > 0.999) return true;
    return ndcDepth01 <= minNearbyDepth + 0.0022;
  };

  const projSegments = [];
  const minVisiblePieceLen = 1.4;

  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
  const expandBox = (x, y) => {
    if (x < minX) minX = x;
    if (x > maxX) maxX = x;
    if (y < minY) minY = y;
    if (y > maxY) maxY = y;
  };

  rootGroup.children.forEach((pieceGroup) => {
    if (!pieceGroup.visible || pieceGroup === activeCursorGroup) return;
    const solidMesh = pieceGroup.children[0];
    const linesMesh = pieceGroup.children[1];
    const mw = pieceGroup.matrixWorld;

    if (solidMesh && solidMesh.geometry && state.colorMode !== 'flat') {
      const posAttr = solidMesh.geometry.getAttribute('position');
      for (let i = 0; i < posAttr.count; i++) {
        const p = projectPt(posAttr.getX(i), posAttr.getY(i), posAttr.getZ(i), mw);
        expandBox(p[0], p[1]);
      }
    }

    if (!linesMesh || !linesMesh.userData.lastVisibleSegments) return;
    const segs = linesMesh.userData.lastVisibleSegments;

    for (let s = 0; s < segs.length; s += 6) {
      const p0 = projectPt(segs[s], segs[s + 1], segs[s + 2], mw);
      const p1 = projectPt(segs[s + 3], segs[s + 4], segs[s + 5], mw);

      const segLen = Math.hypot(p1[0] - p0[0], p1[1] - p0[1]);
      if (segLen < 0.25) continue;

      const steps = Math.max(1, Math.min(24, Math.ceil(segLen / 1.5)));
      let runStart = null;

      for (let k = 0; k < steps; k++) {
        const tA = k / steps;
        const tB = (k + 1) / steps;
        const tMid = (tA + tB) * 0.5;

        const mx = p0[0] + (p1[0] - p0[0]) * tMid;
        const my = p0[1] + (p1[1] - p0[1]) * tMid;
        const mz = p0[2] + (p1[2] - p0[2]) * tMid;

        if (isPointVisibleInGpuZ(mx, my, mz)) {
          if (runStart === null) runStart = tA;
        } else if (runStart !== null) {
          const sx = p0[0] + (p1[0] - p0[0]) * runStart;
          const sy = p0[1] + (p1[1] - p0[1]) * runStart;
          const ex = p0[0] + (p1[0] - p0[0]) * tA;
          const ey = p0[1] + (p1[1] - p0[1]) * tA;
          if (Math.hypot(ex - sx, ey - sy) >= minVisiblePieceLen || (runStart === 0 && tA === 1)) {
            projSegments.push([sx, sy, ex, ey]);
            expandBox(sx, sy);
            expandBox(ex, ey);
          }
          runStart = null;
        }
      }

      if (runStart !== null) {
        const sx = p0[0] + (p1[0] - p0[0]) * runStart;
        const sy = p0[1] + (p1[1] - p0[1]) * runStart;
        if (Math.hypot(p1[0] - sx, p1[1] - sy) >= minVisiblePieceLen || runStart === 0) {
          projSegments.push([sx, sy, p1[0], p1[1]]);
          expandBox(sx, sy);
          expandBox(p1[0], p1[1]);
        }
      }
    }
  });

  if (!Number.isFinite(minX)) {
    return {
      cropX: 0,
      cropY: 0,
      width,
      height,
      projSegments
    };
  }

  const pad = 20;
  const cropX = minX - pad;
  const cropY = minY - pad;
  const cropW = Math.max(10, maxX - minX + pad * 2);
  const cropH = Math.max(10, maxY - minY + pad * 2);

  const shiftedSegments = projSegments.map((s) => [
    s[0] - cropX,
    s[1] - cropY,
    s[2] - cropX,
    s[3] - cropY
  ]);

  return {
    cropX,
    cropY,
    width: cropW,
    height: cropH,
    projSegments: shiftedSegments
  };
}

function makePaperToneTransparent(ctx, w, h) {
  const imgData = ctx.getImageData(0, 0, w, h);
  const d = imgData.data;
  const isBlackBg = state.bgMode === 'black';

  for (let i = 0; i < d.length; i += 4) {
    const a = d[i + 3];
    if (a === 0) continue;

    const lum = d[i];

    if (!isBlackBg) {
      if (lum >= 250) {
        d[i + 3] = 0;
      }
    } else {
      if (lum <= 5) {
        d[i + 3] = 0;
      }
    }
  }

  ctx.putImageData(imgData, 0, 0);
}

function renderShadingOnlyCanvas(cropX, cropY, cropW, cropH) {
  const stageW = stageEl.clientWidth || 1000;
  const stageH = stageEl.clientHeight || 700;
  const prevPixelRatio = renderer.getPixelRatio();
  const prevBg = scene.background;
  const prevClearColor = new THREE.Color();
  renderer.getClearColor(prevClearColor);
  const prevClearAlpha = renderer.getClearAlpha();

  const gl = renderer.getContext();
  const maxTexSize = gl ? gl.getParameter(gl.MAX_TEXTURE_SIZE) : 4096;
  const maxSafeRatio = Math.min(4, Math.floor(maxTexSize / Math.max(stageW, stageH, 1)));
  const exportRatio = Math.max(2, maxSafeRatio);

  renderer.setPixelRatio(exportRatio);
  renderer.setSize(stageW, stageH, false);
  scene.background = null;
  renderer.setClearColor(0x000000, 0);

  const hiddenLines = [];
  rootGroup.children.forEach((pieceGroup) => {
    const solidMesh = pieceGroup.children[0];
    if (solidMesh && solidMesh.material) {
      solidMesh.material.colorWrite = true;
    }
    const linesMesh = pieceGroup.children[1];
    if (linesMesh && linesMesh.visible) {
      hiddenLines.push(linesMesh);
      linesMesh.visible = false;
    }
  });

  renderScene();

  const outCanvas = document.createElement('canvas');
  outCanvas.width = Math.max(1, Math.round(cropW * exportRatio));
  outCanvas.height = Math.max(1, Math.round(cropH * exportRatio));
  const ctx = outCanvas.getContext('2d');
  ctx.clearRect(0, 0, outCanvas.width, outCanvas.height);

  const srcX = Math.max(0, cropX * exportRatio);
  const srcY = Math.max(0, cropY * exportRatio);
  const maxSrcW = renderer.domElement.width - srcX;
  const maxSrcH = renderer.domElement.height - srcY;
  const srcW = Math.min(maxSrcW, cropW * exportRatio);
  const srcH = Math.min(maxSrcH, cropH * exportRatio);

  const dstX = srcX - cropX * exportRatio;
  const dstY = srcY - cropY * exportRatio;

  if (srcW > 0 && srcH > 0) {
    ctx.drawImage(
      renderer.domElement,
      srcX,
      srcY,
      srcW,
      srcH,
      dstX,
      dstY,
      srcW,
      srcH
    );
  }

  makePaperToneTransparent(ctx, outCanvas.width, outCanvas.height);

  hiddenLines.forEach((lm) => {
    lm.visible = true;
  });
  scene.background = prevBg;
  renderer.setClearColor(prevClearColor, prevClearAlpha);
  renderer.setPixelRatio(prevPixelRatio);
  renderer.setSize(stageW, stageH, false);

  return outCanvas;
}

function buildVectorSVGString() {
  const { cropX, cropY, width, height, projSegments } = collectProjected2DExportData();
  const isBlack = state.bgMode === 'black';
  const strokeHex = isBlack ? '#ffffff' : '#111111';
  const effectiveZoom = state.viewMode === 'orthogonal' ? cameraRig.orthoZoom : 1;
  const strokeW = Math.max(0.5, ptToScenePx(state.strokeWidth) * effectiveZoom);
  const isOutlineOnly = state.colorMode === 'flat';

  let shadingXml = '';
  if (!isOutlineOnly) {
    const shadingCanvas = renderShadingOnlyCanvas(cropX, cropY, width, height);
    const shadingPng = shadingCanvas.toDataURL('image/png');
    shadingXml = `\n  <image href="${shadingPng}" xlink:href="${shadingPng}" x="0" y="0" width="${width.toFixed(2)}" height="${height.toFixed(2)}" preserveAspectRatio="none" />`;
  }

  const linesXml = projSegments
    .map(
      (s) =>
        `<line x1="${s[0].toFixed(2)}" y1="${s[1].toFixed(2)}" x2="${s[2].toFixed(2)}" y2="${s[3].toFixed(2)}" />`
    )
    .join('\n    ');

  return `<?xml version="1.0" encoding="UTF-8"?>
<svg xmlns="http://www.w3.org/2000/svg" xmlns:xlink="http://www.w3.org/1999/xlink" viewBox="0 0 ${width.toFixed(2)} ${height.toFixed(2)}" width="${width.toFixed(2)}" height="${height.toFixed(2)}">${shadingXml}
  <g id="outlines" stroke="${strokeHex}" stroke-width="${strokeW.toFixed(2)}" stroke-linecap="round" stroke-linejoin="round" fill="none">
    ${linesXml}
  </g>
</svg>`;
}

function buildVectorPDFBlob() {
  const { cropX, cropY, width, height, projSegments } = collectProjected2DExportData();
  const isBlack = state.bgMode === 'black';
  const effectiveZoom = state.viewMode === 'orthogonal' ? cameraRig.orthoZoom : 1;
  const strokeW = Math.max(0.4, state.strokeWidth * effectiveZoom);
  const isOutlineOnly = state.colorMode === 'flat';

  const ops = [];
  const extraObjects = [];
  let resourcesDict = '';

  if (!isOutlineOnly) {
    const shadingCanvas = renderShadingOnlyCanvas(cropX, cropY, width, height);
    const pxW = shadingCanvas.width;
    const pxH = shadingCanvas.height;

    const ctx = shadingCanvas.getContext('2d');
    const imgData = ctx.getImageData(0, 0, pxW, pxH).data;
    const rgbBytes = new Uint8Array(pxW * pxH * 3);
    const alphaBytes = new Uint8Array(pxW * pxH);

    for (let i = 0, p = 0, a = 0; i < imgData.length; i += 4) {
      rgbBytes[p++] = imgData[i];
      rgbBytes[p++] = imgData[i + 1];
      rgbBytes[p++] = imgData[i + 2];
      alphaBytes[a++] = imgData[i + 3];
    }

    ops.push(`q ${width.toFixed(2)} 0 0 ${height.toFixed(2)} 0 0 cm /Im1 Do Q`);
    resourcesDict = `/Resources << /XObject << /Im1 5 0 R >> >>`;

    extraObjects.push({
      header: `5 0 obj\n<< /Type /XObject /Subtype /Image /Width ${pxW} /Height ${pxH} /ColorSpace /DeviceRGB /BitsPerComponent 8 /SMask 6 0 R /Length ${rgbBytes.length} >>\nstream\n`,
      binary: rgbBytes,
      footer: `\nendstream\nendobj\n`
    });
    extraObjects.push({
      header: `6 0 obj\n<< /Type /XObject /Subtype /Image /Width ${pxW} /Height ${pxH} /ColorSpace /DeviceGray /BitsPerComponent 8 /Length ${alphaBytes.length} >>\nstream\n`,
      binary: alphaBytes,
      footer: `\nendstream\nendobj\n`
    });
  }

  if (isBlack) {
    ops.push(`1 1 1 RG`);
  } else {
    ops.push(`0.06 0.06 0.06 RG`);
  }
  ops.push(`${strokeW.toFixed(2)} w 1 J 1 j`);

  for (const s of projSegments) {
    const x0 = s[0].toFixed(2);
    const y0 = (height - s[1]).toFixed(2);
    const x1 = s[2].toFixed(2);
    const y1 = (height - s[3]).toFixed(2);
    ops.push(`${x0} ${y0} m ${x1} ${y1} l S`);
  }

  const streamContent = ops.join('\n');
  const encoder = new TextEncoder();
  const chunks = [];
  const offsets = [0];
  let byteLength = 0;

  const pushText = (str) => {
    const bytes = encoder.encode(str);
    chunks.push(bytes);
    byteLength += bytes.length;
  };
  const pushBytes = (bytes) => {
    chunks.push(bytes);
    byteLength += bytes.length;
  };

  pushText('%PDF-1.4\n');

  const textObjects = [
    '1 0 obj\n<< /Type /Catalog /Pages 2 0 R >>\nendobj\n',
    '2 0 obj\n<< /Type /Pages /Kids [3 0 R] /Count 1 >>\nendobj\n',
    `3 0 obj\n<< /Type /Page /Parent 2 0 R /MediaBox [0 0 ${width.toFixed(2)} ${height.toFixed(2)}] ${resourcesDict} /Contents 4 0 R >>\nendobj\n`,
    `4 0 obj\n<< /Length ${streamContent.length} >>\nstream\n${streamContent}\nendstream\nendobj\n`
  ];

  for (const obj of textObjects) {
    offsets.push(byteLength);
    pushText(obj);
  }
  for (const bObj of extraObjects) {
    offsets.push(byteLength);
    pushText(bObj.header);
    pushBytes(bObj.binary);
    pushText(bObj.footer);
  }

  const totalObjs = textObjects.length + extraObjects.length;
  const xrefStart = byteLength;
  pushText(`xref\n0 ${totalObjs + 1}\n`);
  pushText('0000000000 65535 f \n');
  for (let i = 1; i <= totalObjs; i++) {
    pushText(`${String(offsets[i]).padStart(10, '0')} 00000 n \n`);
  }
  pushText(`trailer\n<< /Size ${totalObjs + 1} /Root 1 0 R >>\nstartxref\n${xrefStart}\n%%EOF`);

  return new Blob(chunks, { type: 'application/pdf' });
}

function buildWavefrontOBJBlob() {
  rootGroup.updateMatrixWorld(true);
  const lines = ['# MOLD.ER — 3D Negative Space Type Tool OBJ Export'];
  let vertexOffset = 1;
  const vTmp = new THREE.Vector3();
  let pieceCount = 0;

  rootGroup.children.forEach((pieceGroup) => {
    if (!pieceGroup.visible || pieceGroup === activeCursorGroup) return;
    const mesh = pieceGroup.children[0];
    if (!mesh || !mesh.geometry) return;

    const pos = mesh.geometry.getAttribute('position');
    if (!pos || pos.count === 0) return;

    pieceCount += 1;
    lines.push(`g piece_${pieceCount}`);

    for (let i = 0; i < pos.count; i++) {
      vTmp.set(pos.getX(i), pos.getY(i), pos.getZ(i)).applyMatrix4(pieceGroup.matrixWorld);
      lines.push(`v ${vTmp.x.toFixed(4)} ${vTmp.y.toFixed(4)} ${vTmp.z.toFixed(4)}`);
    }

    for (let i = 0; i < pos.count; i += 3) {
      const a = vertexOffset + i;
      const b = vertexOffset + i + 1;
      const c = vertexOffset + i + 2;
      lines.push(`f ${a} ${b} ${c}`);
    }

    vertexOffset += pos.count;
  });

  return new Blob([lines.join('\n')], { type: 'text/plain;charset=utf-8' });
}

function renderHighResRasterDataUrl(format = 'png') {
  const width = stageEl.clientWidth || 1000;
  const height = stageEl.clientHeight || 700;
  const prevPixelRatio = renderer.getPixelRatio();
  const prevBg = scene.background;
  const prevClearColor = new THREE.Color();
  renderer.getClearColor(prevClearColor);
  const prevClearAlpha = renderer.getClearAlpha();

  const gl = renderer.getContext();
  const maxTexSize = gl ? gl.getParameter(gl.MAX_TEXTURE_SIZE) : 4096;
  const maxSafeRatio = Math.min(4, Math.floor(maxTexSize / Math.max(width, height, 1)));
  const exportRatio = Math.max(2, maxSafeRatio);

  renderer.setPixelRatio(exportRatio);
  renderer.setSize(width, height, false);

  const modifiedMaterials = [];
  if (format === 'png') {
    scene.background = null;
    renderer.setClearColor(0x000000, 0);

    if (state.colorMode === 'flat') {
      rootGroup.children.forEach((pieceGroup) => {
        const solidMesh = pieceGroup.children[0];
        if (solidMesh && solidMesh.material) {
          modifiedMaterials.push(solidMesh.material);
          solidMesh.material.colorWrite = false;
        }
      });
    }
  }

  renderScene();

  let dataUrl;
  if (format === 'jpg') {
    dataUrl = renderer.domElement.toDataURL('image/jpeg', 0.98);
  } else {
    if (state.colorMode !== 'flat') {
      const outCanvas = document.createElement('canvas');
      outCanvas.width = renderer.domElement.width;
      outCanvas.height = renderer.domElement.height;
      const ctx = outCanvas.getContext('2d');
      ctx.drawImage(renderer.domElement, 0, 0);
      makePaperToneTransparent(ctx, outCanvas.width, outCanvas.height);
      dataUrl = outCanvas.toDataURL('image/png');
    } else {
      dataUrl = renderer.domElement.toDataURL('image/png');
    }
  }

  modifiedMaterials.forEach((mat) => {
    mat.colorWrite = true;
  });
  scene.background = prevBg;
  renderer.setClearColor(prevClearColor, prevClearAlpha);
  renderer.setPixelRatio(prevPixelRatio);
  renderer.setSize(width, height, false);

  return dataUrl;
}

function executeExport() {
  const prevMode = selection.mode;
  const prevCursorVis = activeCursorGroup ? activeCursorGroup.visible : false;
  selection.mode = 'none';
  if (activeCursorGroup) activeCursorGroup.visible = false;
  updateSelectionMaterials();
  renderScene();

  const slug = getActiveFontName().toLowerCase().replace(/[^a-z0-9]+/g, '-');
  const fmt = state.exportFormat;

  if (fmt === 'png') {
    triggerDownload(renderHighResRasterDataUrl('png'), `molder-${slug}.png`);
  } else if (fmt === 'jpg') {
    triggerDownload(renderHighResRasterDataUrl('jpg'), `molder-${slug}.jpg`);
  } else if (fmt === 'svg') {
    const svgStr = buildVectorSVGString();
    triggerDownload(new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' }), `molder-${slug}.svg`);
  } else if (fmt === 'pdf') {
    const pdfBlob = buildVectorPDFBlob();
    triggerDownload(pdfBlob, `molder-${slug}.pdf`);
  } else if (fmt === 'obj') {
    const objBlob = buildWavefrontOBJBlob();
    triggerDownload(objBlob, `molder-${slug}.obj`);
  }

  selection.mode = prevMode;
  if (activeCursorGroup) activeCursorGroup.visible = prevCursorVis;
  updateSelectionMaterials();
  renderScene();
}

// ==========================================================================
// RAYCASTING, DIRECT TYPING, NAVIGATION & INLINE NUMERIC EDITORS
// ==========================================================================
const raycaster = new THREE.Raycaster();

function pickPieceAtClientCoords(clientX, clientY) {
  if (pickableMeshes.length === 0) return null;

  const rect = stageEl.getBoundingClientRect();
  if (rect.width <= 0 || rect.height <= 0) return null;

  const ndcX = ((clientX - rect.left) / rect.width) * 2 - 1;
  const ndcY = -((clientY - rect.top) / rect.height) * 2 + 1;

  updateCameras();
  rootGroup.updateMatrixWorld(true);

  if (state.viewMode === 'orthogonal') {
    const nearPt = new THREE.Vector3(ndcX, ndcY, -1).unproject(orthoCamera);
    const farPt = new THREE.Vector3(ndcX, ndcY, 1).unproject(orthoCamera);
    const dir = farPt.sub(nearPt).normalize();
    raycaster.set(nearPt, dir);
  } else {
    raycaster.setFromCamera(new THREE.Vector2(ndcX, ndcY), perspCamera);
  }

  const hits = raycaster.intersectObjects(pickableMeshes, false);
  if (hits.length === 0) return null;

  const hitMesh = hits[0].object;
  if (!hitMesh || !hitMesh.userData || !hitMesh.userData.isPickablePiece) return null;

  return {
    charIdx: hitMesh.userData.charIdx,
    charIndices: hitMesh.userData.charIndices || [hitMesh.userData.charIdx],
    pieceIdx: hitMesh.userData.pieceIdx
  };
}

function focusDirectTextInput() {
  if (hasActiveSelection()) clearSelection(true);
  const wasFocused = isCanvasTypingActive();
  hiddenTextInputEl.focus({ preventScroll: true });
  if (!wasFocused) {
    const len = hiddenTextInputEl.value.length;
    hiddenTextInputEl.setSelectionRange(len, len);
  }
  stageEl.classList.add('is-typing');
  if (btnToggleTypingEl) {
    btnToggleTypingEl.classList.add('active');
    const face = btnToggleTypingEl.querySelector('.cube-btn-face');
    if (face) face.textContent = 'Done';
  }
  resetCursorBlink();
  rebuildScene();
}

function blurDirectTextInput() {
  hiddenTextInputEl.blur();
  stageEl.classList.remove('is-typing');
  if (btnToggleTypingEl) {
    btnToggleTypingEl.classList.remove('active');
    const face = btnToggleTypingEl.querySelector('.cube-btn-face');
    if (face) face.textContent = 'Type Text';
  }
  updateEmptyCanvasHint();
  renderScene();
}

function initDirectCanvasTyping() {
  hiddenTextInputEl.addEventListener('input', (e) => {
    state.text = e.target.value;
    syncDeckTextEditorFromState();
    pruneStaleOverrides();
    enforceBlockWidthConstraints();
    resetCursorBlink();
    rebuildScene();
  });

  hiddenTextInputEl.addEventListener('focus', () => {
    stageEl.classList.add('is-typing');
    if (btnToggleTypingEl) {
      btnToggleTypingEl.classList.add('active');
      const face = btnToggleTypingEl.querySelector('.cube-btn-face');
      if (face) face.textContent = 'Done';
    }
    resetCursorBlink();
    rebuildScene();
  });

  hiddenTextInputEl.addEventListener('blur', () => {
    stageEl.classList.remove('is-typing');
    if (btnToggleTypingEl) {
      btnToggleTypingEl.classList.remove('active');
      const face = btnToggleTypingEl.querySelector('.cube-btn-face');
      if (face) face.textContent = 'Type Text';
    }
    updateEmptyCanvasHint();
    renderScene();
  });

  hiddenTextInputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      blurDirectTextInput();
      return;
    }
    if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) {
      requestAnimationFrame(() => {
        resetCursorBlink();
        rebuildScene();
      });
    }
  });

  window.addEventListener('keydown', (e) => {
    const active = document.activeElement;
    if (active && active !== document.body && active !== stageEl) return;

    if (e.key === 'Escape') {
      if (aboutDropdownEl && !aboutDropdownEl.classList.contains('hidden')) {
        closeAboutDropdown();
        return;
      }
      if (hasActiveSelection()) clearSelection(true);
      return;
    }
    if ((e.key === 'Backspace' || e.key === 'Delete') && hasActiveSelection()) {
      e.preventDefault();
      resetSelectedOverrides();
      return;
    }
    if (e.ctrlKey || e.metaKey || e.altKey) return;
    if (!hasActiveSelection() && (e.key.length === 1 || e.key === 'Backspace' || e.key === 'Enter')) {
      focusDirectTextInput();
    }
  });
}

function initStageNavigation() {
  let isPointerDown = false;
  let pointerButton = 0;
  let downX = 0;
  let downY = 0;
  let lastX = 0;
  let lastY = 0;

  stageEl.addEventListener('contextmenu', (e) => e.preventDefault());

  stageEl.addEventListener('pointerdown', (e) => {
    if (e.target.closest('.stage-top-bar')) return;
    closeAboutDropdown();
    isPointerDown = true;
    pointerButton = e.button;
    downX = e.clientX;
    downY = e.clientY;
    lastX = e.clientX;
    lastY = e.clientY;
    stageEl.setPointerCapture(e.pointerId);
  });

  stageEl.addEventListener('pointermove', (e) => {
    if (!isPointerDown) return;
    const dx = e.clientX - lastX;
    const dy = e.clientY - lastY;
    lastX = e.clientX;
    lastY = e.clientY;

    if (state.viewMode === 'orthogonal') {
      cameraRig.orthoPanX -= dx / cameraRig.orthoZoom;
      cameraRig.orthoPanY += dy / cameraRig.orthoZoom;
    } else {
      const isPan = pointerButton === 2 || pointerButton === 1 || e.shiftKey;
      if (isPan) panPerspective(dx, dy);
      else orbitPerspective(dx, dy);
    }
    renderScene();
  });

  stageEl.addEventListener('pointerup', (e) => {
    if (isPointerDown) {
      const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (moved < 5 && e.button === 0) {
        const hit = pickPieceAtClientCoords(e.clientX, e.clientY);
        if (hit) {
          if (isCanvasTypingActive()) blurDirectTextInput();
          if (e.shiftKey) {
            if (selection.mode === 'piece') togglePieceInSelection(hit.charIdx, hit.pieceIdx);
            else toggleBlockGroupInSelection(hit.charIndices);
          } else {
            selectSingleBlockGroup(hit.charIndices);
          }
        } else {
          if (hasActiveSelection()) clearSelection(true);
          else if (state.text.length === 0) focusDirectTextInput();
        }
      }
    }
    isPointerDown = false;
  });

  stageEl.addEventListener('dblclick', (e) => {
    if (e.target.closest('.stage-top-bar')) return;
    const hit = pickPieceAtClientCoords(e.clientX, e.clientY);
    if (hit) {
      if (isCanvasTypingActive()) blurDirectTextInput();
      if (e.shiftKey) togglePieceInSelection(hit.charIdx, hit.pieceIdx);
      else selectSinglePiece(hit.charIdx, hit.pieceIdx);
    } else {
      focusDirectTextInput();
    }
  });

  stageEl.addEventListener(
    'wheel',
    (e) => {
      e.preventDefault();
      if (state.viewMode === 'orthogonal') {
        if (e.ctrlKey || e.metaKey) {
          const factor = Math.exp(-e.deltaY * 0.008);
          cameraRig.orthoZoom = Math.min(5, Math.max(0.2, cameraRig.orthoZoom * factor));
        } else {
          cameraRig.orthoPanX += e.deltaX / cameraRig.orthoZoom;
          cameraRig.orthoPanY -= e.deltaY / cameraRig.orthoZoom;
        }
      } else {
        if (e.ctrlKey || e.metaKey) {
          const factor = Math.exp(e.deltaY * 0.008);
          cameraRig.radius = Math.min(3500, Math.max(140, cameraRig.radius * factor));
        } else if (e.shiftKey) {
          panPerspective(-e.deltaX * 0.8, -e.deltaY * 0.8);
        } else {
          orbitPerspective(-e.deltaX * 0.75, -e.deltaY * 0.75);
        }
      }
      renderScene();
    },
    { passive: false }
  );
}

function orbitPerspective(dx, dy) {
  cameraRig.theta -= dx * 0.0065;
  cameraRig.phi -= dy * 0.0065;
  const eps = 0.08;
  cameraRig.phi = Math.max(eps, Math.min(Math.PI - eps, cameraRig.phi));
}

function panPerspective(dx, dy) {
  const panSpeed = cameraRig.radius * 0.0011;
  const forward = new THREE.Vector3();
  perspCamera.getWorldDirection(forward);
  const right = new THREE.Vector3().crossVectors(forward, perspCamera.up).normalize();
  const up = new THREE.Vector3().crossVectors(right, forward).normalize();

  cameraRig.target.addScaledVector(right, -dx * panSpeed);
  cameraRig.target.addScaledVector(up, dy * panSpeed);
}

function makeInlineEditableValue(valEl, spec) {
  if (!valEl) return;
  valEl.addEventListener('click', (e) => {
    e.stopPropagation();
    if (valEl.querySelector('input')) return;

    const currentVal = spec.getValue();
    const prevText = valEl.textContent;

    const input = document.createElement('input');
    input.type = 'text';
    input.inputMode = 'decimal';
    input.className = 'slider-val-input';
    input.value = String(Number(currentVal.toFixed(2)));

    const syncInputWidth = () => {
      input.style.width = `${Math.max(1, input.value.length)}ch`;
    };
    syncInputWidth();
    input.addEventListener('input', syncInputWidth);

    valEl.textContent = '';
    valEl.appendChild(input);
    input.focus();
    input.select();

    let finished = false;

    const finishEdit = (commit) => {
      if (finished) return;
      finished = true;

      if (!commit) {
        valEl.textContent = prevText;
        return;
      }

      const normalized = input.value
        .trim()
        .replace(',', '.')
        .replace(/(pt|px|cm|°|%)$/i, '')
        .trim();

      const parsed = parseFloat(normalized);
      if (Number.isNaN(parsed)) {
        valEl.textContent = prevText;
        return;
      }

      const { min, max, step = 1, decimals = 1 } = spec.getBounds();
      const clamped = Math.min(max, Math.max(min, parsed));
      const factor = Math.pow(10, decimals);
      const rounded = Math.round(clamped * factor) / factor;
      const finalVal = Math.abs(rounded) < step * 0.05 && min <= 0 && max >= 0 ? 0 : rounded;

      spec.applyValue(finalVal);
    };

    input.addEventListener('keydown', (ev) => {
      ev.stopPropagation();
      if (ev.key === 'Enter') {
        ev.preventDefault();
        finishEdit(true);
      } else if (ev.key === 'Escape') {
        ev.preventDefault();
        finishEdit(false);
      } else if (ev.key === 'ArrowUp' || ev.key === 'ArrowDown') {
        ev.preventDefault();
        const { min, max, step = 1, decimals = 1 } = spec.getBounds();
        const cur = parseFloat(input.value.replace(',', '.'));
        const base = Number.isNaN(cur) ? currentVal : cur;
        const delta = (ev.key === 'ArrowUp' ? 1 : -1) * step * (ev.shiftKey ? 10 : 1);
        const next = Math.min(max, Math.max(min, base + delta));
        const factor = Math.pow(10, decimals);
        input.value = String(Math.round(next * factor) / factor);
        syncInputWidth();
        input.select();
      }
    });

    input.addEventListener('blur', () => finishEdit(true));
  });
}

function initInlineNumericEditors() {
  makeInlineEditableValue(valSizeEl, {
    getValue: () => state.fontSize,
    getBounds: () => ({ min: PARAM_RANGES_PT.fontSize.minPt, max: PARAM_RANGES_PT.fontSize.maxPt, step: 1, decimals: 1 }),
    applyValue: (valPt) => { state.fontSize = valPt; enforceBlockWidthConstraints(); rebuildScene(); }
  });

  makeInlineEditableValue(valSpacingEl, {
    getValue: () => state.blockSpacing,
    getBounds: () => ({ min: PARAM_RANGES_PT.blockSpacing.minPt, max: PARAM_RANGES_PT.blockSpacing.maxPt, step: 1, decimals: 1 }),
    applyValue: (valPt) => { state.blockSpacing = valPt; rebuildScene(); }
  });

  makeInlineEditableValue(valLineSpacingEl, {
    getValue: () => state.lineSpacing,
    getBounds: () => ({ min: PARAM_RANGES_PT.lineSpacing.minPt, max: PARAM_RANGES_PT.lineSpacing.maxPt, step: 1, decimals: 1 }),
    applyValue: (valPt) => { state.lineSpacing = valPt; rebuildScene(); }
  });

  makeInlineEditableValue(valStrokeEl, {
    getValue: () => state.strokeWidth,
    getBounds: () => ({ min: PARAM_RANGES_PT.strokeWidth.minPt, max: PARAM_RANGES_PT.strokeWidth.maxPt, step: 0.25, decimals: 2 }),
    applyValue: (valPt) => { state.strokeWidth = valPt; syncControlsUI(); renderScene(); }
  });

  makeInlineEditableValue(valWidthEl, {
    getValue: () => {
      if (selection.mode === 'block' && selection.activeBlock !== null) return getEffectiveBlockParams(selection.activeBlock).blockWidth;
      if (selection.mode === 'piece' && selection.activePiece !== null) {
        const { charIdx, pieceIdx } = parsePieceKey(selection.activePiece);
        return getEffectivePieceParams(charIdx, pieceIdx).widthPt;
      }
      return state.blockWidth;
    },
    getBounds: () => ({ min: PARAM_RANGES_PT.blockWidth.minPt, max: PARAM_RANGES_PT.blockWidth.maxPt, step: 0.5, decimals: 1 }),
    applyValue: (valPt) => {
      if (hasActiveSelection()) applyLocalParamChange('blockWidth', valPt);
      else state.blockWidth = valPt;
      rebuildScene();
    }
  });

  makeInlineEditableValue(valDepthEl, {
    getValue: () => {
      if (selection.mode === 'block' && selection.activeBlock !== null) return getEffectiveBlockParams(selection.activeBlock).depth;
      if (selection.mode === 'piece' && selection.activePiece !== null) {
        const { charIdx, pieceIdx } = parsePieceKey(selection.activePiece);
        return getEffectivePieceParams(charIdx, pieceIdx).depth;
      }
      return state.depth;
    },
    getBounds: () => ({ min: PARAM_RANGES_PT.depth.minPt, max: PARAM_RANGES_PT.depth.maxPt, step: 1, decimals: 1 }),
    applyValue: (valPt) => {
      if (hasActiveSelection()) applyLocalParamChange('depth', valPt);
      else state.depth = valPt;
      rebuildScene();
    }
  });

  makeInlineEditableValue(valTaperEl, {
    getValue: () => {
      if (selection.mode === 'block' && selection.activeBlock !== null) return getEffectiveBlockParams(selection.activeBlock).taper;
      if (selection.mode === 'piece' && selection.activePiece !== null) {
        const { charIdx, pieceIdx } = parsePieceKey(selection.activePiece);
        return getEffectivePieceParams(charIdx, pieceIdx).taper;
      }
      return state.taper;
    },
    getBounds: () => ({ min: -90, max: 90, step: 1, decimals: 0 }),
    applyValue: (valPct) => {
      if (hasActiveSelection()) applyLocalParamChange('taper', valPct);
      else state.taper = valPct;
      rebuildScene();
    }
  });

  makeInlineEditableValue(valTwistEl, {
    getValue: () => {
      if (selection.mode === 'block' && selection.activeBlock !== null) return getEffectiveBlockParams(selection.activeBlock).twist;
      if (selection.mode === 'piece' && selection.activePiece !== null) {
        const { charIdx, pieceIdx } = parsePieceKey(selection.activePiece);
        return getEffectivePieceParams(charIdx, pieceIdx).twist;
      }
      return state.twist;
    },
    getBounds: () => ({ min: -180, max: 180, step: 1, decimals: 0 }),
    applyValue: (valDeg) => {
      if (hasActiveSelection()) applyLocalParamChange('twist', valDeg);
      else state.twist = valDeg;
      rebuildScene();
    }
  });

  makeInlineEditableValue(valDirectionEl, {
    getValue: () => state.direction,
    getBounds: () => ({ min: 0, max: 360, step: 1, decimals: 0 }),
    applyValue: (valDeg) => {
      if (state.viewMode !== 'orthogonal') return;
      state.direction = valDeg % 360;
      updateDirectionBrickVisual();
      renderScene();
    }
  });
}

// ==========================================================================
// AUTHORS DROPDOWN CONTROLS
// ==========================================================================
function closeAboutDropdown() {
  if (!aboutDropdownEl || !btnAboutEl) return;
  aboutDropdownEl.classList.add('hidden');
  btnAboutEl.classList.remove('active');
  btnAboutEl.setAttribute('aria-expanded', 'false');
}

function toggleAboutDropdown() {
  if (!aboutDropdownEl || !btnAboutEl) return;
  const isClosed = aboutDropdownEl.classList.contains('hidden');
  if (isClosed) {
    aboutDropdownEl.classList.remove('hidden');
    btnAboutEl.classList.add('active');
    btnAboutEl.setAttribute('aria-expanded', 'true');
  } else {
    closeAboutDropdown();
  }
}

function initAboutDropdown() {
  if (!btnAboutEl || !aboutDropdownEl || !aboutWrapperEl) return;

  btnAboutEl.addEventListener('click', (e) => {
    e.stopPropagation();
    toggleAboutDropdown();
  });

  document.addEventListener('pointerdown', (e) => {
    if (!aboutWrapperEl.contains(e.target)) {
      closeAboutDropdown();
    }
  });
}

// ==========================================================================
// UI SYNCHRONIZATION & BOOTSTRAP
// ==========================================================================
function updateNavHintText() {
  if (!navHintEl) return;
  if (selection.mode === 'block' && selection.blocks.size > 0) {
    navHintEl.textContent = 'Block selected · Double-click piece to isolate · Shift+click multi-select · Esc deselect';
    return;
  }
  if (selection.mode === 'piece' && selection.pieces.size > 0) {
    navHintEl.textContent = 'Solid piece selected · Shift+click another piece · Esc deselect';
    return;
  }
  navHintEl.textContent =
    state.viewMode === 'orthogonal'
      ? 'Click block to select · Double-click piece to isolate · Double-click empty space to type'
      : '3D Perspective · Drag to orbit · Shift+drag to pan · Click block to select';
}

function syncControlsUI() {
  hiddenTextInputEl.value = state.text;
  syncDeckTextEditorFromState();
  updateEmptyCanvasHint();

  const isSelected = hasActiveSelection();

  if (btnClearSelectionEl) {
    btnClearSelectionEl.classList.toggle('hidden', !isSelected);
  }
  if (btnResetParamsEl) {
    const face = btnResetParamsEl.querySelector('.cube-btn-face');
    if (face) face.textContent = isSelected ? 'Reset Selected' : 'Reset Values';
    btnResetParamsEl.classList.toggle('accent', isSelected);
  }

  document.querySelectorAll('[data-scope]').forEach((unit) => {
    const isLocal = unit.dataset.scope === 'local';
    unit.classList.toggle('is-local-target', isSelected && isLocal);
    unit.classList.toggle('is-global-locked', isSelected && !isLocal);
  });

  updateNavHintText();

  let targetDepth = state.depth;
  let targetTwist = state.twist;
  let targetTaper = state.taper;

  if (selection.mode === 'block' && selection.activeBlock !== null) {
    const eff = getEffectiveBlockParams(selection.activeBlock);
    targetDepth = eff.depth;
    targetTwist = eff.twist;
    targetTaper = eff.taper;
  } else if (selection.mode === 'piece' && selection.activePiece !== null) {
    const { charIdx, pieceIdx } = parsePieceKey(selection.activePiece);
    const eff = getEffectivePieceParams(charIdx, pieceIdx);
    targetDepth = eff.depth;
    targetTwist = eff.twist;
    targetTaper = eff.taper;
  }

  enforceBlockWidthConstraints();

  if (valSizeEl) valSizeEl.textContent = formatPt(state.fontSize, false);
  if (valSpacingEl) valSpacingEl.textContent = formatPt(state.blockSpacing, false);
  if (valLineSpacingEl) valLineSpacingEl.textContent = formatPt(state.lineSpacing, false);
  if (valStrokeEl) valStrokeEl.textContent = formatPt(state.strokeWidth, true);

  if (valDepthEl) valDepthEl.textContent = formatPt(targetDepth, false);
  if (valTaperEl) valTaperEl.textContent = formatTaperValue(targetTaper);
  if (valTwistEl) valTwistEl.textContent = `${targetTwist}°`;

  updateAll3DSliderThumbs();

  const isPersp = state.viewMode === 'perspective';
  if (elevatorSwitchEl) {
    elevatorSwitchEl.classList.toggle('is-perspective', isPersp);
    elevatorSwitchEl.setAttribute('aria-checked', String(!isPersp));
  }
  if (btnViewOrthoEl) btnViewOrthoEl.classList.toggle('active', !isPersp);
  if (btnViewPerspEl) btnViewPerspEl.classList.toggle('active', isPersp);
  updateDirectionBrickVisual();
  updateLightDirectionUI();
  render3DCompassGizmo();

  aspectButtons.forEach((btn) => {
    const active = btn.dataset.color === state.colorMode;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });

  exportFormatButtons.forEach((btn) => {
    const active = btn.dataset.format === state.exportFormat;
    btn.classList.toggle('active', active);
    btn.setAttribute('aria-pressed', String(active));
  });
}

function setViewMode(mode) {
  state.viewMode = mode;
  syncControlsUI();
  renderScene();
}

function setColorMode(mode) {
  state.colorMode = mode;
  applyCanvasTheme();
  syncControlsUI();
  renderScene();
}

function setExportFormat(fmt) {
  state.exportFormat = fmt;
  syncControlsUI();
}

function initUI() {
  initFontDropZone();
  initDeckTextWell();
  initPanelHeightResizer();
  initCustom3DSliders();
  initDirectionRotaryKnob();
  initLightDirectionButton();
  init3DCompassGizmo();
  initInlineNumericEditors();
  initGizmoAxisControls();
  initZoomSlider();
  initAboutDropdown();
  syncControlsUI();
  applyCanvasTheme();

  if (elevatorSwitchEl) {
    elevatorSwitchEl.addEventListener('click', () => {
      setViewMode(state.viewMode === 'orthogonal' ? 'perspective' : 'orthogonal');
    });
    elevatorSwitchEl.addEventListener('keydown', (e) => {
      if ([' ', 'Enter', 'ArrowUp', 'ArrowDown'].includes(e.key)) {
        e.preventDefault();
        setViewMode(state.viewMode === 'orthogonal' ? 'perspective' : 'orthogonal');
      }
    });
  }
  if (btnViewOrthoEl) btnViewOrthoEl.addEventListener('click', () => setViewMode('orthogonal'));
  if (btnViewPerspEl) btnViewPerspEl.addEventListener('click', () => setViewMode('perspective'));

  aspectButtons.forEach((btn) => {
    btn.addEventListener('click', () => setColorMode(btn.dataset.color));
  });

  exportFormatButtons.forEach((btn) => {
    btn.addEventListener('click', () => setExportFormat(btn.dataset.format));
  });

  if (btnExportEl) btnExportEl.addEventListener('click', executeExport);
  if (btnClearSelectionEl) btnClearSelectionEl.addEventListener('click', () => clearSelection(true));

  if (btnToggleTypingEl) {
    btnToggleTypingEl.addEventListener('click', () => {
      if (isCanvasTypingActive()) blurDirectTextInput();
      else focusDirectTextInput();
    });
  }

  if (btnToggleBgEl) {
    btnToggleBgEl.addEventListener('click', () => {
      state.bgMode = state.bgMode === 'white' ? 'black' : 'white';
      applyCanvasTheme();
      renderScene();
    });
  }

  if (btnResetViewEl) {
    btnResetViewEl.addEventListener('click', () => {
      resetCameraRig();
      renderScene();
    });
  }

  if (btnResetParamsEl) {
    btnResetParamsEl.addEventListener('click', () => {
      if (hasActiveSelection()) {
        resetSelectedOverrides();
        return;
      }
      const preservedText = state.text;
      Object.assign(state, DEFAULT_STATE, {
        text: preservedText
      });
      blockOverrides.clear();
      pieceOverrides.clear();
      syncControlsUI();
      applyCanvasTheme();
      rebuildScene();
    });
  }
}

function handleResize() {
  const width = stageEl.clientWidth || 1;
  const height = stageEl.clientHeight || 1;
  renderer.setSize(width, height, false);
  updateAll3DSliderThumbs();
  updateZoomSliderUI();
  renderScene();
}

(async function bootstrap() {
  initUI();
  initDirectCanvasTyping();
  initStageNavigation();
  handleResize();
  window.addEventListener('resize', handleResize);

  await initDefaultFonts();
  enforceBlockWidthConstraints();
  resetCameraRig();
  rebuildScene();
  blurDirectTextInput();
})();