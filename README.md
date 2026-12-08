# Hydra Sextant (G0935)

A single-screen 2D fantasy routing puzzle game built with HTML5 Canvas, CSS3, and vanilla ES6+ JavaScript, featuring the **Sunlit Brass & Bioluminescent Delta** art direction.

## Project Overview

An ancient civilization constructed enormous aqueduct systems across a braided delta, controlled by a celestial instrument known as the **Hydra Sextant**. Rotate brass mirrors, navigate moving silt shoals, avoid locked floodgates, and direct the bioluminescent current into the receiving chutes before the timer expires.

## Features

- **Mirror-based water routing**: Two-state brass mirrors (`/` and `\`) on a 9×9 grid with exact directional reflection.
- **Branch-selecting sluice (Level 2)**: Toggle the central confluence between `LEFT` (Chute A) and `RIGHT` (Chute B).
- **Moving shoals**: Predictable sinusoidal sediment hazards that disrupt the current when intersecting the active route.
- **Locked floodgates**: Silted stone-and-brass barriers that block misaligned routes with amber warning feedback.
- **Two playable levels**:
  - **Level 1 — The First Alignment** (120s, 2 mirrors, 1 shoal, Chute A)
  - **Level 2 — The Twin Delta** (90s, central sluice, 3 mirrors, 2 shoals, 2 locked floodgates, Chute A & Chute B)
- **Animated water & visual effects**: Active canal caustics, directional flow streaks, capped particle system (`MAX_PARTICLES = 120`), expanding ripples, and `prefers-reduced-motion` support.
- **Procedural Web Audio**: Synthesized brass mirror chimes, sluice shifts, disruption cues, and victory/failure chords with mute toggle.
- **Victory & failure states**: Remaining-time and chute-fill summaries with replay, next-level, and menu navigation.
- **Responsive cross-device layout**: DPR-scaled Canvas and unified mouse/touch Pointer Events tested across desktop (`1280×720`), tablet (`768×1024`), and mobile (`390×844`).

## Controls

### Mouse & Touch
- **Click / Tap a mirror**: Select and rotate the mirror (`/` ↔ `\`).
- **Click / Tap the central sluice** (Level 2): Switch between `LEFT` and `RIGHT` branches.
- **HUD / Menu Buttons**: `Sound`, `Rotate`, `Sluice` (Level 2), `Restart`, `Pause` / `Resume`, and `Menu`.

### Keyboard
- `Tab`: Move keyboard focus between HUD controls and the puzzle board.
- `1`, `2`, `3`: Select and rotate Mirror `M1`, `M2`, or `M3`.
- `ArrowLeft` / `ArrowUp` / `ArrowRight` / `ArrowDown`: Cycle selected mirror.
- `Enter` or `E`: Rotate the currently selected mirror (when not focused on a HUD button).
- `Space`: Toggle the central sluice (`LEFT` ↔ `RIGHT`) in Level 2.
- `R`: Restart the current level.
- `P` or `Escape`: Pause / Resume the game.

## Project Structure

```text
hydra_sextant_web/
├── index.html
├── style.css
├── game.js
├── README.md
├── tests/
│   └── validate.mjs
└── assets/
    ├── backgrounds/
    │   └── delta_mist.svg
    ├── ui/
    │   └── corner_filigree.svg
    └── sprites/
        ├── chutes/chute_basin.svg
        ├── floodgates/floodgate_locked.svg
        ├── mirrors/mirror_mount.svg
        ├── shoals/shoal_rock.svg
        └── sluices/sluice_housing.svg
```

## How to Run Locally

No build step or package manager is required.

1. Open the project folder (or `hydra_sextant_release/`) in VS Code and launch `index.html` with **Live Server**, or start any static HTTP server:
   ```sh
   python -m http.server 8080
   ```
2. Open `http://localhost:8080` in a modern browser.

## Validation

Run the zero-dependency validation script with Node.js (v18+):

```sh
node tests/validate.mjs
```

This checks `game.js` syntax, verifies every asset referenced by `index.html`, `style.css`, and `game.js` exists, and validates `9×9` grid bounds and Level 1–2 routing solutions.

## Technical Details

- **HTML5 & Canvas 2D API** (`900×500` logical gameplay board scaled by `devicePixelRatio` up to `2×`, `9×9` grid with `50px` cells; `1280×720` logical menu backdrop).
- **CSS3** (`dvh`/`dvw`, CSS Grid, `container-type: size`, `@media` breakpoints at `820px` and `540px`, `:focus-visible`, and `prefers-reduced-motion`).
- **Vanilla JavaScript (ES6+)** with `requestAnimationFrame` delta-time loop, Pointer Events (`pointermove`, `pointerdown`, `pointerup`), and Web Audio API synthesis.
- **No external runtime frameworks or build tools** (optional Google Fonts `Cinzel` and `DM Sans` with system fallbacks).
