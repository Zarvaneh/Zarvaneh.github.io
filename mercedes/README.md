# Mercedes-Benz 3D Showroom — Portfolio Edition

A dark-luxury, offline **3D Mercedes-Benz showroom** built with **Three.js r159** and **four real
`.glb` Mercedes-Benz models** (SL 63, G 63, C 63 S Coupé, Maybach S 680). Zero CDN dependencies:
drop the folder on Vercel, Netlify, GitHub Pages or any static host — or run it locally.

```
mercedes-showroom/
├─ index.html          unified page (3D WebGL showroom + 2D studio fallback markup)
├─ bootstrap.js        WebGL detection → loads vendor + showroom3d.js, else 2D app.js
├─ showroom3d.js       Three.js showroom engine (models, studio, cockpit, chapters, paint)
├─ showroom3d.css      minimal-luxury responsive 3D UI (floating glass card, full-bleed stage)
├─ app.js, styles.css  original photoreal studio viewer (2D fallback when WebGL is disabled)
├─ vendor/             three.min.js r159 + GLTFLoader, OrbitControls, RoomEnvironment,
│                      RGBELoader, DRACOLoader (+draco/), MeshoptDecoder, BufferGeometryUtils (local)
├─ assets/env.hdr      CC0 studio HDRI (Poly Haven “Studio Small 08”), graded for reflections
├─ assets/marble-wall.jpg   generated Nero Marquina black-marble slab texture (book-matched feature wall)
├─ assets/concrete-wall.jpg generated warm architectural concrete texture (walls, columns, coffer)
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
- **Obsidian marble museum gallery (v4)**: the car stands in a fully enclosed 3D architectural room —
  a book-matched **Nero Marquina black marble monolith** feature wall (`assets/marble-wall.jpg`,
  `MeshPhysicalMaterial` with clearcoat, subtle bump and low-roughness env reflection) flanked by
  square concrete columns, warm microcement walls with dark stone wainscot panels and rhythmic
  pilasters, a recessed warm-white **skylight coffer** with bronze glazing bars, and warm LED cove
  strips washing the top of every wall. Every 360° orbit angle — front, side, rear, cockpit — reads
  as a finished museum room with zero empty void; the orbit camera is clamped inside the room
  (ceiling / wall limits) so it never clips through geometry. All geometry and textures are
  procedural/local — no external requests.
- **Real planar-reflection floor**: polished dark epoxy floor rendered with a planar mirror pass —
  the car, wheels, lights and background are reflected through a render target (desktop up to
  768px half-float; mobile a 320px unsigned-byte mirror), softened by a two-pass Gaussian blur,
  Fresnel-weighted and fading seamlessly into the horizon colour. The result reads like polished
  showroom stone with the real car mirrored beneath it.
- **Mobile performance (v5)**: the showroom is tuned for phones — render-on-demand loop (0 GPU
  work when idle), **lazy planar reflection** on touch devices (the mirror pass is skipped while you
  drag/tween and refreshed once the camera settles, at 320px max), `devicePixelRatio` capped at
  1.5 (2 on desktop), **static shadow map** (re-rendered only when the model, doors or lights
  change; 1024 PCF on mobile, 1536 PCFSoft on desktop), smartphone gallery marble as a lighter
  `MeshStandardMaterial`, baked static matrices for the whole room, headlight spotlights removed
  from mobile shaders while off, opaque obsidian-glass panels instead of `backdrop-filter` on
  touch screens, and an **automatic adaptive guard** that drops to lazy reflection + 1× DPR if
  sustained interaction falls below ~22 FPS.
- **Real HDRI lighting**: a CC0 studio HDRI (`assets/env.hdr`, Poly Haven “Studio Small 08”)
  graded into a moody dark studio (room dimmed to a low warm-neutral exposure, softbox highlights
  kept with a soft shoulder) is converted to a PMREM environment, so clearcoat paint, glass and
  chrome pick up true photographic reflections. A procedural studio environment is used
  automatically if the HDRI cannot be read. ACES Filmic tone mapping and soft shadow map.
- **Smooth camera**: quintic-eased flights between views, cinematic sweep when switching models,
  eased dive in/out of the cockpit; any drag, touch or wheel interrupts a flight immediately.
  Framing uses an off-axis lens shift (`projectionMatrix` skew) so the car sits left-of-centre on
  desktop (clear of the floating card) and above the card on mobile while orbiting its true centre.
  5 view presets (3/4 front, side, rear, front, cabin) and auto-rotate 360°.
- **Doors**: models with separate door meshes (G 63 front doors) get a real open/close animation;
  merged models explain it gracefully with a toast.
- **Cockpit view ("ورود به کابین")**: smooth dive into the driver seat of each model’s modeled
  interior; drag to look around, Esc / button to leave.
- **Paint customizer**: Polar White (default, pearl silver-white), Obsidian Black, Selenite Grey,
  Rubellite Red, Emerald Green — applied only to the body-paint material (upgraded to clearcoat
  physical paint with per-colour metalness/roughness/env balance).
- **Headlights on/off** (emissive lamps, glow sprites, real spot-light beams) and **4 studio
  ambient themes** cycled from the “تم نور” pill (Ice Blue, AMG Red, Warm Gold, Emerald) which
  gently tint the wall-wash cove strips, cove LED lines and skylight diffuser (the default theme
  stays faithfully warm museum-white).
- **Configurator card** (floating glass, RTL): model title + tag, one-row paint swatches, clean
  2-col specs table (engine, power, torque, 0–100, top speed), action tiles (lights, cabin, doors,
  theme), primary CTA (`prompt:درخواست تست درایو یا مشاوره خرید مرسدس بنز از دمو`) and a
  collapsible “جزئیات و تور” 5-chapter guided tour. Doors are dimmed with a tooltip on models
  whose doors are merged in the GLB.
- **Loader** fades out quickly and is fully removed (`display:none`) once the first model is ready.
- **Automatic no-WebGL fallback**: if WebGL is unavailable (e.g. inside a restricted WebView),
  the page silently switches to the photoreal 2D studio viewer with a subtle note.

## Responsive layout

- **Desktop (≥900px / landscape ≥700px)**: full-bleed 3D canvas with a transparent top bar
  (brand right, glass model-switcher capsule centred), a compact floating RTL glass card on the
  right and a bottom-centred camera pill bar (3/4 front · side · rear · front · cabin · 360°).
- **Mobile (portrait)**: compact transparent top bar (brand + full-width model switcher),
  unobstructed 3D viewport above a rounded floating bottom card (drag grip, model title, paint
  swatches, 4 compact action tiles, CTA, “مشخصات فنی” expander for the specs table and
  “جزئیات و تور” tour), `touch-action:none` canvas for 1-finger orbit / 2-finger pinch, ≥44px
  touch targets, `env(safe-area-inset-bottom)` padding and zero horizontal overflow.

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
