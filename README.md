# mirzaworld.github.io

Portfolio site of **Mirza Saad Ali Baig**: Governance, Risk & Compliance and Security Risk Assessment.

**Live:** https://mirzaworld.github.io

## What it is

A short film in a browser, then the evidence behind it.

- **Cold open, "Zero-Week".** A simulated news broadcast, a live shot of Lower Manhattan, then an incident worked through NIST SP 800-61 on a laptop. It plays once per session, skips with Esc, and never plays under reduced motion.
- **The film.** A real-time Three.js scene directed by scroll: a lawyer's office at night, with an evidence board, a laptop whose screen follows the story, the Equifax breach, four case files joined by red string, and a closing frame. It uses soft shadow maps, ACES tone mapping, bloom and depth of field.
- **The evidence.** Every case links to a public repository of original work.

## Engineering notes

| Area | Approach |
|---|---|
| Rendering | Three.js WebGL renderer with PCF soft shadows, a shadow-casting desk lamp and moonlight, image-based ambient light, and a post-processing chain (render → bloom → depth of field on desktop → output). Models are glTF, compressed with meshopt and WebP textures (about 2.2 MB in all) |
| Performance | Pixel ratio capped (1.75 on desktop, 1.25 on mobile), smaller shadow maps on mobile, rendering paused in a hidden tab, chapters updated only near the camera |
| Accessibility | Skip link and skip-intro control, `prefers-reduced-motion` gives still frames, readable without WebGL or JavaScript, decorative canvases `aria-hidden`, a text summary of the opening film |
| Privacy | No trackers, analytics, cookies or third-party requests. Fonts and libraries are self-hosted, and no personal email or phone number appears on the page |
| Honesty | The opening is a labelled simulation using documentation IP ranges (RFC 5737) and example domains. Figures on the page come from the linked repositories |

## Build

The source is in `src/`. `js/app.js` is the page script (about 1 KB); `js/film.js` holds the film and Three.js and loads only on the root URL. `https://mirzaworld.github.io/#cases` opens the case files as a plain document: no film, no WebGL, no audio, no models.

```sh
npm i three@0.187.0 esbuild@0.25.0
npx esbuild src/main.js --bundle --minify --format=esm --target=es2020 --legal-comments=eof --splitting --outdir=js '--entry-names=app' '--chunk-names=[name]'
```

## Credits

[Three.js](https://threejs.org) (MIT; licence retained in the bundle) · [IBM Plex Mono](https://github.com/IBM/plex) (SIL OFL 1.1, see `fonts/`) · 3D models from [Poly Haven](https://polyhaven.com) (CC0).

© 2026 Mirza Saad Ali Baig. All rights reserved.
