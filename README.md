# UW Marketplace

UW Marketplace is a place for UW–Madison students to buy and sell textbooks, electronics, furniture, and other items with each other.

This repository holds two versions of the project.

| Folder | What it is | Status |
| --- | --- | --- |
| [`v1-prototype/`](v1-prototype/) | The original CS571 (Building User Interfaces) class project: a frontend-only demo in plain HTML, CSS, and JavaScript. | Working prototype, being visually polished |
| [`v2-app/`](v2-app/) | A full-stack version meant for real use, with a real backend, database, and authentication. | Not started |

## V1: Frontend prototype

V1 is a classroom prototype. It has no server: accounts, sessions, favorites, and student-created listings are kept in the browser's `localStorage` and `sessionStorage`. The sample listings are fictional.

Run it from a local web server. Password hashing uses the browser's Web Crypto API, which only works on `http://localhost` or `https://`:

```bash
cd v1-prototype
python3 -m http.server 8000
# then open http://localhost:8000
```

Anyone can browse, search, filter, and view listings without an account. Logging in with a demo `@wisc.edu` account unlocks favorites, selling, and managing your listings.

See [`v1-prototype/README.md`](v1-prototype/README.md) for features, access rules, file structure, and team attribution.

### Testing V1

Browser tests are in [`tests/v1/`](tests/v1/). They start their own local server and drive your installed Google Chrome (set `CHROME_PATH` if Chrome is somewhere unusual). Python 3 and Node.js 18+ are required.

```bash
cd tests/v1
npm install            # once
npm test               # end-to-end tests
npm run screenshots    # desktop + mobile screenshots into tests/v1/screenshots/
```

The tests only use fictional demo accounts, in a fresh browser profile each run.

## V2: Full-stack application

`v2-app/` is reserved for the full-stack version. It is empty for now. Its stack and setup will be documented here once work begins.

Agreed requirements for V2, including who can do what as a guest versus a verified `@wisc.edu` user, are in [`docs/v2-requirements.md`](docs/v2-requirements.md).

## Credits

V1 was built for CS571 at UW–Madison by Muhammad Khujaev and Aqil Salehi. The original class repository was hosted on UW–Madison's GitLab and deployed with GitLab Pages. This repository is a separate copy and is not connected to that deployment.
