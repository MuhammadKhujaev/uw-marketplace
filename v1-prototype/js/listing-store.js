// listing-store.js — where student-created listings are saved (owner: Muhammad Khujaev).
//
// Shared helper so every page reads listings the same way:
//   - create-listing.html saves new listings with addUserListing()
//   - my-listings.html shows them with getListingsByOwner() and removes
//     one with deleteUserListing()
//   - create-listing.html?edit=<id> changes one with updateUserListing()
//   - the homepage / search / details pages can use getAllListings() and
//     findListingById() to show sample listings AND student listings together.
//
// Load AFTER js/catalog.js and js/data.js (which defines window.marketplaceListings).
//
// The sample listings in data.js are never changed. Student listings live
// in their own localStorage key and use ids like "user-lx2k9q-7f3a", which can
// never clash with the numeric sample ids.

const USER_LISTINGS_KEY = "uwmUserListings";

// A listing must have these basics to be shown anywhere.
function isValidListing(listing) {
    return listing !== null && typeof listing === "object" &&
        (typeof listing.id === "string" || typeof listing.id === "number") &&
        typeof listing.title === "string" &&
        typeof listing.price === "number" && Number.isFinite(listing.price) &&
        typeof listing.category === "string" &&
        typeof listing.pickupArea === "string";
}

// Reads the saved array exactly as stored (or [] if missing or unreadable).
function readUserListingsRaw() {
    try {
        const saved = JSON.parse(localStorage.getItem(USER_LISTINGS_KEY));
        return Array.isArray(saved) ? saved : [];
    } catch (error) {
        return [];
    }
}

// Student listings saved before V1.2 used older category names ("Textbooks/Books")
// and only a createdAt date. This gives every listing the current shape for display;
// the saved data itself is not rewritten.
function normalizeUserListing(listing) {
    return Object.assign({}, listing, {
        category: typeof normalizeCategoryId === "function" ? normalizeCategoryId(listing.category) : listing.category,
        postedAt: listing.postedAt || listing.createdAt || ""
    });
}

// All usable student-created listings (damaged entries are skipped).
function getUserListings() {
    return readUserListingsRaw().filter(isValidListing).map(normalizeUserListing);
}

// Adds one listing and saves. Throws if the browser's storage is full,
// so the caller can show a friendly message.
function addUserListing(listing) {
    const listings = readUserListingsRaw();
    listings.push(listing);
    localStorage.setItem(USER_LISTINGS_KEY, JSON.stringify(listings));
}

// One student's listings, newest first. ownerEmail must already be normalized.
function getListingsByOwner(ownerEmail) {
    return getUserListings()
        .filter(function (listing) { return listing.ownerEmail === ownerEmail; })
        .sort(function (a, b) {
            // ISO dates like "2026-12-02T18:30:00.000Z" sort correctly as text
            return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
        });
}

// Removes ONE listing, but only if it belongs to ownerEmail.
// Every other saved entry is kept exactly as it was.
// Returns true if something was removed.
function deleteUserListing(id, ownerEmail) {
    const listings = readUserListingsRaw();
    const remaining = listings.filter(function (listing) {
        const isTarget = listing !== null && typeof listing === "object" &&
            String(listing.id) === String(id) && listing.ownerEmail === ownerEmail;
        return !isTarget;
    });
    if (remaining.length === listings.length) {
        return false; // Not found, or not this student's listing
    }
    localStorage.setItem(USER_LISTINGS_KEY, JSON.stringify(remaining));
    return true;
}

// The fields a student may change when editing. Everything else (id, ownerEmail,
// seller, createdAt / postedAt) is kept exactly as it was first saved.
const EDITABLE_LISTING_FIELDS = [
    "title", "price", "category", "condition", "courseCode",
    "pickupArea", "pickupSpot", "description", "image"
];

// Can this student edit this listing? Sample listings from data.js never;
// student listings only when ownerEmail matches.
// NOTE: this is a browser-local check for a classroom demo. Anyone can change
// localStorage with the developer tools, so it is NOT real authorization.
// A real version needs the server to check ownership (see docs/v2-requirements.md).
function canEditListing(listing, ownerEmail) {
    return Boolean(listing) && !listing.isSample && typeof ownerEmail === "string" &&
        ownerEmail !== "" && listing.ownerEmail === ownerEmail;
}

// Changes ONE listing in place, only if it belongs to ownerEmail.
// The saved entry keeps its position, id, owner, and posting date; updatedAt is set.
// Returns the updated listing (normalized for display), or null if it wasn't found
// or isn't this student's. Throws if storage is full, like addUserListing().
function updateUserListing(id, ownerEmail, changes) {
    const listings = readUserListingsRaw();
    const index = listings.findIndex(function (listing) {
        return listing !== null && typeof listing === "object" &&
            String(listing.id) === String(id) && listing.ownerEmail === ownerEmail;
    });
    if (index === -1) {
        return null;
    }

    const original = listings[index];
    const updated = Object.assign({}, original);
    EDITABLE_LISTING_FIELDS.forEach(function (field) {
        if (Object.prototype.hasOwnProperty.call(changes, field)) {
            updated[field] = changes[field];
        }
    });
    // Never changed by an edit, whatever "changes" contains:
    updated.id = original.id;
    updated.ownerEmail = original.ownerEmail;
    updated.seller = original.seller;
    updated.createdAt = original.createdAt;
    if (original.postedAt) {
        updated.postedAt = original.postedAt;
    }
    updated.updatedAt = new Date().toISOString();

    listings[index] = updated;
    localStorage.setItem(USER_LISTINGS_KEY, JSON.stringify(listings));
    return normalizeUserListing(updated);
}

// Student listings (newest first) followed by the sample listings, as one array.
function getAllListings() {
    const samples = Array.isArray(window.marketplaceListings) ? window.marketplaceListings : [];
    const studentListings = getUserListings().sort(function (a, b) {
        return String(b.createdAt || "").localeCompare(String(a.createdAt || ""));
    });
    return studentListings.concat(samples);
}

// Finds one listing by id. Works with "3" from a URL or the number 3.
function findListingById(id) {
    return getAllListings().find(function (listing) {
        return String(listing.id) === String(id);
    });
}
