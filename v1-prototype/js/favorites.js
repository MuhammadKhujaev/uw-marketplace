/*
 * Favorites page (owner: Aqil Salehi).
 * Lists the logged-in student's saved listings. The heart on each card removes it.
 * Cards come from createProductCard() in js/listing-ui.js.
 */

function initializeFavorites() {
    const grid = document.getElementById("favorites-grid");
    const count = document.getElementById("favorites-count");
    const empty = document.getElementById("favorites-empty");

    function renderFavorites() {
        const favoriteIds = getFavoriteListingIds();

        // Listings deleted since they were saved are skipped.
        const listings = favoriteIds
            .map(function (id) {
                return findListingById(id);
            })
            .filter(function (item) {
                return item !== undefined;
            });

        grid.replaceChildren();

        listings.forEach(function (item) {
            grid.appendChild(createProductCard(item, {
                onFavoriteChange: function (saved) {
                    if (!saved) {
                        // Unsaving here removes the card; keep focus on the page.
                        renderFavorites();
                        document.getElementById("favorites-heading").focus();
                    }
                }
            }));
        });

        count.textContent = listings.length +
            (listings.length === 1
                ? " saved listing"
                : " saved listings");

        grid.hidden = listings.length === 0;
        empty.hidden = listings.length > 0;
    }

    renderFavorites();
}

if (document.readyState === "loading") {
    document.addEventListener(
        "DOMContentLoaded",
        initializeFavorites
    );
} else {
    initializeFavorites();
}
