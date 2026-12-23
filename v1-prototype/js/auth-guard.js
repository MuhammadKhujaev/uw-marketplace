// auth-guard.js — who is visiting, and which pages they may see (owner: Muhammad Khujaev).
//
// Load this in <head> WITHOUT defer, before any other script:
//     <script src="js/auth-guard.js"></script>
// It runs before the page body is drawn, so a visitor without access is
// redirected before they can see the page.
//
// Three possible states:
//   "member"  — logged in with a registered demo account (sessionStorage.uwmCurrentUser)
//   "guest"   — clicked "Browse without an account"      (sessionStorage.uwmGuest = "true")
//   "visitor" — neither of the above
//
// Browsing is public: visitors and guests can open the homepage, search,
// filters, and item details. Only logged-in students can use Favorites,
// Create Listing, and My Listings.
//
// It also holds the shared session helpers used by accounts.js.

// ---------- Storage keys ----------

// localStorage: array of demo accounts created on the Sign Up page.
//   { name, email, password: { algorithm, hash, iterations, salt, verifier } }
const ACCOUNTS_KEY = "uwmAccounts";

// sessionStorage: the signed-in user { name, email }. Never a password.
const CURRENT_USER_KEY = "uwmCurrentUser";

// sessionStorage: "true" while browsing as a guest.
const GUEST_KEY = "uwmGuest";

// Hash used by the PBKDF2 password verifier (see accounts.js).
const PBKDF2_HASH = "SHA-256";

// ---------- Who can open which page ----------
//   "public" — anyone (even a first-time visitor)
//   "guest"  — guests and logged-in students (no page uses this level right now)
//   "member" — logged-in students only
// Any page not listed here is treated as "member".
const PAGE_ACCESS = {
    "login.html": "public",
    "signup.html": "public",
    "index.html": "public",
    "search.html": "public",
    "details.html": "public",
    "credits.html": "public",
    "favorites.html": "member",
    "create-listing.html": "member",
    "my-listings.html": "member"
};

// Nav links that only logged-in students should see. "Sell an item" stays visible
// to everyone; guests who click it are asked to log in first.
const MEMBER_ONLY_LINKS = ["my-listings.html", "favorites.html"];

// ---------- Safe storage access ----------
// Storage can throw (e.g. blocked by browser settings), so every read/write is wrapped.

function readStorage(storage, key) {
    try {
        return storage.getItem(key);
    } catch (error) {
        return null;
    }
}

function removeStorage(storage, key) {
    try {
        storage.removeItem(key);
    } catch (error) {
        // Nothing to remove
    }
}

// ---------- Accounts ----------

// Remove spaces and lowercase so "Student@WISC.edu " becomes "student@wisc.edu".
function normalizeEmail(email) {
    return email.trim().toLowerCase();
}

// Always returns an array, even if storage is empty or damaged.
function getAccounts() {
    try {
        const accounts = JSON.parse(readStorage(localStorage, ACCOUNTS_KEY));
        if (!Array.isArray(accounts)) {
            return [];
        }
        return accounts.filter(function (a) { return a !== null && typeof a === "object"; });
    } catch (error) {
        return [];
    }
}

// An account can only be used to log in if it has every piece we need.
function isCompleteAccount(account) {
    const p = account.password;
    return typeof account.name === "string" &&
        typeof account.email === "string" &&
        p !== null && typeof p === "object" &&
        p.algorithm === "PBKDF2" &&
        p.hash === PBKDF2_HASH &&
        Number.isInteger(p.iterations) && p.iterations > 0 &&
        typeof p.salt === "string" &&
        typeof p.verifier === "string";
}

// Finds a usable account for login, or returns undefined.
function findAccount(email) {
    return getAccounts().find(function (a) {
        return isCompleteAccount(a) && a.email === email;
    });
}

// ---------- Logged-in student session ----------

// Returns { name, email } only if the session points to a real, complete account.
// Old or damaged sessions are cleared.
function getCurrentUser() {
    let user = null;
    try {
        user = JSON.parse(readStorage(sessionStorage, CURRENT_USER_KEY));
    } catch (error) {
        user = null;
    }
    const account = user && typeof user.email === "string" ? findAccount(normalizeEmail(user.email)) : undefined;
    if (!account) {
        clearCurrentUser();
        return null;
    }
    return { name: account.name, email: account.email };
}

// Saves the logged-in student. Only name + email — never the password or verifier.
// Logging in always ends guest mode.
function setCurrentUser(account) {
    sessionStorage.setItem(CURRENT_USER_KEY, JSON.stringify({ name: account.name, email: account.email }));
    clearGuest();
}

function clearCurrentUser() {
    removeStorage(sessionStorage, CURRENT_USER_KEY);
}

// ---------- Guest session ----------

function isGuest() {
    return readStorage(sessionStorage, GUEST_KEY) === "true";
}

// "Browse without an account": end any login, remember guest mode, go to the homepage.
function joinAsGuest() {
    clearCurrentUser();
    sessionStorage.setItem(GUEST_KEY, "true");
    window.location.href = "index.html";
}

function clearGuest() {
    removeStorage(sessionStorage, GUEST_KEY);
}

// ---------- Overall state ----------

// Returns "member", "guest", or "visitor".
function getAuthState() {
    if (getCurrentUser()) {
        clearGuest(); // A real login always wins over guest mode
        return "member";
    }
    if (isGuest()) {
        return "guest";
    }
    return "visitor";
}

// Logout: end the login AND guest mode, then go back to the Login page.
// Registered accounts in localStorage are NOT touched.
function logout() {
    clearCurrentUser();
    clearGuest();
    window.location.href = "login.html?notice=logged-out";
}

// ---------- Logout confirmation ----------
// One <dialog> per page, created the first time Logout is clicked, so it works
// on every page (including ones whose HTML we don't own) without extra markup.

const CONFIRM_DIALOG_CSS = "css/confirm-dialog.css";

// Adds the dialog stylesheet to this page if it isn't linked already.
function loadConfirmDialogStyles() {
    if (!document.querySelector('link[href="' + CONFIRM_DIALOG_CSS + '"]')) {
        const link = document.createElement("link");
        link.rel = "stylesheet";
        link.href = CONFIRM_DIALOG_CSS;
        document.head.appendChild(link);
    }
}

// Builds the dialog (only once) and returns it.
function getLogoutDialog() {
    let dialog = document.getElementById("logout-dialog");
    if (dialog) {
        return dialog;
    }

    dialog = document.createElement("dialog");
    dialog.id = "logout-dialog";
    dialog.className = "confirm-dialog";
    dialog.setAttribute("aria-labelledby", "logout-dialog-title");

    // method="dialog": clicking a button closes the dialog and
    // sets dialog.returnValue to that button's value.
    const form = document.createElement("form");
    form.method = "dialog";
    form.className = "confirm-dialog-box";

    const title = document.createElement("h2");
    title.id = "logout-dialog-title";
    title.textContent = "Are you sure you want to log out?";

    const text = document.createElement("p");
    text.textContent = "Your account and listings will stay saved on this browser.";

    const actions = document.createElement("div");
    actions.className = "confirm-dialog-actions";

    const cancelButton = document.createElement("button");
    cancelButton.value = "cancel";
    cancelButton.className = "btn btn-secondary";
    cancelButton.textContent = "Cancel";
    cancelButton.autofocus = true; // The safe choice gets keyboard focus first

    const logoutButton = document.createElement("button");
    logoutButton.value = "logout";
    logoutButton.className = "btn";
    logoutButton.textContent = "Log Out";

    actions.append(cancelButton, logoutButton);
    form.append(title, text, actions);
    dialog.appendChild(form);
    document.body.appendChild(dialog);

    // Only "Log Out" ends the session. Cancel, Esc, or a click outside do nothing.
    dialog.addEventListener("close", function () {
        if (dialog.returnValue === "logout") {
            logout();
        }
    });
    dialog.addEventListener("click", function (event) {
        if (event.target === dialog) {
            dialog.close("cancel"); // Clicked the dark area outside the box
        }
    });

    return dialog;
}

// Called by every Logout link/button: ask first, then logout() if confirmed.
function confirmLogout() {
    if (typeof HTMLDialogElement === "undefined") {
        // Very old browsers without <dialog>: fall back to the built-in confirm box.
        if (window.confirm("Are you sure you want to log out?")) {
            logout();
        }
        return;
    }
    const dialog = getLogoutDialog();
    dialog.returnValue = ""; // Forget the answer from last time
    dialog.showModal();
}

// ---------- Page guard ----------

// "search.html" from ".../uw-marketplace/search.html?q=desk".
// An empty name (site root "/") means the homepage.
function getCurrentPageName() {
    const name = window.location.pathname.split("/").pop();
    return name === "" ? "index.html" : name;
}

// Decides if the current page is allowed. Returns a URL to redirect to, or "" to stay.
// A blocked member page sends the visitor to Login with ?next= so they come back after logging in.
function getRedirectFor(pageName, state) {
    const access = PAGE_ACCESS[pageName] || "member";

    if (access === "guest" && state === "visitor") {
        return "login.html";
    }
    if (access === "member" && state !== "member") {
        const next = getSafeReturnUrl(pageName + window.location.search);
        return "login.html?notice=login-required" + (next ? "&next=" + encodeURIComponent(next) : "");
    }
    return "";
}

// ---------- Returning after login ----------

// Login uses ?next=<page> to send the student back where they were.
// Only our own pages are allowed (never another website, and never Login/Sign Up
// themselves), and only simple query strings like "details.html?id=user-abc".
// Returns the safe URL, or "" if the value isn't allowed.
function getSafeReturnUrl(value) {
    if (typeof value !== "string") {
        return "";
    }
    const match = /^([a-z-]+\.html)(\?[A-Za-z0-9=&%.,+_-]*)?$/.exec(value);
    if (!match || !PAGE_ACCESS[match[1]] || match[1] === "login.html" || match[1] === "signup.html") {
        return "";
    }
    return value;
}

// ---------- Navigation bar ----------

// Finds the <li> in the nav that links to a page, or null.
function findNavItem(navList, href) {
    const link = navList.querySelector('a[href="' + href + '"]');
    return link ? link.closest("li") : null;
}

// Every page has the same links in its HTML:
//   Browse · Favorites · My Listings · Log in · Sign up · Sell an item
// Members:            Browse · Favorites · My Listings · Log out (FirstName) · Sell an item
// Guests and visitors: Browse · Log in · Sign up · Sell an item
function updateNavigation(state) {
    const navList = document.querySelector(".nav-links");
    if (!navList) {
        return;
    }
    const loginItem = findNavItem(navList, "login.html");
    const signupItem = findNavItem(navList, "signup.html");

    if (state === "member") {
        if (signupItem) {
            signupItem.remove();
        }
        // Turn "Log in" into "Log out (FirstName)".
        if (loginItem) {
            const link = loginItem.querySelector("a");
            const user = getCurrentUser();
            link.textContent = "Log out (" + user.name.split(" ")[0] + ")";
            link.href = "login.html?notice=logged-out";
            link.removeAttribute("aria-current");
            link.addEventListener("click", function (event) {
                event.preventDefault();
                confirmLogout(); // Ask first; logout() only runs if confirmed
            });
        }
    } else {
        MEMBER_ONLY_LINKS.forEach(function (href) {
            const item = findNavItem(navList, href);
            if (item) {
                item.remove();
            }
        });
    }
}

// Small screens: the Menu button opens and closes the navigation links.
function setupNavToggle() {
    const toggle = document.querySelector(".nav-toggle");
    const nav = document.getElementById("site-nav");
    if (!toggle || !nav) {
        return;
    }

    function setOpen(isOpen) {
        toggle.setAttribute("aria-expanded", String(isOpen));
        nav.classList.toggle("is-open", isOpen);
    }

    toggle.addEventListener("click", function () {
        setOpen(toggle.getAttribute("aria-expanded") !== "true");
    });

    // Esc closes the menu and puts focus back on the button.
    document.addEventListener("keydown", function (event) {
        if (event.key === "Escape" && nav.classList.contains("is-open")) {
            setOpen(false);
            toggle.focus();
        }
    });
}

// ---------- Run the guard ----------

// Lets the CSS know JavaScript is running (used to fold the mobile menu away).
document.documentElement.classList.add("js");

const authState = getAuthState();
const redirectTo = getRedirectFor(getCurrentPageName(), authState);

if (redirectTo !== "") {
    // Hide the page immediately so restricted content never flashes, then leave.
    document.documentElement.hidden = true;
    window.location.replace(redirectTo);
} else {
    document.addEventListener("DOMContentLoaded", function () {
        updateNavigation(authState);
        setupNavToggle();
        if (authState === "member") {
            loadConfirmDialogStyles(); // Ready before Logout can be clicked
        }
    });
}
