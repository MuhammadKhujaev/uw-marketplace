// listings.js — Create / Edit Listing and My Listings pages (owner: Muhammad Khujaev).
//
// Used by: create-listing.html, my-listings.html
// Needs (loaded first): auth-guard.js  -> getCurrentUser(), normalizeEmail()
//                       listing-store.js -> getAllListings(), addUserListing(),
//                                           getListingsByOwner(), deleteUserListing(),
//                                           findListingById(), updateUserListing(), canEditListing()
//                       accounts.js   -> showFieldError(), clearFieldErrors(), formHasErrors(),
//                                        focusFirstError(), showMessage(), hideMessage(), setBusy()
//                       listing-ui.js -> formatPrice(), formatListingDate(), createListingImage(), createProductCard()
//                       catalog.js    -> CATEGORIES, CONDITIONS, PICKUP_AREAS, getCategoryLabel()
//
// Guests never reach these pages: auth-guard.js redirects them to Login.

// ---------- Settings ----------

const LISTING_TITLE_MIN = 3;
const LISTING_TITLE_MAX = 80;
const LISTING_DESCRIPTION_MIN = 10;
const LISTING_DESCRIPTION_MAX = 500;
const LISTING_PRICE_MAX = 10000;

// Images: which files we accept, how big, and how we shrink them before saving.
const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"];
const MAX_IMAGE_FILE_BYTES = 5 * 1024 * 1024;   // 5 MB original file
const IMAGE_MAX_SIDE = 800;                     // longest side after resizing, in pixels
const IMAGE_QUALITY = 0.8;                      // JPEG quality (0–1)
const MAX_SAVED_IMAGE_CHARS = 600000;           // about 450 KB once saved

// ---------- Small helpers ----------

// "  cs   300 " -> "CS 300"
function formatCourseCode(text) {
    return text.trim().replace(/\s+/g, " ").toUpperCase();
}

// Makes an id like "user-lx2k9q-7f3a" that no other listing uses.
function createListingId() {
    const usedIds = getAllListings().map(function (listing) { return String(listing.id); });
    let id;
    do {
        id = "user-" + Date.now().toString(36) + "-" + Math.random().toString(36).slice(2, 6);
    } while (usedIds.includes(id));
    return id;
}

// ---------- Image upload ----------

// Checks the file, shrinks it with a <canvas>, and returns a JPEG "data URL"
// (the picture written as text) that can be saved in localStorage.
// Returns a Promise because loading an image takes a moment.
function prepareListingImage(file) {
    return new Promise(function (resolve, reject) {
        if (!ALLOWED_IMAGE_TYPES.includes(file.type)) {
            reject(new Error("Please choose a JPG, PNG, WebP, or GIF image."));
            return;
        }
        if (file.size > MAX_IMAGE_FILE_BYTES) {
            const sizeMb = (file.size / (1024 * 1024)).toFixed(1);
            reject(new Error("This image is " + sizeMb + " MB. Please choose one under 5 MB."));
            return;
        }

        const fileUrl = URL.createObjectURL(file);
        const image = new Image();

        image.addEventListener("load", function () {
            URL.revokeObjectURL(fileUrl);

            // Scale down so the longest side is at most IMAGE_MAX_SIDE.
            const scale = Math.min(1, IMAGE_MAX_SIDE / Math.max(image.width, image.height));
            const canvas = document.createElement("canvas");
            canvas.width = Math.round(image.width * scale);
            canvas.height = Math.round(image.height * scale);

            const context = canvas.getContext("2d");
            context.fillStyle = "#FFFFFF"; // white behind transparent PNGs
            context.fillRect(0, 0, canvas.width, canvas.height);
            context.drawImage(image, 0, 0, canvas.width, canvas.height);

            const dataUrl = canvas.toDataURL("image/jpeg", IMAGE_QUALITY);
            if (dataUrl.length > MAX_SAVED_IMAGE_CHARS) {
                reject(new Error("This image is too detailed to save. Please try a different photo."));
                return;
            }
            resolve(dataUrl);
        });

        image.addEventListener("error", function () {
            URL.revokeObjectURL(fileUrl);
            reject(new Error("This file couldn't be opened as an image. Please choose another file."));
        });

        image.src = fileUrl;
    });
}

// ---------- Pickup landmark ----------

const PICKUP_SPOT_MAX = 60;

// Categories where a course code is usually useful, so its field starts open.
const COURSE_CODE_CATEGORIES = ["textbooks", "school-supplies"];

// The landmark is shown publicly, so it should name a public place ("Memorial Union"),
// never a private address, room, phone number, or email. Returns "" if it looks fine.
function getPickupSpotProblem(text) {
    if (text.length > PICKUP_SPOT_MAX) {
        return "Pickup landmark must be " + PICKUP_SPOT_MAX + " characters or fewer.";
    }
    const looksPrivate =
        /@/.test(text) ||                                         // an email address
        /(\d[\s().-]*){7,}/.test(text) ||                         // a phone number (7+ digits)
        /\b\d{1,6}\s+([A-Za-z.'-]+\s+){0,3}(st|street|ave|avenue|rd|road|blvd|boulevard|dr|drive|ln|lane|ct|court|pl|place|way|pkwy|parkway|ter|terrace|cir|circle)\b/i.test(text) ||
        /\b(apt|apartment|unit|suite|ste|room|rm)\b\.?\s*#?\s*\d/i.test(text) ||
        /#\s*\d/.test(text);                                      // "#204"
    if (looksPrivate) {
        return "Use a public landmark, like Memorial Union, instead of an address, room number, phone number, or email.";
    }
    return "";
}

// ---------- Create / Edit Listing page ----------
//
// create-listing.html            -> Sell an item (new listing)
// create-listing.html?edit=<id>  -> Edit listing (only your own student listing)
//
// Both use the same form and checks. Submitting the form shows a preview first;
// nothing is saved until "Post listing" / "Save changes" is pressed on the preview.

function setupCreateListingPage() {
    const form = document.getElementById("listing-form");
    if (!form) {
        return; // Not on create-listing.html
    }

    const pageHeading = document.getElementById("listing-page-heading");
    const pageIntro = document.getElementById("listing-page-intro");
    const titleInput = document.getElementById("listing-title");
    const priceInput = document.getElementById("listing-price");
    const categorySelect = document.getElementById("listing-category");
    const conditionSelect = document.getElementById("listing-condition");
    const pickupSelect = document.getElementById("listing-pickup");
    const pickupSpotInput = document.getElementById("listing-pickup-spot");
    const courseDetails = document.getElementById("course-details");
    const courseInput = document.getElementById("listing-course");
    const descriptionInput = document.getElementById("listing-description");
    const descriptionCount = document.getElementById("description-count");
    const imageInput = document.getElementById("listing-image");
    const imagePicker = document.getElementById("image-picker");
    const imagePreview = document.getElementById("image-preview");
    const imagePreviewImg = document.getElementById("image-preview-img");
    const imageStatus = document.getElementById("image-preview-status");
    const replaceImageButton = document.getElementById("replace-image");
    const removeImageButton = document.getElementById("remove-image");
    const cancelLink = document.getElementById("cancel-listing");
    const previewButton = document.getElementById("preview-listing");
    const message = document.getElementById("listing-message");
    const editError = document.getElementById("listing-edit-error");
    const previewView = document.getElementById("listing-preview");
    const previewHeading = document.getElementById("listing-preview-heading");
    const previewBody = document.getElementById("listing-preview-body");
    const backToEditButton = document.getElementById("back-to-edit");
    const postButton = document.getElementById("post-listing");
    const successView = document.getElementById("listing-success");
    const successHeading = document.getElementById("listing-success-heading");
    const successText = document.getElementById("listing-success-text");
    const postedPreview = document.getElementById("posted-preview");
    const postAnotherButton = document.getElementById("post-another");
    const viewPostedLink = document.getElementById("view-posted");
    const discardDialog = document.getElementById("discard-dialog");

    // Dropdown choices come from js/catalog.js, so they always match the homepage filters.
    fillSelectOptions(categorySelect, CATEGORIES, "id");
    fillSelectOptions(conditionSelect, CONDITIONS, "label");
    fillSelectOptions(pickupSelect, PICKUP_AREAS, "label");

    let imageData = "";          // the photo as a data URL, or "" for none
    let imageProcessing = false; // true while a photo is being resized
    let editingListing = null;   // the listing being edited (edit mode only)
    let submitting = false;      // true from the first Post/Save click until the form is used again
    let isSaved = false;         // true once this form's content has been saved
    let allowLeaving = false;    // true after "Discard" was confirmed
    let savedSnapshot = "";      // the form's values when it was last loaded or saved

    // ----- Reading the form -----
    function readFormValues() {
        return {
            title: titleInput.value,
            price: priceInput.value,
            category: categorySelect.value,
            condition: conditionSelect.value,
            pickupArea: pickupSelect.value,
            pickupSpot: pickupSpotInput.value,
            courseCode: courseInput.value,
            description: descriptionInput.value,
            image: imageData
        };
    }

    function rememberCleanState() {
        savedSnapshot = JSON.stringify(readFormValues());
    }

    // Something was typed, chosen, or changed that hasn't been saved yet.
    function hasUnsavedChanges() {
        return !isSaved && JSON.stringify(readFormValues()) !== savedSnapshot;
    }

    // ----- Description character counter -----
    function updateDescriptionCount() {
        descriptionCount.textContent = descriptionInput.value.length;
    }
    descriptionInput.addEventListener("input", updateDescriptionCount);

    // ----- Course code: shown for class-related items, or when one is filled in -----
    function updateCourseVisibility() {
        if (courseInput.value.trim() !== "" || COURSE_CODE_CATEGORIES.includes(categorySelect.value)) {
            courseDetails.open = true;
        }
    }
    categorySelect.addEventListener("change", updateCourseVisibility);

    // ----- Photo: choose, replace, remove -----
    function showImage(dataUrl, statusText) {
        imageData = dataUrl;
        imagePreviewImg.src = dataUrl;
        imageStatus.textContent = statusText;
        imagePreview.hidden = false;
        imagePicker.hidden = true;
    }

    function clearImage() {
        imageData = "";
        imageInput.value = "";
        imagePreviewImg.removeAttribute("src");
        imagePreview.hidden = true;
        imagePicker.hidden = false;
    }

    function clearImageError() {
        document.getElementById("listing-image-error").textContent = "";
        imageInput.removeAttribute("aria-invalid");
    }

    imageInput.addEventListener("change", async function () {
        clearImageError();
        const file = imageInput.files[0];
        if (!file) {
            return; // The file picker was closed without choosing; keep any current photo
        }

        const hadPhoto = imageData !== "";
        imageProcessing = true;
        setBusy(previewButton, true, "Preparing image…");
        try {
            showImage(await prepareListingImage(file),
                hadPhoto ? "New photo selected. It replaces the old one when you save." : "This photo will appear on your listing.");
            replaceImageButton.focus();
        } catch (error) {
            // A bad file never removes the photo that was already there.
            showFieldError(imageInput, error.message);
        } finally {
            imageInput.value = "";
            imageProcessing = false;
            setBusy(previewButton, false);
        }
    });

    replaceImageButton.addEventListener("click", function () {
        clearImageError();
        imageInput.click(); // Opens the same file picker
    });

    removeImageButton.addEventListener("click", function () {
        clearImage();
        clearImageError();
        imageInput.focus();
    });

    // ----- Validation -----
    // Each check shows its message under the field. Returns nothing;
    // formHasErrors(form) tells us afterwards if anything failed.
    function validateForm() {
        const title = titleInput.value.trim();
        if (title === "") {
            showFieldError(titleInput, "Please enter an item name.");
        } else if (title.length < LISTING_TITLE_MIN) {
            showFieldError(titleInput, "Item name must be at least " + LISTING_TITLE_MIN + " characters.");
        } else if (title.length > LISTING_TITLE_MAX) {
            showFieldError(titleInput, "Item name must be " + LISTING_TITLE_MAX + " characters or fewer.");
        }

        // type="number" gives "" for both empty and non-numeric text; validity.badInput tells them apart.
        const priceText = priceInput.value.trim();
        if (priceInput.validity.badInput) {
            showFieldError(priceInput, "Please enter a valid price, like 25 or 12.50.");
        } else if (priceText === "") {
            showFieldError(priceInput, "Please enter a price. Use 0 if the item is free.");
        } else if (Number(priceText) < 0) {
            showFieldError(priceInput, "Price can't be negative.");
        } else if (!/^\d+(\.\d{1,2})?$/.test(priceText)) {
            showFieldError(priceInput, "Please enter a valid price, like 25 or 12.50.");
        } else if (Number(priceText) > LISTING_PRICE_MAX) {
            showFieldError(priceInput, "Price must be $" + LISTING_PRICE_MAX.toLocaleString() + " or less.");
        }

        if (categorySelect.value === "") {
            showFieldError(categorySelect, "Please choose a category.");
        }
        if (conditionSelect.value === "") {
            showFieldError(conditionSelect, "Please choose the item's condition.");
        }
        if (pickupSelect.value === "") {
            showFieldError(pickupSelect, "Please choose a pickup area.");
        }

        // Optional, but it is shown publicly, so it must be a public place.
        const pickupSpotProblem = getPickupSpotProblem(pickupSpotInput.value.trim());
        if (pickupSpotProblem) {
            showFieldError(pickupSpotInput, pickupSpotProblem);
        }

        const description = descriptionInput.value.trim();
        if (description === "") {
            showFieldError(descriptionInput, "Please add a short description.");
        } else if (description.length < LISTING_DESCRIPTION_MIN) {
            showFieldError(descriptionInput, "Description must be at least " + LISTING_DESCRIPTION_MIN + " characters.");
        } else if (description.length > LISTING_DESCRIPTION_MAX) {
            showFieldError(descriptionInput, "Description must be " + LISTING_DESCRIPTION_MAX + " characters or fewer.");
        }

        // Optional, but if filled in it should look like "CS 300".
        const course = courseInput.value.trim();
        if (course !== "" && !/^[A-Za-z][A-Za-z&\s]{0,15}\d{2,3}[A-Za-z]?$/.test(course)) {
            courseDetails.open = true; // so the message and field can be seen
            showFieldError(courseInput, "Course code should look like CS 300 or MATH 221.");
        }
    }

    // The fields a listing gets from the form (the same for new and edited listings).
    function getListingFieldsFromForm() {
        return {
            title: titleInput.value.trim(),
            price: Number(priceInput.value),
            category: categorySelect.value,
            condition: conditionSelect.value,
            courseCode: formatCourseCode(courseInput.value),
            pickupArea: pickupSelect.value,
            pickupSpot: pickupSpotInput.value.trim().replace(/\s+/g, " "),
            description: descriptionInput.value.trim(),
            image: imageData
        };
    }

    // ----- A summary of a listing (used by the preview and the success view) -----
    function addFact(list, label, value) {
        if (!value) {
            return;
        }
        const group = document.createElement("div");
        const term = document.createElement("dt");
        term.textContent = label;
        const detail = document.createElement("dd");
        detail.textContent = value;
        group.append(term, detail);
        list.appendChild(group);
    }

    function buildListingSummary(listing, headingLevel, showDescription) {
        const imageBox = createListingImage(listing, { className: "posted-image listing-image-contain", alt: listing.title });

        const info = document.createElement("div");
        info.className = "posted-info";

        const category = document.createElement("p");
        category.className = "posted-category";
        category.textContent = getCategoryLabel(listing.category);

        const title = document.createElement(headingLevel);
        title.className = "posted-title";
        title.textContent = listing.title;

        const price = document.createElement("p");
        price.className = "posted-price" + (Number(listing.price) === 0 ? " is-free" : "");
        price.textContent = formatPrice(listing.price);

        const facts = document.createElement("dl");
        facts.className = "posted-facts";
        addFact(facts, "Condition", listing.condition);
        addFact(facts, "Pickup area", listing.pickupArea);
        addFact(facts, "Pickup landmark", listing.pickupSpot);
        addFact(facts, "Course", listing.courseCode);
        addFact(facts, "Seller", listing.seller);

        info.append(category, title, price, facts);

        if (showDescription) {
            const descriptionHeading = document.createElement("p");
            descriptionHeading.className = "posted-description-label";
            descriptionHeading.textContent = "Description";
            const description = document.createElement("p");
            description.className = "posted-description";
            description.textContent = listing.description;
            info.append(descriptionHeading, description);
        }

        return [imageBox, info];
    }

    // ----- Step 2: preview -----
    function showPreview() {
        const user = getCurrentUser();
        const listing = Object.assign(getListingFieldsFromForm(), {
            seller: editingListing ? editingListing.seller : (user ? user.name : "")
        });
        previewBody.replaceChildren.apply(previewBody, buildListingSummary(listing, "h3", true));

        submitting = false;
        form.hidden = true;
        previewView.hidden = false;
        previewHeading.focus();
    }

    function backToEditing() {
        previewView.hidden = true;
        form.hidden = false;
        titleInput.focus();
    }
    backToEditButton.addEventListener("click", backToEditing);

    // ----- Step 3: saved -----
    function showSaved(listing) {
        postedPreview.replaceChildren.apply(postedPreview, buildListingSummary(listing, "h3", false));
        viewPostedLink.href = "details.html?id=" + encodeURIComponent(listing.id);

        previewView.hidden = true;
        form.hidden = true;
        successView.hidden = false;
        successHeading.focus();
    }

    function stopSubmitting() {
        submitting = false;
        setBusy(postButton, false);
    }

    // ----- Submit = check everything, then preview -----
    form.addEventListener("submit", function (event) {
        event.preventDefault(); // Stop the page from reloading
        clearFieldErrors(form);
        hideMessage(message);

        if (imageProcessing) {
            return; // Wait until the photo is ready
        }

        // Double-check the login (it could have ended in another tab).
        if (!getCurrentUser()) {
            showMessage(message, "Your login session has ended. Please log in again to " +
                (editingListing ? "save your changes." : "post a listing."), "error");
            return;
        }

        validateForm();
        if (formHasErrors(form)) {
            focusFirstError(form);
            return;
        }

        showPreview();
    });

    // ----- Post listing / Save changes (on the preview) -----
    postButton.addEventListener("click", function () {
        if (submitting) {
            return; // Already saving: a double click never creates a second listing
        }
        submitting = true;
        setBusy(postButton, true, editingListing ? "Saving…" : "Posting…");
        hideMessage(message);

        const user = getCurrentUser();
        if (!user) {
            stopSubmitting();
            showMessage(message, "Your login session has ended. Please log in again before saving.", "error");
            return;
        }
        const ownerEmail = normalizeEmail(user.email);
        const fields = getListingFieldsFromForm();
        let saved = null;

        try {
            if (editingListing) {
                saved = updateUserListing(editingListing.id, ownerEmail, fields);
                if (!saved) {
                    stopSubmitting();
                    showMessage(message, "This listing couldn't be saved. It may have been deleted, or it belongs to another account.", "error");
                    return;
                }
            } else {
                saved = Object.assign({ id: createListingId() }, fields, {
                    seller: user.name,
                    ownerEmail: ownerEmail,
                    createdAt: new Date().toISOString()
                });
                addUserListing(saved);
            }
        } catch (error) {
            // Usually "storage is full". The form and preview are kept so nothing is lost.
            stopSubmitting();
            showMessage(message, imageData
                ? "Your browser's storage is full, so this listing couldn't be saved. Try removing the photo, or delete old listings."
                : "Your browser's storage is full, so this listing couldn't be saved.", "error");
            return;
        }

        isSaved = true;
        rememberCleanState();
        setBusy(postButton, false); // "submitting" stays true until the form is used again
        if (editingListing) {
            editingListing = Object.assign({}, editingListing, saved);
        }
        showSaved(saved);
    });

    // ----- Post another (create mode) -----
    postAnotherButton.addEventListener("click", function () {
        form.reset();
        clearImage();
        clearFieldErrors(form);
        hideMessage(message);
        updateDescriptionCount();
        courseDetails.open = false;
        successView.hidden = true;
        form.hidden = false;
        submitting = false;
        isSaved = false;
        rememberCleanState();
        titleInput.focus();
    });

    // ----- Leaving with unsaved changes -----
    let leaveTo = "";

    cancelLink.addEventListener("click", function (event) {
        if (!hasUnsavedChanges()) {
            return; // Nothing to lose: just follow the link
        }
        event.preventDefault();
        leaveTo = cancelLink.href;
        discardDialog.returnValue = "";
        discardDialog.showModal();
    });

    discardDialog.addEventListener("close", function () {
        if (discardDialog.returnValue === "discard") {
            allowLeaving = true;
            window.location.href = leaveTo;
        }
    });

    discardDialog.addEventListener("click", function (event) {
        if (event.target === discardDialog) {
            discardDialog.close("cancel"); // Clicking outside = Keep editing
        }
    });

    // Any other way of leaving (nav links, closing the tab, Back) gets the browser's own prompt.
    // Not after logging out: the student already chose to leave.
    window.addEventListener("beforeunload", function (event) {
        if (!allowLeaving && hasUnsavedChanges() && getCurrentUser()) {
            event.preventDefault();
            event.returnValue = "";
        }
    });

    // ----- Edit mode -----
    function showEditError(title, text, listing) {
        document.getElementById("listing-edit-error-title").textContent = title;
        document.getElementById("listing-edit-error-text").textContent = text;
        const viewLink = document.getElementById("listing-edit-error-view");
        if (listing) {
            viewLink.href = "details.html?id=" + encodeURIComponent(listing.id);
            viewLink.hidden = false;
        }
        form.hidden = true;
        editError.hidden = false;
    }

    function fillForm(listing) {
        titleInput.value = listing.title || "";
        const price = Number(listing.price);
        // 42.5 is shown as "42.50", like everywhere else; whole prices stay "25".
        priceInput.value = !Number.isFinite(price) ? "" : (Number.isInteger(price) ? String(price) : price.toFixed(2));
        categorySelect.value = listing.category || "";
        conditionSelect.value = listing.condition || "";
        pickupSelect.value = listing.pickupArea || "";
        pickupSpotInput.value = listing.pickupSpot || "";
        courseInput.value = listing.courseCode || "";
        descriptionInput.value = listing.description || "";
        if (typeof listing.image === "string" && listing.image !== "") {
            showImage(listing.image, "Current photo.");
        }
    }

    const editId = new URLSearchParams(window.location.search).get("edit");
    if (editId !== null) {
        document.title = "Edit Listing | UW Marketplace";
        pageHeading.textContent = "Edit listing";
        pageIntro.textContent = "Update your listing. It keeps its link and original posting date.";
        cancelLink.href = "my-listings.html";
        previewButton.textContent = "Preview changes";
        previewHeading.textContent = "Preview your changes";
        postButton.textContent = "Save changes";
        successHeading.textContent = "Changes saved";
        successText.textContent = "Your listing has been updated in this browser.";
        postAnotherButton.hidden = true;

        const user = getCurrentUser();
        const ownerEmail = user ? normalizeEmail(user.email) : "";
        const listing = findListingById(editId);

        // Browser-local ownership check only (see canEditListing in listing-store.js).
        if (!listing) {
            showEditError("Listing not found",
                "This listing may have been deleted, or the link may be incorrect.", null);
        } else if (listing.isSample) {
            showEditError("Sample listings can't be edited",
                "This is one of the fictional sample listings that come with the demo. You can only edit listings you posted.", listing);
        } else if (!canEditListing(listing, ownerEmail)) {
            showEditError("You can only edit your own listings",
                "This listing was posted by another account. You can view it, but only the student who posted it can change it.", listing);
        } else {
            editingListing = listing;
            fillForm(listing);
        }
    }

    updateDescriptionCount();
    updateCourseVisibility();
    rememberCleanState();
}

// ---------- My Listings page ----------

// Builds one card for My Listings: the shared product card plus the posting date
// and View / Edit / Delete. onDelete is called when Delete is clicked.
function createMyListingCard(listing, onDelete) {
    function actionLink(text, href) {
        const link = document.createElement("a");
        link.className = "btn btn-secondary";
        link.href = href;
        link.textContent = text;
        link.setAttribute("aria-label", text + " " + listing.title);
        return link;
    }

    const viewLink = actionLink("View", "details.html?id=" + encodeURIComponent(listing.id));
    const editLink = actionLink("Edit", "create-listing.html?edit=" + encodeURIComponent(listing.id));

    const deleteButton = document.createElement("button");
    deleteButton.type = "button";
    deleteButton.className = "btn btn-danger-outline";
    deleteButton.textContent = "Delete";
    deleteButton.setAttribute("aria-label", "Delete " + listing.title);
    deleteButton.addEventListener("click", function () {
        onDelete(listing);
    });

    const dates = [];
    const posted = formatListingDate(listing.createdAt);
    if (posted) {
        dates.push("Posted " + posted);
    }
    const updated = formatListingDate(listing.updatedAt);
    if (updated) {
        dates.push("Edited " + updated);
    }

    const card = createProductCard(listing, {
        extraMeta: dates.length ? [dates.join(" · ")] : [],
        actions: [viewLink, editLink, deleteButton],
        showFavorite: false // your own listing
    });
    card.classList.add("my-listing-card");
    return card;
}

function setupMyListingsPage() {
    const grid = document.getElementById("my-listings-grid");
    if (!grid) {
        return; // Not on my-listings.html
    }

    const heading = document.getElementById("my-listings-heading");
    const countText = document.getElementById("my-listings-count");
    const emptyState = document.getElementById("my-listings-empty");
    const sellButton = document.getElementById("my-listings-sell");
    const message = document.getElementById("my-listings-message");
    const dialog = document.getElementById("delete-dialog");
    const dialogName = document.getElementById("delete-dialog-name");

    let listingToDelete = null; // The listing waiting for confirmation

    // Shows this student's listings (or the empty message).
    function renderMyListings() {
        const user = getCurrentUser();
        const listings = user ? getListingsByOwner(normalizeEmail(user.email)) : [];

        grid.replaceChildren();
        listings.forEach(function (listing) {
            grid.appendChild(createMyListingCard(listing, askToDelete));
        });

        const count = listings.length;
        countText.textContent = "You have " + count + (count === 1 ? " listing." : " listings.");
        countText.hidden = count === 0;
        grid.hidden = count === 0;
        emptyState.hidden = count > 0;
        // With no listings, the empty state's own button is the one call to action.
        sellButton.hidden = count === 0;
    }

    // Step 1: Delete clicked -> open the confirmation dialog.
    function askToDelete(listing) {
        listingToDelete = listing;
        dialogName.textContent = listing.title;
        dialog.returnValue = ""; // Forget the answer from last time
        dialog.showModal();
    }

    // Step 2: the dialog closed. returnValue is "delete" only if the user confirmed;
    // Cancel, Esc, or clicking outside leave the listing alone.
    dialog.addEventListener("close", function () {
        const listing = listingToDelete;
        listingToDelete = null;
        if (dialog.returnValue !== "delete" || !listing) {
            return;
        }

        const user = getCurrentUser();
        if (!user) {
            showMessage(message, "Your login session has ended. Please log in again.", "error");
            return;
        }

        let removed = false;
        try {
            removed = deleteUserListing(listing.id, normalizeEmail(user.email));
        } catch (error) {
            removed = false;
        }

        renderMyListings();
        if (removed) {
            showMessage(message, "\"" + listing.title + "\" was deleted.", "success");
        } else {
            showMessage(message, "That listing couldn't be deleted. Please refresh and try again.", "error");
        }
        heading.focus(); // The clicked button is gone, so move focus somewhere sensible
    });

    // Clicking the dark area outside the dialog box counts as Cancel.
    dialog.addEventListener("click", function (event) {
        if (event.target === dialog) {
            dialog.close("cancel");
        }
    });

    // If listings change in another tab (e.g. a new listing posted), refresh this list.
    window.addEventListener("storage", function (event) {
        if (event.key === USER_LISTINGS_KEY || event.key === null) {
            renderMyListings();
        }
    });

    renderMyListings();
}

// Scripts are loaded with "defer", so the HTML is ready when this runs.
setupCreateListingPage();
setupMyListingsPage();
