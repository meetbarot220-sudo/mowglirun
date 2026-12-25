# Mowgli Run

A lightweight 3D Temple Run-style endless jungle runner built with **Three.js** and **Vite**. Runs client-side with procedural textures and Web Audio SFX — zero external image or audio files required.

## Controls
- **PC:** `←` / `→` (or `A` / `D`) to switch lanes, `Space` / `↑` (`W`) to jump, `↓` (`S`) to slide / fast-fall, `P` / `Esc` to pause.
- **Mobile / Touch:** Swipe anywhere or use the mobile-only on-screen buttons.

## Local Development
```bash
npm install
npm run dev
npm run build
```

## Project Structure
```text
index.html
package.json
package-lock.json
vite.config.js
vercel.json
.gitignore
src/
  main.js
  style.css
  game/
    constants.js   # Shared lanes, physics, palette & storage keys
    textures.js    # Procedural canvas textures + disposal helper
    audio.js       # Procedural Web Audio SFX
    particles.js   # Pooled dust, splash, leaf, collision & pollen particles
    controls.js    # Keyboard, swipe & mobile touch input handling
    mowgli.js      # Articulated 3D Mowgli character & animations
    obstacles.js   # Pooled animal & environmental obstacles + hitboxes
    world.js       # Endless procedural biomes, shared geometries & sky/lighting
    game.js        # Game loop, physics, camera, collisions & state machine
```

## Vercel Deployment
- **Framework Preset:** Vite
- **Install Command:** `npm install`
- **Build Command:** `npm run build`
- **Output Directory:** `dist`
