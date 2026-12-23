# UW Marketplace — V1 Prototype

A frontend prototype of a marketplace where UW–Madison students can buy and sell textbooks, electronics, furniture, and other items. Built for CS571 (Building User Interfaces) from our eight low-fidelity Figma screens.

This folder is V1 of the [UW Marketplace repository](../README.md). The full-stack version will live in `../v2-app/`.

## Technologies

- HTML
- CSS
- JavaScript (plain, no frameworks)

No backend, database, build step, or external dependencies.

## Features

- Public browsing: anyone can open the homepage, search, filter, and view item details without an account
- 24 fictional sample listings across 8 categories, each with a photo
- Search box in the header on every page
- Homepage sidebar (a category strip and a Filters panel on small screens) with:
  category, price range, free items, condition, pickup area, and course code
- Sorting: suggested, newest, lowest price, highest price
- Removable chips for every active filter, plus Clear all
- Filters and sorting live in the URL, so refresh, Back/Forward, and shared links keep them
- Save/remove heart on every product card (guests are asked to log in and brought back)
- Favorites, saved separately for each account
- Login and sign-up (only `@wisc.edu` email addresses accepted), returning you to the page you were on
- Item details: photo, price, condition, pickup area and optional landmark, course code, posting date, seller name (never an email), description, and up to 4 related listings from the same category
- "Back to listings" returns to the exact search and filters you came from, even after following related listings
- Create a listing, with an optional photo (preview, replace, remove), an optional public pickup landmark, and an optional course code
- Preview a listing before it is posted; "Back to editing" keeps everything entered
- Edit your own listings with the same form; the listing keeps its ID, link, owner, and posting date
- Leaving the form with unsaved changes asks first
- View, edit, and delete your own listings from My Listings
- Logout with confirmation

## Who can do what

| | Visitor or guest | Logged-in student |
| --- | --- | --- |
| Browse, search, filter, view details | Yes | Yes |
| Save favorites | No (asked to log in, then returned) | Yes |
| Sell an item (shown to everyone in the header) | No (asked to log in, then returned) | Yes |
| View, edit, and delete own listings | No (redirected to login) | Yes (only their own) |
| Edit sample listings or other students' listings | No | No |

Access rules live in `PAGE_ACCESS` in `js/auth-guard.js`. Edit ownership is checked by `canEditListing()` and `updateUserListing()` in `js/listing-store.js`.

> **Ownership checks are a browser-only simulation.** V1 has no server, so everything (accounts, the login, and every listing) lives in this browser's storage, and anyone can change it with the developer tools. The checks stop the interface from editing listings that are not yours. They are not real authorization. A real version must check ownership on the server ([V2 requirements](../docs/v2-requirements.md)).

A login lasts for the current browser tab (`sessionStorage`): it survives a refresh but not a new tab or a browser restart.

## Running locally

Run a local web server from this folder:

```bash
python3 -m http.server 8000
```

Then visit `http://localhost:8000`.

Use a server rather than opening `index.html` straight from disk. Sign-up and login hash passwords with the browser's Web Crypto API, which is only guaranteed to work on `http://localhost` or `https://`.

## Homepage URL parameters

| Parameter | Example | Meaning |
| --- | --- | --- |
| `q` | `q=desk lamp` | Keyword search (every word must match) |
| `category` | `category=bicycles` | One category id from `js/catalog.js` |
| `min`, `max` | `min=10&max=50` | Price range in dollars; invalid values are ignored |
| `free` | `free=1` | Free items only |
| `condition` | `condition=new,like-new` | One or more conditions |
| `pickup` | `pickup=near-campus` | `on-campus`, `near-campus`, or `off-campus` |
| `course` | `course=MATH 221` | Course code (spaces optional) |
| `sort` | `sort=price-asc` | `newest`, `price-asc`, `price-desc`; omitted = suggested |

## Categories

Textbooks and course materials · Electronics · Furniture · Dorm and household essentials · School supplies · Bicycles · Clothing and accessories · Other. They are defined once in `js/catalog.js`. Listings saved in a browser before V1.2 with the old category names are shown under the matching new category automatically.

## Sample listing photos

Each of the 24 sample listings has a photo in `assets/listings/`, named as in [`assets/listings/MANIFEST.md`](assets/listings/MANIFEST.md) and set through `imageFile` in `js/data.js`. Photos are JPEGs of at most 1200 × 900 px and under 250 KB, padded to 4:3 so cards never crop the product, with all metadata removed. Student listings without a photo still show the neutral "No photo" placeholder.

**Photo permissions:** only 4 of the 24 photos have a verified license (listings 8 and 24 from Pexels; listings 3 and 12 from Wikimedia Commons under CC BY-SA 4.0, which requires credit). The other 20 are marked "Unknown, not verified" in [`assets/listings/CREDITS.md`](assets/listings/CREDITS.md). Confirm permission or replace them before publishing the site. Credits are shown on the site's Photo credits page (`credits.html`, linked in every footer). To replace or add photos, see [`assets/listings/README.md`](assets/listings/README.md).

## Tests

Browser tests live outside this folder, in [`../tests/v1/`](../tests/v1/), so they are never deployed with the site. See the root README for how to run them.

## Deployment

The original class version was deployed with GitLab Pages from UW–Madison's GitLab. That configuration (`.gitlab-ci.yml`) was not carried over to this repository, and this copy is not currently deployed. Because V1 is static, it can be hosted on any static host (for example GitHub Pages) by publishing this folder as-is.

## File structure

```text
v1-prototype/
├── index.html            # Homepage: listings, search, filters
├── search.html           # Redirects to the homepage search
├── details.html          # Item details
├── favorites.html        # Favorites
├── login.html            # Login, Join as Guest, Logout
├── signup.html           # Sign up
├── create-listing.html   # Create listing; ?edit=<id> edits your own listing
├── my-listings.html      # My listings
├── credits.html          # Photo credits (built from assets/listings/CREDITS.md; linked in every footer)
├── css/
│   ├── style.css          # Design system (tokens, header, buttons, forms, cards) + homepage and details
│   ├── accounts.css       # Login and sign-up
│   ├── listings.css       # Create listing and my listings
│   └── confirm-dialog.css # Logout and delete confirmation dialogs
├── js/
│   ├── catalog.js         # Categories, conditions, pickup areas (shared by data, form, filters)
│   ├── auth-guard.js      # Session state, page access rules, navigation
│   ├── accounts.js        # Simulated sign-up and login (PBKDF2 password verifier)
│   ├── data.js            # 24 fictional sample listings (photos set with imageFile)
│   ├── listing-store.js   # Saving, reading, updating, and deleting student-created listings
│   ├── listing-ui.js      # Shared price/date format, photo placeholder, product card, favorite heart
│   ├── listings.js        # Create / edit listing (preview, photo, landmark) and my listings pages
│   ├── marketplace.js     # Homepage search, filters, sorting, URL state
│   ├── details.js         # Item details page
│   ├── favorites-store.js # Per-account favorites storage
│   └── favorites.js       # Favorites page
├── assets/
│   ├── favicon.svg
│   └── listings/          # 24 sample listing photos, plus README, MANIFEST (file names), CREDITS
└── README.md
```

## Team

Built by **Muhammad Khujaev** and **Aqil Salehi** for CS571 at UW–Madison.

**Aqil Salehi — Marketplace**
- Homepage, search, and filters (`index.html`, `search.html`, `js/marketplace.js`, `js/data.js`)
- Item details (`details.html`, `js/details.js`)
- Favorites (`favorites.html`, `js/favorites.js`, `js/favorites-store.js`)

**Muhammad Khujaev — Accounts and Selling**
- Login, sign-up, guest access, and logout (`login.html`, `signup.html`, `js/accounts.js`, `js/auth-guard.js`, `css/accounts.css`)
- Create listing and my listings (`create-listing.html`, `my-listings.html`, `js/listings.js`, `js/listing-store.js`, `css/listings.css`)
- Confirmation dialogs (`css/confirm-dialog.css`)

**Shared**
- `css/style.css`, `README.md`, and final integration and testing

Later polish in this repository (V1.1 design system, navigation, and public browsing; V1.2 marketplace filters, sorting, product cards, and the expanded sample data; V1.3 item details, listing preview, and listing editing; V1.4 sample listing photos) built on this work without changing the original features.

## Note

This is a classroom prototype. Login, sign-up, and listings are **simulated** in the browser. There is no real UW–Madison authentication and no data is stored on a server. All sample listings are fictional. Do not enter real passwords.
