# Source, credits & licenses

This showroom is a portfolio demo. The **code** (HTML/CSS/JS in this folder) and the bundled
open-source libraries are listed below, followed by the **3D models**, which come from third-party
sources and keep their own licenses. “Mercedes-Benz”, “AMG”, “Maybach” and the three-pointed star
are trademarks of Mercedes-Benz Group AG; this demo is not affiliated with or endorsed by them.

## 3D models (`models/`)

| File | Car | Bytes | Triangles | Interior | Separate doors | Author / source | License |
|---|---|---|---|---|---|---|---|
| `sl63.glb` | 2022 Mercedes-AMG SL 63 (R232 roadster) | 10,791,908 | 350,581 | Yes (full cockpit) | No (merged) | “2022 Mercedes-Benz AMG SL63” by Ghøst (Sketchfab), shipped as `mercedes-amg-sl63-mobile.glb` in [LP-React/threejs-car-demo](https://github.com/LP-React/threejs-car-demo/tree/main/public/models); WebP/quantize optimized via glTF-Transform | Unverified. Downloaded for free from Sketchfab; the repository’s `docs/model-audit.md` records that the download page and license are unconfirmed. **Do not redistribute commercially without confirming terms.** |
| `g63.glb` | 2025 Mercedes-Benz G-Class AMG G 63 (W465) | 5,802,272 | 89,147 | Yes (full cabin, steering wheel) | **Yes** — front doors are separate meshes (`ANC_Door_L_*` / `ANC_Door_R_*`) | “2025 Mercedes-Benz G-Class AMG G 63” by **Ddiaz Design** — https://sketchfab.com/ddiaz-design — source https://sketchfab.com/3d-models/2025-mercedes-benz-g-class-amg-g-63-f583b5bfc17346c08573dc4f1edebefe — shipped in [jiaxiantao/3d-car-viewing](https://github.com/jiaxiantao/3d-car-viewing/blob/main/public/models/market) | **CC-BY-NC-SA-4.0** (embedded in GLB metadata: Attribution–NonCommercial–ShareAlike). Credit required; non-commercial only. |
| `c63.glb` | Mercedes-AMG C 63 S Coupé (W205) | 2,291,240 | 152,021 | Yes (seats, dash, gauges, AMG wheel) | No (merged; generic node names) | Optimized copy (`EXT_meshopt_compression` + WebP) from [Injora/merc](https://github.com/Injora/merc/blob/main/public/models/car/mercedes-amg-c63.glb), itself derived from [AlexandrGroz/mercedes-configurator](https://github.com/AlexandrGroz/mercedes-configurator/blob/main/src/entities/c63.glb) (repo MIT, model author/license unstated — Injora’s `ASSET_LICENSES.md` marks it **unconfirmed**) | **Unconfirmed** — treat as demo-only until a license is confirmed. |
| `s680.glb` | Mercedes-Benz S 680 Maybach (2021, Z223) | 11,972,620 | 1,116,000 (≈1.24M rendered incl. shadows) | Yes (cabin, steering wheel, seats) | No (merged `body_*` meshes) | “Mercedes-Benz S680 Maybach” by **Nieve5677** — https://sketchfab.com/niev — source https://sketchfab.com/3d-models/mercedes-benz-s680-maybach-652f9fc8a3da4853ac44e192fb66093f — `s680-lite.glb` from [mattemermet-cell/S680_maybach](https://github.com/mattemermet-cell/S680_maybach/blob/main/public/models) (glTF-Transform optimized: meshopt + quantization) | **CC-BY-4.0** (embedded in GLB metadata). Credit required. |

Notes:
- Paint customization targets one dedicated body material per model:
  `Selenite Grey` (SL 63), `MMAT_CarPaint_010` (G 63), `Paint1Mtl` (C 63), `body` (S 680).
  At runtime these are upgraded to `MeshPhysicalMaterial` with clearcoat.
- Headlight/taillight meshes are cloned per model so switching lights on/off never paints tyres,
  glass or bodywork.
- None of the shipped models require Draco (a Draco decoder is still bundled for future models).

## Bundled open-source code (`vendor/`)

| File | Origin | License |
|---|---|---|
| `three.min.js` | three.js **r159** UMD build | MIT — https://threejs.org |
| `GLTFLoader.js`, `OrbitControls.js`, `RoomEnvironment.js`, `DRACOLoader.js`, `BufferGeometryUtils.js`, `RGBELoader.js` | three.js r159 `examples/jsm`, converted to classic scripts (imports/exports wrapped for `THREE.*`) | MIT |
| `MeshoptDecoder.js` | three.js r159 `examples/jsm/libs/meshopt_decoder.module.js` (meshoptimizer by Arseny Kapoulkine) | MIT |
| `draco/draco_wasm_wrapper.js`, `draco/draco_decoder.wasm` | three.js r159 `examples/jsm/libs/draco/gltf/` (Google Draco) | Apache-2.0 |

## Environment map & gallery textures (`assets/`)

| File | Source | License |
|---|---|---|
| `marble-wall.jpg`, `concrete-wall.jpg` | Generated for this project (AI image generation, then colour-graded/resized with Pillow) — seamless-style Nero Marquina marble slab and warm architectural concrete textures | Original project assets — no third-party rights |
| `env.hdr` | **Studio Small 08** (1K Radiance HDR, 1024×512) by **Sergej Majboroda**, downloaded from [Poly Haven](https://polyhaven.com/a/studio_small_08) | **CC0** (public domain — no attribution required; credited here as a courtesy) |

The HDRI is graded at runtime (`gradeHDRI` in `showroom3d.js`) toward a dark warm-neutral studio before it is converted to a PMREM environment, so the car paint, glass and chrome get real photographic reflections. A procedural studio environment remains as an automatic fallback if `env.hdr` cannot be read.

## Fonts & fallback imagery

- `vazirmatn-arabic.woff`, `vazirmatn-latin.woff` — Vazirmatn font by Saber Rastikerdar, SIL Open Font License 1.1.
- `car-*.jpg` — studio stills used only by the automatic 2D fallback viewer (from the previous
  photo-studio version of this showroom).
