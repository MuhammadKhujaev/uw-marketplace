/*
 * UW Marketplace homepage (owner: Aqil Salehi; V1.2 filters and sorting added later).
 *
 * Shows sample listings + student listings with:
 *   keyword search (header search box), category, price range, free items,
 *   condition, pickup area, course code, and sorting.
 *
 * One `state` object holds every choice. It is always mirrored in the URL, e.g.
 *   index.html?q=lamp&category=dorm-household&min=5&max=40&condition=new,like-new&sort=price-asc
 * so refreshing, sharing, and Back/Forward all show the same results.
 *   - Typing (search, course, prices) replaces the current history entry.
 *   - Clicking a category, ticking a box, choosing an option, or removing a filter adds one,
 *     so Back steps back through those choices.
 *
 * Needs: catalog.js, data.js, listing-store.js, favorites-store.js, listing-ui.js
 */

const SORT_OPTIONS = [
    { id: "", label: "Suggested" },
    { id: "newest", label: "Newest first" },
    { id: "price-asc", label: "Price: low to high" },
    { id: "price-desc", label: "Price: high to low" }
];

const MAX_FILTER_PRICE = 100000;

function createEmptyFilterState() {
    return {
        q: "",
        category: "",
        min: "",
        max: "",
        free: false,
        conditions: [],
        pickup: "",
        course: "",
        sort: ""
    };
}

// ---------- Prices ----------

// "" (no limit), a whole or 2-decimal number like "25" or "12.50", up to MAX_FILTER_PRICE.
// Returns { value, error }: value is a Number or null for "no limit".
function parsePriceInput(text, which) {
    const trimmed = String(text || "").trim();
    if (trimmed === "") {
        return { value: null, error: "" };
    }
    if (trimmed.startsWith("-")) {
        return { value: null, error: which + " price can't be negative." };
    }
    if (!/^\d+(\.\d{1,2})?$/.test(trimmed.replace(/^\$/, ""))) {
        return { value: null, error: "Enter a " + which.toLowerCase() + " price like 20 or 12.50." };
    }
    const value = Number(trimmed.replace(/^\$/, ""));
    if (value > MAX_FILTER_PRICE) {
        return { value: null, error: which + " price is too large." };
    }
    return { value: value, error: "" };
}

// Checks both price boxes together. The range is only used when it is valid.
function getPriceRange(state) {
    const min = parsePriceInput(state.min, "Minimum");
    const max = parsePriceInput(state.max, "Maximum");
    let rangeError = "";
    if (!min.error && !max.error && min.value !== null && max.value !== null && min.value > max.value) {
        rangeError = "Minimum price can't be more than the maximum.";
    }
    const valid = !min.error && !max.error && !rangeError;
    return {
        min: valid ? min.value : null,
        max: valid ? max.value : null,
        minError: min.error,
        maxError: max.error,
        rangeError: rangeError
    };
}

// ---------- URL <-> state ----------

function readFilterStateFromUrl() {
    const params = new URLSearchParams(window.location.search);
    const state = createEmptyFilterState();

    state.q = (params.get("q") || "").slice(0, 100);
    state.course = (params.get("course") || "").slice(0, 20);

    const category = params.get("category") || "";
    state.category = CATEGORIES.some(function (c) { return c.id === category; }) ? category : "";

    // Prices from the URL are only kept if they are valid on their own.
    ["min", "max"].forEach(function (key) {
        const text = params.get(key) || "";
        state[key] = parsePriceInput(text, "Price").error ? "" : text;
    });

    state.free = params.get("free") === "1";

    const wanted = (params.get("condition") || "").split(",");
    state.conditions = CONDITIONS
        .map(function (c) { return c.id; })
        .filter(function (id) { return wanted.includes(id); });

    const pickup = params.get("pickup") || "";
    state.pickup = getPickupLabel(pickup) ? pickup : "";

    const sort = params.get("sort") || "";
    state.sort = SORT_OPTIONS.some(function (s) { return s.id === sort; }) ? sort : "";

    return state;
}

// Builds "index.html?..." in a fixed order, leaving out anything at its default.
function buildFilterUrl(state) {
    const params = new URLSearchParams();
    if (state.q.trim()) params.set("q", state.q.trim());
    if (state.category) params.set("category", state.category);
    const range = getPriceRange(state);
    if (range.min !== null) params.set("min", state.min.trim());
    if (range.max !== null) params.set("max", state.max.trim());
    if (state.free) params.set("free", "1");
    if (state.conditions.length) params.set("condition", state.conditions.join(","));
    if (state.pickup) params.set("pickup", state.pickup);
    if (state.course.trim()) params.set("course", state.course.trim());
    if (state.sort) params.set("sort", state.sort);
    const query = params.toString();
    return "index.html" + (query ? "?" + query : "");
}

// ---------- Filtering and sorting ----------

function normalizeText(value) {
    return String(value || "").trim().toLowerCase();
}

function removeSpaces(value) {
    return normalizeText(value).replace(/\s+/g, "");
}

// Every word in the search must appear somewhere in the listing.
// Course codes also match without the space ("cs300" finds "CS 300").
function matchesKeywords(listing, query) {
    const words = normalizeText(query).split(/\s+/).filter(Boolean);
    if (words.length === 0) {
        return true;
    }
    const text = normalizeText([
        listing.title,
        listing.description,
        getCategoryLabel(listing.category),
        listing.courseCode,
        removeSpaces(listing.courseCode),
        listing.condition,
        getPickupText(listing)
    ].join(" "));
    return words.every(function (word) { return text.includes(word); });
}

// options.ignoreCategory: used to count listings per category under the other filters.
function filterListings(listings, state, options) {
    const settings = options || {};
    const range = getPriceRange(state);
    const conditionLabels = state.conditions.map(getConditionLabel);
    const pickupLabel = getPickupLabel(state.pickup);
    const course = removeSpaces(state.course);

    return listings.filter(function (item) {
        const price = Number(item.price);
        return matchesKeywords(item, state.q) &&
            (settings.ignoreCategory || !state.category || item.category === state.category) &&
            (range.min === null || price >= range.min) &&
            (range.max === null || price <= range.max) &&
            (!state.free || price === 0) &&
            (conditionLabels.length === 0 || conditionLabels.includes(item.condition)) &&
            (!pickupLabel || item.pickupArea === pickupLabel) &&
            (!course || removeSpaces(item.courseCode).includes(course));
    });
}

function getPostedTime(listing) {
    const time = new Date(listing.postedAt || listing.createdAt || 0).getTime();
    return isNaN(time) ? 0 : time;
}

// "Suggested" keeps the curated order: student listings (newest first), then the samples.
// Ties in the other sorts fall back to newest first.
function sortListings(listings, sort) {
    const sorted = listings.slice();
    const byNewest = function (a, b) { return getPostedTime(b) - getPostedTime(a); };
    if (sort === "newest") {
        sorted.sort(byNewest);
    } else if (sort === "price-asc") {
        sorted.sort(function (a, b) { return (Number(a.price) - Number(b.price)) || byNewest(a, b); });
    } else if (sort === "price-desc") {
        sorted.sort(function (a, b) { return (Number(b.price) - Number(a.price)) || byNewest(a, b); });
    }
    return sorted;
}

// ---------- Page ----------

function initializeMarketplace() {
    const grid = document.getElementById("home-listing-grid");
    if (!grid) {
        return;
    }

    const el = {
        searchForm: document.getElementById("site-search-form"),
        searchInput: document.getElementById("site-search"),
        heading: document.getElementById("results-heading"),
        count: document.getElementById("listing-count"),
        categoryList: document.getElementById("category-list"),
        minPrice: document.getElementById("min-price"),
        maxPrice: document.getElementById("max-price"),
        priceError: document.getElementById("price-error"),
        free: document.getElementById("free-filter"),
        conditionList: document.getElementById("condition-list"),
        pickup: document.getElementById("pickup-filter"),
        course: document.getElementById("course-filter"),
        sort: document.getElementById("sort-select"),
        activeFilters: document.getElementById("active-filters"),
        activeList: document.getElementById("active-filter-list"),
        clearAll: document.getElementById("clear-all-filters"),
        empty: document.getElementById("no-listings"),
        emptyClear: document.getElementById("empty-clear-filters"),
        filtersToggle: document.getElementById("filters-toggle"),
        filtersPanel: document.getElementById("filter-more"),
        filtersBadge: document.getElementById("filters-count")
    };

    // Sample listings + listings created by students (js/listing-store.js).
    const allListings = getAllListings();
    let state = readFilterStateFromUrl();

    // ----- Build the controls from the shared catalog -----

    const categoryLinks = {};
    [{ id: "", label: "All listings" }].concat(CATEGORIES).forEach(function (category) {
        const item = document.createElement("li");
        const link = document.createElement("a");
        link.className = "category-link";
        link.dataset.category = category.id;
        const name = document.createElement("span");
        name.className = "category-name";
        name.textContent = category.label;
        const count = document.createElement("span");
        count.className = "category-count";
        link.append(name, count);
        link.addEventListener("click", function (event) {
            event.preventDefault();
            updateState({ category: category.id }, true);
        });
        item.appendChild(link);
        el.categoryList.appendChild(item);
        categoryLinks[category.id] = link;
    });

    CONDITIONS.forEach(function (condition) {
        const label = document.createElement("label");
        label.className = "check-option";
        const box = document.createElement("input");
        box.type = "checkbox";
        box.name = "condition";
        box.value = condition.id;
        box.addEventListener("change", function () {
            const chosen = Array.from(el.conditionList.querySelectorAll("input:checked"))
                .map(function (input) { return input.value; });
            updateState({ conditions: chosen }, true);
        });
        label.append(box, " " + condition.label);
        el.conditionList.appendChild(label);
    });

    fillSelectOptions(el.pickup, PICKUP_AREAS, "id");
    SORT_OPTIONS.forEach(function (sort) {
        const option = document.createElement("option");
        option.value = sort.id;
        option.textContent = sort.label;
        el.sort.appendChild(option);
    });

    // ----- State -> controls -----

    function showStateInControls() {
        el.searchInput.value = state.q;
        el.minPrice.value = state.min;
        el.maxPrice.value = state.max;
        el.free.checked = state.free;
        el.conditionList.querySelectorAll("input").forEach(function (box) {
            box.checked = state.conditions.includes(box.value);
        });
        el.pickup.value = state.pickup;
        el.course.value = state.course;
        el.sort.value = state.sort;
    }

    // ----- Updating -----

    // push: true for a deliberate choice (new history entry), false while typing.
    function updateState(changes, push) {
        state = Object.assign({}, state, changes);
        const url = buildFilterUrl(state);
        if (push) {
            window.history.pushState(null, "", url);
        } else {
            window.history.replaceState(null, "", url);
        }
        rememberResults();
        render();
    }

    // Details pages use this for "Back to listings" (see listing-ui.js).
    function rememberResults() {
        if (typeof saveLastBrowseQuery === "function") {
            saveLastBrowseQuery(window.location.search);
        }
    }

    function clearFilters() {
        updateState(Object.assign(createEmptyFilterState(), { sort: state.sort }), true);
        showStateInControls();
    }

    // ----- Rendering -----

    function setInvalid(input, invalid) {
        if (invalid) {
            input.setAttribute("aria-invalid", "true");
        } else {
            input.removeAttribute("aria-invalid");
        }
    }

    // An invalid range is shown under the price boxes and simply not applied.
    function showPriceErrors(range) {
        el.priceError.textContent = range.minError || range.maxError || range.rangeError;
        setInvalid(el.minPrice, Boolean(range.minError));
        setInvalid(el.maxPrice, Boolean(range.maxError || range.rangeError));
    }

    // Small removable buttons for every active filter.
    function getActiveFilters(range) {
        const chips = [];
        if (state.q.trim()) {
            chips.push({ label: "“" + state.q.trim() + "”", clear: { q: "" } });
        }
        if (state.category) {
            chips.push({ label: getCategoryLabel(state.category), clear: { category: "" } });
        }
        if (range.min !== null && range.max !== null) {
            chips.push({ label: formatPrice(range.min) + " – " + formatPrice(range.max), clear: { min: "", max: "" } });
        } else if (range.min !== null) {
            chips.push({ label: "From " + formatPrice(range.min), clear: { min: "" } });
        } else if (range.max !== null) {
            chips.push({ label: "Up to " + formatPrice(range.max), clear: { max: "" } });
        }
        if (state.free) {
            chips.push({ label: "Free items", clear: { free: false } });
        }
        state.conditions.forEach(function (id) {
            chips.push({
                label: getConditionLabel(id),
                clear: { conditions: state.conditions.filter(function (c) { return c !== id; }) }
            });
        });
        if (state.pickup) {
            chips.push({ label: getPickupLabel(state.pickup), clear: { pickup: "" } });
        }
        if (state.course.trim()) {
            chips.push({ label: "Course: " + state.course.trim().toUpperCase(), clear: { course: "" } });
        }
        return chips;
    }

    function renderActiveFilters(chips) {
        el.activeList.replaceChildren();
        chips.forEach(function (chip) {
            const item = document.createElement("li");
            const button = document.createElement("button");
            button.type = "button";
            button.className = "filter-chip";
            button.setAttribute("aria-label", "Remove filter: " + chip.label);
            const text = document.createElement("span");
            text.textContent = chip.label;
            const mark = document.createElement("span");
            mark.className = "filter-chip-x";
            mark.setAttribute("aria-hidden", "true");
            mark.textContent = "×";
            button.append(text, mark);
            button.addEventListener("click", function () {
                updateState(chip.clear, true);
                showStateInControls();
                // Keep keyboard focus in the filter area after the chip disappears.
                const next = el.activeList.querySelector(".filter-chip") || el.heading;
                next.focus();
            });
            item.appendChild(button);
            el.activeList.appendChild(item);
        });
        el.activeFilters.hidden = chips.length === 0;

        // Mobile "Filters" button shows how many panel filters are on.
        const panelCount = chips.filter(function (chip) {
            return !("q" in chip.clear) && !("category" in chip.clear);
        }).length;
        el.filtersBadge.textContent = panelCount ? " (" + panelCount + ")" : "";
    }

    // On small screens the categories are a sideways-scrolling strip: keep the chosen one in view.
    function scrollActiveCategoryIntoView() {
        const list = el.categoryList;
        const active = categoryLinks[state.category];
        if (list.scrollWidth <= list.clientWidth || !active) {
            return;
        }
        const left = active.parentElement.offsetLeft - list.offsetLeft;
        list.scrollLeft = Math.max(0, left - 16);
    }

    function renderCategories() {
        const others = filterListings(allListings, state, { ignoreCategory: true });
        Object.keys(categoryLinks).forEach(function (id) {
            const link = categoryLinks[id];
            const count = id === "" ? others.length : others.filter(function (l) { return l.category === id; }).length;
            link.querySelector(".category-count").textContent = count;
            link.href = buildFilterUrl(Object.assign({}, state, { category: id }));
            if (id === state.category) {
                link.setAttribute("aria-current", "true");
            } else {
                link.removeAttribute("aria-current");
            }
        });
    }

    function renderListings() {
        const results = sortListings(filterListings(allListings, state), state.sort);

        grid.replaceChildren();
        results.forEach(function (item) {
            grid.appendChild(createProductCard(item, { headingLevel: "h3" }));
        });

        el.count.textContent = results.length + (results.length === 1 ? " listing" : " listings");
        grid.hidden = results.length === 0;
        el.empty.hidden = results.length > 0;
    }

    function render() {
        const range = getPriceRange(state);
        el.heading.textContent = state.category ? getCategoryLabel(state.category) : "All listings";
        document.title = (state.category ? getCategoryLabel(state.category) : "Browse Listings") + " | UW Marketplace";
        showPriceErrors(range);
        renderCategories();
        scrollActiveCategoryIntoView();
        renderActiveFilters(getActiveFilters(range));
        renderListings();
    }

    // ----- Events -----

    el.searchForm.addEventListener("submit", function (event) {
        event.preventDefault();
        updateState({ q: el.searchInput.value }, true);
    });
    el.searchInput.addEventListener("input", function () {
        updateState({ q: el.searchInput.value }, false);
    });
    el.minPrice.addEventListener("input", function () {
        updateState({ min: el.minPrice.value }, false);
    });
    el.maxPrice.addEventListener("input", function () {
        updateState({ max: el.maxPrice.value }, false);
    });
    el.course.addEventListener("input", function () {
        updateState({ course: el.course.value }, false);
    });
    el.free.addEventListener("change", function () {
        updateState({ free: el.free.checked }, true);
    });
    el.pickup.addEventListener("change", function () {
        updateState({ pickup: el.pickup.value }, true);
    });
    el.sort.addEventListener("change", function () {
        updateState({ sort: el.sort.value }, true);
    });
    el.clearAll.addEventListener("click", function () {
        clearFilters();
        el.heading.focus();
    });
    el.emptyClear.addEventListener("click", function () {
        clearFilters();
        el.heading.focus();
    });

    // Small screens: the Filters button shows and hides the price/condition/pickup/course panel.
    el.filtersToggle.addEventListener("click", function () {
        const open = el.filtersToggle.getAttribute("aria-expanded") !== "true";
        el.filtersToggle.setAttribute("aria-expanded", String(open));
        el.filtersPanel.classList.toggle("is-open", open);
    });

    // Back / Forward: show whatever the URL now says.
    window.addEventListener("popstate", function () {
        state = readFilterStateFromUrl();
        showStateInControls();
        rememberResults();
        render();
    });

    // A page restored from the back/forward cache keeps its old cards; refresh the hearts.
    window.addEventListener("pageshow", function (event) {
        if (event.persisted) {
            render();
        }
    });

    // Tidy the URL (drops invalid or empty parameters) without adding a history entry.
    window.history.replaceState(null, "", buildFilterUrl(state));
    rememberResults();
    showStateInControls();
    render();
}

if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", initializeMarketplace);
} else {
    initializeMarketplace();
}
