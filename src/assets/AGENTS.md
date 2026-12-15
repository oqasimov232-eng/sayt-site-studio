- Every `/__l5e/assets-v1/...` URL used by asset pointers, CSS or database rows has an identical binary under `public/__l5e/assets-v1/`; when adding a CDN asset, copy its file to the same path there, so the app serves its own images on any host.

- Baked item body layers may be CDN asset URLs on a 2:1 canvas (2x density) with zero offset and 100% scale; update game_items only after the published host serves the file, so worn items never show a broken image.

- Warrior lower-stat icons use the uploaded screenshot crops with a shared transparent canvas; preserve original artwork instead of recreating it as SVG.
