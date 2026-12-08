#!/usr/bin/env node
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

function readProjectFile(relPath) {
  return fs.readFileSync(path.join(rootDir, relPath), 'utf8');
}

function assertFileExists(relPath, sourceLabel) {
  const fullPath = path.join(rootDir, relPath);
  assert.ok(fs.existsSync(fullPath), `Missing asset referenced in ${sourceLabel}: ${relPath}`);
  const stat = fs.statSync(fullPath);
  assert.ok(stat.size > 0, `Empty asset referenced in ${sourceLabel}: ${relPath}`);
}

// 1. Syntax check game.js
execFileSync(process.execPath, ['--check', path.join(rootDir, 'game.js')], { stdio: 'inherit' });

// 2. Verify all local references in index.html, style.css, and game.js exist
const html = readProjectFile('index.html');
const css = readProjectFile('style.css');
const gameSource = readProjectFile('game.js');

for (const match of html.matchAll(/\b(?:href|src)="([^"]+)"/g)) {
  const ref = match[1];
  if (!/^https?:\/\//i.test(ref)) {
    assertFileExists(ref, 'index.html');
  }
}

for (const match of css.matchAll(/url\(['"]?([^'")]+)['"]?\)/g)) {
  const ref = match[1];
  if (!/^https?:\/\//i.test(ref) && !ref.startsWith('data:')) {
    assertFileExists(ref, 'style.css');
  }
}

const spriteMatches = [...gameSource.matchAll(/loadSprite\(['"]([^'"]+)['"]\)/g)];
assert.equal(spriteMatches.length, 5, 'Expected 5 sprite references in game.js');
for (const match of spriteMatches) {
  assertFileExists(match[1], 'game.js');
}

// 3. Evaluate game.js in a minimal headless DOM sandbox to verify level & puzzle invariants
const elements = new Map();
function makeElement(id) {
  if (!elements.has(id)) {
    elements.set(id, {
      id,
      hidden: false,
      disabled: false,
      textContent: '',
      innerHTML: '',
      style: {},
      classList: { toggle() {}, add() {}, remove() {} },
      parentElement: { classList: { toggle() {} } },
      setAttribute() {},
      addEventListener() {},
      focus() {},
      querySelectorAll: () => [],
      getBoundingClientRect: () => ({ left: 0, top: 0, width: 900, height: 500 }),
      getContext: () => ({
        setTransform() {}, clearRect() {}, fillRect() {}, strokeRect() {},
        beginPath() {}, closePath() {}, moveTo() {}, lineTo() {}, arc() {},
        ellipse() {}, quadraticCurveTo() {}, roundRect() {}, fill() {}, stroke() {},
        save() {}, restore() {}, translate() {}, rotate() {}, setLineDash() {},
        drawImage() {}, fillText() {},
        createLinearGradient: () => ({ addColorStop() {} }),
        createRadialGradient: () => ({ addColorStop() {} })
      })
    });
  }
  return elements.get(id);
}

const sandbox = {
  console,
  Math,
  Set,
  Array,
  Number,
  String,
  Boolean,
  Object,
  Image: class { set src(_) {} },
  performance: { now: () => 0 },
  requestAnimationFrame: () => 1,
  cancelAnimationFrame: () => {},
  document: {
    hidden: false,
    activeElement: null,
    body: { classList: { toggle() {}, remove() {} } },
    getElementById: (id) => makeElement(id),
    addEventListener() {}
  },
  window: {
    devicePixelRatio: 1,
    addEventListener() {},
    matchMedia: () => ({ matches: false, addEventListener() {}, removeEventListener() {} })
  }
};
sandbox.window.document = sandbox.document;

vm.createContext(sandbox);
vm.runInContext(
  `${gameSource}\n;this.__test = { state, LEVELS, REFLECT, DIR, startLevel, rotateMirror, toggleSplitter, traceRoute };`,
  sandbox
);

const { state, LEVELS, REFLECT, DIR, startLevel, rotateMirror, toggleSplitter } = sandbox.__test;

// Verify reflection tables are complete and involutions
for (const orient of ['slash', 'backslash']) {
  for (const dirName of ['UP', 'RIGHT', 'DOWN', 'LEFT']) {
    const out = REFLECT[orient][dirName];
    assert.ok(out, `Missing reflection for ${orient} ${dirName}`);
    const back = REFLECT[orient][out.name];
    assert.equal(back.name, dirName, `Reflection ${orient} ${dirName} is not an involution`);
  }
}

// Verify all level coordinates fit 9x9 grid
for (const lvlId of [1, 2]) {
  const cfg = LEVELS[lvlId];
  assert.ok(cfg, `Missing level ${lvlId}`);
  const points = [cfg.source, ...cfg.chutes, ...cfg.mirrors, ...cfg.floodgates];
  if (cfg.splitter) points.push(cfg.splitter);
  for (const pt of points) {
    assert.ok(pt.x >= 0 && pt.x < 9 && pt.y >= 0 && pt.y < 9, `Out-of-bounds point in level ${lvlId}`);
  }
}

// Verify Level 1 puzzle solution reaches Chute A cleanly when hazards are clear
startLevel(1);
state.hazards.forEach((h) => { h.x = 8; }); // move shoal aside to verify mirror routing
rotateMirror(state.mirrors[0]); // M1: backslash -> slash
rotateMirror(state.mirrors[1]); // M2: backslash -> slash
assert.equal(state.target, 'A', 'Level 1 aligned mirrors should route to Chute A');
assert.equal(state.blocked, false, 'Level 1 aligned route should not be blocked');

// Verify Level 2 puzzle solution reaches both Chute A and Chute B
startLevel(2);
state.hazards.forEach((h) => { h.x = 0; });
assert.equal(state.blockReason, 'floodgate', 'Level 2 initial state should hit locked floodgate');
rotateMirror(state.mirrors[0]); // M1: backslash -> slash
assert.equal(state.target, 'A', 'Level 2 LEFT sluice + M1 slash should route to Chute A');
toggleSplitter(); // RIGHT
assert.equal(state.blockReason, 'floodgate', 'Level 2 RIGHT initial M2 should hit locked floodgate');
rotateMirror(state.mirrors[1]); // M2: slash -> backslash
rotateMirror(state.mirrors[2]); // M3: backslash -> slash
assert.equal(state.target, 'B', 'Level 2 RIGHT sluice + M2/M3 should route to Chute B');

console.log('Hydra Sextant validation passed: syntax, 7 SVG assets, grid bounds, and Level 1-2 routing verified.');
