# Deploying V1

V1 is a static site, with no build step and no server code. Every path in it is relative, so it works from a sub-folder URL such as GitHub Pages.

**Current deployment:** <https://muhammadkhujaev.github.io/uw-marketplace/v1-prototype/>, served by GitHub Pages from `main`, root folder.

## Before publishing

- **Photo permissions.** Only 4 of the 24 sample listing photos have a verified license. Making the repository or the site public publishes all of them. See [`v1-prototype/assets/listings/CREDITS.md`](../v1-prototype/assets/listings/CREDITS.md), and confirm permission for or replace every photo marked "Unknown, not verified".
- **Repository visibility.** GitHub Pages on a free account only serves public repositories.

## GitHub Pages

1. On GitHub, open the repository's **Settings → Pages**.
2. Under **Build and deployment**, set **Source** to "Deploy from a branch", choose branch **main** and folder **/ (root)**, then **Save**.
3. Wait for the deployment to finish. It appears under the **Actions** tab.
4. Open `https://<user>.github.io/uw-marketplace/v1-prototype/`. The `/uw-marketplace/` address shows this repository's README, not the app.
5. Check browsing, a details page, sign-up and login, and the Photo credits page. Pages serves over `https://`, which the simulated password hashing (Web Crypto) requires.

After changing photo credits, rebuild the credits page before deploying: `cd tests/v1 && npm run photos:credits`.
