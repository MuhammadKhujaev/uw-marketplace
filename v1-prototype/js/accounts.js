// accounts.js — simulated accounts and selling (owner: Muhammad Khujaev).
//
// Used by: login.html, signup.html, create-listing.html, my-listings.html
// Requires js/auth-guard.js to be loaded first (storage keys, getAccounts,
// findAccount, normalizeEmail, session + guest helpers, logout).
//
// Currently handles:
//   - Sign Up: validation + saving a demo account          (signup.html)
//   - Login:   checking email + password, then redirect    (login.html)
//     back to ?next= (if it is one of our pages) or the homepage
//   - "Browse without an account" and Logout buttons       (login.html)
//
// Create Listing and My Listings live in listings.js.
//
// NOTE: This is a DEMO login for a classroom prototype, not real UW–Madison
// authentication. Accounts live only in this browser's localStorage.
// Raw passwords are never saved; we save a PBKDF2 "verifier" instead.
//
// The old version of this page saved { name, email } (no password) under
// "uwmProfiles". Those records are NOT trusted and never used to log in.

// PBKDF2 settings (OWASP's current recommendation for PBKDF2-HMAC-SHA256).
// PBKDF2_HASH ("SHA-256") is defined in auth-guard.js.
const PBKDF2_ITERATIONS = 600000;

// ---------- Email helpers ----------

// True only for addresses like "name@wisc.edu".
// Rejects "a@gmail.com", "a@wisc.edu.fake.com", "a@otherwisc.edu", "a@cs.wisc.edu".
function isWiscEmail(email) {
    return /^[^\s@]+@wisc\.edu$/.test(email);
}

// Returns an error message for the email field, or "" if it is valid.
function getEmailError(email) {
    if (email === "") {
        return "Please enter your email address.";
    }
    if (!isWiscEmail(email)) {
        return "Please use a UW–Madison email address ending in @wisc.edu.";
    }
    return "";
}

// ---------- Password rules (Sign Up) ----------

// Each rule has an id (matches data-rule in signup.html), a label, and a test.
const PASSWORD_RULES = [
    { id: "length",  label: "at least 8 characters", test: function (pw) { return pw.length >= 8; } },
    { id: "upper",   label: "an uppercase letter",   test: function (pw) { return /[A-Z]/.test(pw); } },
    { id: "lower",   label: "a lowercase letter",    test: function (pw) { return /[a-z]/.test(pw); } },
    { id: "number",  label: "a number",              test: function (pw) { return /[0-9]/.test(pw); } },
    { id: "special", label: "a special character",   test: function (pw) { return /[^A-Za-z0-9\s]/.test(pw); } }
];

// Returns the labels of every rule the password does NOT meet.
function getMissingPasswordRules(password) {
    return PASSWORD_RULES
        .filter(function (rule) { return !rule.test(password); })
        .map(function (rule) { return rule.label; });
}

// ---------- Password verifier (Web Crypto, PBKDF2) ----------

// The browser's built-in crypto.subtle only works on https:// or localhost
// (and usually file://). If it is missing, we refuse instead of saving plaintext.
function isCryptoAvailable() {
    return Boolean(window.crypto && window.crypto.subtle);
}

function bytesToBase64(bytes) {
    return btoa(String.fromCharCode.apply(null, bytes));
}

function base64ToBytes(text) {
    return Uint8Array.from(atob(text), function (ch) { return ch.charCodeAt(0); });
}

// Runs PBKDF2-SHA-256 on the password + salt and returns 32 bytes.
// The same password + salt + iterations always gives the same bytes.
async function derivePasswordBits(password, saltBytes, iterations) {
    const passwordKey = await crypto.subtle.importKey(
        "raw", new TextEncoder().encode(password), "PBKDF2", false, ["deriveBits"]
    );
    const bits = await crypto.subtle.deriveBits(
        { name: "PBKDF2", salt: saltBytes, iterations: iterations, hash: PBKDF2_HASH },
        passwordKey,
        256
    );
    return new Uint8Array(bits);
}

// Sign Up: makes a random salt and returns what we store instead of the password.
async function createPasswordRecord(password) {
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const verifier = await derivePasswordBits(password, salt, PBKDF2_ITERATIONS);
    return {
        algorithm: "PBKDF2",
        hash: PBKDF2_HASH,
        iterations: PBKDF2_ITERATIONS,
        salt: bytesToBase64(salt),
        verifier: bytesToBase64(verifier)
    };
}

// Login: re-derives with the stored salt and compares to the stored verifier.
async function verifyPassword(password, passwordRecord) {
    try {
        const salt = base64ToBytes(passwordRecord.salt);
        const expected = base64ToBytes(passwordRecord.verifier);
        const actual = await derivePasswordBits(password, salt, passwordRecord.iterations);
        return bytesAreEqual(actual, expected);
    } catch (error) {
        return false; // Damaged record: never grant access
    }
}

// Compares every byte (no early exit) so the time taken doesn't hint at the answer.
function bytesAreEqual(a, b) {
    if (a.length !== b.length) {
        return false;
    }
    let difference = 0;
    for (let i = 0; i < a.length; i++) {
        difference |= a[i] ^ b[i];
    }
    return difference === 0;
}

// ---------- Account storage ----------
// getAccounts(), isCompleteAccount() and findAccount() are in auth-guard.js.

function saveAccounts(accounts) {
    localStorage.setItem(ACCOUNTS_KEY, JSON.stringify(accounts));
}

// True if ANY saved record uses this email, even an incomplete one,
// so Sign Up never overwrites an existing record.
function isEmailRegistered(email) {
    return getAccounts().some(function (a) {
        return typeof a.email === "string" && normalizeEmail(a.email) === email;
    });
}

// ---------- Message helpers ----------

// Shows an error under an input. The <p> for it has the id "<input id>-error".
function showFieldError(input, message) {
    document.getElementById(input.id + "-error").textContent = message;
    input.setAttribute("aria-invalid", "true");
}

// Clears every field error inside a form.
function clearFieldErrors(form) {
    form.querySelectorAll(".error-message").forEach(function (errorText) {
        errorText.textContent = "";
    });
    form.querySelectorAll("input, select, textarea").forEach(function (input) {
        input.removeAttribute("aria-invalid");
    });
}

// Returns true if any field in the form currently has an error.
function formHasErrors(form) {
    return form.querySelector('[aria-invalid="true"]') !== null;
}

// Moves keyboard focus to the first input that has an error.
function focusFirstError(form) {
    const firstInvalid = form.querySelector('[aria-invalid="true"]');
    if (firstInvalid) {
        firstInvalid.focus();
    }
}

// Shows the banner at the top of the card. type is "success" or "error".
function showMessage(messageBox, text, type) {
    messageBox.textContent = text;
    messageBox.className = "form-message " + type;
    messageBox.hidden = false;
}

function hideMessage(messageBox) {
    messageBox.textContent = "";
    messageBox.hidden = true;
}

// Disables the submit button while the password check runs (prevents double submits).
function setBusy(button, isBusy, busyText) {
    if (isBusy) {
        button.dataset.label = button.textContent;
        button.textContent = busyText;
        button.disabled = true;
    } else {
        button.textContent = button.dataset.label || button.textContent;
        button.disabled = false;
    }
}

// ---------- Show / Hide password buttons ----------

function setupPasswordToggles() {
    document.querySelectorAll(".toggle-password").forEach(function (button) {
        button.addEventListener("click", function () {
            const input = document.getElementById(button.dataset.target);
            const willShow = input.type === "password";
            input.type = willShow ? "text" : "password";
            button.textContent = willShow ? "Hide" : "Show";
            button.setAttribute("aria-label", willShow ? "Hide password" : "Show password");
        });
    });
}

// Puts every password field in a form back to hidden.
function hidePasswords(form) {
    form.querySelectorAll(".toggle-password").forEach(function (button) {
        document.getElementById(button.dataset.target).type = "password";
        button.textContent = "Show";
        button.setAttribute("aria-label", "Show password");
    });
}

const CRYPTO_UNAVAILABLE_MESSAGE =
    "This browser can't run the password check on this page. Open the site from http://localhost instead.";

// ---------- Login page ----------

function setupLoginPage() {
    const form = document.getElementById("login-form");
    if (!form) {
        return; // Not on login.html
    }

    const emailInput = document.getElementById("login-email");
    const passwordInput = document.getElementById("login-password");
    const submitButton = form.querySelector('button[type="submit"]');
    const message = document.getElementById("login-message");
    const loginView = document.getElementById("login-view");
    const signedInView = document.getElementById("signed-in-view");
    const signedInEmail = document.getElementById("signed-in-email");
    const logoutButton = document.getElementById("logout-button");
    const guestButton = document.getElementById("guest-button");

    // Messages the Login page can show, chosen by ?notice=... in the URL.
    // (Only these fixed texts are ever shown — never text from the URL itself.)
    const NOTICES = {
        "login-required": { text: "Please log in or sign up to access this feature.", type: "info" },
        "save-favorite": { text: "Log in to save favorites. You'll come back to where you were.", type: "info" },
        "logged-out": { text: "You have been logged out.", type: "success" }
    };

    // Swap the form for the "signed in" panel.
    function showSignedIn(user) {
        signedInEmail.textContent = user.name + " (" + user.email + ")";
        loginView.hidden = true;
        signedInView.hidden = false;
    }

    form.addEventListener("submit", async function (event) {
        event.preventDefault(); // Stop the page from reloading
        clearFieldErrors(form);
        hideMessage(message);

        const email = normalizeEmail(emailInput.value);
        const password = passwordInput.value;

        // 1. Format checks
        const emailError = getEmailError(email);
        if (emailError !== "") {
            showFieldError(emailInput, emailError);
        }
        if (password === "") {
            showFieldError(passwordInput, "Please enter your password.");
        }
        if (formHasErrors(form)) {
            focusFirstError(form);
            return;
        }
        if (!isCryptoAvailable()) {
            showMessage(message, CRYPTO_UNAVAILABLE_MESSAGE, "error");
            return;
        }

        // 2. The account must exist AND the password must match its verifier
        setBusy(submitButton, true, "Logging in…");
        const account = findAccount(email);
        const passwordMatches = account ? await verifyPassword(password, account.password) : false;
        setBusy(submitButton, false);

        if (!passwordMatches) {
            // Same message for "no account" and "wrong password"
            passwordInput.value = "";
            showMessage(message, "Invalid email or password.", "error");
            passwordInput.focus();
            return;
        }

        // 3. Signed in: save the session (this also ends guest mode), then go back
        //    to the page that sent them here (?next=) or to the homepage.
        setCurrentUser(account);
        form.reset();
        const next = getSafeReturnUrl(new URLSearchParams(window.location.search).get("next"));
        window.location.href = next || "index.html";
    });

    // Logout (with confirmation) and "Browse without an account" use the shared helpers in auth-guard.js.
    // confirmLogout is looked up when clicked (not when the page loads), so a stale
    // cached auth-guard.js can't stop the rest of this page from working.
    logoutButton.addEventListener("click", function () {
        if (typeof confirmLogout === "function") {
            confirmLogout();
        } else {
            logout();
        }
    });
    guestButton.addEventListener("click", joinAsGuest);

    // On page load (including refresh), stay signed in if a valid session exists.
    const currentUser = getCurrentUser();
    if (currentUser) {
        showSignedIn(currentUser);
    } else if (isGuest()) {
        guestButton.textContent = "Continue browsing";
    }

    // Show a notice passed in the URL, e.g. login.html?notice=logged-out
    const notice = NOTICES[new URLSearchParams(window.location.search).get("notice")];
    if (notice) {
        showMessage(message, notice.text, notice.type);
    }
}

// ---------- Sign Up page ----------

function setupSignupPage() {
    const form = document.getElementById("signup-form");
    if (!form) {
        return; // Not on signup.html
    }

    const nameInput = document.getElementById("signup-name");
    const emailInput = document.getElementById("signup-email");
    const passwordInput = document.getElementById("signup-password");
    const confirmInput = document.getElementById("signup-confirm");
    const submitButton = form.querySelector('button[type="submit"]');
    const message = document.getElementById("signup-message");

    // Tick off each password requirement as the user types.
    function updatePasswordChecklist() {
        PASSWORD_RULES.forEach(function (rule) {
            const item = document.querySelector('[data-rule="' + rule.id + '"]');
            item.classList.toggle("met", rule.test(passwordInput.value));
        });
    }
    passwordInput.addEventListener("input", updatePasswordChecklist);

    function showDuplicateError() {
        showFieldError(emailInput, "An account with this email already exists. Please log in.");
    }

    form.addEventListener("submit", async function (event) {
        event.preventDefault();
        clearFieldErrors(form);
        hideMessage(message);

        const name = nameInput.value.trim();
        const email = normalizeEmail(emailInput.value);
        const password = passwordInput.value;
        const confirm = confirmInput.value;

        // 1. Check every field
        if (name === "") {
            showFieldError(nameInput, "Please enter your full name.");
        }

        const emailError = getEmailError(email);
        if (emailError !== "") {
            showFieldError(emailInput, emailError);
        } else if (isEmailRegistered(email)) {
            showDuplicateError();
        }

        const missingRules = getMissingPasswordRules(password);
        if (password === "") {
            showFieldError(passwordInput, "Please create a password.");
        } else if (missingRules.length > 0) {
            showFieldError(passwordInput, "Password needs " + missingRules.join(", ") + ".");
        }

        if (confirm === "") {
            showFieldError(confirmInput, "Please confirm your password.");
        } else if (confirm !== password) {
            showFieldError(confirmInput, "Passwords do not match.");
        }

        if (formHasErrors(form)) {
            focusFirstError(form);
            return;
        }
        if (!isCryptoAvailable()) {
            showMessage(message, CRYPTO_UNAVAILABLE_MESSAGE, "error");
            return;
        }

        // 2. Turn the password into a salted verifier, then save the account
        setBusy(submitButton, true, "Creating account…");
        try {
            const passwordRecord = await createPasswordRecord(password);

            // Check again in case another tab registered this email meanwhile
            if (isEmailRegistered(email)) {
                showDuplicateError();
                focusFirstError(form);
                return;
            }

            const accounts = getAccounts();
            accounts.push({ name: name, email: email, password: passwordRecord });
            saveAccounts(accounts);
        } catch (error) {
            showMessage(message, "Sorry, the account could not be created. Please try again.", "error");
            return;
        } finally {
            setBusy(submitButton, false);
        }

        // 3. Success
        form.reset();
        hidePasswords(form);
        updatePasswordChecklist();
        showMessage(message, "Account created for " + email + ". ", "success");
        const loginLink = document.createElement("a");
        loginLink.href = "login.html";
        loginLink.textContent = "Go to Login";
        message.appendChild(loginLink);
    });
}

// ---------- Start ----------
// Scripts are loaded with "defer", so the HTML is ready when this runs.
setupPasswordToggles();
setupLoginPage();
setupSignupPage();
