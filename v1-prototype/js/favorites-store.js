// Favorites are saved per account: each logged-in student has their own key,
// e.g. "uwmFavorites:bucky@wisc.edu" -> ["2", "user-lx2k9q-7f3a"].
// getCurrentUser() comes from js/auth-guard.js. Guests have no favorites.
const FAVORITES_KEY_PREFIX = "uwmFavorites:";

// The storage key for the logged-in student, or "" for guests/visitors.
function getFavoritesKey() {
    const user = getCurrentUser();
    return user ? FAVORITES_KEY_PREFIX + user.email : "";
}

function getFavoriteListingIds() {
    const key = getFavoritesKey();

    if (!key) {
        return [];
    }

    try {
        const saved = JSON.parse(localStorage.getItem(key));

        if (!Array.isArray(saved)) {
            return [];
        }

        return [...new Set(
            saved
                .filter(id => typeof id === "string" || typeof id === "number")
                .map(String)
        )];
    } catch (error) {
        return [];
    }
}

function isFavoriteListing(id) {
    return getFavoriteListingIds().includes(String(id));
}

// Adds or removes one listing. Returns true if it is now a favorite.
function toggleFavoriteListing(id) {
    const key = getFavoritesKey();

    if (!key) {
        return false; // Guests cannot save favorites
    }

    const favorites = getFavoriteListingIds();
    const listingId = String(id);

    const updated = favorites.includes(listingId)
        ? favorites.filter(favoriteId => favoriteId !== listingId)
        : [...favorites, listingId];

    localStorage.setItem(key, JSON.stringify(updated));

    return updated.includes(listingId);
}
