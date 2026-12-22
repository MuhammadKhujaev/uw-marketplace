# UW Marketplace V2 — Requirements

Requirements agreed for the full-stack version in `v2-app/`. Implementation has not started yet.

## Access model

V2 is publicly browsable. Visitors do not need to register or verify a university email to look around. Any action that creates content, involves another user, or moves money or items requires a verified `@wisc.edu` account.

### Guests (no account required)

Guests can:

- Browse listings
- Search listings
- Filter listings
- View listing details
- View public seller profiles
- Share listings
- Report suspicious listings, profiles, or other content

### Verified UW users (`@wisc.edu` email, verified)

Only users whose `@wisc.edu` email address has been verified can:

- Create listings
- Save favorites
- Send messages
- Reserve items
- Complete transactions
- Leave reviews

### Implications for the design

- Pages for browsing, search, listing details, and seller profiles must work without a session, so links shared outside the app open for anyone.
- Public seller profiles must not expose private data such as full email addresses.
- Reporting is available to guests, so it needs abuse protection (for example rate limiting or CAPTCHA) and a moderation queue.
- Members-only actions must be enforced on the server, not only hidden in the interface. A guest who tries one should be prompted to sign in or verify, and then returned to what they were doing.
- An unverified account should be treated like a guest until its `@wisc.edu` address is verified.

## Relation to V1

V1 already follows the same browsing model: since V1.1, a first-time visitor lands on the homepage and can browse, search, filter, and view details without an account, while Favorites, selling, and My Listings require a login. V1 has no seller profiles, sharing, reporting, messaging, reservations, transactions, or reviews; those are new in V2.

Since V1.3, students can edit their own listings in V1. V1's ownership checks run only in the browser and can be bypassed through browser storage. In V2, the server must enforce that only a listing's verified owner can edit or delete it.
