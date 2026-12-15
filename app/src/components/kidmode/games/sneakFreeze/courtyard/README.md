# Sneak & Freeze courtyard · B-GAME-07

These sixteen WebP files are original miniature scenery, character poses and props for Arbor. All meshes, materials, cameras and lights are built by `app/scripts/sneak-courtyard.py` from primitives with seeded variation. No source photographs, external textures, third-party models or child likenesses were used. The actor sheet is a separate existing Arbor integration and is excluded from these exports.

The foreground cat keeps the viewer-facing count, ear twitch and turn away. It wears oversized glasses only when looking during a safe turn. Each pose uses the same stool contact point. The morning and evening cameras match in each orientation with the playfield's surrounding bleed. Only four background files are separate network resources. The actor slots travel in the lazy game module. The first visit and replay preserve valid proof and injected slots, including partial overrides. A failed plate tries the matching morning scene and then a network-free tiled courtyard. This folder never changes the proof registry, storage rules, child identity or eligibility checks.

## Reproduction

Use Blender 4.3.2 CPU Cycles and run from `app`. The commands below write to a separate review folder. The exact hashes identify the reviewed exports. Pixel-level rendering and WebP encoding can vary by build.

```sh
for view in portrait landscape
do
  for light in morning dusk
  do
    blender -b --factory-startup -t 4 --python-exit-code 1 -P scripts/sneak-courtyard.py -- output/courtyard "$view" "$light" 75
  done
done
for group in cat objects
do
  blender -b --factory-startup -t 4 --python-exit-code 1 -P scripts/sneak-courtyard.py -- output/courtyard "$group" sun 100
done
./node_modules/.bin/vite build --config scripts/studio-v2-preview/vite.config.ts
node scripts/kids-sneak-courtyard-browser.mjs
```

The local test uses Kids Studio → All games → Sneak & Freeze at 74 months, with a synthetic child, no private scene or hero and read-aloud muted. It separates a native-clock sample of 60 frame intervals and input receipt to a DOM change from a controlled-clock game. It exercises a deliberate miss, recovery, three tags, sunglasses, a changed replay prize and immediate switch activation. Hebrew uses RTL and reduced motion. The short Hebrew phone also denies the dusk plate to check fallback. Device emulation cannot certify physical touch latency, assistive speech timing or hardware performance.

## Exports

The 16 files total 630,466 bytes. Run `sha256sum *.webp` in this folder to compare.

```
634e640f53c17450ff42d763a57828268c5d508ed3e58f0471f21b6a2efef320  bell.webp
4dc4d27d627c643fb59efde44a10153c9dec10b009ee1805c9d3c9aea6b449ce  bench.webp
10ebf5f9c2b8a8a18436bca4079df31871aed0b32fd95df736f0c6e0fa4faff4  counting.webp
1a71a90aed1727b018c446a3a49d7ebb3fa670de1fe36f1aa7c6f1a92b726bf9  landscape-dusk.webp
6ff5935a37675346f3fb00e7f66bc0172c166577abf22d7ab2b252efc5500575  landscape-morning.webp
696e833a27fef18ca3a8aff10b62dce26ce91cbb5fc7443e9845c4720a0e5118  lantern.webp
65269942676aab83bcba5011d9df30c688931761c18cc78996c74e660cdc7f6e  laughing.webp
116292b7ae64f78380fc92c120e2aa70a88ec1e5746d5486244f96e4b86af180  lemon-tree.webp
6e1a4a35d4ea0c85ac3f16ecd5aac17315b2b1f7b378aa0953c8e8c1c7e219e2  lemon.webp
c5655b6d6b6c084b5840dcef0200b10400a022076bc4696a68b4ecaa780fa3de  looking.webp
ce389827b93ac9208d5dd2edc815c5086ecdb90aed5133de2c7ac1bfaf2bb5d7  portrait-dusk.webp
91ac5fc7e09f130b25b5337978c49b02948c8a9813a960ef99f74e6076af6259  portrait-morning.webp
ce2d84a07e1be5f481ae8b4c08047729d83fcd45c5023c370e4ff5623c6dc7d4  sunglasses.webp
b4204bb1b2165c56e8295ff39996704d6776540e4b98df4a1c56678214565f0f  tell.webp
fc7aff0dfd057bc54a6ef27b960f31f48dd596e465d2bb96cec364c1f4ee6c6a  waiting.webp
c39fd50f2d7b6593581c3ac5940ca467b4f98af1af76edd59d846eebcfabd6e1  wool.webp
```
