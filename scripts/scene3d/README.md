# Fonzkart's 3D pictures

The moving 3D pictures in the three apps and on the website. They are our own models, written as code (three.js), with the
official logo on them; nothing is downloaded or bought.

| What | Where |
|---|---|
| The models, one file each | `lib/scene3d/models/*.js` (list: `lib/scene3d/models.js`) |
| The building kit: shapes, paints, motion helpers | `lib/scene3d/kit.js`, shared small parts in `bits.js`, the logo's outlines in `brand.js` |
| The film studio: lights, camera, shadow | `scripts/scene3d/studio.html` |
| The camera operator | `scripts/scene3d/render.mjs` |
| Films for the apps (animated WebP, 264 px) | `mobile/packages/ui/assets/icons3d/` → `<Icon3D name="…" />` in `@fonzkart/ui` |
| Films for the website (animated AVIF, 400 px, and a still WebP) | `public/icons3d/` → `<Piece3D name="…" />` in `components/scene3d/Piece3D.tsx` |

Filming needs Chrome and a graphics card. The website and the apps only use the finished pictures.

```bash
node scripts/scene3d/render.mjs --sheet phone wallet   # quick look at a few moments → scripts/scene3d/out/sheet.png
node scripts/scene3d/render.mjs --look scooter 1.5     # one big still at 1.5 s (--dark for a dark page)
node scripts/scene3d/render.mjs scooter                # film one model for the apps and the website
bash scripts/scene3d/film-all.sh                       # film everything, two at a time (about 10 minutes)
```

A new model: add `lib/scene3d/models/<name>.js`, list it in `models.js`, film it, then add its name to `SOURCES` in
`mobile/packages/ui/src/Icon3D.tsx` and to `PieceName` in `Piece3D.tsx`. New pictures in an app need a new APK.
