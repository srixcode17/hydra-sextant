'use strict';

// ============================================================================
// HYDRA SEXTANT (G0935) — Single-Screen 2D HTML5 Canvas Puzzle Game
// Aesthetic: Sunlit Brass & Bioluminescent Delta
// ============================================================================

const canvas = document.getElementById('gameCanvas');
const ctx = canvas ? canvas.getContext('2d') : null;
const menuCanvas = document.getElementById('menuCanvas');
const menuCtx = menuCanvas ? menuCanvas.getContext('2d') : null;

const LOGICAL_W = 900;
const LOGICAL_H = 500;
const MENU_W = 1280;
const MENU_H = 720;
let canvasDPR = 1;

function syncCanvasDPR() {
  if (!canvas || !menuCanvas) return;
  canvasDPR = Math.min(window.devicePixelRatio || 1, 2);
  const nextW = Math.round(LOGICAL_W * canvasDPR);
  const nextH = Math.round(LOGICAL_H * canvasDPR);
  if (canvas.width !== nextW || canvas.height !== nextH) {
    canvas.width = nextW;
    canvas.height = nextH;
  }
  const nextMenuW = Math.round(MENU_W * canvasDPR);
  const nextMenuH = Math.round(MENU_H * canvasDPR);
  if (menuCanvas.width !== nextMenuW || menuCanvas.height !== nextMenuH) {
    menuCanvas.width = nextMenuW;
    menuCanvas.height = nextMenuH;
  }
}

let dprMediaQuery = null;
function watchDPRChanges() {
  if (!window.matchMedia) return;
  if (dprMediaQuery && dprMediaQuery.removeEventListener) {
    dprMediaQuery.removeEventListener('change', onDPRChange);
  }
  dprMediaQuery = window.matchMedia(`(resolution: ${window.devicePixelRatio || 1}dppx)`);
  if (dprMediaQuery.addEventListener) {
    dprMediaQuery.addEventListener('change', onDPRChange, { once: true });
  }
}

function onDPRChange() {
  syncCanvasDPR();
  watchDPRChanges();
}

const GRID = 9;
const CELL = 50;
const BOARD_W = GRID * CELL; // 450
const BOARD_H = GRID * CELL; // 450
const BOARD_X = (LOGICAL_W - BOARD_W) / 2; // 225
const BOARD_Y = (LOGICAL_H - BOARD_H) / 2; // 25

const COLORS = {
  deep: '#0B2538',
  teal: '#164B52',
  cyan: '#4DF0FF',
  gold: '#D4AF37',
  goldBright: '#F4DC8B',
  stone: '#C9B99A',
  silt: '#7A6855',
  amber: '#E6A95A'
};

const reducedMotionQuery =
  typeof window !== 'undefined' && window.matchMedia
    ? window.matchMedia('(prefers-reduced-motion: reduce)')
    : null;
let REDUCED_MOTION = Boolean(reducedMotionQuery && reducedMotionQuery.matches);
if (reducedMotionQuery && reducedMotionQuery.addEventListener) {
  reducedMotionQuery.addEventListener('change', (e) => {
    REDUCED_MOTION = e.matches;
    if (REDUCED_MOTION) {
      state.particles = [];
      state.ripples = [];
    }
  });
}

const MAX_PARTICLES = 120;
const MAX_RIPPLES = 24;
const PARTICLE_STYLES = {
  water: { fill: '#4DF0FF', core: '#E8FFFF' },
  gold: { fill: '#D4AF37', core: '#FFF3B8' },
  sediment: { fill: '#7A6855', core: '#C9B99A' },
  mist: { fill: '#8FB0BC', core: '#D4EEEC' }
};

// Preloaded reusable SVG sprite assets (with graceful procedural Canvas fallbacks)
function loadSprite(src) {
  const img = new Image();
  img.src = src;
  return img;
}

const SPRITES = {
  mirrorMount: loadSprite('assets/sprites/mirrors/mirror_mount.svg'),
  sluiceHousing: loadSprite('assets/sprites/sluices/sluice_housing.svg'),
  floodgateLocked: loadSprite('assets/sprites/floodgates/floodgate_locked.svg'),
  shoalRock: loadSprite('assets/sprites/shoals/shoal_rock.svg'),
  chuteBasin: loadSprite('assets/sprites/chutes/chute_basin.svg')
};

function drawSpriteIfReady(img, x, y, size) {
  if (!img || !img.complete || img.naturalWidth === 0) return false;
  ctx.drawImage(img, x - size / 2, y - size / 2, size, size);
  return true;
}

const DIR = {
  UP: { x: 0, y: -1, name: 'UP' },
  RIGHT: { x: 1, y: 0, name: 'RIGHT' },
  DOWN: { x: 0, y: 1, name: 'DOWN' },
  LEFT: { x: -1, y: 0, name: 'LEFT' }
};

// Mathematically exact mirror reflection lookup tables
const REFLECT = {
  slash: {
    UP: DIR.RIGHT,
    RIGHT: DIR.UP,
    DOWN: DIR.LEFT,
    LEFT: DIR.DOWN
  },
  backslash: {
    UP: DIR.LEFT,
    LEFT: DIR.UP,
    DOWN: DIR.RIGHT,
    RIGHT: DIR.DOWN
  }
};

// Level definitions
const LEVELS = {
  1: {
    id: 1,
    pill: 'LEVEL 01 · THE FIRST ALIGNMENT',
    chapter: 'THE SUNLIT AQUEDUCT',
    objective: 'Fill Chute A to 100% by guiding water through a safe route.',
    hint: 'Rotate the brass mirrors to chart a safe lane. Guide the current to the receiving basin.',
    timeLimit: 120,
    fillRate: 24,
    source: { x: 4, y: 0, dir: DIR.DOWN },
    splitter: null,
    chutes: [{ x: 1, y: 8, id: 'A', name: 'CHUTE A' }],
    floodgates: [],
    mirrors: [
      { x: 4, y: 3, orientation: 'backslash', label: 'M1' },
      { x: 1, y: 3, orientation: 'backslash', label: 'M2' }
    ],
    hazards: [
      { x: 2, y: 5, range: [1, 3], axis: 'x', speed: 1.05, phase: 0 }
    ],
    canals: [
      [4, 0], [4, 1], [4, 2], [4, 3],
      [5, 3], [6, 3], [7, 3], [8, 3],
      [3, 3], [2, 3], [1, 3],
      [1, 2], [1, 1], [1, 0],
      [1, 4], [1, 5], [1, 6], [1, 7], [1, 8]
    ]
  },
  2: {
    id: 2,
    pill: 'LEVEL 02 · THE TWIN DELTA',
    chapter: 'THE BRAIDED DELTA',
    objective: 'Fill both Chute A and Chute B to 100% before the timer expires.',
    hint: 'Use Space or click the central sluice to alternate between Chute A and Chute B.',
    timeLimit: 90,
    fillRate: 22,
    source: { x: 4, y: 0, dir: DIR.DOWN },
    splitter: { x: 4, y: 3 },
    chutes: [
      { x: 1, y: 8, id: 'A', name: 'CHUTE A' },
      { x: 5, y: 6, id: 'B', name: 'CHUTE B' }
    ],
    floodgates: [
      { x: 1, y: 1, label: 'SILTED GATE' },
      { x: 7, y: 1, label: 'SILTED GATE' }
    ],
    mirrors: [
      { x: 1, y: 3, orientation: 'backslash', label: 'M1' },
      { x: 7, y: 3, orientation: 'slash', label: 'M2' },
      { x: 7, y: 6, orientation: 'backslash', label: 'M3' }
    ],
    hazards: [
      { x: 2, y: 5, range: [1, 3], axis: 'x', speed: 1.2, phase: 0 },
      { x: 7, y: 5, range: [6, 8], axis: 'x', speed: 0.98, phase: 1.8 }
    ],
    canals: [
      [4, 0], [4, 1], [4, 2], [4, 3],
      [3, 3], [2, 3], [1, 3], [1, 2], [1, 1],
      [1, 4], [1, 5], [1, 6], [1, 7], [1, 8],
      [5, 3], [6, 3], [7, 3], [7, 2], [7, 1],
      [7, 4], [7, 5], [7, 6], [8, 6], [6, 6], [5, 6]
    ]
  }
};

// ============================================================================
// PROCEDURAL WEB AUDIO ENGINE (Zero external audio dependencies)
// ============================================================================
const AUDIO_STORAGE_KEY = 'hydra_sextant_muted';

function readMutedPreference() {
  try {
    return window.localStorage && window.localStorage.getItem(AUDIO_STORAGE_KEY) === '1';
  } catch (_) {
    return false;
  }
}

function writeMutedPreference(muted) {
  try {
    if (window.localStorage) {
      window.localStorage.setItem(AUDIO_STORAGE_KEY, muted ? '1' : '0');
    }
  } catch (_) {
    // Ignore storage errors in restricted contexts
  }
}

const AudioEngine = {
  ctx: null,
  enabled: !readMutedPreference(),
  lastFlowSound: 0,

  ensure() {
    if (!this.enabled) return null;
    if (this.ctx && this.ctx.state === 'closed') {
      this.ctx = null;
    }
    if (!this.ctx) {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (AC) {
        try {
          this.ctx = new AC();
        } catch (_) {
          return null;
        }
      }
    }
    if (this.ctx && this.ctx.state === 'suspended') {
      this.ctx.resume().catch(() => {});
    }
    return this.ctx;
  },

  tone(freq, duration, type = 'sine', gainVal = 0.08, delay = 0) {
    const c = this.ensure();
    if (!c) return;
    const now = c.currentTime + delay;
    const osc = c.createOscillator();
    const gain = c.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(freq, now);
    gain.gain.setValueAtTime(0.0001, now);
    gain.gain.exponentialRampToValueAtTime(gainVal, now + 0.015);
    gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);
    osc.connect(gain);
    gain.connect(c.destination);
    osc.start(now);
    osc.stop(now + duration + 0.02);
  },

  playMirrorRotate() {
    this.tone(520, 0.12, 'triangle', 0.07);
    this.tone(780, 0.16, 'sine', 0.05, 0.03);
  },

  playSluiceToggle() {
    this.tone(240, 0.14, 'triangle', 0.09);
    this.tone(360, 0.18, 'sine', 0.06, 0.04);
  },

  playDisrupted() {
    this.tone(175, 0.22, 'sawtooth', 0.035);
    this.tone(140, 0.26, 'sine', 0.05, 0.05);
  },

  playChutePulse() {
    const now = performance.now();
    if (now - this.lastFlowSound < 550) return;
    this.lastFlowSound = now;
    this.tone(660, 0.18, 'sine', 0.022);
  },

  playVictory() {
    [440, 554.37, 659.25, 880].forEach((f, i) => {
      this.tone(f, 0.45, 'triangle', 0.07, i * 0.09);
    });
  },

  playFailure() {
    [330, 293.66, 220].forEach((f, i) => {
      this.tone(f, 0.4, 'sine', 0.07, i * 0.12);
    });
  }
};

// ============================================================================
// GAME STATE
// ============================================================================
const state = {
  screen: 'menu', // 'menu' | 'playing'
  level: 1,
  time: 120,
  paused: false,
  ended: false,
  fillA: 0,
  fillB: 0,
  splitSide: 'left',
  splitAngle: 0,
  path: [],
  target: null,
  blocked: false,
  wasBlocked: false,
  blockReason: null, // 'shoal' | 'floodgate' | 'bounds' | 'loop' | null
  disruptCell: null,
  mirrors: [],
  hazards: [],
  floodgates: [],
  chutes: [],
  selectedMirrorIdx: 0,
  hoveredMirrorIdx: -1,
  hoveredSplitter: false,
  particles: [],
  ripples: [],
  completedA: false,
  completedB: false,
  sparkleTimer: 0,
  gatePulseTimer: 0,
  dustMotes: Array.from({ length: 48 }, (_, i) => ({
    x: (i * 97) % 900,
    y: (i * 53) % 500,
    r: 0.9 + (i % 3) * 0.5,
    vx: 6 + (i % 5) * 2.5,
    vy: -2 + (i % 3) * 1.5,
    alpha: 0.12 + (i % 4) * 0.06
  })),
  pulse: 0,
  flowTime: 0
};

const $ = (id) => document.getElementById(id);

function setText(id, text) {
  const el = $(id);
  if (el) el.textContent = text;
}

function setHidden(id, hidden) {
  const el = $(id);
  if (el) el.hidden = hidden;
}

function onClick(id, handler) {
  const el = $(id);
  if (el) el.onclick = handler;
}

// ============================================================================
// GRID & COORDINATE HELPERS
// ============================================================================
function gridToScreen(p) {
  return {
    x: BOARD_X + p.x * CELL + CELL / 2,
    y: BOARD_Y + p.y * CELL + CELL / 2
  };
}

function screenToGrid(mx, my) {
  return {
    x: Math.floor((mx - BOARD_X) / CELL),
    y: Math.floor((my - BOARD_Y) / CELL)
  };
}

function isOutOfBounds(p) {
  return p.x < 0 || p.x >= GRID || p.y < 0 || p.y >= GRID;
}

function mirrorAt(p) {
  return state.mirrors.find((m) => m.x === p.x && m.y === p.y) || null;
}

function floodgateAt(p) {
  return state.floodgates.find((g) => g.x === p.x && g.y === p.y) || null;
}

function chuteAt(p) {
  return state.chutes.find((c) => c.x === p.x && c.y === p.y) || null;
}

function targetMirrorAngle(orientation) {
  return orientation === 'slash' ? -Math.PI / 4 : Math.PI / 4;
}

// ============================================================================
// LEVEL INITIALIZATION & SCREEN MANAGEMENT
// ============================================================================
let activePointerStart = null;
let lastFocusedBeforeModal = null;

function setBoardControlsDisabled(disabled) {
  ['rotateSelectedBtn', 'splitterBtn', 'pauseBtn'].forEach((id) => {
    const el = $(id);
    if (el) el.disabled = disabled;
  });
}

function resetTransientInteraction() {
  activePointerStart = null;
  state.hoveredMirrorIdx = -1;
  state.hoveredSplitter = false;
  if (canvas) canvas.style.cursor = 'crosshair';
}

function showMenu() {
  const wasPlaying = state.screen === 'playing';
  state.screen = 'menu';
  state.paused = false;
  state.ended = false;
  lastFocusedBeforeModal = null;
  resetTransientInteraction();
  setHidden('menuScreen', false);
  setHidden('gameShell', true);
  setHidden('overlay', true);
  document.body.classList.remove('paused');
  if (wasPlaying) {
    const playBtn = $('playBtn');
    if (playBtn) playBtn.focus();
  }
}

function startLevel(levelNum) {
  const cfg = LEVELS[levelNum];
  if (!cfg) return;
  state.screen = 'playing';
  state.level = levelNum;
  state.time = cfg.timeLimit;
  state.paused = false;
  state.ended = false;
  state.fillA = 0;
  state.fillB = 0;
  state.splitSide = 'left';
  state.splitAngle = 0;
  state.selectedMirrorIdx = 0;
  resetTransientInteraction();
  state.wasBlocked = false;
  state.particles = [];
  state.ripples = [];
  state.completedA = false;
  state.completedB = false;
  state.sparkleTimer = 0;
  state.gatePulseTimer = 0.85;
  state.flowTime = 0;

  state.mirrors = cfg.mirrors.map((m) => ({
    ...m,
    angle: targetMirrorAngle(m.orientation),
    flash: 0,
    active: false
  }));

  state.hazards = cfg.hazards.map((h) => ({ ...h }));
  state.floodgates = cfg.floodgates.map((g) => ({ ...g, hit: false }));
  state.chutes = cfg.chutes.map((c) => ({ ...c }));

  setHidden('menuScreen', true);
  setHidden('gameShell', false);
  setHidden('overlay', true);
  document.body.classList.remove('paused');

  setText('chapterSubtitle', cfg.chapter);
  setText('levelLabel', cfg.pill);
  setText('objectiveText', cfg.objective);
  setText('hintText', cfg.hint);
  setText('pauseBtn', 'Ⅱ Pause');
  const pauseBtn = $('pauseBtn');
  if (pauseBtn) pauseBtn.setAttribute('aria-pressed', 'false');
  setBoardControlsDisabled(false);

  const hasSplitter = Boolean(cfg.splitter);
  setHidden('splitterHint', !hasSplitter);
  setHidden('splitterBtn', !hasSplitter);

  const metersEl = $('meters');
  if (metersEl) {
    metersEl.innerHTML =
      levelNum === 1
        ? meterHTML('CHUTE A', 'fillA')
        : meterHTML('CHUTE A', 'fillA') + meterHTML('CHUTE B', 'fillB');
  }

  traceRoute();
  updateHUD();
}

function meterHTML(name, key) {
  return `
    <div class="meter" id="${key}Card">
      <div class="meter-head">
        <span>${name}</span>
        <b id="${key}Value">0%</b>
      </div>
      <div class="meter-track" id="${key}Track" role="progressbar" aria-label="${name} fill" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0">
        <div class="meter-fill" id="${key}Bar"></div>
      </div>
    </div>
  `;
}

// ============================================================================
// ROUTE TRACER & COLLISION DETECTION
// ============================================================================
function traceRoute() {
  const cfg = LEVELS[state.level];
  state.path = [];
  state.target = null;
  state.blocked = false;
  state.blockReason = null;
  state.disruptCell = null;

  state.mirrors.forEach((m) => { m.active = false; });
  state.floodgates.forEach((g) => { g.hit = false; });

  let pos = { x: cfg.source.x, y: cfg.source.y };
  let dir = cfg.source.dir;
  state.path.push({ ...pos });

  const visited = new Set();
  const maxSteps = 100;

  for (let step = 0; step < maxSteps; step++) {
    pos = { x: pos.x + dir.x, y: pos.y + dir.y };

    if (isOutOfBounds(pos)) {
      state.blockReason = 'bounds';
      break;
    }

    const visitKey = `${pos.x},${pos.y},${dir.name}`;
    if (visited.has(visitKey)) {
      state.blockReason = 'loop';
      state.blocked = true;
      break;
    }
    visited.add(visitKey);

    // Floodgate check
    const gate = floodgateAt(pos);
    if (gate) {
      gate.hit = true;
      state.path.push({ ...pos });
      state.blocked = true;
      state.blockReason = 'floodgate';
      state.disruptCell = { ...pos };
      break;
    }

    state.path.push({ ...pos });

    // Central splitter check (Level 2)
    if (cfg.splitter && pos.x === cfg.splitter.x && pos.y === cfg.splitter.y) {
      dir = state.splitSide === 'left' ? DIR.LEFT : DIR.RIGHT;
      continue;
    }

    // Mirror reflection check
    const mirror = mirrorAt(pos);
    if (mirror) {
      mirror.active = true;
      dir = REFLECT[mirror.orientation][dir.name];
      continue;
    }

    // Chute target check
    const chute = chuteAt(pos);
    if (chute) {
      state.target = chute.id;
      break;
    }
  }

  // Moving shoal intersection check along traced path
  if (!state.blocked) {
    for (let i = 0; i < state.path.length; i++) {
      const cell = state.path[i];
      const hitHazard = state.hazards.some(
        (h) => Math.abs(cell.x - h.x) < 0.48 && Math.abs(cell.y - h.y) < 0.48
      );
      if (hitHazard) {
        state.blocked = true;
        state.blockReason = 'shoal';
        state.disruptCell = { ...cell };
        break;
      }
    }
  }

  if (state.blocked && !state.wasBlocked && state.screen === 'playing') {
    AudioEngine.playDisrupted();
  }
  state.wasBlocked = state.blocked;
}

// ============================================================================
// PLAYER ACTIONS (MIRRORS, SPLITTER, PAUSE, RESTART)
// ============================================================================
function rotateMirror(mirror) {
  if (!mirror || state.paused || state.ended) return;
  mirror.orientation = mirror.orientation === 'slash' ? 'backslash' : 'slash';
  mirror.flash = 1.0;
  AudioEngine.playMirrorRotate();
  onMirrorVisualFeedback(mirror);

  traceRoute();
  updateHUD();
}

function toggleSplitter() {
  if (state.level !== 2 || state.paused || state.ended) return;
  state.splitSide = state.splitSide === 'left' ? 'right' : 'left';
  AudioEngine.playSluiceToggle();
  onSplitterVisualFeedback();

  traceRoute();
  updateHUD();
}

function togglePause() {
  if (state.screen !== 'playing' || state.ended) return;
  state.paused = !state.paused;
  resetTransientInteraction();
  document.body.classList.toggle('paused', state.paused);
  setText('pauseBtn', state.paused ? '▶ Resume' : 'Ⅱ Pause');
  const pauseBtn = $('pauseBtn');
  if (pauseBtn) pauseBtn.setAttribute('aria-pressed', String(state.paused));

  if (state.paused) {
    showModal({
      emblem: 'Ⅱ',
      kicker: 'AQUEDUCT PAUSED',
      title: 'The current holds.',
      text: 'Take a moment to survey the sextant alignment before resuming.',
      primaryText: 'Resume',
      primaryAction: togglePause,
      secondaryText: 'Restart Level',
      secondaryAction: restartLevel
    });
  } else {
    setHidden('overlay', true);
    if (lastFocusedBeforeModal && lastFocusedBeforeModal.isConnected) {
      lastFocusedBeforeModal.focus();
    } else if (pauseBtn) {
      pauseBtn.focus();
    }
    lastFocusedBeforeModal = null;
  }
}

function restartLevel() {
  startLevel(state.level);
}

function formatTime(seconds) {
  const t = Math.max(0, Math.ceil(seconds));
  const mins = String(Math.floor(t / 60)).padStart(2, '0');
  const secs = String(t % 60).padStart(2, '0');
  return `${mins}:${secs}`;
}

function triggerWin() {
  state.ended = true;
  resetTransientInteraction();
  setBoardControlsDisabled(true);
  AudioEngine.playVictory();
  const isL1 = state.level === 1;
  const timeLeft = formatTime(state.time);
  const summary = isL1
    ? `Chute A: 100% · Time Remaining: ${timeLeft}.`
    : `Chute A: 100% · Chute B: 100% · Time Remaining: ${timeLeft}.`;

  showModal({
    emblem: '✧',
    kicker: 'DELTA CHARTED',
    title: isL1 ? 'The First Alignment is Complete.' : 'The Twin Delta Awakens.',
    text: `${isL1
      ? 'Chute A is brimming with luminous water. Proceed deeper into the braided delta.'
      : 'Both output chutes are balanced and restored. You have mastered the Hydra Sextant.'} (${summary})`,
    primaryText: isL1 ? 'Next Level →' : 'Play Again',
    primaryAction: () => startLevel(isL1 ? 2 : 1),
    secondaryText: 'Replay Level',
    secondaryAction: restartLevel
  });
}

function triggerLose() {
  state.ended = true;
  resetTransientInteraction();
  setBoardControlsDisabled(true);
  AudioEngine.playFailure();
  const progress = state.level === 1
    ? `Chute A reached ${Math.round(state.fillA)}%.`
    : `Chute A: ${Math.round(state.fillA)}% · Chute B: ${Math.round(state.fillB)}%.`;

  showModal({
    emblem: '⌛',
    kicker: 'TIME EXPIRED',
    title: 'THE CURRENT FADES',
    text: `Time ran out before the supply targets were reached (${progress}) Realign the mirrors and try again.`,
    primaryText: 'Retry',
    primaryAction: restartLevel,
    secondaryText: null
  });
}

function showModal({ emblem, kicker, title, text, primaryText, primaryAction, secondaryText, secondaryAction }) {
  const overlayEl = $('overlay');
  if (overlayEl && overlayEl.hidden) {
    lastFocusedBeforeModal = document.activeElement;
  }
  setText('modalEmblem', emblem);
  setText('modalKicker', kicker);
  setText('modalTitle', title);
  setText('modalText', text);

  const primaryBtn = $('modalPrimaryBtn');
  if (primaryBtn) {
    primaryBtn.textContent = primaryText;
    primaryBtn.onclick = primaryAction;
  }

  const secondaryBtn = $('modalSecondaryBtn');
  if (secondaryBtn) {
    if (secondaryText) {
      secondaryBtn.hidden = false;
      secondaryBtn.textContent = secondaryText;
      secondaryBtn.onclick = secondaryAction;
    } else {
      secondaryBtn.hidden = true;
      secondaryBtn.onclick = null;
    }
  }

  onClick('modalMenuBtn', showMenu);
  setHidden('overlay', false);
  if (primaryBtn) primaryBtn.focus();
}

// ============================================================================
// HUD UPDATES
// ============================================================================
function updateHUD() {
  const t = Math.max(0, Math.ceil(state.time));
  const timerEl = $('timer');
  if (timerEl) {
    timerEl.textContent = formatTime(state.time);
    if (timerEl.parentElement) {
      timerEl.parentElement.classList.toggle('urgent', t <= 15 && !state.ended);
    }
  }

  const statusEl = $('statusText');
  const badgeEl = $('routeBadge');
  if (!statusEl || !badgeEl) return;

  if (state.blocked) {
    statusEl.className = 'status-text warning';
    badgeEl.className = 'route-badge disrupted';
    if (state.blockReason === 'floodgate') {
      statusEl.textContent = state.level === 2
        ? 'FLOODGATE BLOCKED — Rotate a mirror or toggle the sluice to bypass the silted gate.'
        : 'FLOODGATE BLOCKED — Rotate a mirror to chart around the silted gate.';
      badgeEl.textContent = 'GATE BLOCKED';
    } else if (state.blockReason === 'loop') {
      statusEl.textContent = 'CURRENT LOOP DETECTED — Realign mirrors to open an exit.';
      badgeEl.textContent = 'LOOPED';
    } else {
      statusEl.textContent = 'CURRENT DISRUPTED — Moving shoal intersecting the lane; wait for it to pass or reroute.';
      badgeEl.textContent = 'CURRENT DISRUPTED';
    }
  } else if (state.target) {
    statusEl.className = 'status-text active';
    badgeEl.className = 'route-badge flowing';
    const targetFill = state.target === 'A' ? state.fillA : state.fillB;
    if (state.level === 2 && targetFill >= 100) {
      const other = state.target === 'A' ? 'B' : 'A';
      statusEl.textContent = `Chute ${state.target} is full (100%) — toggle the sluice (Space) to fill Chute ${other}.`;
      badgeEl.textContent = `CHUTE ${state.target} FULL`;
    } else {
      statusEl.textContent = `Current flowing cleanly into Chute ${state.target}.`;
      badgeEl.textContent = `CHUTE ${state.target} ACTIVE`;
    }
  } else if (state.blockReason === 'bounds') {
    statusEl.className = 'status-text';
    badgeEl.className = 'route-badge';
    statusEl.textContent = state.level === 2
      ? `Current spilled off the aqueduct (Sluice: ${state.splitSide.toUpperCase()}). Rotate a mirror to redirect.`
      : 'Current spilled off the aqueduct edge — rotate a mirror to redirect it.';
    badgeEl.textContent = 'OFF AQUEDUCT';
  } else {
    statusEl.className = 'status-text';
    badgeEl.className = 'route-badge';
    statusEl.textContent = 'Route incomplete — rotate the brass mirrors to reach a chute.';
    badgeEl.textContent = 'UNALIGNED';
  }

  const updateMeter = (key, value, isFlowing) => {
    const valEl = $(`${key}Value`);
    const barEl = $(`${key}Bar`);
    const cardEl = $(`${key}Card`);
    const trackEl = $(`${key}Track`);
    if (!valEl || !barEl || !cardEl) return;
    const rounded = Math.round(value);
    valEl.textContent = `${rounded}%`;
    barEl.style.width = `${value}%`;
    if (trackEl) trackEl.setAttribute('aria-valuenow', String(rounded));
    cardEl.classList.toggle('active-flow', isFlowing && value < 100);
    cardEl.classList.toggle('complete', value >= 100);
  };

  updateMeter('fillA', state.fillA, !state.blocked && state.target === 'A');
  if (state.level === 2) {
    updateMeter('fillB', state.fillB, !state.blocked && state.target === 'B');
  }

  const selMirror = state.mirrors[state.selectedMirrorIdx];
  const rotateBtn = $('rotateSelectedBtn');
  if (rotateBtn && selMirror) {
    const glyph = selMirror.orientation === 'slash' ? '/' : '\\';
    rotateBtn.textContent = `↻ Rotate ${selMirror.label}`;
    rotateBtn.setAttribute(
      'aria-label',
      `Rotate selected mirror ${selMirror.label} (${glyph})`
    );
  }

  const splitterBtn = $('splitterBtn');
  if (splitterBtn && !splitterBtn.hidden) {
    const sideLabel = state.splitSide === 'left' ? 'L' : 'R';
    splitterBtn.textContent = `⇄ Sluice: ${sideLabel}`;
    splitterBtn.setAttribute('aria-pressed', String(state.splitSide === 'right'));
    splitterBtn.setAttribute(
      'aria-label',
      `Toggle central sluice (currently ${state.splitSide.toUpperCase()})`
    );
  }
}

// ============================================================================
// UPDATE LOOP (Delta-time driven)
// ============================================================================
function update(dt) {
  if (!REDUCED_MOTION) {
    state.pulse += dt * 2.2;

    // Ambient dust motes always drift gently
    state.dustMotes.forEach((m) => {
      m.x = (m.x + m.vx * dt) % LOGICAL_W;
      m.y = (m.y + m.vy * dt + LOGICAL_H) % LOGICAL_H;
    });
  }

  if (state.screen !== 'playing' || state.paused || state.ended) return;

  if (!REDUCED_MOTION) {
    state.flowTime += dt;
  }

  // Countdown timer
  state.time -= dt;
  if (state.time <= 0) {
    state.time = 0;
    updateHUD();
    triggerLose();
    return;
  }

  // Smooth mirror rotation & click flash decay
  state.mirrors.forEach((m) => {
    const target = targetMirrorAngle(m.orientation);
    if (REDUCED_MOTION) {
      m.angle = target;
      m.flash = 0;
    } else {
      const diff = target - m.angle;
      m.angle += diff * Math.min(1, dt * 16);
      if (m.flash > 0) m.flash = Math.max(0, m.flash - dt * 2.8);
    }
  });

  // Smooth sluice vane rotation
  const targetSplit = state.splitSide === 'left' ? 0 : Math.PI;
  if (REDUCED_MOTION) {
    state.splitAngle = targetSplit;
  } else {
    state.splitAngle += (targetSplit - state.splitAngle) * Math.min(1, dt * 14);
  }

  // Expanding ripples & lightweight particles
  updateRipples(dt);
  updateParticles(dt);

  // Predictable sinusoidal patrol for moving shoals
  state.hazards.forEach((h) => {
    const [a, b] = h.range;
    h.phase += dt * h.speed;
    const t = (Math.sin(h.phase) + 1) / 2;
    if (h.axis === 'x') h.x = a + (b - a) * t;
    else h.y = a + (b - a) * t;
  });

  // Re-trace route with updated hazard positions
  traceRoute();

  // Gradual chute supply accumulation
  const rate = LEVELS[state.level].fillRate;
  if (state.target && !state.blocked) {
    if (state.target === 'A' && state.fillA < 100) {
      state.fillA = Math.min(100, state.fillA + rate * dt);
      AudioEngine.playChutePulse();
    } else if (state.target === 'B' && state.fillB < 100) {
      state.fillB = Math.min(100, state.fillB + rate * dt);
      AudioEngine.playChutePulse();
    }
  }

  // Event-driven Stage 3 visual effects (water sparkles, chute completion, gate pulse)
  updateEnvironmentalEffects(dt);

  updateHUD();

  // Win conditions
  if (state.level === 1 && state.fillA >= 100) {
    triggerWin();
  } else if (state.level === 2 && state.fillA >= 100 && state.fillB >= 100) {
    triggerWin();
  }
}

// ============================================================================
// STAGE 3: LIGHTWEIGHT PARTICLE & VISUAL EFFECT HELPERS
// ============================================================================
function spawnParticle({ x, y, vx = 0, vy = 0, life = 0.6, size = 2.2, style = 'water', gravity = 0 }) {
  if (REDUCED_MOTION || state.particles.length >= MAX_PARTICLES) return;
  state.particles.push({ x, y, vx, vy, life, maxLife: life, size, style, gravity });
}

function spawnBurst(x, y, count, styles, speedMin = 24, speedMax = 72, life = 0.55) {
  if (REDUCED_MOTION) return;
  for (let i = 0; i < count; i++) {
    const ang = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.45;
    const spd = speedMin + Math.random() * (speedMax - speedMin);
    const style = Array.isArray(styles) ? styles[i % styles.length] : styles;
    spawnParticle({
      x,
      y,
      vx: Math.cos(ang) * spd,
      vy: Math.sin(ang) * spd,
      life: life * (0.8 + Math.random() * 0.4),
      size: 1.7 + Math.random() * 1.4,
      style
    });
  }
}

function spawnRipple(x, y, r, maxR, alpha, color) {
  if (REDUCED_MOTION) return;
  if (state.ripples.length >= MAX_RIPPLES) {
    state.ripples.shift();
  }
  state.ripples.push({ x, y, r, maxR, alpha, color });
}

function updateRipples(dt) {
  for (let i = state.ripples.length - 1; i >= 0; i--) {
    const r = state.ripples[i];
    r.r += (r.maxR - r.r) * dt * 6;
    r.alpha -= dt * 1.4;
    if (r.alpha <= 0.02) {
      state.ripples.splice(i, 1);
    }
  }
}

function updateParticles(dt) {
  for (let i = state.particles.length - 1; i >= 0; i--) {
    const p = state.particles[i];
    p.life -= dt;
    if (p.life <= 0) {
      state.particles.splice(i, 1);
      continue;
    }
    p.vy += p.gravity * dt;
    p.x += p.vx * dt;
    p.y += p.vy * dt;
    p.vx *= Math.max(0, 1 - dt * 2.2);
    p.vy *= Math.max(0, 1 - dt * 2.2);
  }
}

function drawParticles() {
  if (state.particles.length === 0) return;
  ctx.save();
  for (let i = 0; i < state.particles.length; i++) {
    const p = state.particles[i];
    const palette = PARTICLE_STYLES[p.style] || PARTICLE_STYLES.water;
    const alpha = Math.max(0, p.life / p.maxLife);
    ctx.globalAlpha = alpha * 0.9;
    ctx.fillStyle = palette.fill;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size, 0, Math.PI * 2);
    ctx.fill();

    ctx.globalAlpha = alpha * 0.7;
    ctx.fillStyle = palette.core;
    ctx.beginPath();
    ctx.arc(p.x, p.y, p.size * 0.45, 0, Math.PI * 2);
    ctx.fill();
  }
  ctx.restore();
}

function onMirrorVisualFeedback(mirror) {
  const c = gridToScreen(mirror);
  spawnRipple(c.x, c.y, 8, 36, 0.9, COLORS.gold);
  spawnRipple(c.x, c.y, 4, 26, 0.75, COLORS.cyan);
  spawnBurst(c.x, c.y, 8, ['gold', 'water'], 28, 66, 0.5);
}

function onSplitterVisualFeedback() {
  const c = gridToScreen(LEVELS[2].splitter);
  spawnRipple(c.x, c.y, 10, 40, 0.95, COLORS.cyan);
  spawnBurst(c.x, c.y, 8, ['water', 'gold'], 26, 68, 0.55);
}

function onChuteCompleteVisual(chuteId) {
  const chute = state.chutes.find((ch) => ch.id === chuteId);
  if (!chute) return;
  const c = gridToScreen(chute);
  spawnRipple(c.x, c.y, 10, 46, 1, COLORS.goldBright);
  spawnRipple(c.x, c.y, 6, 34, 0.9, COLORS.cyan);
  spawnBurst(c.x, c.y, 16, ['water', 'gold'], 32, 92, 0.85);
}

function updateEnvironmentalEffects(dt) {
  // Chute completion one-shot celebration
  if (state.fillA >= 100 && !state.completedA) {
    state.completedA = true;
    onChuteCompleteVisual('A');
  }
  if (state.level === 2 && state.fillB >= 100 && !state.completedB) {
    state.completedB = true;
    onChuteCompleteVisual('B');
  }

  // Occasional tiny cyan water sparkles along unobstructed active route
  if (!state.blocked && state.path.length > 2) {
    state.sparkleTimer += dt;
    if (state.sparkleTimer >= 0.28) {
      state.sparkleTimer = 0;
      const segIdx = Math.floor(Math.random() * (state.path.length - 1));
      const a = gridToScreen(state.path[segIdx]);
      const b = gridToScreen(state.path[segIdx + 1]);
      const f = Math.random();
      spawnParticle({
        x: a.x + (b.x - a.x) * f + (Math.random() - 0.5) * 6,
        y: a.y + (b.y - a.y) * f + (Math.random() - 0.5) * 6,
        vx: (Math.random() - 0.5) * 12,
        vy: -10 - Math.random() * 14,
        life: 0.55,
        size: 1.8,
        style: 'water'
      });
    }
  }

  // Restrained floodgate impact ripple & sediment response (throttled)
  if (state.blocked && state.blockReason === 'floodgate' && state.disruptCell) {
    state.gatePulseTimer += dt;
    if (state.gatePulseTimer >= 0.9) {
      state.gatePulseTimer = 0;
      const dc = gridToScreen(state.disruptCell);
      spawnRipple(dc.x, dc.y, 8, 30, 0.75, COLORS.amber);
      spawnBurst(dc.x, dc.y, 5, ['sediment'], 16, 40, 0.55);
    }
  } else {
    state.gatePulseTimer = 0.85;
  }
}

// ============================================================================
// RENDERING: MENU BACKDROP & GAMEPLAY CANVAS
// ============================================================================
function drawMenuBackdrop() {
  const w = MENU_W;
  const h = MENU_H;
  menuCtx.setTransform(canvasDPR, 0, 0, canvasDPR, 0, 0);

  // 1. Deep twilight sky gradient
  const sky = menuCtx.createLinearGradient(0, 0, 0, h);
  sky.addColorStop(0, '#071824');
  sky.addColorStop(0.45, '#0B2538');
  sky.addColorStop(0.8, '#113A4A');
  sky.addColorStop(1, '#061621');
  menuCtx.fillStyle = sky;
  menuCtx.fillRect(0, 0, w, h);

  // Subtle celestial starfield
  for (let i = 0; i < 55; i++) {
    const sx = (i * 173 + 41) % w;
    const sy = (i * 89 + 23) % (h * 0.55);
    const twinkle = 0.2 + 0.25 * Math.sin(state.pulse * 0.9 + i);
    menuCtx.fillStyle = `rgba(242, 213, 126, ${twinkle})`;
    menuCtx.beginPath();
    menuCtx.arc(sx, sy, (i % 3 === 0 ? 1.5 : 0.9), 0, Math.PI * 2);
    menuCtx.fill();
  }

  // 2. Distant mountain & cliff silhouettes
  menuCtx.fillStyle = '#081D2B';
  menuCtx.beginPath();
  menuCtx.moveTo(0, h * 0.62);
  menuCtx.lineTo(140, h * 0.44);
  menuCtx.lineTo(290, h * 0.54);
  menuCtx.lineTo(460, h * 0.39);
  menuCtx.lineTo(640, h * 0.51);
  menuCtx.lineTo(830, h * 0.37);
  menuCtx.lineTo(1040, h * 0.49);
  menuCtx.lineTo(1280, h * 0.41);
  menuCtx.lineTo(1280, h);
  menuCtx.lineTo(0, h);
  menuCtx.closePath();
  menuCtx.fill();

  // 3. Middle-ground ancient aqueduct arches & bioluminescent cascades
  const aqTop = h - 220;
  menuCtx.fillStyle = '#0A2333';
  menuCtx.fillRect(0, aqTop, w, 24);

  for (let x = 30; x < w; x += 140) {
    // Stone piers
    menuCtx.fillStyle = '#091E2C';
    menuCtx.fillRect(x, aqTop + 20, 28, 200);
    // Arch span
    menuCtx.beginPath();
    menuCtx.arc(x + 84, aqTop + 68, 56, Math.PI, 0, false);
    menuCtx.lineTo(x + 140, aqTop + 20);
    menuCtx.lineTo(x + 28, aqTop + 20);
    menuCtx.closePath();
    menuCtx.fill();

    // Glowing cyan waterfall cascades in alternating arches
    if (x % 280 === 30) {
      const wfGrad = menuCtx.createLinearGradient(0, aqTop + 18, 0, h - 55);
      wfGrad.addColorStop(0, 'rgba(77, 240, 255, 0.35)');
      wfGrad.addColorStop(0.6, 'rgba(77, 240, 255, 0.14)');
      wfGrad.addColorStop(1, 'rgba(77, 240, 255, 0.02)');
      menuCtx.fillStyle = wfGrad;
      const sway = Math.sin(state.pulse * 1.4 + x) * 2;
      menuCtx.fillRect(x + 74 + sway, aqTop + 22, 18, h - aqTop - 75);
    }
  }

  // 4. Shimmering delta water basin at bottom
  const waterY = h - 78;
  const waterGrad = menuCtx.createLinearGradient(0, waterY, 0, h);
  waterGrad.addColorStop(0, '#123F49');
  waterGrad.addColorStop(1, '#061621');
  menuCtx.fillStyle = waterGrad;
  menuCtx.fillRect(0, waterY, w, 78);

  // Water caustic shimmer lines
  for (let i = 0; i < 16; i++) {
    const rx = ((i * 110 + state.pulse * 22) % (w + 120)) - 60;
    const ry = waterY + 12 + (i % 4) * 14;
    menuCtx.strokeStyle = `rgba(77, 240, 255, ${0.12 + (i % 3) * 0.05})`;
    menuCtx.lineWidth = 1.5;
    menuCtx.beginPath();
    menuCtx.moveTo(rx, ry);
    menuCtx.lineTo(rx + 48, ry);
    menuCtx.stroke();
  }

  // 5. Giant rotating celestial Hydra Sextant astrolabe
  const cx = w / 2;
  const cy = h / 2 - 10;
  menuCtx.save();
  menuCtx.translate(cx, cy);

  // Soft radial backlight
  const aura = menuCtx.createRadialGradient(0, 0, 40, 0, 0, 380);
  aura.addColorStop(0, 'rgba(77, 240, 255, 0.09)');
  aura.addColorStop(0.55, 'rgba(212, 175, 55, 0.05)');
  aura.addColorStop(1, 'rgba(6, 22, 33, 0)');
  menuCtx.fillStyle = aura;
  menuCtx.beginPath();
  menuCtx.arc(0, 0, 380, 0, Math.PI * 2);
  menuCtx.fill();

  // Concentric brass sextant rings & degree ticks
  [210, 285, 355].forEach((r, idx) => {
    menuCtx.save();
    menuCtx.rotate(state.pulse * (idx % 2 === 0 ? 0.06 : -0.045));
    menuCtx.strokeStyle = idx === 1 ? 'rgba(242, 213, 126, 0.22)' : 'rgba(212, 175, 55, 0.14)';
    menuCtx.lineWidth = idx === 1 ? 2 : 1.2;
    menuCtx.setLineDash(idx === 0 ? [14, 10] : idx === 2 ? [24, 14] : []);
    menuCtx.beginPath();
    menuCtx.arc(0, 0, r, 0, Math.PI * 2);
    menuCtx.stroke();

    if (idx === 1) {
      menuCtx.setLineDash([]);
      for (let a = 0; a < 24; a++) {
        const ang = (a * Math.PI) / 12;
        menuCtx.beginPath();
        menuCtx.moveTo(Math.cos(ang) * (r - 6), Math.sin(ang) * (r - 6));
        menuCtx.lineTo(Math.cos(ang) * (r + 6), Math.sin(ang) * (r + 6));
        menuCtx.stroke();
      }
    }
    menuCtx.restore();
  });

  // Glowing cyan orbital arcs
  menuCtx.strokeStyle = 'rgba(77, 240, 255, 0.26)';
  menuCtx.lineWidth = 2.5;
  menuCtx.beginPath();
  menuCtx.arc(0, 0, 248, state.pulse * 0.18, state.pulse * 0.18 + Math.PI * 0.65);
  menuCtx.stroke();
  menuCtx.beginPath();
  menuCtx.arc(0, 0, 248, state.pulse * 0.18 + Math.PI, state.pulse * 0.18 + Math.PI * 1.65);
  menuCtx.stroke();
  menuCtx.restore();

  // 6. Floating bioluminescent dust motes
  for (let i = 0; i < 36; i++) {
    const mx = (i * 137 + state.pulse * (10 + (i % 4) * 3)) % w;
    const my = (i * 79 + Math.sin(state.pulse + i) * 14 + h) % h;
    menuCtx.fillStyle = i % 3 === 0 ? 'rgba(77, 240, 255, 0.28)' : 'rgba(242, 213, 126, 0.2)';
    menuCtx.beginPath();
    menuCtx.arc(mx, my, 1.2 + (i % 2) * 0.7, 0, Math.PI * 2);
    menuCtx.fill();
  }
}

function draw() {
  if (state.screen === 'menu') {
    drawMenuBackdrop();
    return;
  }

  ctx.setTransform(canvasDPR, 0, 0, canvasDPR, 0, 0);
  ctx.clearRect(0, 0, LOGICAL_W, LOGICAL_H);
  drawEnvironmentBackdrop();
  drawBoardGrid();
  drawCanals();
  drawPatrolTracks();
  drawFlow();
  drawObjects();
  drawHazards();
  drawRipples();
  drawParticles();
  drawDustAndMist();
}

function drawEnvironmentBackdrop() {
  // Deep twilight atmospheric gradient
  const g = ctx.createLinearGradient(0, 0, 0, LOGICAL_H);
  g.addColorStop(0, '#0D3242');
  g.addColorStop(0.5, '#0B2538');
  g.addColorStop(1, '#061621');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

  // Soft volumetric radial glow behind the central aqueduct mechanism
  const cx = BOARD_X + BOARD_W / 2;
  const cy = BOARD_Y + BOARD_H / 2;
  const radGlow = ctx.createRadialGradient(cx, cy, 40, cx, cy, 420);
  radGlow.addColorStop(0, 'rgba(77, 240, 255, 0.08)');
  radGlow.addColorStop(0.55, 'rgba(22, 75, 82, 0.12)');
  radGlow.addColorStop(1, 'rgba(6, 22, 33, 0)');
  ctx.fillStyle = radGlow;
  ctx.fillRect(0, 0, LOGICAL_W, LOGICAL_H);

  // Distant cliff & ruined aqueduct silhouettes in left and right wings
  ctx.fillStyle = 'rgba(6, 20, 30, 0.72)';
  ctx.beginPath();
  ctx.moveTo(0, 340);
  ctx.lineTo(75, 250);
  ctx.lineTo(175, 290);
  ctx.lineTo(225, 240);
  ctx.lineTo(225, 500);
  ctx.lineTo(0, 500);
  ctx.closePath();
  ctx.fill();

  ctx.beginPath();
  ctx.moveTo(675, 245);
  ctx.lineTo(745, 285);
  ctx.lineTo(835, 235);
  ctx.lineTo(900, 315);
  ctx.lineTo(900, 500);
  ctx.lineTo(675, 500);
  ctx.closePath();
  ctx.fill();

  // Wing stone aqueduct arches & temple pillars
  const drawWingArch = (ax, ay, aw, ah) => {
    ctx.fillStyle = '#0B2433';
    ctx.strokeStyle = 'rgba(201, 185, 154, 0.14)';
    ctx.lineWidth = 1;
    ctx.fillRect(ax, ay, aw, ah);
    ctx.strokeRect(ax, ay, aw, ah);
    // Capital & base trim
    ctx.fillStyle = 'rgba(212, 175, 55, 0.16)';
    ctx.fillRect(ax - 4, ay, aw + 8, 6);
  };

  drawWingArch(36, 205, 28, 295);
  drawWingArch(122, 165, 32, 335);
  drawWingArch(746, 170, 32, 330);
  drawWingArch(834, 210, 28, 290);

  // Subtle bioluminescent side-basins with shimmering water lines
  [[20, 445, 185], [695, 445, 185]].forEach(([bx, by, bw]) => {
    const wg = ctx.createLinearGradient(0, by, 0, LOGICAL_H);
    wg.addColorStop(0, 'rgba(22, 75, 82, 0.55)');
    wg.addColorStop(1, 'rgba(6, 22, 33, 0.9)');
    ctx.fillStyle = wg;
    ctx.fillRect(bx, by, bw, LOGICAL_H - by);

    ctx.strokeStyle = `rgba(77, 240, 255, ${0.18 + Math.sin(state.pulse) * 0.06})`;
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.moveTo(bx + 14, by + 12);
    ctx.lineTo(bx + bw - 24, by + 12);
    ctx.stroke();
  });

  // Celestial sextant degree rings behind the 9x9 board
  ctx.save();
  ctx.translate(cx, cy);
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.16)';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(0, 0, 266, 0, Math.PI * 2);
  ctx.stroke();

  ctx.save();
  ctx.rotate(state.pulse * 0.04);
  ctx.setLineDash([8, 10]);
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.14)';
  ctx.beginPath();
  ctx.arc(0, 0, 292, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();
  ctx.restore();
}

function drawBoardGrid() {
  // Recessed stone foundation slab around the 9x9 puzzle mechanism
  ctx.save();
  ctx.fillStyle = '#091E2B';
  ctx.beginPath();
  ctx.roundRect(BOARD_X - 14, BOARD_Y - 14, BOARD_W + 28, BOARD_H + 28, 10);
  ctx.fill();
  ctx.strokeStyle = 'rgba(201, 185, 154, 0.25)';
  ctx.lineWidth = 2;
  ctx.stroke();

  // Inner antique brass bezel
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.45)';
  ctx.lineWidth = 1.5;
  ctx.strokeRect(BOARD_X - 5, BOARD_Y - 5, BOARD_W + 10, BOARD_H + 10);

  // Brass corner rivets
  [
    [BOARD_X - 9, BOARD_Y - 9],
    [BOARD_X + BOARD_W + 9, BOARD_Y - 9],
    [BOARD_X - 9, BOARD_Y + BOARD_H + 9],
    [BOARD_X + BOARD_W + 9, BOARD_Y + BOARD_H + 9]
  ].forEach(([rx, ry]) => {
    ctx.fillStyle = COLORS.gold;
    ctx.beginPath();
    ctx.arc(rx, ry, 3, 0, Math.PI * 2);
    ctx.fill();
  });
  ctx.restore();

  // Carved stone tiles
  for (let y = 0; y < GRID; y++) {
    for (let x = 0; x < GRID; x++) {
      const px = BOARD_X + x * CELL;
      const py = BOARD_Y + y * CELL;
      ctx.fillStyle = (x + y) % 2 === 0 ? '#0C2837' : '#0F3040';
      ctx.fillRect(px, py, CELL, CELL);
      // Subtle stone bevel highlight & shadow
      ctx.strokeStyle = 'rgba(77, 240, 255, 0.06)';
      ctx.lineWidth = 1;
      ctx.strokeRect(px + 0.5, py + 0.5, CELL - 1, CELL - 1);
      ctx.fillStyle = 'rgba(201, 185, 154, 0.025)';
      ctx.fillRect(px + 2, py + 2, CELL - 4, 2);
    }
  }
}

function drawCanals() {
  const cfg = LEVELS[state.level];
  const activeSet = new Set(state.path.map((p) => `${p.x},${p.y}`));

  cfg.canals.forEach(([x, y]) => {
    const c = gridToScreen({ x, y });
    const isActive = activeSet.has(`${x},${y}`);

    // Carved stone aqueduct rim
    ctx.fillStyle = isActive ? '#224F5D' : '#183742';
    ctx.beginPath();
    ctx.roundRect(c.x - 21, c.y - 21, 42, 42, 8);
    ctx.fill();

    ctx.strokeStyle = isActive
      ? state.blocked
        ? 'rgba(230, 169, 90, 0.45)'
        : 'rgba(77, 240, 255, 0.42)'
      : 'rgba(201, 185, 154, 0.22)';
    ctx.lineWidth = 1.4;
    ctx.stroke();

    // Recessed inner waterbed (darker when inactive, luminous teal when active)
    ctx.fillStyle = isActive ? '#14535C' : '#0E333B';
    ctx.beginPath();
    ctx.roundRect(c.x - 16, c.y - 16, 32, 32, 5);
    ctx.fill();

    if (isActive) {
      const shimmer = 0.1 + 0.06 * Math.sin(state.pulse * 1.8 + x * 0.9 + y * 0.7);
      ctx.fillStyle = state.blocked
        ? `rgba(230, 169, 90, ${shimmer})`
        : `rgba(77, 240, 255, ${shimmer})`;
      ctx.beginPath();
      ctx.roundRect(c.x - 12, c.y - 12, 24, 24, 4);
      ctx.fill();

      // Subtle moving caustic ribbons inside active water channels
      if (!state.blocked) {
        const wave = Math.sin(state.pulse * 2.1 + x * 1.3 + y * 1.1) * 5;
        ctx.strokeStyle = 'rgba(220, 255, 255, 0.22)';
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.moveTo(c.x - 10, c.y - 5 + wave * 0.35);
        ctx.quadraticCurveTo(c.x, c.y - 8 - wave * 0.35, c.x + 10, c.y - 4 + wave * 0.35);
        ctx.moveTo(c.x - 9, c.y + 6 - wave * 0.3);
        ctx.quadraticCurveTo(c.x, c.y + 3 + wave * 0.3, c.x + 9, c.y + 6 - wave * 0.3);
        ctx.stroke();
      }
    }
  });
}

function drawPatrolTracks() {
  state.hazards.forEach((h) => {
    const [a, b] = h.range;
    const p1 = gridToScreen(h.axis === 'x' ? { x: a, y: h.y } : { x: h.x, y: a });
    const p2 = gridToScreen(h.axis === 'x' ? { x: b, y: h.y } : { x: h.x, y: b });
    ctx.save();
    ctx.strokeStyle = 'rgba(122, 104, 85, 0.45)';
    ctx.lineWidth = 3;
    ctx.setLineDash([5, 5]);
    ctx.beginPath();
    ctx.moveTo(p1.x, p1.y);
    ctx.lineTo(p2.x, p2.y);
    ctx.stroke();
    ctx.restore();
  });
}

function drawFlow() {
  if (state.path.length < 2) return;
  const blocked = state.blocked;
  const flowColor = blocked ? COLORS.amber : COLORS.cyan;

  ctx.save();
  ctx.lineJoin = 'round';
  ctx.lineCap = 'round';
  ctx.beginPath();
  state.path.forEach((p, idx) => {
    const c = gridToScreen(p);
    if (idx === 0) ctx.moveTo(c.x, c.y);
    else ctx.lineTo(c.x, c.y);
  });

  // Outer glow
  ctx.strokeStyle = flowColor;
  ctx.lineWidth = 14;
  ctx.globalAlpha = 0.16 + Math.sin(state.pulse * 1.6) * 0.04;
  ctx.shadowBlur = 20;
  ctx.shadowColor = flowColor;
  ctx.stroke();

  // Core stream
  ctx.globalAlpha = 0.9;
  ctx.lineWidth = 5;
  ctx.shadowBlur = 10;
  ctx.stroke();

  // Animated directional water streaks along unobstructed path
  if (!blocked && !REDUCED_MOTION) {
    ctx.shadowBlur = 0;
    ctx.strokeStyle = '#D9FFFF';
    ctx.globalAlpha = 0.55;
    ctx.lineWidth = 2.2;
    ctx.setLineDash([10, 14]);
    ctx.lineDashOffset = -(state.flowTime * 45.45) % 24;
    ctx.stroke();
    ctx.setLineDash([]);
  }
  ctx.restore();

  // Animated current particles & directional chevrons along unobstructed segments
  if (!blocked) {
    const t = state.flowTime / 0.55;
    for (let i = 0; i < state.path.length - 1; i++) {
      const a = gridToScreen(state.path[i]);
      const b = gridToScreen(state.path[i + 1]);
      const ang = Math.atan2(b.y - a.y, b.x - a.x);

      // Subtle directional flow chevron at segment midpoint
      const midX = (a.x + b.x) / 2;
      const midY = (a.y + b.y) / 2;
      ctx.save();
      ctx.translate(midX, midY);
      ctx.rotate(ang);
      ctx.strokeStyle = 'rgba(220, 255, 255, 0.55)';
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(-3, -3.5);
      ctx.lineTo(3, 0);
      ctx.lineTo(-3, 3.5);
      ctx.stroke();
      ctx.restore();

      if (!REDUCED_MOTION) {
        for (let k = 0; k < 2; k++) {
          const f = (t + i * 0.37 + k * 0.5) % 1;
          ctx.beginPath();
          ctx.arc(a.x + (b.x - a.x) * f, a.y + (b.y - a.y) * f, 2.5, 0, Math.PI * 2);
          ctx.fillStyle = '#ECFFFF';
          ctx.shadowBlur = 8;
          ctx.shadowColor = COLORS.cyan;
          ctx.fill();
          ctx.shadowBlur = 0;
        }
      }
    }
  } else if (state.disruptCell) {
    const dc = gridToScreen(state.disruptCell);
    ctx.save();
    ctx.strokeStyle = COLORS.amber;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(dc.x, dc.y, 16 + Math.sin(state.pulse * 3) * 3, 0, Math.PI * 2);
    ctx.stroke();

    ctx.lineCap = 'round';
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.moveTo(dc.x - 5, dc.y - 5);
    ctx.lineTo(dc.x + 5, dc.y + 5);
    ctx.moveTo(dc.x + 5, dc.y - 5);
    ctx.lineTo(dc.x - 5, dc.y + 5);
    ctx.stroke();
    ctx.restore();
  }
}

function drawObjects() {
  const cfg = LEVELS[state.level];

  // Source Rune
  const src = gridToScreen(cfg.source);
  drawSourceRune(src.x, src.y);

  // Floodgates
  state.floodgates.forEach((g) => drawFloodgate(g));

  // Splitter (Level 2)
  if (cfg.splitter) {
    drawSplitter(cfg.splitter);
  }

  // Mirrors
  state.mirrors.forEach((m, idx) => drawMirror(m, idx));

  // Chutes
  state.chutes.forEach((c) => drawChute(c));
}

function drawSourceRune(x, y) {
  ctx.save();
  ctx.translate(x, y);

  // Brass astrolabe collar
  ctx.strokeStyle = 'rgba(212, 175, 55, 0.75)';
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 21, 0, Math.PI * 2);
  ctx.stroke();

  // Rotating degree ticks
  ctx.save();
  ctx.rotate(state.pulse * 0.35);
  ctx.strokeStyle = COLORS.goldBright;
  ctx.lineWidth = 1.5;
  for (let i = 0; i < 8; i++) {
    const ang = (i * Math.PI) / 4;
    ctx.beginPath();
    ctx.moveTo(Math.cos(ang) * 16, Math.sin(ang) * 16);
    ctx.lineTo(Math.cos(ang) * 21, Math.sin(ang) * 21);
    ctx.stroke();
  }
  ctx.restore();

  // Luminous cyan spring core
  ctx.shadowBlur = 18;
  ctx.shadowColor = COLORS.cyan;
  ctx.strokeStyle = COLORS.cyan;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(0, 0, 12, 0, Math.PI * 2);
  ctx.stroke();
  ctx.fillStyle = '#E0FFFF';
  ctx.beginPath();
  ctx.arc(0, 0, 5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = COLORS.goldBright;
  ctx.font = '600 9px Cinzel, serif';
  ctx.textAlign = 'center';
  ctx.fillText('SOURCE', x, y - 27);
}

function drawMirror(m, idx) {
  const c = gridToScreen(m);
  const isSelected = idx === state.selectedMirrorIdx;
  const isHovered = idx === state.hoveredMirrorIdx;

  // Base ornate brass sextant mount (SVG sprite with procedural ring fallback)
  if (!drawSpriteIfReady(SPRITES.mirrorMount, c.x, c.y, 46)) {
    ctx.save();
    ctx.strokeStyle = 'rgba(212, 175, 55, 0.55)';
    ctx.lineWidth = 1.8;
    ctx.beginPath();
    ctx.arc(c.x, c.y, 20, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  }

  // Selection / Hover / Active cyan aura ring
  ctx.save();
  ctx.strokeStyle = m.active
    ? COLORS.cyan
    : isSelected || isHovered
    ? COLORS.goldBright
    : 'rgba(212, 175, 55, 0.35)';
  ctx.lineWidth = isSelected ? 2.2 : isHovered ? 1.8 : 1;
  if (isSelected) ctx.setLineDash([5, 3]);
  ctx.beginPath();
  ctx.arc(c.x, c.y, 23, 0, Math.PI * 2);
  ctx.stroke();

  if (isSelected) {
    ctx.setLineDash([]);
    ctx.strokeStyle = 'rgba(244, 220, 139, 0.75)';
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.arc(c.x, c.y, 26.5, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  // Rotating brass & reflective crystal mirror assembly
  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.rotate(m.angle);

  ctx.shadowBlur = m.active ? 18 : isHovered ? 14 : 6;
  ctx.shadowColor = m.active ? COLORS.cyan : COLORS.gold;

  // Bevelled antique brass frame
  ctx.fillStyle = m.flash > 0 ? '#FFF6C4' : isHovered ? COLORS.goldBright : COLORS.gold;
  ctx.beginPath();
  ctx.roundRect(-19, -5.5, 38, 11, 3.5);
  ctx.fill();

  // Brass end-caps
  ctx.fillStyle = '#9E7B1C';
  ctx.fillRect(-19, -5.5, 4, 11);
  ctx.fillRect(15, -5.5, 4, 11);

  // Diagonal reflective crystal/glass plane
  const crystalGrad = ctx.createLinearGradient(-14, -3, 14, 3);
  if (m.active) {
    crystalGrad.addColorStop(0, '#BFFFFF');
    crystalGrad.addColorStop(0.5, '#FFFFFF');
    crystalGrad.addColorStop(1, '#4DF0FF');
  } else {
    crystalGrad.addColorStop(0, '#C7D9DE');
    crystalGrad.addColorStop(0.5, '#FFF5CC');
    crystalGrad.addColorStop(1, '#8EB0BA');
  }
  ctx.fillStyle = crystalGrad;
  ctx.fillRect(-14, -2.2, 28, 4.4);

  // Brief reflective shimmer sweep on interaction
  if (m.flash > 0) {
    const sx = -12 + (1 - m.flash) * 24;
    ctx.fillStyle = `rgba(255, 255, 255, ${m.flash * 0.85})`;
    ctx.fillRect(sx - 3, -2.5, 6, 5);
  }

  // Central pivot pin
  ctx.shadowBlur = 0;
  ctx.fillStyle = m.active ? COLORS.cyan : COLORS.goldBright;
  ctx.strokeStyle = '#0B2538';
  ctx.lineWidth = 1.2;
  ctx.beginPath();
  ctx.arc(0, 0, 3.6, 0, Math.PI * 2);
  ctx.fill();
  ctx.stroke();
  ctx.restore();

  // Label + orientation glyph
  const glyph = m.orientation === 'slash' ? '/' : '\\';
  ctx.fillStyle = isSelected ? COLORS.goldBright : COLORS.stone;
  ctx.font = '600 9px "DM Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${m.label} (${glyph})`, c.x, c.y + 30);
}

function drawSplitter(splitterPos) {
  const c = gridToScreen(splitterPos);
  ctx.save();
  ctx.translate(c.x, c.y);

  // Octagonal stone & brass sluice housing (SVG sprite with procedural fallback)
  if (!drawSpriteIfReady(SPRITES.sluiceHousing, 0, 0, 48)) {
    ctx.strokeStyle = 'rgba(201, 185, 154, 0.5)';
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 21, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Hover highlight ring
  if (state.hoveredSplitter) {
    ctx.strokeStyle = COLORS.goldBright;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 24, 0, Math.PI * 2);
    ctx.stroke();
  }

  // Smoothly animated rotating brass vane toward LEFT (0) or RIGHT (PI)
  ctx.rotate(state.splitAngle);
  ctx.shadowBlur = 14;
  ctx.shadowColor = COLORS.cyan;

  // Brass directional diamond vane
  ctx.fillStyle = COLORS.gold;
  ctx.beginPath();
  ctx.moveTo(-17, 0);
  ctx.lineTo(0, -11);
  ctx.lineTo(13, 0);
  ctx.lineTo(0, 11);
  ctx.closePath();
  ctx.fill();
  ctx.strokeStyle = COLORS.goldBright;
  ctx.lineWidth = 1.2;
  ctx.stroke();

  // Prominent directional cyan arrow pointing LEFT in local coordinates
  ctx.strokeStyle = '#E0FFFF';
  ctx.lineWidth = 2.4;
  ctx.beginPath();
  ctx.moveTo(6, 0);
  ctx.lineTo(-9, 0);
  ctx.lineTo(-4, -5);
  ctx.moveTo(-9, 0);
  ctx.lineTo(-4, 5);
  ctx.stroke();

  // Central glowing cyan control crystal
  ctx.fillStyle = COLORS.cyan;
  ctx.beginPath();
  ctx.arc(0, 0, 4, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = COLORS.goldBright;
  ctx.font = '600 9px Cinzel, serif';
  ctx.textAlign = 'center';
  ctx.fillText(`SLUICE · ${state.splitSide.toUpperCase()}`, c.x, c.y - 27);
}

function drawFloodgate(g) {
  const c = gridToScreen(g);
  ctx.save();
  ctx.translate(c.x, c.y);

  if (g.hit) {
    ctx.shadowBlur = 16;
    ctx.shadowColor = COLORS.amber;
  }

  // Heavy stone & brass floodgate housing (SVG sprite with procedural fallback)
  if (!drawSpriteIfReady(SPRITES.floodgateLocked, 0, 0, 44)) {
    ctx.fillStyle = '#3B352D';
    ctx.strokeStyle = g.hit ? COLORS.amber : COLORS.stone;
    ctx.lineWidth = g.hit ? 2.2 : 1.6;
    ctx.beginPath();
    ctx.roundRect(-18, -14, 36, 28, 4);
    ctx.fill();
    ctx.stroke();

    ctx.fillStyle = COLORS.gold;
    ctx.fillRect(-15, -4, 30, 3);
    ctx.fillRect(-15, 3, 30, 3);
  }

  // Pulsing warning outline & lock core when water hits the gate
  if (g.hit) {
    const pulseAlpha = REDUCED_MOTION ? 0.9 : 0.65 + 0.35 * Math.sin(state.pulse * 4);
    ctx.save();
    ctx.globalAlpha = pulseAlpha;
    ctx.strokeStyle = COLORS.amber;
    ctx.lineWidth = 2.4;
    ctx.beginPath();
    ctx.roundRect(-20, -16, 40, 32, 5);
    ctx.stroke();
    ctx.restore();
  }

  ctx.fillStyle = g.hit ? COLORS.amber : COLORS.goldBright;
  ctx.beginPath();
  ctx.arc(0, 0, 3.5, 0, Math.PI * 2);
  ctx.fill();
  ctx.restore();

  ctx.fillStyle = g.hit ? COLORS.amber : '#B5A58E';
  ctx.font = '600 8px "DM Sans", sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('LOCKED GATE', c.x, c.y - 22);
}

function drawChute(chute) {
  const c = gridToScreen(chute);
  const fillPct = chute.id === 'A' ? state.fillA : state.fillB;
  const isReceiving = !state.blocked && state.target === chute.id;
  const isComplete = fillPct >= 100;

  ctx.save();
  ctx.translate(c.x, c.y);
  ctx.shadowBlur = isComplete ? 22 : isReceiving ? 16 : 6;
  ctx.shadowColor = isComplete ? COLORS.gold : COLORS.cyan;

  // Carved stone & brass outlet housing (SVG sprite with procedural fallback)
  if (!drawSpriteIfReady(SPRITES.chuteBasin, 0, 0, 46)) {
    ctx.fillStyle = isComplete ? COLORS.goldBright : COLORS.gold;
    ctx.beginPath();
    ctx.moveTo(-20, -16);
    ctx.lineTo(20, -16);
    ctx.lineTo(15, 16);
    ctx.lineTo(-15, 16);
    ctx.closePath();
    ctx.fill();

    ctx.fillStyle = '#0D2B38';
    ctx.beginPath();
    ctx.moveTo(-15, -11);
    ctx.lineTo(15, -11);
    ctx.lineTo(11, 11);
    ctx.lineTo(-11, 11);
    ctx.closePath();
    ctx.fill();
  }

  // Animated water fill inside the recessed basin opening
  if (fillPct > 0) {
    const h = (fillPct / 100) * 19;
    ctx.fillStyle = COLORS.cyan;
    ctx.globalAlpha = 0.62 + Math.sin(state.pulse * 2.2) * 0.14;
    ctx.fillRect(-11, 10 - h, 22, h);

    // Bright surface meniscus line with subtle ripple wave
    ctx.globalAlpha = 0.95;
    ctx.strokeStyle = '#E0FFFF';
    ctx.lineWidth = 1.6;
    const waveY = Math.sin(state.pulse * 3.2) * 1.1;
    ctx.beginPath();
    ctx.moveTo(-11, 10 - h);
    ctx.quadraticCurveTo(0, 10 - h + waveY, 11, 10 - h);
    ctx.stroke();
  }

  // Small cyan inlet particles when water is actively entering
  if (isReceiving && !isComplete) {
    const t = state.flowTime / 0.35;
    for (let i = 0; i < 3; i++) {
      const f = (t + i * 0.33) % 1;
      ctx.fillStyle = '#E8FFFF';
      ctx.globalAlpha = 1 - f;
      ctx.beginPath();
      ctx.arc(-4 + i * 4, -14 + f * 18, 1.8, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Completed gold aura ring
  if (isComplete) {
    ctx.globalAlpha = 0.85;
    ctx.strokeStyle = COLORS.goldBright;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(0, 0, 23, 0, Math.PI * 2);
    ctx.stroke();
  }
  ctx.restore();

  ctx.fillStyle = isComplete ? COLORS.goldBright : '#E1CE8B';
  ctx.font = '600 9px Cinzel, serif';
  ctx.textAlign = 'center';
  ctx.fillText(`${chute.name} · ${Math.round(fillPct)}%`, c.x, c.y + 29);
}

function drawHazards() {
  state.hazards.forEach((h) => {
    const c = gridToScreen({ x: h.x, y: h.y });
    const bob = Math.sin(state.pulse * 2 + h.phase) * 2;
    ctx.save();
    ctx.translate(c.x, c.y + bob);

    // Subtle aquatic ripple ring around floating shoal
    ctx.strokeStyle = 'rgba(201, 185, 154, 0.25)';
    ctx.lineWidth = 1.2;
    ctx.beginPath();
    ctx.ellipse(0, 4, 18 + Math.sin(state.pulse * 2) * 1.5, 11, 0, 0, Math.PI * 2);
    ctx.stroke();

    ctx.shadowBlur = 10;
    ctx.shadowColor = '#281F17';

    // Organic sediment-covered shoal (SVG sprite with procedural fallback)
    if (!drawSpriteIfReady(SPRITES.shoalRock, 0, 0, 40)) {
      ctx.fillStyle = COLORS.silt;
      ctx.beginPath();
      ctx.moveTo(-16, 4);
      ctx.lineTo(-9, -10);
      ctx.lineTo(-1, -5);
      ctx.lineTo(7, -12);
      ctx.lineTo(16, 4);
      ctx.lineTo(9, 11);
      ctx.lineTo(-11, 10);
      ctx.closePath();
      ctx.fill();

      ctx.strokeStyle = COLORS.stone;
      ctx.lineWidth = 1.5;
      ctx.stroke();
    }
    ctx.restore();
  });
}

function drawRipples() {
  state.ripples.forEach((r) => {
    ctx.save();
    ctx.strokeStyle = r.color;
    ctx.globalAlpha = r.alpha;
    ctx.lineWidth = 2;
    ctx.beginPath();
    ctx.arc(r.x, r.y, r.r, 0, Math.PI * 2);
    ctx.stroke();
    ctx.restore();
  });
}

function drawDustAndMist() {
  // Subtle lower atmospheric mist veil (kept light so puzzle clarity is preserved)
  const mist = ctx.createLinearGradient(0, LOGICAL_H - 90, 0, LOGICAL_H);
  mist.addColorStop(0, 'rgba(11, 37, 56, 0)');
  mist.addColorStop(1, 'rgba(6, 22, 33, 0.36)');
  ctx.fillStyle = mist;
  ctx.fillRect(0, LOGICAL_H - 90, LOGICAL_W, 90);

  state.dustMotes.forEach((m) => {
    ctx.fillStyle = `rgba(212, 238, 235, ${m.alpha})`;
    ctx.beginPath();
    ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
    ctx.fill();
  });
}

// ============================================================================
// INPUT HANDLERS (Unified Mouse/Touch Pointer & Full Keyboard Support)
// ============================================================================
function getCanvasCoords(e) {
  if (!canvas) return { mx: -1, my: -1 };
  const rect = canvas.getBoundingClientRect();
  if (!rect.width || !rect.height) return { mx: -1, my: -1 };
  return {
    mx: ((e.clientX - rect.left) * LOGICAL_W) / rect.width,
    my: ((e.clientY - rect.top) * LOGICAL_H) / rect.height
  };
}

function handleBoardActivation(mx, my) {
  const g = screenToGrid(mx, my);
  const mIdx = state.mirrors.findIndex((m) => m.x === g.x && m.y === g.y);
  if (mIdx !== -1) {
    state.selectedMirrorIdx = mIdx;
    rotateMirror(state.mirrors[mIdx]);
    return;
  }

  const cfg = LEVELS[state.level];
  if (cfg.splitter) {
    const sp = gridToScreen(cfg.splitter);
    if (Math.hypot(mx - sp.x, my - sp.y) < 30) {
      toggleSplitter();
    }
  }
}

if (canvas) {
  canvas.addEventListener('pointermove', (e) => {
    if (e.pointerType !== 'mouse' || state.screen !== 'playing' || state.paused || state.ended) return;
    const { mx, my } = getCanvasCoords(e);
    const g = screenToGrid(mx, my);
    state.hoveredMirrorIdx = state.mirrors.findIndex((m) => m.x === g.x && m.y === g.y);

    const cfg = LEVELS[state.level];
    if (cfg.splitter) {
      const sp = gridToScreen(cfg.splitter);
      state.hoveredSplitter = Math.hypot(mx - sp.x, my - sp.y) < 28;
    } else {
      state.hoveredSplitter = false;
    }

    canvas.style.cursor =
      state.hoveredMirrorIdx !== -1 || state.hoveredSplitter ? 'pointer' : 'crosshair';
  });

  canvas.addEventListener('pointerleave', () => {
    state.hoveredMirrorIdx = -1;
    state.hoveredSplitter = false;
    canvas.style.cursor = 'crosshair';
  });

  canvas.addEventListener('pointerdown', (e) => {
    if (!e.isPrimary || state.screen !== 'playing' || state.paused || state.ended) return;
    activePointerStart = { id: e.pointerId, x: e.clientX, y: e.clientY };
  });

  canvas.addEventListener('pointerup', (e) => {
    if (!e.isPrimary || !activePointerStart || activePointerStart.id !== e.pointerId) return;
    const dist = Math.hypot(e.clientX - activePointerStart.x, e.clientY - activePointerStart.y);
    activePointerStart = null;
    if (dist > 20 || state.screen !== 'playing' || state.paused || state.ended) return;
    const { mx, my } = getCanvasCoords(e);
    handleBoardActivation(mx, my);
  });

  canvas.addEventListener('pointercancel', () => {
    activePointerStart = null;
  });
}

window.addEventListener('keydown', (e) => {
  if (state.screen !== 'playing') return;

  const overlayEl = $('overlay');
  if (overlayEl && !overlayEl.hidden && e.key === 'Tab') {
    const focusables = Array.from(
      overlayEl.querySelectorAll('button:not([hidden]):not([disabled])')
    );
    if (focusables.length > 0) {
      const first = focusables[0];
      const last = focusables[focusables.length - 1];
      if (e.shiftKey && document.activeElement === first) {
        e.preventDefault();
        last.focus();
      } else if (!e.shiftKey && document.activeElement === last) {
        e.preventDefault();
        first.focus();
      }
    }
    return;
  }

  if (e.ctrlKey || e.metaKey || e.altKey || e.repeat) return;

  const key = e.key.toLowerCase();
  if (key === 'p' || e.key === 'Escape') {
    e.preventDefault();
    togglePause();
    return;
  }
  if (key === 'r') {
    e.preventDefault();
    restartLevel();
    return;
  }
  if (state.paused || state.ended) return;

  const onButton =
    document.activeElement && document.activeElement.tagName === 'BUTTON';

  if (e.code === 'Space' && state.level === 2 && !onButton) {
    e.preventDefault();
    toggleSplitter();
  } else if (e.key === '1' || e.key === '2' || e.key === '3') {
    const idx = Number(e.key) - 1;
    if (state.mirrors[idx]) {
      e.preventDefault();
      state.selectedMirrorIdx = idx;
      rotateMirror(state.mirrors[idx]);
    }
  } else if (e.key === 'ArrowRight' || e.key === 'ArrowDown') {
    if (state.mirrors.length > 0) {
      e.preventDefault();
      state.selectedMirrorIdx = (state.selectedMirrorIdx + 1) % state.mirrors.length;
      updateHUD();
    }
  } else if (e.key === 'ArrowLeft' || e.key === 'ArrowUp') {
    if (state.mirrors.length > 0) {
      e.preventDefault();
      state.selectedMirrorIdx =
        (state.selectedMirrorIdx - 1 + state.mirrors.length) % state.mirrors.length;
      updateHUD();
    }
  } else if ((e.key === 'Enter' && !onButton) || key === 'e') {
    e.preventDefault();
    rotateMirror(state.mirrors[state.selectedMirrorIdx]);
  }
});

// UI Button Bindings
function syncAudioButtons() {
  const label = AudioEngine.enabled ? '🔊 Sound: ON' : '🔇 Sound: OFF';
  setText('menuAudioBtn', label);
  setText('audioBtn', AudioEngine.enabled ? '🔊 Sound' : '🔇 Muted');

  const muted = String(!AudioEngine.enabled);
  const menuAudioBtn = $('menuAudioBtn');
  if (menuAudioBtn) menuAudioBtn.setAttribute('aria-pressed', muted);
  const audioBtn = $('audioBtn');
  if (audioBtn) {
    audioBtn.setAttribute('aria-pressed', muted);
    audioBtn.setAttribute('aria-label', AudioEngine.enabled ? 'Mute sound' : 'Unmute sound');
  }
}

function toggleAudio() {
  AudioEngine.enabled = !AudioEngine.enabled;
  writeMutedPreference(!AudioEngine.enabled);
  syncAudioButtons();
  if (AudioEngine.enabled) AudioEngine.playMirrorRotate();
}

onClick('playBtn', () => startLevel(1));
onClick('menuLevel1Btn', () => startLevel(1));
onClick('menuLevel2Btn', () => startLevel(2));
onClick('menuAudioBtn', toggleAudio);

onClick('audioBtn', toggleAudio);
onClick('rotateSelectedBtn', () => rotateMirror(state.mirrors[state.selectedMirrorIdx]));
onClick('splitterBtn', toggleSplitter);
onClick('restartBtn', restartLevel);
onClick('pauseBtn', togglePause);
onClick('menuBtn', showMenu);

// ============================================================================
// MAIN ANIMATION LOOP
// ============================================================================
let lastTimestamp = 0;
let rafId = 0;

function frame(now) {
  rafId = 0;
  if (!ctx || !menuCtx || document.hidden) return;
  if (!lastTimestamp) lastTimestamp = now;
  const rawDt = (now - lastTimestamp) / 1000;
  const dt = Number.isFinite(rawDt) ? Math.max(0, Math.min(rawDt, 0.05)) : 0;
  lastTimestamp = now;
  update(dt);
  draw();
  rafId = requestAnimationFrame(frame);
}

function startLoop() {
  if (!ctx || !menuCtx || rafId || document.hidden) return;
  lastTimestamp = performance.now();
  rafId = requestAnimationFrame(frame);
}

function stopLoop() {
  if (rafId) {
    cancelAnimationFrame(rafId);
    rafId = 0;
  }
}

document.addEventListener('visibilitychange', () => {
  if (document.hidden) {
    stopLoop();
  } else {
    lastTimestamp = performance.now();
    startLoop();
  }
});

window.addEventListener('resize', syncCanvasDPR);
syncCanvasDPR();
watchDPRChanges();
syncAudioButtons();
showMenu();
startLoop();
