// listing-ui.js — shared building blocks for showing a listing.
//
// Used by: index.html, details.html, favorites.html, create-listing.html, my-listings.html
// Every page shows prices, photos, dates, and product cards the same way through these helpers.
// Everything is built with textContent / DOM methods, never innerHTML.
//
// Optional helpers from other files (checked before use, so pages that don't load them still work):
//   auth-guard.js      getCurrentUser(), getCurrentPageName()
//   favorites-store.js isFavoriteListing(), toggleFavoriteListing()

// 12 -> "$12", 12.5 -> "$12.50", 0 -> "Free"
function formatPrice(price) {
    const amount = Number(price);
    if (!Number.isFinite(amount)) {
        return "";
    }
    if (amount === 0) {
        return "Free";
    }
    return Number.isInteger(amount) ? "$" + amount : "$" + amount.toFixed(2);
}

// "2026-12-02T18:30:00.000Z" -> "Dec 2, 2026" (or "" if the date is missing or broken)
function formatListingDate(isoText) {
    const date = new Date(isoText);
    if (!isoText || isNaN(date.getTime())) {
        return "";
    }
    return date.toLocaleDateString("en-US", { month: "short", day: "numeric", year: "numeric" });
}

// Where to meet: the approximate spot for sample listings ("Near Union South"),
// or the general pickup area for listings students create ("On Campus").
function getPickupText(listing) {
    return listing.pickupSpot || listing.pickupArea || "";
}

// A 4:3 photo box. Shows a neutral "No photo" placeholder when the listing has no
// image, and falls back to it if the image fails to load.
//   options.className — extra class(es) for the box
//   options.alt       — alt text; "" (default) when the title is already next to the photo
function createListingImage(listing, options) {
    const settings = options || {};

    const box = document.createElement("div");
    box.className = "listing-image" + (settings.className ? " " + settings.className : "");

    const placeholder = document.createElement("span");
    placeholder.className = "listing-image-placeholder";
    placeholder.textContent = "No photo";
    if (!settings.alt) {
        placeholder.setAttribute("aria-hidden", "true");
    }
    box.appendChild(placeholder);

    if (listing.image) {
        const image = document.createElement("img");
        image.src = listing.image;
        image.alt = settings.alt || "";
        image.loading = "lazy";
        image.decoding = "async";
        image.addEventListener("error", function () {
            image.remove(); // the placeholder underneath shows instead
        });
        box.appendChild(image);
    }

    return box;
}

// ---------- Returning to the filtered results ----------
// The homepage remembers its latest search and filters (for this tab only), so
// "Back to listings" on a details page returns to exactly those results, even
// after following links between details pages.

const LAST_BROWSE_KEY = "uwmLastBrowse";

// Only simple query strings like "?category=textbooks&sort=price-asc" are kept.
function isSafeBrowseQuery(query) {
    return typeof query === "string" && (query === "" || /^\?[A-Za-z0-9=&%.,+_-]*$/.test(query));
}

function saveLastBrowseQuery(query) {
    if (!isSafeBrowseQuery(query)) {
        return;
    }
    try {
        sessionStorage.setItem(LAST_BROWSE_KEY, query);
    } catch (error) {
        // Storage blocked: the back link simply goes to the homepage.
    }
}

// "index.html?…" for the last results this tab showed, or null if there are none.
function getLastBrowseUrl() {
    let query = null;
    try {
        query = sessionStorage.getItem(LAST_BROWSE_KEY);
    } catch (error) {
        query = null;
    }
    return isSafeBrowseQuery(query) ? "index.html" + query : null;
}

// ---------- Save / remove favorite (heart) ----------

const SVG_NS = "http://www.w3.org/2000/svg";
const HEART_PATH = "M12 20.5s-7.5-4.6-9.6-9.3C.9 7.8 3 4.3 6.5 4.3c2.2 0 3.9 1.2 5.5 3.2 1.6-2 3.3-3.2 5.5-3.2 3.5 0 5.6 3.5 4.1 6.9-2.1 4.7-9.6 9.3-9.6 9.3z";

function createHeartIcon() {
    const svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("width", "20");
    svg.setAttribute("height", "20");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    const path = document.createElementNS(SVG_NS, "path");
    path.setAttribute("d", HEART_PATH);
    svg.appendChild(path);
    return svg;
}

// True when this page can save favorites at all (favorites-store.js is loaded).
function canShowFavorites() {
    return typeof isFavoriteListing === "function" && typeof toggleFavoriteListing === "function";
}

// The login link a guest is sent to, coming back to this exact page afterwards
// (including the homepage's search and filters).
function getFavoriteLoginUrl() {
    const here = (typeof getCurrentPageName === "function" ? getCurrentPageName() : "index.html") +
        window.location.search;
    return "login.html?notice=save-favorite&next=" + encodeURIComponent(here);
}

// Heart button for a card. Its name says which item it is for, and aria-pressed
// says whether it is saved. Clicking it never opens the card's details page.
//   onChange(saved) — called after a logged-in student saves or removes the item
function createFavoriteButton(listing, onChange) {
    const button = document.createElement("button");
    button.type = "button";
    button.className = "favorite-toggle";
    button.setAttribute("aria-label", "Save " + listing.title);
    button.appendChild(createHeartIcon());

    function update() {
        const saved = isFavoriteListing(listing.id);
        button.setAttribute("aria-pressed", String(saved));
        button.title = saved ? "Saved — click to remove" : "Save";
    }

    button.addEventListener("click", function (event) {
        event.preventDefault();
        event.stopPropagation();

        // Guests: ask them to log in, then bring them back here.
        if (typeof getCurrentUser !== "function" || !getCurrentUser()) {
            window.location.href = getFavoriteLoginUrl();
            return;
        }

        try {
            toggleFavoriteListing(listing.id);
        } catch (error) {
            alert("Could not update your favorites. Please try again.");
            return;
        }
        update();
        if (onChange) {
            onChange(isFavoriteListing(listing.id));
        }
    });

    update();
    return button;
}

// ---------- Product card ----------

// One product card. The whole card links to the details page.
//   options.headingLevel     — "h2" (default) or "h3", to fit the page's heading order
//   options.extraMeta        — more lines of small text, e.g. ["Posted Dec 2, 2026"]
//   options.actions          — buttons to show at the bottom (they stay clickable above the card link)
//   options.showFavorite     — false to hide the heart (e.g. on your own listings)
//   options.onFavoriteChange — called with true/false after the heart is used
function createProductCard(listing, options) {
    const settings = options || {};

    const card = document.createElement("article");
    card.className = "product-card";

    const body = document.createElement("div");
    body.className = "product-body";

    const heading = document.createElement(settings.headingLevel || "h2");
    heading.className = "product-title";

    const link = document.createElement("a");
    link.className = "product-link";
    link.href = "details.html?id=" + encodeURIComponent(listing.id);
    link.textContent = listing.title;
    heading.appendChild(link);

    // Shown above the title (CSS order), but read after it.
    const price = document.createElement("p");
    price.className = "product-price" + (Number(listing.price) === 0 ? " is-free" : "");
    price.textContent = formatPrice(listing.price);

    const meta = document.createElement("p");
    meta.className = "product-meta product-meta-main";
    meta.textContent = [listing.condition, getPickupText(listing)]
        .filter(function (part) { return Boolean(part); })
        .join(" · ");

    body.append(heading, price, meta);

    if (listing.courseCode) {
        const course = document.createElement("p");
        course.className = "product-course";
        const label = document.createElement("span");
        label.className = "visually-hidden";
        label.textContent = "Course: ";
        course.append(label, listing.courseCode);
        body.appendChild(course);
    }

    (settings.extraMeta || []).forEach(function (text) {
        const line = document.createElement("p");
        line.className = "product-meta";
        line.textContent = text;
        body.appendChild(line);
    });

    if (settings.actions && settings.actions.length > 0) {
        const actions = document.createElement("div");
        actions.className = "product-actions";
        actions.append.apply(actions, settings.actions);
        body.appendChild(actions);
    }

    const imageBox = createListingImage(listing);
    if (settings.showFavorite !== false && canShowFavorites()) {
        imageBox.appendChild(createFavoriteButton(listing, settings.onFavoriteChange));
    }

    card.append(imageBox, body);
    return card;
}
