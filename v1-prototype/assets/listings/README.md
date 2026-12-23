# Sample listing photos

Photos for the fictional sample listings in `js/data.js`. All 24 are in place (V1.4). `tests/v1/photo-sources.json` records which original file each one came from.

## Adding photos

1. Put the original photos in any folder outside this repository, named so they start with the listing ID: `02.jpg`, `2 calculator.png`, or `sample-02-anything.webp` all mean listing 2. See [`MANIFEST.md`](MANIFEST.md) for which item each ID is.
2. From `tests/v1/`, run `npm run photos:optimize -- <that folder>` (or add `--map=photo-sources.json` when the files aren't named by ID). JPG, PNG, WebP, and AVIF are converted to real JPEGs. Each photo is fitted inside a 4:3 frame of at most 1200 × 900 px and padded, never cropped, using its own background colour or light grey, saved as a JPEG under 250 KB with its file name from `MANIFEST.md`, and stripped of all metadata, including camera GPS location. Add `--out=<folder>` to try it somewhere else first, or `--force` to replace a photo already here.
3. In `js/data.js`, set that listing's `imageFile` to the file name, for example `imageFile: "sample-02-ti84-plus-ce-calculator.jpg"`.
4. Add a line for the photo in `CREDITS.md`, then run `npm run photos:credits` to rebuild the site's Photo credits page (`credits.html`).
5. Run `npm run photos` to check everything (file present, size, dimensions, no metadata, credited, and IDs, titles, and descriptions unchanged), then `npm test`.

A listing with `imageFile: ""` shows the neutral "No photo" placeholder. iPhone HEIC photos need to be exported as JPEG first.

## Photo guidelines

- **Shape:** 4:3 landscape (for example 1200 × 900 px). Cards crop to 4:3, and the details page shows the whole photo.
- **Format:** JPG or WebP.
- **Size:** under 250 KB each.
- **Subject:** the item itself, matching its title, on a plain background. No people, faces, or personal information.
- **Rights:** only photos you took yourself or that are licensed for reuse, credited in `CREDITS.md`.

## File naming

`sample-<two-digit id>-<short-name>.<ext>`, lowercase, hyphens only. Examples: `sample-01-cs300-java-textbooks.jpg`, `sample-02-ti84-plus-ce-calculator.jpg`.
