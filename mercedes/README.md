# Mercedes-Benz 3D Showroom — Portfolio Edition

A dark-luxury, offline **3D Mercedes-Benz showroom** built with **Three.js r159** and **four real
`.glb` Mercedes-Benz models** (SL 63, G 63, C 63 S Coupé, Maybach S 680). Zero CDN dependencies:
drop the folder on Vercel, Netlify, GitHub Pages or any static host — or run it locally.

```
mercedes-showroom/
├─ index.html          unified page (3D WebGL showroom + 2D studio fallback markup)
├─ bootstrap.js        WebGL detection → loads vendor + showroom3d.js, else 2D app.js
├─ showroom3d.js       Three.js showroom engine (models, studio, cockpit, chapters, paint)
├─ showroom3d.css      responsive 3D UI (mobile bottom sheet / desktop side panel)
├─ app.js, styles.css  original photoreal studio viewer (2D fallback when WebGL is disabled)
├─ vendor/             three.min.js r159 + GLTFLoader, OrbitControls, RoomEnvironment,
│                      DRACOLoader (+draco/), MeshoptDecoder, BufferGeometryUtils (local)
├─ models/             sl63.glb · g63.glb · c63.glb · s680.glb
├─ car-*.jpg           studio stills for the 2D fallback
├─ vazirmatn-*.woff    local Persian/Latin font
├─ ATTRIBUTION.md      model sources, authors & licenses
└─ README.md
```

## Run

```bash
cd mercedes-showroom
python3 -m http.server 8080
# open http://localhost:8080
```

(Any static server works; opening `index.html` via `file://` also works in most browsers because
all scripts are classic scripts and all assets are relative.)

Force the 2D studio fallback for testing: `index.html?2d=1`.

## Features

- **4 models, one studio**: Persian name, subtitle, 5-chapter story and real specs per model
  (SL 63: 585 hp / 800 Nm / 3.6 s / 315 km/h · G 63: 585 hp / 850 Nm / 4.4 s / 220 km/h ·
  C 63 S: 510 hp / 700 Nm / 4.0 s / 290 km/h · S 680: 612 hp / 900 Nm / 4.5 s / 250 km/h).
- **Studio**: PMREM `RoomEnvironment` lighting, ACES Filmic tone mapping, soft directional shadows,
  circular glossy floor + turntable platform, golden ring + themed accent ring, contact shadow.
- **Orbit & zoom**: `OrbitControls` with damping, polar angle clamped above the floor, pinch zoom
  on touch, 4 view presets (3/4 front, side, 3/4 rear, front) and auto-rotate 360°.
  Automatic camera fit projects the model’s bounding box, so framing is centred on any aspect ratio.
- **Doors**: models with separate door meshes (G 63 front doors) get a real open/close animation;
  merged models explain it gracefully with a toast.
- **Cockpit view ("ورود به کابین")**: smooth dive into the driver seat of each model’s modeled
  interior; drag to look around, Esc / button to leave.
- **Paint customizer**: Obsidian Black, Selenite Grey, Rubellite Red, Emerald Green, Polar White —
  applied only to the body-paint material (upgraded to clearcoat physical paint).
- **Headlights on/off** (emissive lamps, glow sprites, real spot-light beams) and **4 studio
  ambient themes** (Ice Blue, AMG Red, Royal Gold, Emerald).
- **5-chapter guided tour** with Persian luxury cards, stats, paint/ambient pickers and a CTA
  (`prompt:درخواست تست درایو یا مشاوره خرید مرسدس بنز از دمو`).
- **Automatic no-WebGL fallback**: if WebGL is unavailable (e.g. inside a restricted WebView),
  the page silently switches to the photoreal 2D studio viewer with a subtle note.

## Responsive layout

- **Desktop (≥900px / landscape ≥700px)**: 384px RTL side dock (actions, chapters, specs, paint) +
  unobstructed hero stage; model switcher sits in the top bar; view preset bar floats on the stage.
- **Mobile (portrait)**: two-row compact top bar (brand + counter, full-width model selector),
  unobstructed 3D stage with `touch-action:none` canvas, bottom glass sheet (collapsible via the
  chevron) with ≥44px touch targets, `env(safe-area-inset-bottom)` padding and zero horizontal
  overflow.

## Keyboard

`←` / `→` cycle view presets · `Space` (canvas focused) toggle auto-rotate · `Esc` leave cockpit ·
double-click a preset button to re-centre.

## Customising

Model list, paint/ambient colors, per-model paint material, glass tweaks, light mesh rules,
cockpit camera and all Persian copy live in the `MODELS` / `PAINTS` / `AMBIENTS` / `PRESETS`
constants at the top of `showroom3d.js`. Materials are matched by name — see `ATTRIBUTION.md`
for each model’s paint/light/glass material names.

## Licenses

See **ATTRIBUTION.md**. Models are third-party assets: `s680.glb` is CC-BY-4.0,
`g63.glb` is CC-BY-NC-SA-4.0, and `sl63.glb` / `c63.glb` have unconfirmed licenses — replace them
before any commercial use.
