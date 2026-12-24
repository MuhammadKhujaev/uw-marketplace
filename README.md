# UW Marketplace

A campus marketplace where UW–Madison students can buy and sell textbooks, electronics, furniture, and dorm essentials with each other.

This repository holds **V1**, a complete frontend prototype that began as a CS571 (Building User Interfaces) class project. It also reserves space for **V2**, a planned full-stack version.

**Live demo:** [muhammadkhujaev.github.io/uw-marketplace/v1-prototype](https://muhammadkhujaev.github.io/uw-marketplace/v1-prototype/) (hosted on GitHub Pages; see [docs/deployment.md](docs/deployment.md)). Sign-in is simulated, so use made-up details and never a real NetID password.

## Screenshots

| Desktop | Mobile |
| --- | --- |
| <img src="docs/screenshots/home-desktop.png" alt="Homepage on desktop: category sidebar, filters, and a grid of listings with photos" width="560"> | <img src="docs/screenshots/home-mobile.png" alt="Homepage on mobile: category strip, Filters button, and two listings per row" width="220"> |
| <img src="docs/screenshots/details-desktop.png" alt="Listing details on desktop: photo beside the price, condition, pickup area, and seller" width="560"> | <img src="docs/screenshots/details-mobile.png" alt="Listing details on mobile: photo above the listing details" width="220"> |

## Features

- **Browse without an account:** search, 8 categories, price range, free items, condition, pickup area, and course code filters, with sorting. Filters are kept in the URL, so links can be shared and Back/Forward works.
- **Listing details:** photo, price, condition, pickup area and public landmark, course, seller name, and related listings from the same category.
- **Selling:** create a listing with an optional photo, preview it before posting, then edit or delete it from My Listings. Unsaved changes are protected.
- **Favorites:** save listings with a heart on any card. Guests are asked to log in and returned to where they were.
- **Accessible and responsive:** keyboard support, visible focus, labelled controls, 44 px touch targets, and layouts from 320 px phones to wide desktops.

## Technologies

- HTML, CSS (custom properties, Grid, Flexbox), and plain JavaScript, with no frameworks and no build step
- Browser APIs: Web Crypto (PBKDF2 password hashing), `localStorage` / `sessionStorage`, History API, `<dialog>`, canvas (photo resizing)
- Testing: Node.js and Puppeteer driving headless Chrome

## V1 and V2

| | V1: prototype (this repository) | V2: full-stack app (planned) |
| --- | --- | --- |
| Status | Complete | Not started |
| Data | Stored in the visitor's browser | Server and database |
| Accounts | Simulated `@wisc.edu` sign-up and login | Real authentication with verified `@wisc.edu` accounts |
| Guests | Browse, search, filter, view details | The same, plus public seller profiles, sharing, and reporting |
| Signed-in students | Sell, edit, and delete listings; save favorites | The same, plus messaging, reservations, transactions, and reviews |

V2 requirements: [docs/v2-requirements.md](docs/v2-requirements.md).

## Run V1 locally

```bash
git clone https://github.com/MuhammadKhujaev/uw-marketplace.git
cd uw-marketplace/v1-prototype
python3 -m http.server 8000
# open http://localhost:8000
```

A local web server is needed (rather than opening the HTML file directly) because password hashing uses Web Crypto, which browsers allow only on `http://localhost` or `https://`. More detail: [v1-prototype/README.md](v1-prototype/README.md).

## Testing

An automated browser test suite of **335 checks**, all passing, covers browsing, search and filters, URL state, accounts and access rules, favorites, creating, previewing, editing, and deleting listings, photos, accessibility, and layouts at 320, 390, 768, 1024, and 1440 px. Run it with `cd tests/v1 && npm install && npm test`. Details: [tests/v1/README.md](tests/v1/README.md).

## Known limitations (V1)

- **Simulated accounts.** There is no real UW–Madison login, email verification, or password recovery. Never use a real NetID password.
- **Browser-only data.** Accounts, listings, and favorites stay in one browser, and a login lasts for the current tab. Ownership checks run in the browser and are not real security.
- **No messaging, reservations, or payments.** These are planned for V2.
- **Sample photos.** Only 4 of the 24 sample listing photos have a verified license (see [credits](v1-prototype/assets/listings/CREDITS.md)).

## Team and credits

V1 was designed and built for CS571 at UW–Madison by **Muhammad Khujaev** (accounts, selling, and listing management) and **Aqil Salehi** (marketplace, item details, and favorites). The original class repository was hosted on UW–Madison's GitLab. This repository is a separate, later-polished copy. Full attribution is in [v1-prototype/README.md](v1-prototype/README.md#team).

Sample listings are fictional. Photo sources and licenses are listed in [CREDITS.md](v1-prototype/assets/listings/CREDITS.md) and on the site's Photo credits page. UW Marketplace is a student project and is not affiliated with or endorsed by the University of Wisconsin–Madison.
