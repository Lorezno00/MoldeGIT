/**
 * ==========================================================================
 * 4 .OTF FONT SLOTS CONFIGURATION
 * ==========================================================================
 */
const FONT_SLOTS = [
  {
    id: 0,
    label: '01',
    name: 'Font 01',
    localPath: './fonts/font-1.otf',
    fallbackUrl: 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/archivoblack/ArchivoBlack-Regular.ttf',
    fontObj: null
  },
  {
    id: 1,
    label: '02',
    name: 'Font 02',
    localPath: './fonts/font-2.otf',
    fallbackUrl: 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/anton/Anton-Regular.ttf',
    fontObj: null
  },
  {
    id: 2,
    label: '03',
    name: 'Font 03',
    localPath: './fonts/font-3.otf',
    fallbackUrl: 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/bebasneue/BebasNeue-Regular.ttf',
    fontObj: null
  },
  {
    id: 3,
    label: '04',
    name: 'Font 04',
    localPath: './fonts/font-4.otf',
    fallbackUrl: 'https://cdn.jsdelivr.net/gh/google/fonts@main/ofl/abrilfatface/AbrilFatface-Regular.ttf',
    fontObj: null
  }
];

// ==========================================================================
// TYPOGRAPHIC POINTS (`pt`) CONVERSION & RANGES
// 1 in = 72 pt = 96 px
// ==========================================================================
const PT_TO_PX = 96 / 72; // 1.3333333 scene px per pt

const PARAM_RANGES_PT = {
  blockWidth:   { minPt: 50,   maxPt: 250, stepPt: 1 },
  depth:        { minPt: -350, maxPt: 350, stepPt: 1   },
  blockSpacing: { minPt: 0,    maxPt: 100,  stepPt: 1   },
  lineSpacing:  { minPt: 0,    maxPt: 200, stepPt: 1   },
  strokeWidth:  { minPt: 0.25, maxPt: 5, stepPt: 0.5 },
  fontSize:     { minPt: 32,   maxPt: 200, stepPt: 1   }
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

const DEFAULT_STATE = {
  text: 'THE QUICK BROWN FOX\nJUMPS OVER THE LAZY DOG',
  activeFontIndex: 0,
  viewMode: 'orthogonal', // 'orthogonal' | 'perspective'
  colorMode: 'flat',      // 'flat' | 'grayscale' | 'bw'
  bgMode: 'white',        // 'white' | 'black'
  blockWidth: 112,        // pt
  depth: 64,              // pt (-250..+250; positive = backward -Z, negative = forward +Z)
  twist: 0,               // degrees (-180° to +180°)
  taper: 0,               // -90%..+90%
  direction: 50,          // degrees (active only in orthogonal view)
  blockSpacing: 21,       // pt (0 merges adjacent blocks)
  lineSpacing: 24,        // pt
  strokeWidth: 1.5,       // pt
  fontSize: 112           // pt
};

const state = { ...DEFAULT_STATE };

// ==========================================================================
// BLENDER-STYLE SELECTION & LOCAL OVERRIDES STATE
// ==========================================================================
// Per-character block overrides: Map<charIdx, { blockWidth?, depth?, twist?, taper? }>
const blockOverrides = new Map();

// Per-solid-piece overrides: Map<"primaryCharIdx:pieceIdx", { widthPt?, depth?, twist?, taper? }>
const pieceOverrides = new Map();

// Active selection state
const selection = {
  mode: 'none',          // 'none' | 'block' | 'piece'
  blocks: new Set(),     // Set<charIdx>
  pieces: new Set(),     // Set<"primaryCharIdx:pieceIdx">
  activeBlock: null,     // number | null
  activePiece: null      // "primaryCharIdx:pieceIdx" | null
};

// Registry of rendered solid piece meshes for raycasting & UI readout
let pickableMeshes = [];
const pieceInfoRegistry = new Map();       // "primaryCharIdx:pieceIdx" -> { charIdx, charIndices, pieceIdx, label, baseWidthPt }
const blockGroupLabelRegistry = new Map(); // charIdx -> { label, charIndices }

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
  if (selection.mode === 'block') {
    return selection.blocks.has(charIdx);
  }
  if (selection.mode === 'piece') {
    return selection.pieces.has(makePieceKey(charIdx, pieceIdx));
  }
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
      if (meta && meta.charIndices) {
        meta.charIndices.forEach((ci) => nextBlocks.add(ci));
      } else {
        nextBlocks.add(primaryIdx);
      }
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

/**
 * Resets ONLY the currently selected blocks or solid pieces back to the active global values,
 * keeping the selection active and never touching the typed text.
 */
function resetSelectedOverrides() {
  if (!hasActiveSelection()) return;

  if (selection.mode === 'block') {
    selection.blocks.forEach((charIdx) => {
      blockOverrides.delete(charIdx);
      for (const key of Array.from(pieceOverrides.keys())) {
        if (parsePieceKey(key).charIdx === charIdx) {
          pieceOverrides.delete(key);
        }
      }
    });
  } else if (selection.mode === 'piece') {
    selection.pieces.forEach((key) => {
      pieceOverrides.delete(key);
    });
  }

  enforceBlockWidthConstraints();
  rebuildScene();
}

function pruneStaleOverrides() {
  const maxLen = state.text.length;
  for (const charIdx of Array.from(blockOverrides.keys())) {
    if (charIdx >= maxLen || /\s/.test(state.text[charIdx])) {
      blockOverrides.delete(charIdx);
    }
  }
  for (const key of Array.from(pieceOverrides.keys())) {
    const { charIdx } = parsePieceKey(key);
    if (charIdx >= maxLen || /\s/.test(state.text[charIdx])) {
      pieceOverrides.delete(key);
    }
  }
  if (selection.mode === 'block') {
    for (const charIdx of Array.from(selection.blocks)) {
      if (charIdx >= maxLen || /\s/.test(state.text[charIdx])) {
        selection.blocks.delete(charIdx);
      }
    }
    if (selection.blocks.size === 0) clearSelection(false);
  } else if (selection.mode === 'piece') {
    for (const key of Array.from(selection.pieces)) {
      const { charIdx } = parsePieceKey(key);
      if (charIdx >= maxLen || /\s/.test(state.text[charIdx])) {
        selection.pieces.delete(key);
      }
    }
    if (selection.pieces.size === 0) clearSelection(false);
  }
}

function getEffectiveBlockParams(charIdx) {
  const bOv = blockOverrides.get(charIdx);
  return {
    blockWidth: bOv && bOv.blockWidth !== undefined ? bOv.blockWidth : state.blockWidth,
    depth:      bOv && bOv.depth !== undefined      ? bOv.depth      : state.depth,
    twist:      bOv && bOv.twist !== undefined      ? bOv.twist      : state.twist,
    taper:      bOv && bOv.taper !== undefined      ? bOv.taper      : state.taper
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

// Blinking cube cursor state
let cursorBlinkVisible = true;
let cursorBlinkTimer = null;
let activeCursorGroup = null;

// Caches for font metrics and boolean glyph profiles
const fontMetricsCache = new Map();
const glyphBooleanCache = new Map();

// ==========================================================================
// DOM REFERENCES
// ==========================================================================
const stageEl = document.getElementById('stageContainer');
const hiddenTextInputEl = document.getElementById('hiddenTextInput');
const emptyCanvasHintEl = document.getElementById('emptyCanvasHint');
const hudEl = document.getElementById('stageHud');
const navHintEl = document.getElementById('navHint');
const fontSelectorEl = document.getElementById('fontSelector');
const directionRowEl = document.getElementById('directionRow');
const paramScopeBadgeEl = document.getElementById('paramScopeBadge');
const btnClearSelectionEl = document.getElementById('btnClearSelection');
const btnToggleTypingEl = document.getElementById('btnToggleTyping');
const btnResetParamsEl = document.getElementById('btnResetParams');

const paramWidthEl = document.getElementById('paramWidth');
const paramDepthEl = document.getElementById('paramDepth');
const paramTwistEl = document.getElementById('paramTwist');
const paramTaperEl = document.getElementById('paramTaper');
const paramDirectionEl = document.getElementById('paramDirection');
const paramSpacingEl = document.getElementById('paramSpacing');
const paramLineSpacingEl = document.getElementById('paramLineSpacing');
const paramStrokeEl = document.getElementById('paramStroke');
const paramSizeEl = document.getElementById('paramSize');

const valWidthEl = document.getElementById('valWidth');
const valDepthEl = document.getElementById('valDepth');
const valTwistEl = document.getElementById('valTwist');
const valTaperEl = document.getElementById('valTaper');
const valDirectionEl = document.getElementById('valDirection');
const valSpacingEl = document.getElementById('valSpacing');
const valLineSpacingEl = document.getElementById('valLineSpacing');
const valStrokeEl = document.getElementById('valStroke');
const valSizeEl = document.getElementById('valSize');

// ==========================================================================
// THREE.JS SCENE & SOLID-OCCLUDED UNIFORM LINE SHADERS
// ==========================================================================
const renderer = new THREE.WebGLRenderer({
  antialias: true,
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

    if (projectionMatrix[3][3] < 0.5) {
      viewThis.xyz += normalize(-viewThis.xyz) * 0.85;
      viewOther.xyz += normalize(-viewOther.xyz) * 0.85;
    }

    vec4 clipThis = projectionMatrix * viewThis;
    vec4 clipOther = projectionMatrix * viewOther;

    if (projectionMatrix[3][3] >= 0.5) {
      clipThis.z -= 0.00085;
      clipOther.z -= 0.00085;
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

function applyBackgroundTheme() {
  const isBlack = state.bgMode === 'black';
  const isBW = state.colorMode === 'bw';
  const bgHex = isBlack ? 0x000000 : 0xffffff;
  // Pure #000000 / #ffffff strokes in B&W so solid shadows merge cleanly without inner seams
  const strokeHex = isBW
    ? (isBlack ? 0xffffff : 0x000000)
    : (isBlack ? 0xeeeeee : 0x111111);

  renderer.setClearColor(bgHex, 1);
  scene.background.setHex(bgHex);
  sharedLineMaterial.uniforms.uColor.value.setHex(strokeHex);
  stageEl.classList.toggle('bg-black', isBlack);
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
  phi: 1.32
};

function resetCameraRig() {
  cameraRig.orthoPanX = 0;
  cameraRig.orthoPanY = 0;
  cameraRig.orthoZoom = 1;

  cameraRig.target.set(0, 0, -ptToScenePx(state.depth) * 0.5);
  cameraRig.radius = 780;
  cameraRig.theta = 0.42;
  cameraRig.phi = 1.32;
}

// ==========================================================================
// .OTF FONT LOADING
// ==========================================================================
function loadFontFromUrl(url) {
  return new Promise((resolve, reject) => {
    opentype.load(url, (err, font) => {
      if (err || !font) reject(err || new Error('Font load error'));
      else resolve(font);
    });
  });
}

async function initFontSlot(slot) {
  try {
    slot.fontObj = await loadFontFromUrl(slot.localPath);
    const psName = slot.fontObj.names?.fontFamily?.en;
    if (psName) slot.name = psName;
  } catch (_) {
    try {
      slot.fontObj = await loadFontFromUrl(slot.fallbackUrl);
    } catch (err) {
      console.error(`Failed to load font slot ${slot.label}:`, err);
    }
  }
}

async function handleLocalOtfUpload(slotIndex, file) {
  if (!file) return;
  const buffer = await file.arrayBuffer();
  try {
    const parsedFont = opentype.parse(buffer);
    FONT_SLOTS[slotIndex].fontObj = parsedFont;
    FONT_SLOTS[slotIndex].name = file.name.replace(/\.[^/.]+$/, '');
    fontMetricsCache.clear();
    glyphBooleanCache.clear();
    renderFontButtons();
    selectFont(slotIndex);
  } catch (err) {
    alert('The selected file is not a valid .otf / .ttf font.');
  }
}

// ==========================================================================
// GLYPH VECTOR EXTRACTION, UNIFORM BLOCK METRICS & 0pt BOOLEAN MERGING
// ==========================================================================
const CLIPPER_SCALE = 1000;

function sampleGlyphContours(path, curveSteps = 22) {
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
  const cacheKey = `${FONT_SLOTS[state.activeFontIndex].name}|${fontSizePx.toFixed(2)}`;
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

function getMinBlockWidthPtForChars(chars) {
  const activeFont = FONT_SLOTS[state.activeFontIndex].fontObj;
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
  return getMinBlockWidthPtForChars(Array.from(state.text));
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

  configureSlider(paramWidthEl, PARAM_RANGES_PT.blockWidth, displayWidthPt);
  valWidthEl.textContent = formatPt(displayWidthPt, false);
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
  const fontName = FONT_SLOTS[state.activeFontIndex].name;
  const cacheKey = `${fontName}|${char}|${fontSizePx.toFixed(2)}|${blockWidthPx.toFixed(2)}`;
  if (glyphBooleanCache.has(cacheKey)) {
    return glyphBooleanCache.get(cacheKey);
  }

  const metrics = getFontBlockMetrics(font, fontSizePx);
  const blockW = Math.max(4 * CLIPPER_SCALE, Math.round(blockWidthPx * CLIPPER_SCALE));
  const glyph = font.charToGlyph(char);
  const path = glyph.getPath(0, 0, fontSizePx);
  const rawContours = sampleGlyphContours(path, 22);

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

  const isLowercaseOrSmall =
    (char >= 'a' && char <= 'z') ||
    (gBounds.maxY - gBounds.minY) < metrics.upperBlockHeight * 0.85;

  let rectMinY;
  let rectMaxY;

  if (isLowercaseOrSmall) {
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

/**
 * Boolean-unions a contiguous run of adjacent glyph blocks when Block Spacing is 0pt,
 * removing internal seams and fusing them into a single solid structure.
 */
function mergeProfileRun(run) {
  if (run.length === 1) {
    return run[0];
  }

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
// 3D SOLID GEOMETRY CONSTRUCTION (BIDIRECTIONAL DEPTH + PER-PIECE TRANSFORMS)
// ==========================================================================
function evalTransformedPoint(x, y, t, cx, cy, depthPx, frontScale, backScale, twistRad, scaleX = 1) {
  const scale = frontScale + (backScale - frontScale) * t;
  const angle = twistRad * t;
  const dx = (x - cx) * scaleX * scale;
  const dy = (y - cy) * scale;
  // Positive depthPx extrudes backward (-Z); negative depthPx extrudes forward (+Z)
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

/**
 * Computes face shading across 'flat', high-contrast 'grayscale', and pure solid-shadow 'bw'.
 * On a black background, both grayscale and B&W are the exact tonal negative (1.0 - tone) of white background.
 */
function computeFaceShade(nx, ny, nz, faceType = 'wall') {
  const isDarkBg = state.bgMode === 'black';

  if (state.colorMode === 'flat') {
    return isDarkBg ? [0, 0, 0] : [1, 1, 1];
  }

  const lx = -0.58;
  const ly = 0.74;
  const lz = 0.34;
  const len = Math.hypot(lx, ly, lz);
  const dot = (nx * lx + ny * ly + nz * lz) / len;

  if (state.colorMode === 'bw') {
    // High-contrast pure black & white with solid filled shadows
    let tone;
    if (faceType === 'front') {
      tone = 1.0;
    } else if (faceType === 'back') {
      tone = 0.0;
    } else {
      tone = dot > 0.04 ? 1.0 : 0.0;
    }
    if (isDarkBg) tone = 1.0 - tone;
    return [tone, tone, tone];
  }

  // High-contrast grayscale mode
  let tone;
  if (faceType === 'front') {
    tone = 1.0;
  } else if (faceType === 'back') {
    tone = 0.06;
  } else {
    const normalized = Math.max(0, Math.min(1, (dot + 1) * 0.5));
    // Strong S-curve for deep shadow separation and crisp highlights
    const sCurve =
      normalized < 0.5
        ? 2 * normalized * normalized
        : 1 - 2 * (1 - normalized) * (1 - normalized);
    const curved = Math.pow(sCurve, 1.15);
    tone = 0.05 + 0.90 * curved;
  }

  if (isDarkBg) {
    tone = 1.0 - tone;
  }

  return [tone, tone, tone];
}

/**
 * Builds an individual selectable solid piece (outer block body, merged word body, or isolated counter island).
 */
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

  const numSlices =
    !hasDepth || Math.abs(pParams.twist) < 0.001
      ? 1
      : Math.max(16, Math.min(64, Math.ceil(Math.abs(pParams.twist) / 2.5)));

  const positions = [];
  const colors = [];
  const flatLoops = [];
  const ringOutlineData = [];

  const pushTri = (a, b, c, rgb) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    colors.push(rgb[0], rgb[1], rgb[2], rgb[0], rgb[1], rgb[2], rgb[0], rgb[1], rgb[2]);
  };

  const frontColor = computeFaceShade(0, 0, 1, 'front');
  const backColor = computeFaceShade(0, 0, -1, 'back');
  const cornerCosThreshold = Math.cos((24 * Math.PI) / 180);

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
      pushTri(f0, f1, f2, frontColor);
    } else {
      const b0 = evalTransformedPoint(x0, y0, 1, cx, cy, depthPx, frontScale, backScale, twistRad, scaleX);
      const b1 = evalTransformedPoint(x1, y1, 1, cx, cy, depthPx, frontScale, backScale, twistRad, scaleX);
      const b2 = evalTransformedPoint(x2, y2, 1, cx, cy, depthPx, frontScale, backScale, twistRad, scaleX);

      if (isForward) {
        pushTri(f0, f2, f1, backColor);
        pushTri(b0, b1, b2, frontColor);
      } else {
        pushTri(f0, f1, f2, frontColor);
        pushTri(b0, b2, b1, backColor);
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

        const n = computeQuadOutwardNormal(p00, p01, p11, p10, isForward);
        normals[i] = n;

        const wallColor = computeFaceShade(n[0], n[1], n[2], 'wall');
        if (isForward) {
          pushTri(p00, p11, p01, wallColor);
          pushTri(p00, p10, p11, wallColor);
        } else {
          pushTri(p00, p01, p11, wallColor);
          pushTri(p00, p11, p10, wallColor);
        }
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
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));
  geom.computeBoundingSphere();

  const mat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    side: THREE.FrontSide,
    depthTest: true,
    depthWrite: true,
    polygonOffset: true,
    polygonOffsetFactor: 1.5,
    polygonOffsetUnits: 4.0
  });

  const mesh = new THREE.Mesh(geom, mat);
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

/**
 * Builds the blinking cube indicator matching full letter block height.
 */
function buildCursorCubeGroup(cubeSize, posX, posY, posZ, depthPx) {
  const group = new THREE.Group();
  group.position.set(posX, posY, posZ);

  const hasDepth = Math.abs(depthPx) > 0.001;
  const isForward = depthPx < 0;
  const positions = [];
  const colors = [];
  const flatLoops = [];
  const ringOutlineData = [];

  const pushTri = (a, b, c, rgb) => {
    positions.push(a[0], a[1], a[2], b[0], b[1], b[2], c[0], c[1], c[2]);
    colors.push(rgb[0], rgb[1], rgb[2], rgb[0], rgb[1], rgb[2], rgb[0], rgb[1], rgb[2]);
  };

  const frontColor = computeFaceShade(0, 0, 1, 'front');
  const backColor = computeFaceShade(0, 0, -1, 'back');
  const ring = [
    [0, 0],
    [cubeSize, 0],
    [cubeSize, cubeSize],
    [0, cubeSize]
  ];

  if (!hasDepth) {
    pushTri([0, 0, 0], [cubeSize, 0, 0], [cubeSize, cubeSize, 0], frontColor);
    pushTri([0, 0, 0], [cubeSize, cubeSize, 0], [0, cubeSize, 0], frontColor);
    flatLoops.push(ring.map(([x, y]) => [x, y, 0]));
  } else {
    const z1 = -depthPx;
    if (isForward) {
      pushTri([0, 0, 0], [cubeSize, cubeSize, 0], [cubeSize, 0, 0], backColor);
      pushTri([0, 0, 0], [0, cubeSize, 0], [cubeSize, cubeSize, 0], backColor);
      pushTri([0, 0, z1], [cubeSize, 0, z1], [cubeSize, cubeSize, z1], frontColor);
      pushTri([0, 0, z1], [cubeSize, cubeSize, z1], [0, cubeSize, z1], frontColor);
    } else {
      pushTri([0, 0, 0], [cubeSize, 0, 0], [cubeSize, cubeSize, 0], frontColor);
      pushTri([0, 0, 0], [cubeSize, cubeSize, 0], [0, cubeSize, 0], frontColor);
      pushTri([0, 0, z1], [cubeSize, cubeSize, z1], [cubeSize, 0, z1], backColor);
      pushTri([0, 0, z1], [0, cubeSize, z1], [cubeSize, cubeSize, z1], backColor);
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
      const wCol = computeFaceShade(n[0], n[1], n[2], 'wall');
      if (isForward) {
        pushTri(fRing[i], bRing[next], bRing[i], wCol);
        pushTri(fRing[i], fRing[next], bRing[next], wCol);
      } else {
        pushTri(fRing[i], bRing[i], bRing[next], wCol);
        pushTri(fRing[i], bRing[next], fRing[next], wCol);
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
  geom.setAttribute('color', new THREE.Float32BufferAttribute(colors, 3));

  const mat = new THREE.MeshBasicMaterial({
    vertexColors: true,
    side: THREE.FrontSide,
    depthTest: true,
    depthWrite: true,
    polygonOffset: true,
    polygonOffsetFactor: 1.5,
    polygonOffsetUnits: 4.0
  });

  group.add(new THREE.Mesh(geom, mat));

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

      // 1. Cap 0 perimeter & hole rings (z = 0)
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

      // 2. Cap 1 perimeter & hole rings (z = -depthPx)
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

      // 3. Continuous sharp helical corner chains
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

      // 4. Continuous interpolated silhouette curve (d = 0) across curved/twisted quads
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

          const d00 = evalFacing(p00, currRightN[i]);
          const d10 = evalFacing(p10, currLeftN[nextIdx]);
          const d01 = evalFacing(p01, nextRightN[i]);
          const d11 = evalFacing(p11, nextLeftN[nextIdx]);

          const v00 = d00 > 0;
          const v10 = d10 > 0;
          const v01 = d01 > 0;
          const v11 = d11 > 0;

          if (v00 === v10 && v00 === v01 && v00 === v11) continue;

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

    populateUniformLinesGeometry(linesMesh.geometry, segments);
  });
}

// ==========================================================================
// TEXT COMPOSITION, CARET CUBE PLACEMENT & SCENE REBUILD
// ==========================================================================
function isCanvasTypingActive() {
  return document.activeElement === hiddenTextInputEl;
}

function updateEmptyCanvasHint() {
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
        obj.material !== selectedLineMaterial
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

  const activeFont = FONT_SLOTS[state.activeFontIndex].fontObj;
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

// ==========================================================================
// RENDERING (ORTHOGONAL VS 3D PERSPECTIVE)
// ==========================================================================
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
    perspCamera.lookAt(cameraRig.target);
  }
}

const drawingBufferSize = new THREE.Vector2();

function getSelectionSummaryLabel() {
  if (selection.mode === 'block' && selection.blocks.size > 0) {
    const firstIdx = Array.from(selection.blocks)[0];
    const meta = blockGroupLabelRegistry.get(firstIdx);
    if (meta && meta.charIndices.length === selection.blocks.size && meta.charIndices.every((i) => selection.blocks.has(i))) {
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

  const fontName = FONT_SLOTS[state.activeFontIndex].name.toUpperCase();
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

  const widthText = formatPt(activeW, false);
  const depthText = formatPt(activeD, false);
  const strokeText = formatPt(state.strokeWidth, true);
  const selLabel = getSelectionSummaryLabel();
  const selInfo = selLabel ? `  |  SEL ${selLabel}` : '';
  const twistInfo = activeTw !== 0 ? `  |  TWIST ${activeTw}°` : '';
  const taperInfo = activeTp !== 0 ? `  |  TAPER ${formatTaperValue(activeTp)}` : '';
  const dirInfo = state.viewMode === 'orthogonal' ? `  |  DIR ${state.direction}°` : '';
  const mergeInfo = state.blockSpacing === 0 ? '  |  MERGED' : '';
  const shadeInfo = state.colorMode === 'bw' ? '  |  B&W' : state.colorMode === 'grayscale' ? '  |  GRAY' : '';
  const bgInfo = state.bgMode === 'black' ? '  |  BG BLACK' : '';
  const typingInfo = isCanvasTypingActive() ? '  |  TYPING' : '';
  hudEl.textContent = `${fontName}  |  ${modeLabel}${selInfo}  |  W ${widthText}  |  D ${depthText}${twistInfo}${taperInfo}  |  STROKE ${strokeText}${dirInfo}${mergeInfo}${shadeInfo}${bgInfo}${typingInfo}`;
}

// ==========================================================================
// 3D & OBLIQUE ORTHOGRAPHIC RAYCASTING FOR BLOCK / PIECE PICKING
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

// ==========================================================================
// DIRECT CANVAS TYPING & BLENDER-STYLE NAVIGATION
// ==========================================================================
function focusDirectTextInput() {
  if (hasActiveSelection()) {
    clearSelection(true);
  }
  const wasFocused = isCanvasTypingActive();
  hiddenTextInputEl.focus({ preventScroll: true });
  if (!wasFocused) {
    const len = hiddenTextInputEl.value.length;
    hiddenTextInputEl.setSelectionRange(len, len);
  }
  stageEl.classList.add('is-typing');
  btnToggleTypingEl.classList.add('active');
  btnToggleTypingEl.textContent = 'Done Typing';
  resetCursorBlink();
  rebuildScene();
}

function blurDirectTextInput() {
  hiddenTextInputEl.blur();
  stageEl.classList.remove('is-typing');
  btnToggleTypingEl.classList.remove('active');
  btnToggleTypingEl.textContent = 'Type Text';
  updateEmptyCanvasHint();
  renderScene();
}

function initDirectCanvasTyping() {
  hiddenTextInputEl.addEventListener('input', (e) => {
    state.text = e.target.value;
    pruneStaleOverrides();
    enforceBlockWidthConstraints();
    resetCursorBlink();
    rebuildScene();
  });

  hiddenTextInputEl.addEventListener('focus', () => {
    stageEl.classList.add('is-typing');
    btnToggleTypingEl.classList.add('active');
    btnToggleTypingEl.textContent = 'Done Typing';
    resetCursorBlink();
    rebuildScene();
  });

  hiddenTextInputEl.addEventListener('blur', () => {
    stageEl.classList.remove('is-typing');
    btnToggleTypingEl.classList.remove('active');
    btnToggleTypingEl.textContent = 'Type Text';
    updateEmptyCanvasHint();
    renderScene();
  });

  hiddenTextInputEl.addEventListener('keydown', (e) => {
    if (e.key === 'Escape') {
      blurDirectTextInput();
      return;
    }
    if (
      e.key === 'ArrowLeft' ||
      e.key === 'ArrowRight' ||
      e.key === 'ArrowUp' ||
      e.key === 'ArrowDown' ||
      e.key === 'Home' ||
      e.key === 'End'
    ) {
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
      if (hasActiveSelection()) {
        clearSelection(true);
      }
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
      if (isPan) {
        panPerspective(dx, dy);
      } else {
        orbitPerspective(dx, dy);
      }
    }
    renderScene();
  });

  stageEl.addEventListener('pointerup', (e) => {
    if (isPointerDown) {
      const moved = Math.hypot(e.clientX - downX, e.clientY - downY);
      if (moved < 5 && e.button === 0) {
        const hit = pickPieceAtClientCoords(e.clientX, e.clientY);
        if (hit) {
          if (isCanvasTypingActive()) {
            blurDirectTextInput();
          }
          if (e.shiftKey) {
            if (selection.mode === 'piece') {
              togglePieceInSelection(hit.charIdx, hit.pieceIdx);
            } else {
              toggleBlockGroupInSelection(hit.charIndices);
            }
          } else {
            selectSingleBlockGroup(hit.charIndices);
          }
        } else {
          if (hasActiveSelection()) {
            clearSelection(true);
          } else if (state.text.length === 0) {
            focusDirectTextInput();
          }
        }
      }
    }
    isPointerDown = false;
  });

  stageEl.addEventListener('dblclick', (e) => {
    if (e.target.closest('.stage-top-bar')) return;
    const hit = pickPieceAtClientCoords(e.clientX, e.clientY);
    if (hit) {
      if (isCanvasTypingActive()) {
        blurDirectTextInput();
      }
      if (e.shiftKey) {
        togglePieceInSelection(hit.charIdx, hit.pieceIdx);
      } else {
        selectSinglePiece(hit.charIdx, hit.pieceIdx);
      }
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

// ==========================================================================
// DIRECT NUMERIC INPUT EDITING (CLICK ON PARAMETER VALUE)
// ==========================================================================
function makeInlineEditableValue(valEl, spec) {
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
        input.select();
      }
    });

    input.addEventListener('blur', () => finishEdit(true));
  });
}

function initInlineNumericEditors() {
  // Block Width (local when selected, otherwise global)
  makeInlineEditableValue(valWidthEl, {
    getValue: () => {
      if (selection.mode === 'block' && selection.activeBlock !== null) {
        return getEffectiveBlockParams(selection.activeBlock).blockWidth;
      }
      if (selection.mode === 'piece' && selection.activePiece !== null) {
        const { charIdx, pieceIdx } = parsePieceKey(selection.activePiece);
        return getEffectivePieceParams(charIdx, pieceIdx).widthPt;
      }
      return state.blockWidth;
    },
    getBounds: () => ({
      min: PARAM_RANGES_PT.blockWidth.minPt,
      max: PARAM_RANGES_PT.blockWidth.maxPt,
      step: 0.5,
      decimals: 1
    }),
    applyValue: (valPt) => {
      if (hasActiveSelection()) {
        applyLocalParamChange('blockWidth', valPt);
      } else {
        state.blockWidth = valPt;
      }
      rebuildScene();
    }
  });

  // Block Depth (-250pt..+250pt, local when selected, otherwise global)
  makeInlineEditableValue(valDepthEl, {
    getValue: () => {
      if (selection.mode === 'block' && selection.activeBlock !== null) {
        return getEffectiveBlockParams(selection.activeBlock).depth;
      }
      if (selection.mode === 'piece' && selection.activePiece !== null) {
        const { charIdx, pieceIdx } = parsePieceKey(selection.activePiece);
        return getEffectivePieceParams(charIdx, pieceIdx).depth;
      }
      return state.depth;
    },
    getBounds: () => ({
      min: PARAM_RANGES_PT.depth.minPt,
      max: PARAM_RANGES_PT.depth.maxPt,
      step: 1,
      decimals: 1
    }),
    applyValue: (valPt) => {
      if (hasActiveSelection()) {
        applyLocalParamChange('depth', valPt);
      } else {
        state.depth = valPt;
      }
      rebuildScene();
    }
  });

  // Block Twist (-180°..+180°, local when selected, otherwise global)
  makeInlineEditableValue(valTwistEl, {
    getValue: () => {
      if (selection.mode === 'block' && selection.activeBlock !== null) {
        return getEffectiveBlockParams(selection.activeBlock).twist;
      }
      if (selection.mode === 'piece' && selection.activePiece !== null) {
        const { charIdx, pieceIdx } = parsePieceKey(selection.activePiece);
        return getEffectivePieceParams(charIdx, pieceIdx).twist;
      }
      return state.twist;
    },
    getBounds: () => ({ min: -180, max: 180, step: 1, decimals: 0 }),
    applyValue: (valDeg) => {
      if (hasActiveSelection()) {
        applyLocalParamChange('twist', valDeg);
      } else {
        state.twist = valDeg;
      }
      rebuildScene();
    }
  });

  // Block Taper (-90%..+90%, local when selected, otherwise global)
  makeInlineEditableValue(valTaperEl, {
    getValue: () => {
      if (selection.mode === 'block' && selection.activeBlock !== null) {
        return getEffectiveBlockParams(selection.activeBlock).taper;
      }
      if (selection.mode === 'piece' && selection.activePiece !== null) {
        const { charIdx, pieceIdx } = parsePieceKey(selection.activePiece);
        return getEffectivePieceParams(charIdx, pieceIdx).taper;
      }
      return state.taper;
    },
    getBounds: () => ({ min: -90, max: 90, step: 1, decimals: 0 }),
    applyValue: (valPct) => {
      if (hasActiveSelection()) {
        applyLocalParamChange('taper', valPct);
      } else {
        state.taper = valPct;
      }
      rebuildScene();
    }
  });

  // Block Spacing (global)
  makeInlineEditableValue(valSpacingEl, {
    getValue: () => state.blockSpacing,
    getBounds: () => ({
      min: PARAM_RANGES_PT.blockSpacing.minPt,
      max: PARAM_RANGES_PT.blockSpacing.maxPt,
      step: 1,
      decimals: 1
    }),
    applyValue: (valPt) => {
      state.blockSpacing = valPt;
      rebuildScene();
    }
  });

  // Line Spacing (global)
  makeInlineEditableValue(valLineSpacingEl, {
    getValue: () => state.lineSpacing,
    getBounds: () => ({
      min: PARAM_RANGES_PT.lineSpacing.minPt,
      max: PARAM_RANGES_PT.lineSpacing.maxPt,
      step: 1,
      decimals: 1
    }),
    applyValue: (valPt) => {
      state.lineSpacing = valPt;
      rebuildScene();
    }
  });

  // Glyph Size (global)
  makeInlineEditableValue(valSizeEl, {
    getValue: () => state.fontSize,
    getBounds: () => ({
      min: PARAM_RANGES_PT.fontSize.minPt,
      max: PARAM_RANGES_PT.fontSize.maxPt,
      step: 1,
      decimals: 1
    }),
    applyValue: (valPt) => {
      state.fontSize = valPt;
      enforceBlockWidthConstraints();
      rebuildScene();
    }
  });

  // Stroke Width (global)
  makeInlineEditableValue(valStrokeEl, {
    getValue: () => state.strokeWidth,
    getBounds: () => ({
      min: PARAM_RANGES_PT.strokeWidth.minPt,
      max: PARAM_RANGES_PT.strokeWidth.maxPt,
      step: 0.1,
      decimals: 2
    }),
    applyValue: (valPt) => {
      state.strokeWidth = valPt;
      syncControlsUI();
      renderScene();
    }
  });

  // Direction (global)
  makeInlineEditableValue(valDirectionEl, {
    getValue: () => state.direction,
    getBounds: () => ({ min: 0, max: 360, step: 1, decimals: 0 }),
    applyValue: (valDeg) => {
      state.direction = valDeg;
      syncControlsUI();
      renderScene();
    }
  });
}

// ==========================================================================
// UI INITIALIZATION & SELECTION SCOPE SYNCHRONIZATION
// ==========================================================================
function configureSlider(inputEl, rangeSpec, ptVal) {
  inputEl.min = rangeSpec.minPt;
  inputEl.max = rangeSpec.maxPt;
  inputEl.step = rangeSpec.stepPt;
  inputEl.value = Number(ptVal.toFixed(4));
}

function updateNavHintText() {
  if (selection.mode === 'block' && selection.blocks.size > 0) {
    navHintEl.textContent =
      'Block selected · Double-click a piece to isolate · Shift+click to multi-select · Esc to deselect';
    return;
  }
  if (selection.mode === 'piece' && selection.pieces.size > 0) {
    navHintEl.textContent =
      'Solid piece selected · Shift+click another piece to add · Esc to deselect';
    return;
  }
  navHintEl.textContent =
    state.viewMode === 'orthogonal'
      ? 'Click block to select · Double-click piece to isolate · Double-click empty space to type'
      : '3D Model · Click block to select · Double-click piece to isolate · Two-finger drag to orbit';
}

function syncControlsUI() {
  hiddenTextInputEl.value = state.text;
  updateEmptyCanvasHint();

  const isSelected = hasActiveSelection();
  const selLabel = getSelectionSummaryLabel();

  paramScopeBadgeEl.textContent = isSelected ? `LOCAL · ${selLabel}` : 'GLOBAL';
  paramScopeBadgeEl.classList.toggle('is-local', isSelected);
  btnClearSelectionEl.classList.toggle('hidden', !isSelected);

  btnResetParamsEl.textContent = isSelected ? 'Reset Selected' : 'Reset Values';
  btnResetParamsEl.classList.toggle('is-local-reset', isSelected);

  document.querySelectorAll('.slider-row').forEach((row) => {
    const isLocalRow = row.dataset.scope === 'local';
    row.classList.toggle('is-local-target', isSelected && isLocalRow);
    row.classList.toggle('is-global-locked', isSelected && !isLocalRow);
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

  configureSlider(paramDepthEl, PARAM_RANGES_PT.depth, targetDepth);
  valDepthEl.textContent = formatPt(targetDepth, false);

  paramTwistEl.value = targetTwist;
  valTwistEl.textContent = `${targetTwist}°`;

  paramTaperEl.value = targetTaper;
  valTaperEl.textContent = formatTaperValue(targetTaper);

  paramDirectionEl.value = state.direction;
  valDirectionEl.textContent = `${state.direction}°`;

  configureSlider(paramSpacingEl, PARAM_RANGES_PT.blockSpacing, state.blockSpacing);
  valSpacingEl.textContent = formatPt(state.blockSpacing, false);

  configureSlider(paramLineSpacingEl, PARAM_RANGES_PT.lineSpacing, state.lineSpacing);
  valLineSpacingEl.textContent = formatPt(state.lineSpacing, false);

  configureSlider(paramStrokeEl, PARAM_RANGES_PT.strokeWidth, state.strokeWidth);
  valStrokeEl.textContent = formatPt(state.strokeWidth, true);

  configureSlider(paramSizeEl, PARAM_RANGES_PT.fontSize, state.fontSize);
  valSizeEl.textContent = formatPt(state.fontSize, false);
}

function renderFontButtons() {
  fontSelectorEl.innerHTML = '';
  FONT_SLOTS.forEach((slot, idx) => {
    const card = document.createElement('div');
    card.className = `font-card ${idx === state.activeFontIndex ? 'active' : ''}`;

    const selectBtn = document.createElement('button');
    selectBtn.type = 'button';
    selectBtn.className = 'font-select-btn';
    selectBtn.innerHTML = `<span class="slot-num">SLOT ${slot.label}</span><span class="slot-name">${slot.name}</span>`;
    selectBtn.addEventListener('click', () => selectFont(idx));

    const uploadLabel = document.createElement('label');
    uploadLabel.className = 'font-upload-label';
    uploadLabel.textContent = 'Load .otf';

    const fileInput = document.createElement('input');
    fileInput.type = 'file';
    fileInput.accept = '.otf,.ttf,.woff';
    fileInput.addEventListener('change', (e) => handleLocalOtfUpload(idx, e.target.files[0]));

    uploadLabel.appendChild(fileInput);
    card.append(selectBtn, uploadLabel);
    fontSelectorEl.appendChild(card);
  });
}

function selectFont(index) {
  state.activeFontIndex = index;
  renderFontButtons();
  enforceBlockWidthConstraints();
  rebuildScene();
}

function setViewMode(mode) {
  state.viewMode = mode;

  document.querySelectorAll('#viewModeControl .seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.mode === mode);
  });

  directionRowEl.classList.toggle('hidden', mode !== 'orthogonal');
  updateNavHintText();
  renderScene();
}

function setColorMode(mode) {
  state.colorMode = mode;
  document.querySelectorAll('#colorModeControl .seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.color === mode);
  });
  applyBackgroundTheme();
  rebuildScene();
}

function setBgMode(mode) {
  state.bgMode = mode;
  document.querySelectorAll('#bgModeControl .seg-btn').forEach((btn) => {
    btn.classList.toggle('active', btn.dataset.bg === mode);
  });
  applyBackgroundTheme();
  rebuildScene();
}

function initUI() {
  renderFontButtons();
  syncControlsUI();
  applyBackgroundTheme();
  initInlineNumericEditors();

  btnClearSelectionEl.addEventListener('click', () => {
    clearSelection(true);
  });

  btnToggleTypingEl.addEventListener('click', () => {
    if (isCanvasTypingActive()) {
      blurDirectTextInput();
    } else {
      focusDirectTextInput();
    }
  });

  document.querySelectorAll('#viewModeControl .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => setViewMode(btn.dataset.mode));
  });

  document.querySelectorAll('#colorModeControl .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => setColorMode(btn.dataset.color));
  });

  document.querySelectorAll('#bgModeControl .seg-btn').forEach((btn) => {
    btn.addEventListener('click', () => setBgMode(btn.dataset.bg));
  });

  // LOCAL PARAMETER: Block Width
  paramWidthEl.addEventListener('input', (e) => {
    const minPt = PARAM_RANGES_PT.blockWidth.minPt;
    const valPt = Math.max(minPt, Number(e.target.value));

    if (hasActiveSelection()) {
      applyLocalParamChange('blockWidth', valPt);
    } else {
      state.blockWidth = valPt;
    }

    valWidthEl.textContent = formatPt(valPt, false);
    rebuildScene();
  });

  // LOCAL PARAMETER: Block Depth (-250pt..+250pt)
  paramDepthEl.addEventListener('input', (e) => {
    const raw = Number(e.target.value);
    const valPt = Math.abs(raw) <= 0.0001 ? 0 : raw;

    if (hasActiveSelection()) {
      applyLocalParamChange('depth', valPt);
    } else {
      state.depth = valPt;
    }

    valDepthEl.textContent = formatPt(valPt, false);
    rebuildScene();
  });

  // LOCAL PARAMETER: Block Twist
  paramTwistEl.addEventListener('input', (e) => {
    const valDeg = Number(e.target.value);

    if (hasActiveSelection()) {
      applyLocalParamChange('twist', valDeg);
    } else {
      state.twist = valDeg;
    }

    valTwistEl.textContent = `${valDeg}°`;
    rebuildScene();
  });

  // LOCAL PARAMETER: Block Taper
  paramTaperEl.addEventListener('input', (e) => {
    const valPct = Number(e.target.value);

    if (hasActiveSelection()) {
      applyLocalParamChange('taper', valPct);
    } else {
      state.taper = valPct;
    }

    valTaperEl.textContent = formatTaperValue(valPct);
    rebuildScene();
  });

  // GLOBAL PARAMETER: Direction
  paramDirectionEl.addEventListener('input', (e) => {
    state.direction = Number(e.target.value);
    valDirectionEl.textContent = `${state.direction}°`;
    renderScene();
  });

  // GLOBAL PARAMETER: Block Spacing
  paramSpacingEl.addEventListener('input', (e) => {
    const raw = Number(e.target.value);
    state.blockSpacing = raw <= 0.0001 ? 0 : raw;
    valSpacingEl.textContent = formatPt(state.blockSpacing, false);
    rebuildScene();
  });

  // GLOBAL PARAMETER: Line Spacing
  paramLineSpacingEl.addEventListener('input', (e) => {
    const raw = Number(e.target.value);
    state.lineSpacing = raw <= 0.0001 ? 0 : raw;
    valLineSpacingEl.textContent = formatPt(state.lineSpacing, false);
    rebuildScene();
  });

  // GLOBAL PARAMETER: Stroke Width
  paramStrokeEl.addEventListener('input', (e) => {
    const raw = Number(e.target.value);
    state.strokeWidth = Math.min(PARAM_RANGES_PT.strokeWidth.maxPt, raw);
    valStrokeEl.textContent = formatPt(state.strokeWidth, true);
    renderScene();
  });

  // GLOBAL PARAMETER: Glyph Size
  paramSizeEl.addEventListener('input', (e) => {
    state.fontSize = Number(e.target.value);
    valSizeEl.textContent = formatPt(state.fontSize, false);
    enforceBlockWidthConstraints();
    rebuildScene();
  });

  document.getElementById('btnResetView').addEventListener('click', () => {
    resetCameraRig();
    renderScene();
  });

  // CONTEXTUAL RESET: Never deletes typed text.
  btnResetParamsEl.addEventListener('click', () => {
    if (hasActiveSelection()) {
      resetSelectedOverrides();
      return;
    }

    const preservedText = state.text;
    const preservedFontIndex = state.activeFontIndex;

    Object.assign(state, DEFAULT_STATE, {
      text: preservedText,
      activeFontIndex: preservedFontIndex
    });

    blockOverrides.clear();
    pieceOverrides.clear();
    syncControlsUI();
    setViewMode(state.viewMode);
    setColorMode(state.colorMode);
    setBgMode(state.bgMode);
    rebuildScene();
  });

  document.getElementById('btnExport').addEventListener('click', () => {
    const prevMode = selection.mode;
    selection.mode = 'none';
    updateSelectionMaterials();
    renderScene();

    const link = document.createElement('a');
    const slug = FONT_SLOTS[state.activeFontIndex].name.toLowerCase().replace(/\s+/g, '-');
    link.download = `typo-negative-3d-${slug}.png`;
    link.href = renderer.domElement.toDataURL('image/png');
    link.click();

    selection.mode = prevMode;
    updateSelectionMaterials();
    renderScene();
  });
}

function handleResize() {
  const width = stageEl.clientWidth || 1;
  const height = stageEl.clientHeight || 1;
  renderer.setSize(width, height, false);
  renderScene();
}

// ==========================================================================
// BOOTSTRAP APPLICATION
// ==========================================================================
(async function bootstrap() {
  initUI();
  initDirectCanvasTyping();
  initStageNavigation();
  handleResize();
  window.addEventListener('resize', handleResize);

  await Promise.all(FONT_SLOTS.map((slot) => initFontSlot(slot)));
  renderFontButtons();
  enforceBlockWidthConstraints();
  resetCameraRig();
  rebuildScene();
  blurDirectTextInput();
})();