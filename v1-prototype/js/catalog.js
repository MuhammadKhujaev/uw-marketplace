// catalog.js — the fixed lists every page shares: categories, conditions, pickup areas.
//
// Load this first (before data.js and listing-store.js). The sample data, the
// Sell an item form, the homepage filters, and the URL all use these same values.
//
//   category   — stored as the id (e.g. "bicycles"); shown with its label
//   condition  — stored as the label (e.g. "Like New"); the URL uses the id ("like-new")
//   pickupArea — stored as the label (e.g. "Near Campus"); the URL uses the id ("near-campus")

const CATEGORIES = [
    { id: "textbooks", label: "Textbooks and course materials" },
    { id: "electronics", label: "Electronics" },
    { id: "furniture", label: "Furniture" },
    { id: "dorm-household", label: "Dorm and household essentials" },
    { id: "school-supplies", label: "School supplies" },
    { id: "bicycles", label: "Bicycles" },
    { id: "clothing", label: "Clothing and accessories" },
    { id: "other", label: "Other" }
];

const CONDITIONS = [
    { id: "new", label: "New" },
    { id: "like-new", label: "Like New" },
    { id: "good", label: "Good" },
    { id: "used", label: "Used" }
];

const PICKUP_AREAS = [
    { id: "on-campus", label: "On Campus" },
    { id: "near-campus", label: "Near Campus" },
    { id: "off-campus", label: "Off Campus" }
];

// Category names used before V1.2. Listings saved in a browser with these
// names are shown under the matching new category.
const LEGACY_CATEGORY_IDS = {
    "Textbooks/Books": "textbooks",
    "Electronics": "electronics",
    "Furniture": "furniture",
    "School Supplies": "school-supplies"
};

function findOption(list, key, value) {
    return list.find(function (option) { return option[key] === value; });
}

// Any stored category (new id or old name) -> a current category id ("other" if unknown).
function normalizeCategoryId(value) {
    if (findOption(CATEGORIES, "id", value)) {
        return value;
    }
    return LEGACY_CATEGORY_IDS[value] || "other";
}

function getCategoryLabel(id) {
    const category = findOption(CATEGORIES, "id", normalizeCategoryId(id));
    return category.label;
}

// "like-new" <-> "Like New", "near-campus" <-> "Near Campus"
function getConditionLabel(id) {
    const option = findOption(CONDITIONS, "id", id);
    return option ? option.label : "";
}

function getConditionId(label) {
    const option = findOption(CONDITIONS, "label", label);
    return option ? option.id : "";
}

function getPickupLabel(id) {
    const option = findOption(PICKUP_AREAS, "id", id);
    return option ? option.label : "";
}

function getPickupId(label) {
    const option = findOption(PICKUP_AREAS, "label", label);
    return option ? option.id : "";
}

// Fills a <select> that already has its "Choose ..." option.
// valueKey is "id" for categories and "label" for conditions and pickup areas.
function fillSelectOptions(select, list, valueKey) {
    list.forEach(function (item) {
        const option = document.createElement("option");
        option.value = item[valueKey];
        option.textContent = item.label;
        select.appendChild(option);
    });
}
