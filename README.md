# Stunt Park

[Play the live game](https://stunt-park-3d.vercel.app)

A small 3D car driving game with ramps, boost pads and golden rings. Built with Three.js and plain HTML, CSS and JavaScript. There is no build step.

## Controls

| Key | Action |
| --- | --- |
| `W` / `Up` | Accelerate |
| `S` / `Down` | Brake and reverse |
| `A` `D` / `Left` `Right` | Steer |
| `R` | Reset the car to the start |

## What is in the park

- A centre launch ramp with a landing ramp
- A tall pink mega ramp
- A yellow tabletop jump
- Two green angled kickers
- Three boost pads that push the car to about 108 km/h
- 18 golden rings to collect
- HUD with speed, boost, ring count and best air time

Drive over a glowing pad to boost. Jump off each ramp and steer through the rings. The arena has walls, so brake or turn after you land.

## Run locally

Serve the folder with any static web server:

```bash
python3 -m http.server 8000 --bind 127.0.0.1
```

Then open `http://127.0.0.1:8000`.

## Files

- `index.html` — page structure and HUD
- `style.css` — HUD styling
- `game.js` — Three.js scene, car model, physics, ramps, rings and boost pads

Three.js 0.160.1 is loaded from jsDelivr.
