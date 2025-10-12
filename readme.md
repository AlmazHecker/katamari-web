# Katamari Web

A Chrome extension that lets you roll a ball across web pages, collecting DOM elements as you go — inspired by the classic Katamari Damacy game.

## Features

- **Interactive Katamari Ball**: Control a 3D ball using WASD or Arrow keys and mouse clicks
- **DOM Element Collection**: Stick webpage elements (buttons, inputs, text) to your growing ball
- **Real-time Rendering**: Converts live DOM elements to textures as you roll
- **Physics Simulation**: Realistic rolling and collisions via Cannon.js and Three.js
- **Chrome Extension**: Injects the Katamari experience into any webpage

## Try the App

### Method 1: Direct Script Paste (Easiest)

Copy the script from the following page and paste it into your browser console to play instantly:

```javascript
import("https://almazhecker.github.io/katamari-web/index.js");
```

### Method 2: Chrome Extension (Full Setup)

1. Clone this repository:

   ```bash
   git clone https://github.com/AlmazHecker/katamari-web.git
   ```

2. Build the project:

   ```bash
   npm install
   npm run build
   ```

3. Open Chrome and navigate to:

   ```
   chrome://extensions/
   ```

4. Enable **Developer mode** (top right toggle)

5. Click **Load unpacked** and select the **extension** directory from the built project(dist dir)

## Usage

1. Click the extension icon in Chrome
2. The Katamari ball appears on the active webpage
3. Controls:

   - **WASD / Arrow Keys** — move
   - **Mouse Click** — move to specific point

## How It Works

1. **Element Detection** — `getElementsFromPoint` identifies DOM elements beneath the ball
2. **DOM-to-Canvas Conversion** — elements are rendered as textures and attached to the ball
3. **Physics + Rendering** — Cannon.js simulates forces while Three.js handles 3D visuals

## Technical Details

### Core Technologies

- **Three.js** — 3D rendering
- **Cannon.js** — physics simulation
- **Chrome Extension API** — content script injection
- **getElementsFromPoint** — element detection
- **Custom DOM-to-Canvas Engine** — element rendering

### Architecture

```
src/
├── core/
│   ├── physics/
│   │   ├── CollisionDetector.ts
│   │   ├── Ground.ts
│   │   └── Walls.ts
│   ├── objects/
│   │   └── PlayerBall.ts
│   ├── setup.ts
│   └── markCollidable.ts
│
├── input/
│   └── keyboard.ts
│
├── dom-to-svg/
│   ├── strategies/
│   ├── services/
│   ├── utils/
│   ├── index.ts
│   └── types.ts
│
├── background.js
└── index.ts
```

## Known Limitations

- Performance may degrade with very large Katamari balls
- Certain complex DOM structures may not render accurately
- Chrome-only due to API constraints
