# V1 browser tests

End-to-end tests and screenshots for [`v1-prototype/`](../../v1-prototype/). They are kept outside the site folder so they are never deployed with it.

Requirements: Node.js 22.12+, Python 3 (for the local server), and Google Chrome or Chromium. Set `CHROME_PATH` if Chrome isn't in a standard location.

```bash
npm install            # once
npm test               # runs e2e.mjs
npm run screenshots    # saves desktop + mobile screenshots to ./screenshots/
npm run screenshots:readme   # rebuilds the four README images in docs/screenshots/
npm run photos         # checks the sample listing photos (see v1-prototype/assets/listings/README.md)
npm run photos:optimize -- <folder>   # resizes photos, strips metadata, saves them with their MANIFEST names
                                      # add --map=photo-sources.json for files not named by listing ID
npm run photos:credits # rebuilds v1-prototype/credits.html from assets/listings/CREDITS.md
```

`sample-listings.baseline.json` records the 24 sample listings' IDs, titles, descriptions, and photo file names. `npm test` and `npm run photos` fail if any of them change.

`npm test` (335 checks) covers:

- public browsing and the details page of every sample listing, and the sample data matching its baseline
- the Photo credits page (public, linked in every footer, all 24 photos with their licenses) and every sample listing's own photo on the homepage, details pages, search results, Favorites, and related listings, plus the "No photo" placeholder for student listings without one
- keyword search, all 8 categories, price ranges and invalid prices, free items, condition, pickup area, course code, combined filters, filter chips, and Clear all
- sorting by suggested order, newest, and price
- shared and refreshed filtered URLs, and Back/Forward
- favorites from card hearts and the details page, and guests being asked to log in and returned
- the "simulated sign-in, never use your NetID password" notice on login and sign-up, sign-up and login validation, safe return-after-login, logout, sessions, and access rules
- creating listings with and without a photo, listings saved before V1.2, and deleting listings
- the details page layout, related listings (same category, never the current item), and "Back to listings" returning to the filtered results
- the sell form: pickup landmark checks, the course code section, photo preview/replace/remove, the preview step, and duplicate-submission protection
- editing: prefilled fields, price/description/landmark/photo changes, ID, owner, date, and favorites kept, no duplicates, Cancel and the unsaved-changes prompts, persistence after refresh
- editing refused for sample listings, other accounts' listings, unknown IDs, and logged-out visitors
- 44 px favorite hearts with a visible keyboard focus ring
- layouts at 320, 390, 768, 1024, and 1440 px for guest and signed-in pages: no sideways scrolling, column counts, listings visible near the top; details stacking and photo size, the edit form, the preview, and My Listings card buttons
- no JavaScript errors, broken resources, or external requests

Rarely, Chrome swaps a page's frame while Puppeteer starts a page load, and Puppeteer reports "Navigating frame was detached". Plain page loads that hit exactly this error are retried once and listed at the end of the run; no check is skipped.

Expected counts come from the sample data in `v1-prototype/js/data.js`; they are listed at the top of `e2e.mjs`. Every run uses a fresh browser profile and fictional demo accounts.
