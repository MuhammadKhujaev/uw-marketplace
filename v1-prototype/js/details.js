/*
 * Item details page (owner: Aqil Salehi).
 * Shows one listing from details.html?id=..., its Save to Favorites button,
 * and a few other listings from the same category.
 * Uses formatPrice(), createListingImage(), createProductCard() and
 * getLastBrowseUrl() from js/listing-ui.js.
 */

const RELATED_LISTINGS_MAX = 4;

// Other listings in the same category, never the one being shown.
// Newest first, so recent student listings come before older samples.
function getRelatedListings(listing, limit) {
    return getAllListings()
        .filter(function (other) {
            return other.category === listing.category && String(other.id) !== String(listing.id);
        })
        .sort(function (a, b) {
            return String(b.postedAt || "").localeCompare(String(a.postedAt || ""));
        })
        .slice(0, limit);
}

// "Back to listings" returns to the search and filters the visitor last used on the
// homepage (remembered for this tab), or to the homepage page they came from.
function setupBackLink() {
    const backLink = document.querySelector(".back-link");
    const lastBrowse = getLastBrowseUrl();
    if (lastBrowse) {
        backLink.href = lastBrowse;
        return;
    }
    if (document.referrer) {
        const from = new URL(document.referrer);
        const page = from.pathname.split("/").pop() || "index.html";
        if (from.origin === window.location.origin && page === "index.html" && isSafeBrowseQuery(from.search)) {
            backLink.href = "index.html" + from.search;
        }
    }
}

function renderRelatedListings(listing) {
    const section = document.getElementById("related-listings");
    const related = getRelatedListings(listing, RELATED_LISTINGS_MAX);
    if (related.length === 0) {
        section.hidden = true;
        return;
    }

    const categoryLabel = getCategoryLabel(listing.category);
    document.getElementById("related-heading").textContent = "More in " + categoryLabel;

    const seeAll = document.getElementById("related-see-all");
    seeAll.href = "index.html?category=" + encodeURIComponent(listing.category);
    seeAll.setAttribute("aria-label", "See all listings in " + categoryLabel);

    const grid = document.getElementById("related-grid");
    grid.replaceChildren();
    related.forEach(function (other) {
        grid.appendChild(createProductCard(other, { headingLevel: "h3" }));
    });
    section.hidden = false;
}

function initializeListingDetails() {
    const params = new URLSearchParams(window.location.search);
    const listingId = params.get("id");

    const detailSection = document.getElementById("listing-detail");
    const errorSection = document.getElementById("details-error");

    setupBackLink();

    const listing = listingId !== null
        ? findListingById(listingId)
        : null;

    if (!listing) {
        errorSection.hidden = false;
        return;
    }

    function setText(id, value) {
        document.getElementById(id).textContent = value;
    }

    // Shows an optional row (landmark, course, date) only when there is a value.
    function setOptionalRow(id, value) {
        if (value) {
            setText(id, value);
            document.getElementById(id + "-row").hidden = false;
        }
    }

    setText("detail-title", listing.title);
    setText("detail-price", formatPrice(listing.price));
    document.getElementById("detail-price").classList.toggle("is-free", Number(listing.price) === 0);
    setText("detail-condition", listing.condition || "Not specified");
    setText("detail-pickup", listing.pickupArea || "Not specified");
    // Only the seller's display name is shown, never their email address.
    setText("detail-seller", listing.seller || "UW Student");
    setText("detail-description", listing.description || "No description provided.");

    const categoryLink = document.getElementById("detail-category");
    categoryLink.textContent = getCategoryLabel(listing.category);
    categoryLink.href = "index.html?category=" + encodeURIComponent(listing.category);

    setOptionalRow("detail-landmark", listing.pickupSpot);
    setOptionalRow("detail-course", listing.courseCode);
    setOptionalRow("detail-posted", formatListingDate(listing.postedAt));

    // Fictional sample listings from js/data.js are labelled as such.
    document.getElementById("detail-sample-note").hidden = !listing.isSample;

    document.getElementById("detail-image").appendChild(
        createListingImage(listing, {
            className: "listing-image-contain",
            alt: listing.title
        })
    );

    document.title = listing.title + " | UW Marketplace";

    renderRelatedListings(listing);

    const user = getCurrentUser();
    const favoriteButton = document.getElementById("favorite-button");

    // The student who posted this listing can edit it. (A browser-only check for this
    // demo; create-listing.html checks ownership again before showing the form.)
    if (user && canEditListing(listing, normalizeEmail(user.email))) {
        const editLink = document.getElementById("detail-edit-link");
        editLink.href = "create-listing.html?edit=" + encodeURIComponent(listing.id);
        editLink.hidden = false;
    }

    // Guests may view details, but Favorites is only for logged-in students
    // (getCurrentUser comes from js/auth-guard.js). After logging in they
    // come straight back to this listing.
    if (!user) {
        const loginLink = document.createElement("a");
        loginLink.href = "login.html?notice=save-favorite&next=" +
            encodeURIComponent("details.html?id=" + listing.id);
        loginLink.className = "btn btn-secondary detail-favorite-button";
        loginLink.textContent = "Log in to save favorites";
        favoriteButton.replaceWith(loginLink);

        detailSection.hidden = false;
        return;
    }

    function updateFavoriteButton() {
        const saved = isFavoriteListing(listing.id);

        favoriteButton.textContent = saved
            ? "Saved to Favorites"
            : "Save to Favorites";

        favoriteButton.setAttribute("aria-pressed", String(saved));
    }

    favoriteButton.addEventListener("click", function () {
        try {
            toggleFavoriteListing(listing.id);
            updateFavoriteButton();
        } catch (error) {
            alert("Could not save your favorite. Please try again.");
        }
    });

    // Coming back with the Back button: favorites may have changed on another page.
    window.addEventListener("pageshow", function (event) {
        if (event.persisted) {
            updateFavoriteButton();
            renderRelatedListings(listing);
        }
    });

    updateFavoriteButton();
    detailSection.hidden = false;
}

if (document.readyState === "loading") {
    document.addEventListener(
        "DOMContentLoaded",
        initializeListingDetails
    );
} else {
    initializeListingDetails();
}
