# mirzaworld.github.io

Portfolio site of **Mirza Saad Ali Baig**: Governance, Risk & Compliance, Security Risk Assessment, AI Governance & Data Privacy.

**Live:** https://mirzaworld.github.io

## What it is

A short film in a browser, then the evidence behind it.

- **Cold open, "Chain of Custody".** Green binary rain is corrupted by a single red bit until the screen turns red. Attack terminals open everywhere: SSH brute force, SQL injection, phishing, ransomware, DNS exfiltration, privilege escalation, man-in-the-middle, a flood and a supply-chain compromise. Then one green bit spreads back and closes each attack with a control and an audit finding. It plays once per session, can be skipped with Esc, and never plays when the system asks for reduced motion.
- **The film.** A real-time Three.js scene directed by scroll: a lawyer's table, the Equifax breach, four case files and a closing frame. It uses soft shadow maps, ACES tone mapping and bloom.
- **The evidence.** Every case links to a public repository of original work.

## Engineering notes

| Area | Approach |
|---|---|
| Rendering | Three.js WebGL renderer with PCF soft shadows, a single travelling shadow-casting key light, exposure-compensated per chapter, and a post-processing chain (render → bloom → output) |
| Performance | Pixel ratio capped (1.75 on desktop, 1.25 on mobile), smaller shadow maps on mobile, rendering paused in a hidden tab, chapters updated only near the camera |
| Accessibility | Skip link and skip-intro control, `prefers-reduced-motion` gives still frames, readable without WebGL or JavaScript, decorative canvases `aria-hidden`, a text summary of the opening film |
| Privacy | No trackers, analytics, cookies or third-party requests. Fonts and libraries are self-hosted, and no personal email or phone number appears on the page |
| Honesty | The opening is a labelled simulation using documentation IP ranges (RFC 5737) and example domains. Figures on the page come from the linked repositories |

## Build

The source is in `src/`; `js/app.js` is the bundle.

```sh
npm i three@0.187.0 esbuild
npx esbuild src/main.js --bundle --minify --format=esm --target=es2020 --legal-comments=eof --outfile=js/app.js
```

## Credits

[Three.js](https://threejs.org) (MIT; licence retained in the bundle) · [IBM Plex](https://github.com/IBM/plex) (SIL OFL 1.1, see `fonts/`).

© 2026 Mirza Saad Ali Baig. All rights reserved.
