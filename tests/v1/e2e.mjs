// End-to-end tests for the V1 prototype, run in headless Chrome.
//   npm install   (once)
//   npm test
// Uses fictional demo accounts only. Each run starts with a fresh, empty browser profile.
//
// Expected counts below come from the 24 sample listings in v1-prototype/js/data.js.
// If you change the sample data, update the numbers in "Sample data facts".
import { writeFileSync, mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { start } from "./harness.mjs";

// ---------- Sample data facts ----------
const SAMPLE_COUNT = 24;
const SAMPLE_IDS = Array.from({ length: SAMPLE_COUNT }, (_, i) => String(i + 1));
const CATEGORY_COUNTS = {
  "textbooks": ["Textbooks and course materials", 4],
  "electronics": ["Electronics", 4],
  "furniture": ["Furniture", 3],
  "dorm-household": ["Dorm and household essentials", 4],
  "school-supplies": ["School supplies", 3],
  "bicycles": ["Bicycles", 2],
  "clothing": ["Clothing and accessories", 2],
  "other": ["Other", 2]
};
const FREE_IDS = ["10", "17", "24"];
const CONDITION_COUNTS = { "new": 2, "like-new": 5, "good": 13, "used": 4 };
const PICKUP_COUNTS = { "on-campus": 12, "near-campus": 7, "off-campus": 5 };
const PRICE_20_TO_50 = 9;
const NEWEST_IDS = ["15", "9", "6"];
// IDs, titles, descriptions, and photo file names that must never change (V1.4 adds photos only).
const BASELINE = JSON.parse(readFileSync(new URL("./sample-listings.baseline.json", import.meta.url), "utf8"));
const MANIFEST = readFileSync(new URL("../../v1-prototype/assets/listings/MANIFEST.md", import.meta.url), "utf8");

const { base: BASE, browser, close } = await start();
const results = [];
const consoleErrors = [];
const dialogsSeen = [];
const badRequests = [];

function check(name, pass, detail = "") {
  results.push({ name, pass: Boolean(pass), detail });
  console.log((pass ? "  PASS " : "  FAIL ") + name + (detail ? "  — " + detail : ""));
}
function section(title) {
  console.log("\n" + title);
}

function watch(p) {
  p.on("console", m => { if (m.type() === "error") consoleErrors.push(p.url() + " :: " + m.text()); });
  p.on("pageerror", e => consoleErrors.push(p.url() + " :: " + e.message));
  p.on("error", e => consoleErrors.push(p.url() + " :: page crashed: " + e.message));
  p.on("requestfailed", r => badRequests.push(r.url() + " :: " + (r.failure() || {}).errorText));
  p.on("response", r => { if (r.status() >= 400) badRequests.push(r.url() + " :: HTTP " + r.status()); });
  p.on("request", r => { if (!r.url().startsWith(BASE) && !r.url().startsWith("data:") && !r.url().startsWith("blob:")) badRequests.push("external request :: " + r.url()); });
  // "Leave this page?" prompts are accepted so navigation can continue; they are recorded
  // so tests can check that unsaved changes were protected. Other dialogs are dismissed.
  p.on("dialog", d => { dialogsSeen.push(d.type()); return d.type() === "beforeunload" ? d.accept() : d.dismiss(); });
}

let context = await browser.createBrowserContext();
let page = await context.newPage();
await page.setViewport({ width: 1280, height: 800 });
watch(page);

const sleep = ms => new Promise(r => setTimeout(r, ms));
// Chrome occasionally swaps a page's frame while Puppeteer starts the next page load, and
// Puppeteer then reports "Navigating frame was detached" (about 1 in 4 full runs, at random
// places; never in focused repeats, with or without photos). A plain page load that hits exactly
// this error is retried once and listed at the end of the run. Every check still has to pass.
const retriedLoads = [];
async function gotoRetry(p, target) {
  try {
    return await p.goto(target, { waitUntil: "networkidle0" });
  } catch (error) {
    if (!/frame was detached/i.test(error.message)) throw error;
    retriedLoads.push(target.replace(BASE, ""));
    await sleep(300);
    return p.goto(target, { waitUntil: "networkidle0" });
  }
}
const go = p => gotoRetry(page, BASE + p);
const url = () => page.url().replace(BASE, "");
const text = sel => page.$eval(sel, e => e.textContent.trim()).catch(() => null);
const visible = sel => page.$eval(sel, e => !e.closest("[hidden]") && e.getClientRects().length > 0).catch(() => false);
const navLinks = () => page.$$eval(".nav-links a", as => as.map(a => a.textContent.trim()));
const clearAndType = async (sel, value) => { await page.$eval(sel, e => { e.value = ""; e.dispatchEvent(new Event("input", { bubbles: true })); }); if (value) await page.type(sel, value); };
const submitAndWait = sel => Promise.all([page.waitForNavigation({ waitUntil: "networkidle0", timeout: 20000 }), page.click(sel)]);
const count = () => text("#listing-count");
const cardTitles = () => page.$$eval("#home-listing-grid .product-title", hs => hs.map(h => h.textContent.trim()));
const cardIds = () => page.$$eval("#home-listing-grid .product-link", as => as.map(a => new URL(a.href).searchParams.get("id")));
const cardPrices = () => page.$$eval("#home-listing-grid .product-price", ps => ps.map(p => p.textContent.trim()));
const priceValue = t => (t === "Free" ? 0 : Number(t.replace("$", "")));
const chips = () => page.$$eval("#active-filter-list .filter-chip", bs => bs.map(b => b.getAttribute("aria-label")));
const params = () => Object.fromEntries(new URL(page.url()).searchParams);
const clickCategory = async id => { await page.click(`.category-link[data-category="${id}"]`); await sleep(50); };
const storedListings = () => page.evaluate(() => JSON.parse(localStorage.getItem("uwmUserListings") || "[]"));
const fieldValue = sel => page.$eval(sel, e => e.value);
const errorCount = () => page.$$eval("#listing-form .error-message", ps => ps.filter(p => p.textContent).length);
// Clicks where a person would: the centre of the element as shown on screen, whatever is
// on top there. Card photos sit under the card's stretched link, so this is how "click the
// photo" reaches the link. (page.click refuses to click an element that is covered.)
async function clickOnScreen(sel) {
  const el = await page.$(sel);
  await el.scrollIntoView();
  const box = await el.boundingBox();
  await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
}
// Sell form: "Preview listing", then "Post listing" / "Save changes" on the preview.
async function previewAndSave() {
  await page.click("#preview-listing");
  await page.waitForSelector("#listing-preview:not([hidden])", { timeout: 5000 });
  await page.click("#post-listing");
  await page.waitForSelector("#listing-success:not([hidden])", { timeout: 5000 });
}
// A solid-colour PNG written to disk, for photo uploads.
async function writePng(dir, name, color) {
  const data = await page.evaluate(fill => {
    const c = document.createElement("canvas"); c.width = 1600; c.height = 1200;
    const x = c.getContext("2d"); x.fillStyle = fill; x.fillRect(0, 0, 1600, 1200);
    return c.toDataURL("image/png").split(",")[1];
  }, color);
  const file = path.join(dir, name);
  writeFileSync(file, Buffer.from(data, "base64"));
  return file;
}

async function signUp(name, email, password) {
  await go("signup.html");
  await page.type("#signup-name", name);
  await page.type("#signup-email", email);
  await page.type("#signup-password", password);
  await page.type("#signup-confirm", password);
  await page.click("#signup-form button[type=submit]");
  await page.waitForFunction(e => document.querySelector("#signup-message").textContent.includes(e), { timeout: 20000 }, email.trim().toLowerCase());
}
async function logIn(email, password, startPage = "login.html") {
  if (!url().startsWith(startPage)) await go(startPage);
  await clearAndType("#login-email", email);
  await clearAndType("#login-password", password);
  await submitAndWait("#login-form button[type=submit]");
}
async function logOutViaNav() {
  for (const link of await page.$$(".nav-links a")) {
    if ((await link.evaluate(a => a.textContent)).startsWith("Log out")) {
      await link.click();
      break;
    }
  }
  await page.waitForSelector("#logout-dialog[open]");
  await submitAndWait("#logout-dialog button[value=logout]");
}

try {
  // ---------- Public browsing ----------
  section("Public browsing (first-time visitor)");
  await go("index.html");
  check("Homepage opens directly, no redirect to login", url() === "index.html", url());
  await go("");
  check("Site root opens the homepage", ["", "index.html"].includes(url()), url());
  check("Visitor nav: Browse, Log in, Sign up, Sell an item", JSON.stringify(await navLinks()) === JSON.stringify(["Browse", "Log in", "Sign up", "Sell an item"]), JSON.stringify(await navLinks()));
  check(`All ${SAMPLE_COUNT} sample listings shown`, (await count()) === `${SAMPLE_COUNT} listings`, await count());
  check("Default order starts with sample listing 1", (await cardIds())[0] === "1");
  const cardPhotos = await page.$$eval("#home-listing-grid .product-card", cs => cs.map(c => ({
    id: new URL(c.querySelector(".product-link").href).searchParams.get("id"),
    src: c.querySelector("img") ? c.querySelector("img").getAttribute("src") : ""
  })));
  const wrongPhotos = cardPhotos.filter(c => c.src !== "assets/listings/" + (BASELINE.find(b => b.id === c.id) || {}).fileName).map(c => c.id);
  check(`All ${SAMPLE_COUNT} sample cards show their own photo`, cardPhotos.length === SAMPLE_COUNT && wrongPhotos.length === 0, wrongPhotos.join(", "));
  const firstPhotosLoaded = await page.$$eval("#home-listing-grid .product-card img", is => is.slice(0, 4).every(i => i.complete && i.naturalWidth > 0));
  check("Photos at the top of the homepage load", firstPhotosLoaded);
  const ratios = await page.$$eval("#home-listing-grid .listing-image", es => [...new Set(es.map(e => { const r = e.getBoundingClientRect(); return (r.width / r.height).toFixed(2); }))]);
  check("Every photo area is 4:3", ratios.length === 1 && ratios[0] === "1.33", ratios.join(","));
  check("No emoji in listing cards", !/\p{Extended_Pictographic}/u.test(await text("#home-listing-grid")));
  const cardShape = await page.$$eval("#home-listing-grid .product-card", cs => cs.slice(0, 4).map(c => ({
    h: Math.round(c.getBoundingClientRect().height),
    price: !!c.querySelector(".product-price"), title: !!c.querySelector(".product-title"),
    meta: !!c.querySelector(".product-meta-main"), heart: !!c.querySelector(".favorite-toggle")
  })));
  check("Cards in a row have equal height and the same parts", new Set(cardShape.map(c => c.h)).size === 1 && cardShape.every(c => c.price && c.title && c.meta && c.heart), JSON.stringify(cardShape.map(c => c.h)));
  const metaClipped = await page.$eval("#home-listing-grid .product-meta-main", m => getComputedStyle(m).textOverflow === "ellipsis" && getComputedStyle(m).whiteSpace === "nowrap");
  check("Long pickup text is kept to one line", metaClipped);
  const priceAbove = await page.$eval("#home-listing-grid .product-card", c => c.querySelector(".product-price").getBoundingClientRect().top < c.querySelector(".product-title").getBoundingClientRect().top);
  check("Price is shown above the title", priceAbove);
  check("Course code shows on cards that have one", (await page.$$eval("#home-listing-grid .product-course", cs => cs.map(c => c.textContent))).includes("Course: CS 300"));
  const heart = await page.$eval("#home-listing-grid .favorite-toggle", b => ({ label: b.getAttribute("aria-label"), pressed: b.getAttribute("aria-pressed") }));
  check("Card heart has an accessible name and pressed state", heart.label === "Save CS 300 Java Textbook Bundle (2 books)" && heart.pressed === "false", JSON.stringify(heart));

  await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), clickOnScreen("#home-listing-grid .product-card:nth-child(2) .listing-image")]);
  check("Clicking anywhere on a card opens its details", url() === "details.html?id=2", url());
  check("Visitor can view details", (await text("#detail-title")) === "TI-84 Plus CE Graphing Calculator");
  check("Details price matches cards ($85)", (await text("#detail-price")) === "$85", await text("#detail-price"));
  check("Details show the category label", (await text("#detail-category")) === "Electronics");
  check("Details show the pickup area and the landmark separately", (await text("#detail-pickup")) === "On Campus" && (await text("#detail-landmark")) === "Near College Library", `${await text("#detail-pickup")} / ${await text("#detail-landmark")}`);
  check("Details show the posting date", (await text("#detail-posted")) === "Dec 15, 2026", await text("#detail-posted"));
  check("Sample listing is labelled as fictional", await visible("#detail-sample-note"));
  check("Back link is styled", (await page.$eval(".back-link", e => getComputedStyle(e).display)) === "inline-flex");
  check("Visitor sees 'Log in to save favorites'", (await text(".detail-favorite-button")) === "Log in to save favorites");
  await go("details.html?id=999");
  check("Unknown listing shows the not-found state", await visible("#details-error"));
  await go("details.html");
  check("Missing id shows the not-found state", await visible("#details-error"));
  await go("search.html?q=headphones");
  check("Old search.html links redirect with the query", url() === "index.html?q=headphones" && (await count()) === "1 listing", url());
  check("Search results show the listing's photo", await page.$eval("#home-listing-grid .product-card img", i => i.getAttribute("src") === "assets/listings/sample-06-sony-headphones.jpg" && i.complete && i.naturalWidth > 0));

  for (const p of ["favorites.html", "create-listing.html", "my-listings.html"]) {
    await go(p);
    check(`Visitor is sent from ${p} to login`, url() === `login.html?notice=login-required&next=${encodeURIComponent(p)}`, url());
  }
  check("Login-required notice is shown", (await text("#login-message")) === "Please log in or sign up to access this feature.");
  await go("details.html?id=3");
  await page.type("#site-search", "lamp");
  await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), page.keyboard.press("Enter")]);
  check("Header search on another page opens homepage results", url() === "index.html?q=lamp" && (await count()) === "1 listing", url());

  section("Every sample listing has a working details page");
  const broken = [];
  const brokenPhotos = [];
  const sampleData = await page.evaluate(() => window.marketplaceListings.map(l => ({ id: String(l.id), title: l.title, price: l.price, seller: l.seller })));
  check(`Sample data has ${SAMPLE_COUNT} listings with ids 1–${SAMPLE_COUNT}`, JSON.stringify(sampleData.map(l => l.id)) === JSON.stringify(SAMPLE_IDS));
  check("Sample listing ids are unique", new Set(sampleData.map(l => l.id)).size === SAMPLE_COUNT);
  const currentSamples = await page.evaluate(() => window.marketplaceListings.map(l => ({ id: String(l.id), title: l.title, description: l.description, imageFile: l.imageFile })));
  const changedSamples = BASELINE.filter((b, i) => !currentSamples[i] || currentSamples[i].id !== b.id || currentSamples[i].title !== b.title || currentSamples[i].description !== b.description).map(b => b.id);
  check("Sample IDs, titles, and descriptions match the saved baseline", currentSamples.length === BASELINE.length && changedSamples.length === 0, changedSamples.join(", "));
  const manifestFiles = Object.fromEntries([...MANIFEST.matchAll(/^\| (\d+) \| .*? \| `([^`]+)` \|/gm)].map(m => [m[1], m[2]]));
  const stem = f => f.replace(/\.(jpe?g|webp)$/i, "");
  const badFiles = BASELINE.filter((b, i) => manifestFiles[b.id] !== b.fileName || (currentSamples[i].imageFile && stem(currentSamples[i].imageFile) !== stem(b.fileName))).map(b => b.id);
  check("Photo file names (MANIFEST.md and any assigned imageFile) match the baseline", badFiles.length === 0, badFiles.join(", "));
  for (const l of sampleData) {
    await go("details.html?id=" + l.id);
    const shown = await page.evaluate(() => ({
      title: document.querySelector("#detail-title").textContent,
      price: document.querySelector("#detail-price").textContent,
      seller: document.querySelector("#detail-seller").textContent,
      category: document.querySelector("#detail-category").textContent,
      sample: !document.querySelector("#detail-sample-note").hidden,
      posted: document.querySelector("#detail-posted").textContent,
      tab: document.title,
      photo: (() => { const i = document.querySelector("#detail-image img"); return i ? { src: i.getAttribute("src"), alt: i.alt, loaded: i.complete && i.naturalWidth > 0, ratio: +(i.naturalWidth / i.naturalHeight).toFixed(2) } : null; })()
    }));
    const expectedFile = "assets/listings/" + BASELINE.find(b => b.id === l.id).fileName;
    if (!shown.photo || shown.photo.src !== expectedFile || shown.photo.alt !== l.title || !shown.photo.loaded || shown.photo.ratio !== 1.33) {
      brokenPhotos.push(l.id + (shown.photo ? ` (${shown.photo.src}, ratio ${shown.photo.ratio})` : " (no photo)"));
    }
    const expectedPrice = l.price === 0 ? "Free" : "$" + l.price;
    if (shown.title !== l.title || shown.price !== expectedPrice || shown.seller !== l.seller || !shown.category || !shown.sample || !shown.posted || shown.tab !== l.title + " | UW Marketplace") {
      broken.push(l.id);
    }
  }
  check(`All ${SAMPLE_COUNT} details pages show title, price, seller, category, date, and sample label`, broken.length === 0, broken.length ? "broken: " + broken.join(", ") : "");
  check(`All ${SAMPLE_COUNT} details pages load their own 4:3 photo, with the title as alt text`, brokenPhotos.length === 0, brokenPhotos.join("; "));

  // ---------- Search, categories, filters, sorting ----------
  section("Keyword search");
  await go("index.html");
  await page.type("#site-search", "desk");
  check("Search 'desk' filters as you type", (await count()) === "2 listings", await count());
  check("Search is kept in the URL", url() === "index.html?q=desk", url());
  await clearAndType("#site-search", "winter boots");
  check("Every word must match ('winter boots')", (await count()) === "1 listing" && (await cardTitles())[0] === "Insulated Winter Boots (men's 10)", await count());
  await clearAndType("#site-search", "cs300");
  check("Course codes match without the space ('cs300')", (await count()) === "1 listing", await count());
  await clearAndType("#site-search", "kayak");
  check("No matches shows the empty state", await visible("#no-listings") && !(await visible("#home-listing-grid")));
  await page.click("#empty-clear-filters");
  check("Empty-state button clears everything", (await count()) === `${SAMPLE_COUNT} listings` && (await page.$eval("#site-search", e => e.value)) === "" && url() === "index.html");

  section("Categories");
  const sidebarCounts = await page.$$eval(".category-link", ls => ls.map(l => [l.dataset.category, Number(l.querySelector(".category-count").textContent)]));
  check("Sidebar lists All listings + 8 categories", sidebarCounts.length === 9 && sidebarCounts[0][0] === "", JSON.stringify(sidebarCounts.map(c => c[0])));
  check("Category counts add up to all listings", sidebarCounts.slice(1).reduce((s, c) => s + c[1], 0) === SAMPLE_COUNT && sidebarCounts[0][1] === SAMPLE_COUNT);
  for (const [id, [label, n]] of Object.entries(CATEGORY_COUNTS)) {
    await clickCategory(id);
    const shownIds = await cardIds();
    const categories = await page.evaluate(ids => ids.map(i => window.marketplaceListings.find(l => String(l.id) === i).category), shownIds);
    const ok = (await count()) === `${n} listing${n === 1 ? "" : "s"}` &&
      (await text("#results-heading")) === label &&
      params().category === id &&
      (await page.$eval(`.category-link[data-category="${id}"]`, a => a.getAttribute("aria-current"))) === "true" &&
      categories.every(c => c === id);
    check(`Category: ${label} (${n})`, ok, `${await count()}, url ${url()}`);
  }
  await clickCategory("");
  check("'All listings' shows everything again", (await count()) === `${SAMPLE_COUNT} listings` && url() === "index.html");
  await go("index.html?category=not-a-category");
  check("Unknown category in the URL is ignored", (await count()) === `${SAMPLE_COUNT} listings` && url() === "index.html", url());

  section("Price range");
  await go("index.html");
  await page.type("#min-price", "20");
  await page.type("#max-price", "50");
  const inRange = (await cardPrices()).map(priceValue);
  check(`$20–$50 shows ${PRICE_20_TO_50} listings, all in range`, inRange.length === PRICE_20_TO_50 && inRange.every(p => p >= 20 && p <= 50), `${inRange.length}`);
  check("Price range is kept in the URL", params().min === "20" && params().max === "50");
  check("Price range chip shown", (await chips()).includes("Remove filter: $20 – $50"), JSON.stringify(await chips()));
  await clearAndType("#max-price", "10");
  check("Min above max shows an error", (await text("#price-error")) === "Minimum price can't be more than the maximum." && (await page.$eval("#max-price", e => e.getAttribute("aria-invalid"))) === "true");
  check("Invalid range is not applied (and not put in the URL)", (await count()) === `${SAMPLE_COUNT} listings` && !params().min && !params().max);
  await clearAndType("#max-price", "");
  await clearAndType("#min-price", "abc");
  check("Non-numeric price shows an error", (await text("#price-error")).startsWith("Enter a minimum price") && (await count()) === `${SAMPLE_COUNT} listings`);
  await clearAndType("#min-price", "-5");
  check("Negative price shows an error", (await text("#price-error")) === "Minimum price can't be negative.");
  await clearAndType("#min-price", "12.345");
  check("More than 2 decimals is rejected", (await text("#price-error")).startsWith("Enter a minimum price"));
  await clearAndType("#min-price", "60");
  const atLeast60 = (await cardPrices()).map(priceValue);
  check("Fixing the price clears the error and applies it", (await text("#price-error")) === "" && atLeast60.length > 0 && atLeast60.every(p => p >= 60), atLeast60.join(","));
  await go("index.html?min=abc&max=-3");
  check("Invalid prices in a shared URL are ignored and tidied away", (await count()) === `${SAMPLE_COUNT} listings` && url() === "index.html", url());

  section("Free items");
  await go("index.html");
  await page.click("#free-filter");
  check(`Free items only shows the ${FREE_IDS.length} free listings`, JSON.stringify((await cardIds()).sort()) === JSON.stringify([...FREE_IDS].sort()) && (await cardPrices()).every(p => p === "Free"));
  check("Free filter is kept in the URL", params().free === "1");
  check("Free prices are shown in green", await page.$eval("#home-listing-grid .product-price", p => p.classList.contains("is-free")));
  await page.type("#min-price", "10");
  check("Free + minimum $10 correctly finds nothing", (await count()) === "0 listings" && await visible("#no-listings"));

  section("Condition and pickup area");
  for (const [id, n] of Object.entries(CONDITION_COUNTS)) {
    await go("index.html?condition=" + id);
    check(`Condition: ${id} (${n})`, (await count()) === `${n} listing${n === 1 ? "" : "s"}` && (await page.$eval(`#condition-list input[value="${id}"]`, b => b.checked)), await count());
  }
  await go("index.html");
  await page.click('#condition-list input[value="new"]');
  await page.click('#condition-list input[value="like-new"]');
  check("Two conditions together show either one", (await count()) === `${CONDITION_COUNTS["new"] + CONDITION_COUNTS["like-new"]} listings` && params().condition === "new,like-new", await count());
  for (const [id, n] of Object.entries(PICKUP_COUNTS)) {
    await go("index.html");
    await page.select("#pickup-filter", id);
    check(`Pickup area: ${id} (${n})`, (await count()) === `${n} listings` && params().pickup === id, await count());
  }
  await go("index.html");
  await page.type("#course-filter", "math 221");
  check("Course filter 'math 221' finds both MATH 221 listings", JSON.stringify((await cardIds()).sort()) === JSON.stringify(["2", "7"]), (await cardIds()).join(","));

  section("Filters combined");
  await go("index.html");
  await clickCategory("electronics");
  await page.click('#condition-list input[value="good"]');
  await page.type("#max-price", "60");
  check("Electronics + Good + up to $60 = listings 6 and 12", JSON.stringify((await cardIds()).sort()) === JSON.stringify(["12", "6"]), (await cardIds()).join(","));
  check("Each active filter has a chip", JSON.stringify(await chips()) === JSON.stringify(["Remove filter: Electronics", "Remove filter: Up to $60", "Remove filter: Good"]), JSON.stringify(await chips()));
  await page.click('.filter-chip[aria-label="Remove filter: Good"]');
  await sleep(50);
  check("Removing one chip removes only that filter", (await count()) === "2 listings" && !params().condition && params().category === "electronics" && params().max === "60" && !(await page.$eval('#condition-list input[value="good"]', b => b.checked)), url());
  await page.click('.filter-chip[aria-label="Remove filter: Up to $60"]');
  await sleep(50);
  check("Removing the price chip empties the price box", (await page.$eval("#max-price", e => e.value)) === "" && (await count()) === "4 listings");
  await go("index.html?category=textbooks&pickup=on-campus&q=textbook");
  check("Category + pickup + search from a URL", JSON.stringify((await cardIds()).sort()) === JSON.stringify(["1", "7", "9"]), (await cardIds()).join(","));
  await page.select("#sort-select", "price-desc");
  await page.click("#clear-all-filters");
  await sleep(50);
  check("Clear all removes every filter but keeps the sort", (await count()) === `${SAMPLE_COUNT} listings` && url() === "index.html?sort=price-desc" && !(await visible("#active-filters")), url());

  section("Sorting");
  await go("index.html?sort=price-asc");
  const asc = (await cardPrices()).map(priceValue);
  check("Lowest price first", asc.every((p, i) => i === 0 || asc[i - 1] <= p) && asc[0] === 0, asc.slice(0, 5).join(","));
  await page.select("#sort-select", "price-desc");
  const desc = (await cardPrices()).map(priceValue);
  check("Highest price first", desc.every((p, i) => i === 0 || desc[i - 1] >= p) && (await cardTitles())[0] === "Trek FX 2 Hybrid Bike (medium frame)", desc.slice(0, 5).join(","));
  await page.select("#sort-select", "newest");
  check("Newest first uses the posting date", JSON.stringify((await cardIds()).slice(0, 3)) === JSON.stringify(NEWEST_IDS), (await cardIds()).slice(0, 3).join(","));
  await page.select("#sort-select", "");
  check("Suggested (default) restores the original order and URL", (await cardIds())[0] === "1" && url() === "index.html");
  await go("index.html?category=dorm-household&sort=price-asc");
  check("Sorting works within a category", JSON.stringify(await cardIds()) === JSON.stringify(["17", "5", "16", "15"]), (await cardIds()).join(","));

  section("Shared links, refresh, and Back/Forward");
  const sharedUrl = "index.html?q=calculator&category=electronics&max=100&condition=good&sort=price-desc";
  const other = await browser.createBrowserContext();
  const friend = await other.newPage();
  watch(friend);
  await gotoRetry(friend, BASE + sharedUrl);
  const friendState = await friend.evaluate(() => ({
    ids: [...document.querySelectorAll("#home-listing-grid .product-link")].map(a => new URL(a.href).searchParams.get("id")),
    q: document.querySelector("#site-search").value,
    max: document.querySelector("#max-price").value,
    good: document.querySelector('#condition-list input[value="good"]').checked,
    sort: document.querySelector("#sort-select").value,
    heading: document.querySelector("#results-heading").textContent
  }));
  check("A shared filtered URL opens with the same filters and results (new browser profile)", JSON.stringify(friendState.ids) === JSON.stringify(["2", "12"]) && friendState.q === "calculator" && friendState.max === "100" && friendState.good && friendState.sort === "price-desc" && friendState.heading === "Electronics", JSON.stringify(friendState));
  await other.close();
  await go(sharedUrl);
  await page.reload({ waitUntil: "networkidle0" });
  check("Refreshing keeps the filters", JSON.stringify(await cardIds()) === JSON.stringify(["2", "12"]) && url() === sharedUrl, url());

  await go("index.html");
  await clickCategory("furniture");
  await page.select("#sort-select", "price-asc");
  await page.click('#condition-list input[value="good"]');
  check("Three choices made (category, sort, condition)", url() === "index.html?category=furniture&condition=good&sort=price-asc", url());
  await page.goBack();
  await sleep(100);
  check("Back undoes the last choice (condition)", url() === "index.html?category=furniture&sort=price-asc" && !(await page.$eval('#condition-list input[value="good"]', b => b.checked)) && (await count()) === "3 listings", url());
  await page.goBack();
  await sleep(100);
  check("Back again undoes the sort", url() === "index.html?category=furniture" && (await page.$eval("#sort-select", s => s.value)) === "", url());
  await page.goBack();
  await sleep(100);
  check("Back again returns to all listings", url() === "index.html" && (await count()) === `${SAMPLE_COUNT} listings` && (await text("#results-heading")) === "All listings", url());
  await page.goForward();
  await sleep(100);
  check("Forward restores the category", url() === "index.html?category=furniture" && (await count()) === "3 listings", url());
  await page.select("#sort-select", "price-desc");
  await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), clickOnScreen("#home-listing-grid .product-card .listing-image")]);
  check("Opened a listing from filtered results", url().startsWith("details.html?id="));
  check("'Back to listings' links to the same filtered results", (await page.$eval(".back-link", a => a.getAttribute("href"))) === "index.html?category=furniture&sort=price-desc");
  await page.goBack({ waitUntil: "networkidle0" });
  await sleep(100);
  check("Browser Back from details restores the filtered results", url() === "index.html?category=furniture&sort=price-desc" && (await count()) === "3 listings" && (await page.$eval("#sort-select", s => s.value)) === "price-desc", url());

  // ---------- Sign up ----------
  section("Sign up");
  for (const [p, form] of [["login.html", "#login-form"], ["signup.html", "#signup-form"]]) {
    await go(p);
    const notice = await page.evaluate(f => {
      const n = document.querySelector(".auth-demo-notice");
      return n && n.getClientRects().length > 0 && n.compareDocumentPosition(document.querySelector(f)) & Node.DOCUMENT_POSITION_FOLLOWING ? n.textContent : "";
    }, form);
    check(`${p}: a visible notice above the form says sign-in is simulated and not to use a real NetID password`, /simulated/i.test(notice) && /never (enter|use) your real NetID password/i.test(notice), notice.trim().replace(/\s+/g, " "));
  }
  await go("signup.html");
  await page.click("#signup-form button[type=submit]");
  check("Empty form shows 4 field errors", (await page.$$eval("#signup-form .error-message", ps => ps.filter(p => p.textContent).length)) === 4);
  await page.type("#signup-name", "Test Student");
  await page.type("#signup-email", "test@gmail.com");
  await page.type("#signup-password", "weak");
  await page.type("#signup-confirm", "weaker");
  await page.click("#signup-form button[type=submit]");
  check("Non-@wisc.edu email rejected", (await text("#signup-email-error")).includes("@wisc.edu"));
  check("Weak password rejected", (await text("#signup-password-error")).startsWith("Password needs"));
  check("Mismatched confirmation rejected", (await text("#signup-confirm-error")) === "Passwords do not match.");
  check("Password checklist updates live", (await page.$$eval(".password-rules li.met", l => l.length)) === 1);
  await signUp("Test Student", "  Test.Student@WISC.edu ", "Demo!Pass123");
  check("Valid account created (email normalized)", (await text("#signup-message")).includes("test.student@wisc.edu"));
  check("Raw password is not stored", !(await page.evaluate(() => localStorage.getItem("uwmAccounts"))).includes("Demo!Pass123"));
  await page.type("#signup-name", "Duplicate");
  await page.type("#signup-email", "test.student@wisc.edu");
  await page.type("#signup-password", "Demo!Pass123");
  await page.type("#signup-confirm", "Demo!Pass123");
  await page.click("#signup-form button[type=submit]");
  check("Duplicate email rejected", (await text("#signup-email-error")).includes("already exists"));
  await signUp("Other Badger", "other.badger@wisc.edu", "Other#Pass99");

  // ---------- Guest favorites prompt + return ----------
  section("Guests and favorites: log in, then return");
  const guestUrl = "index.html?category=electronics&sort=price-asc";
  await go(guestUrl);
  const firstElectronics = (await cardIds())[0];
  await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), page.click("#home-listing-grid .favorite-toggle")]);
  check("Guest clicking a card heart is asked to log in", url() === "login.html?notice=save-favorite&next=" + encodeURIComponent(guestUrl), url());
  check("The login page explains why", (await text("#login-message")) === "Log in to save favorites. You'll come back to where you were.");
  check("Nothing was saved for the guest", (await page.evaluate(() => Object.keys(localStorage).filter(k => k.startsWith("uwmFavorites:")).length)) === 0);
  await page.type("#login-email", "test.student@wisc.edu");
  await page.type("#login-password", "WrongPass!1");
  await page.click("#login-form button[type=submit]");
  await page.waitForFunction(() => document.querySelector("#login-message").textContent === "Invalid email or password.", { timeout: 20000 });
  check("Wrong password rejected", true);
  await logIn("test.student@wisc.edu", "Demo!Pass123", "login.html");
  check("After logging in, the visitor is back on the same filtered results", url() === guestUrl, url());
  check("Member nav", JSON.stringify(await navLinks()) === JSON.stringify(["Browse", "Favorites", "My Listings", "Log out (Test)", "Sell an item"]), JSON.stringify(await navLinks()));
  await logOutViaNav();
  await go("details.html?id=2");
  await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), page.click(".detail-favorite-button")]);
  await logIn("test.student@wisc.edu", "Demo!Pass123", "login.html");
  check("'Log in to save favorites' on a listing returns to that listing", url() === "details.html?id=2", url());

  // ---------- Favorites from cards ----------
  section("Favorites from cards and details");
  await go(guestUrl);
  const heartSelector = `#home-listing-grid .product-card:has(a[href="details.html?id=${firstElectronics}"]) .favorite-toggle`;
  await page.click(heartSelector);
  await sleep(100);
  check("Card heart saves the item without opening it", url() === guestUrl && (await page.$eval(heartSelector, b => b.getAttribute("aria-pressed"))) === "true");
  await page.reload({ waitUntil: "networkidle0" });
  check("Saved heart stays filled after refresh", (await page.$eval(heartSelector, b => b.getAttribute("aria-pressed"))) === "true");
  await page.click(heartSelector);
  await sleep(100);
  check("Clicking again removes it", (await page.$eval(heartSelector, b => b.getAttribute("aria-pressed"))) === "false" && url() === guestUrl);
  await page.focus(`#home-listing-grid .product-card:nth-child(2) .favorite-toggle`);
  await page.keyboard.press("Enter");
  await sleep(100);
  check("The heart works from the keyboard", (await page.$eval(`#home-listing-grid .product-card:nth-child(2) .favorite-toggle`, b => b.getAttribute("aria-pressed"))) === "true" && url() === guestUrl);
  const keyboardSavedId = await page.$eval("#home-listing-grid .product-card:nth-child(2) .product-link", a => new URL(a.href).searchParams.get("id"));
  await go("details.html?id=" + keyboardSavedId);
  check("An item saved from a card shows as saved on its details page", (await text("#favorite-button")) === "Saved to Favorites");
  await go("details.html?id=2");
  await page.click("#favorite-button");
  await go("details.html?id=5");
  await page.click("#favorite-button");
  check("Save to Favorites on details toggles on", (await text("#favorite-button")) === "Saved to Favorites" && (await page.$eval("#favorite-button", e => e.getAttribute("aria-pressed"))) === "true");
  await go("favorites.html");
  const favCount = Number((await text("#favorites-count")).split(" ")[0]);
  check("Favorites page lists the saved listings", favCount >= 2, await text("#favorites-count"));
  check("Favorites cards use h2 under the page h1", (await page.$$eval("#favorites-grid h2", h => h.length)) === favCount);
  check("Favorites cards show their photos", await page.$$eval("#favorites-grid .product-card", cs => cs.every(c => { const i = c.querySelector("img"); return i && i.getAttribute("src").startsWith("assets/listings/sample-") && i.complete && i.naturalWidth > 0; })));
  check("Every favorites card shows a pressed heart", (await page.$$eval("#favorites-grid .favorite-toggle", bs => bs.every(b => b.getAttribute("aria-pressed") === "true"))));
  await page.click("#favorites-grid .favorite-toggle");
  await sleep(100);
  check("Unsaving on the Favorites page removes the card and keeps focus", (await text("#favorites-count")).startsWith(String(favCount - 1)) && (await page.evaluate(() => document.activeElement.id)) === "favorites-heading");
  await page.reload({ waitUntil: "networkidle0" });
  check("Favorites persist after refresh", (await text("#favorites-count")).startsWith(String(favCount - 1)));
  while (await page.$("#favorites-grid .favorite-toggle")) {
    await page.click("#favorites-grid .favorite-toggle");
    await sleep(60);
  }
  check("Empty favorites state", await visible("#favorites-empty") && !(await visible("#favorites-grid")));
  await go("details.html?id=2");
  await page.click("#favorite-button");

  // ---------- Create listing ----------
  section("Create listing");
  await go("create-listing.html");
  const formOptions = await page.evaluate(() => ({
    categories: [...document.querySelectorAll("#listing-category option")].map(o => o.value).filter(Boolean),
    conditions: [...document.querySelectorAll("#listing-condition option")].map(o => o.value).filter(Boolean),
    pickups: [...document.querySelectorAll("#listing-pickup option")].map(o => o.value).filter(Boolean)
  }));
  check("Sell form offers the same 8 categories as the filters", JSON.stringify(formOptions.categories) === JSON.stringify(Object.keys(CATEGORY_COUNTS)), formOptions.categories.join(","));
  check("Sell form conditions and pickup areas match the filters", formOptions.conditions.join() === "New,Like New,Good,Used" && formOptions.pickups.join() === "On Campus,Near Campus,Off Campus");
  await page.click("#preview-listing");
  check("Empty form shows 6 required-field errors", (await page.$$eval("#listing-form .error-message", ps => ps.filter(p => p.textContent).length)) === 6);
  check("Focus moves to the first error", (await page.evaluate(() => document.activeElement.id)) === "listing-title");
  await page.type("#listing-title", "Organic Chemistry 8th Ed");
  await page.type("#listing-price", "42.5");
  await page.select("#listing-category", "textbooks");
  await page.select("#listing-condition", "Good");
  await page.select("#listing-pickup", "On Campus");
  await page.type("#listing-course", "chem   343");
  await page.type("#listing-description", "Some highlighting in chapters 1-4, otherwise clean.");
  await previewAndSave();
  check("Listing without a photo is posted", (await text(".posted-price")) === "$42.50" && (await text("#posted-preview")).includes("CHEM 343") && (await text("#posted-preview")).includes("Textbooks and course materials"), await text("#posted-preview"));
  check("Posted preview uses the placeholder, not an emoji", (await page.$$eval("#posted-preview .listing-image-placeholder", p => p.length)) === 1 && !/\p{Extended_Pictographic}/u.test(await text("#posted-preview")));
  await page.click("#post-another");
  check("Post another resets the form", (await page.$eval("#listing-title", e => e.value)) === "" && await visible("#listing-form"));

  const tmp = mkdtempSync(path.join(tmpdir(), "uwm-e2e-"));
  writeFileSync(path.join(tmp, "notes.txt"), "not an image");
  await (await page.$("#listing-image")).uploadFile(path.join(tmp, "notes.txt"));
  await sleep(300);
  check("Non-image file rejected", (await text("#listing-image-error")).includes("JPG, PNG"));
  await (await page.$("#listing-image")).uploadFile(await writePng(tmp, "bike.png", "#3a6ea5"));
  await page.waitForSelector("#image-preview:not([hidden])", { timeout: 5000 });
  check("Photo preview shown", true);
  await page.type("#listing-title", "Single-Speed Commuter Bike");
  await page.type("#listing-price", "0");
  await page.select("#listing-category", "bicycles");
  await page.select("#listing-condition", "Like New");
  await page.select("#listing-pickup", "Near Campus");
  await page.type("#listing-description", "Moving out, rides well. Needs a new bell.");
  await previewAndSave();
  check("Listing with a photo is posted", await page.$eval("#posted-preview img", i => i.src.startsWith("data:image/jpeg")));
  check("A $0 price shows as Free", (await text(".posted-price")) === "Free", await text(".posted-price"));
  const stored = await page.evaluate(() => JSON.parse(localStorage.getItem("uwmUserListings")));
  check("New listings store the category id and no emoji", stored.length === 2 && stored[0].category === "textbooks" && stored[1].category === "bicycles" && stored.every(l => !("emoji" in l)));
  const bikeId = stored[1].id;
  const chemId = stored[0].id;

  section("Student listings across pages");
  await go("index.html");
  check("Student listings appear first in Suggested order", (await count()) === `${SAMPLE_COUNT + 2} listings` && (await cardTitles())[0] === "Single-Speed Commuter Bike");
  check("A student listing without a photo still shows the 'No photo' placeholder", await page.$eval(`#home-listing-grid .product-card:has(a[href="details.html?id=${encodeURIComponent(stored[0].id)}"])`, c => !c.querySelector("img") && c.querySelector(".listing-image-placeholder").textContent === "No photo"));
  check("Uploaded photo shows on the homepage card", await page.$eval("#home-listing-grid .product-card img", i => i.complete && i.naturalWidth > 0));
  await clickCategory("bicycles");
  check("Student listing appears under its new category", (await count()) === "3 listings" && (await cardTitles()).includes("Single-Speed Commuter Bike"));
  await go("index.html?sort=newest");
  check("Student listings are newest", (await cardTitles())[0] === "Single-Speed Commuter Bike");
  await go("index.html?free=1");
  check("Free student listing appears under Free items", (await count()) === "4 listings");
  await go("index.html");
  await page.type("#site-search", "chem");
  check("Search finds a student listing", (await cardTitles()).includes("Organic Chemistry 8th Ed"));
  await go("details.html?id=" + encodeURIComponent(bikeId));
  check("Student listing details show the seller's name", (await text("#detail-seller")) === "Test Student");
  check("Student listing details show the category label", (await text("#detail-category")) === "Bicycles");
  check("Student listing is not labelled as a sample", !(await visible("#detail-sample-note")));
  check("Uploaded photo shows on the details page", await page.$eval("#detail-image img", i => i.complete && i.naturalWidth > 0 && i.alt === "Single-Speed Commuter Bike"));
  await page.click("#favorite-button");

  section("Listings saved before V1.2 still work");
  await page.evaluate(() => {
    const listings = JSON.parse(localStorage.getItem("uwmUserListings"));
    listings.push({ id: "user-legacy-1", title: "Old Format Desk Organizer", price: 6, category: "School Supplies", condition: "Good", courseCode: "", pickupArea: "On Campus", description: "Saved with an old category name.", seller: "Test Student", ownerEmail: "test.student@wisc.edu", image: "", emoji: "✏️", createdAt: "2026-11-01T12:00:00.000Z" });
    localStorage.setItem("uwmUserListings", JSON.stringify(listings));
  });
  await go("index.html?category=school-supplies");
  check("An old 'School Supplies' listing shows under School supplies", (await cardTitles()).includes("Old Format Desk Organizer"));
  await go("details.html?id=user-legacy-1");
  check("Its details page shows the new category label and date", (await text("#detail-category")) === "School supplies" && (await text("#detail-posted")) === "Nov 1, 2026");

  // ---------- My listings ----------
  section("My listings");
  await go("my-listings.html");
  check("My Listings shows 3", (await text("#my-listings-count")) === "You have 3 listings.");
  check("My Listings cards show the posting date", (await text("#my-listings-grid")).includes("Posted "));
  check("Own listings have no favorite heart", (await page.$$("#my-listings-grid .favorite-toggle")).length === 0);
  await page.click(".btn-danger-outline");
  await sleep(100);
  check("Delete asks for confirmation", await page.$eval("#delete-dialog", d => d.open));
  await page.keyboard.press("Escape");
  await sleep(100);
  check("Esc cancels the delete", (await text("#my-listings-count")) === "You have 3 listings.");
  await page.click(".btn-danger-outline");
  await sleep(100);
  await page.click("#confirm-delete");
  await sleep(200);
  check("Confirming deletes the listing", (await text("#my-listings-count")) === "You have 2 listings." && (await text("#my-listings-message")).includes("was deleted"));
  await go("index.html");
  check("A deleted listing disappears from the homepage", !(await cardTitles()).includes("Single-Speed Commuter Bike"));
  await go("favorites.html");
  check("A deleted listing drops out of Favorites", (await text("#favorites-count")) === "1 saved listing", await text("#favorites-count"));

  // ---------- V1.3: details page ----------
  section("Details page layout");
  await go("details.html?id=2");
  const detailBoxes = await page.evaluate(() => {
    const box = sel => { const r = document.querySelector(sel).getBoundingClientRect(); return { top: Math.round(r.top), left: Math.round(r.left), bottom: Math.round(r.bottom), right: Math.round(r.right) }; };
    return { media: box(".detail-media"), info: box(".detail-information"), description: box(".detail-description") };
  });
  check("Desktop: photo on the left, details on the right", detailBoxes.media.right <= detailBoxes.info.left && Math.abs(detailBoxes.media.top - detailBoxes.info.top) < 5, JSON.stringify(detailBoxes));
  check("Desktop: description sits under the photo", detailBoxes.description.top >= detailBoxes.media.bottom && detailBoxes.description.left === detailBoxes.media.left);
  const priceStyle = await page.$eval("#detail-price", e => parseFloat(getComputedStyle(e).fontSize));
  check("Title and price are the most prominent text", priceStyle >= 24 && (await page.$$eval("h1", hs => hs.filter(h => !h.closest("[hidden]")).length)) === 1, `price ${priceStyle}px`);
  check("Condition, pickup area, landmark, course, date and seller are listed", (await page.$$eval(".detail-properties dt", ds => ds.filter(d => !d.closest("[hidden]")).map(d => d.textContent).join())) === "Condition,Pickup area,Pickup landmark,Course,Posted,Seller", await page.$$eval(".detail-properties dt", ds => ds.filter(d => !d.closest("[hidden]")).map(d => d.textContent).join()));
  check("Category links to that category's results", (await page.$eval("#detail-category", a => a.getAttribute("href"))) === "index.html?category=electronics");
  check("No messaging, Contact Seller, ratings or badges", !/\b(contact seller|message seller|ratings?|verified|buy now)\b/i.test(await text("main")));
  check("Sample listings never offer Edit", !(await visible("#detail-edit-link")));

  section("Related listings");
  const related = await page.evaluate(() => ({
    heading: document.querySelector("#related-heading").textContent,
    ids: [...document.querySelectorAll("#related-grid .product-link")].map(a => new URL(a.href).searchParams.get("id")),
    headings: [...document.querySelectorAll("#related-grid .product-title")].map(h => h.tagName),
    seeAll: document.querySelector("#related-see-all").getAttribute("href")
  }));
  const relatedCategories = await page.evaluate(ids => ids.map(i => findListingById(i).category), related.ids);
  check("Related listings come from the same category", related.ids.length > 0 && relatedCategories.every(c => c === "electronics"), related.ids.join(","));
  check("The current listing is never in its own related list", !related.ids.includes("2"));
  check("At most 4 related listings, as h3 cards under the h2", related.ids.length <= 4 && related.headings.every(h => h === "H3") && related.heading === "More in Electronics", related.heading);
  check("'See all' opens the whole category", related.seeAll === "index.html?category=electronics");
  check("Related cards have working hearts for members", (await page.$$("#related-grid .favorite-toggle")).length === related.ids.length);
  const relatedPhotos = await page.$$eval("#related-grid .product-card", cs => cs.map(c => { const i = c.querySelector("img"); i.scrollIntoView(); return [new URL(c.querySelector(".product-link").href).searchParams.get("id"), i.getAttribute("src")]; }));
  check("Related listings show their own photos", relatedPhotos.every(([id, src]) => src === "assets/listings/" + BASELINE.find(b => b.id === id).fileName), JSON.stringify(relatedPhotos));
  await go("details.html?id=" + encodeURIComponent(chemId));
  const chemRelated = await page.$$eval("#related-grid .product-link", as => as.map(a => new URL(a.href).searchParams.get("id")));
  check("A student listing gets related sample listings (and not itself)", chemRelated.length === 4 && !chemRelated.includes(chemId), chemRelated.join(","));
  check("Details never show the seller's email", !(await page.evaluate(() => document.body.textContent.includes("@wisc.edu"))));
  check("The owner sees 'Edit listing' on their own listing", (await visible("#detail-edit-link")) && (await page.$eval("#detail-edit-link", a => a.getAttribute("href"))) === "create-listing.html?edit=" + encodeURIComponent(chemId));
  await go("details.html?id=19");
  await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), clickOnScreen("#related-grid .product-card .listing-image")]);
  check("Clicking a related card opens that listing", url() === "details.html?id=20", url());

  section("Returning to the filtered results");
  const filtered = "index.html?category=dorm-household&condition=good&sort=price-asc";
  await go(filtered);
  const filteredCount = await count();
  await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), clickOnScreen("#home-listing-grid .product-card .listing-image")]);
  check("Back link points at the filtered results", (await page.$eval(".back-link", a => a.getAttribute("href"))) === filtered);
  await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), clickOnScreen("#related-grid .product-card .listing-image")]);
  check("…still after moving to a related listing", (await page.$eval(".back-link", a => a.getAttribute("href"))) === filtered, await page.$eval(".back-link", a => a.getAttribute("href")));
  await submitAndWait(".back-link");
  check("The back link restores the same filters and results", url() === filtered && (await count()) === filteredCount && (await page.$eval("#sort-select", s => s.value)) === "price-asc");
  await go("details.html?id=" + encodeURIComponent("5"));
  await page.evaluate(() => sessionStorage.setItem("uwmLastBrowse", "?q=<script>"));
  await page.reload({ waitUntil: "networkidle0" });
  check("A tampered saved address is ignored", (await page.$eval(".back-link", a => a.getAttribute("href"))) === "index.html");

  // ---------- V1.3: sell form ----------
  section("Sell form: landmark, course code, photo");
  await go("create-listing.html");
  check("Course code is folded away by default", !(await page.$eval("#course-details", d => d.open)));
  await page.select("#listing-category", "furniture");
  check("…and stays folded for unrelated items (furniture)", !(await page.$eval("#course-details", d => d.open)));
  await page.select("#listing-category", "textbooks");
  check("…and opens for textbooks", await page.$eval("#course-details", d => d.open));
  check("Pickup area is still a dropdown", (await page.$eval("#listing-pickup", e => e.tagName)) === "SELECT");
  check("Landmark field explains to use public places", (await text("#listing-pickup-spot-hint")).includes("public place") && (await page.$eval("#listing-pickup-spot", e => e.labels[0].textContent)).includes("optional"));
  for (const bad of ["1410 Engineering Drive", "Room 204", "Apt #3", "608-555-0123", "seller@wisc.edu"]) {
    await clearAndType("#listing-pickup-spot", bad);
    await page.click("#preview-listing");
    check(`Landmark '${bad}' is rejected`, (await text("#listing-pickup-spot-error")).startsWith("Use a public landmark") && (await page.$eval("#listing-pickup-spot", e => e.getAttribute("aria-invalid"))) === "true");
  }
  await clearAndType("#listing-pickup-spot", "College Library");
  await page.click("#preview-listing");
  check("A public landmark is accepted", (await text("#listing-pickup-spot-error")) === "");
  await clearAndType("#listing-course", "12345");
  await page.select("#listing-category", "furniture");
  await page.evaluate(() => { document.querySelector("#course-details").open = false; }); // folded away again by the student
  await clearAndType("#listing-title", "ab");
  await clearAndType("#listing-price", "-3");
  await page.click("#preview-listing");
  check("Invalid values show accessible errors and no preview", (await text("#listing-title-error")).includes("at least 3") && (await text("#listing-price-error")) === "Price can't be negative." && !(await visible("#listing-preview")) && (await page.evaluate(() => document.activeElement.id)) === "listing-title");
  check("An invalid course code opens its section to show the error", await page.$eval("#course-details", d => d.open) && (await text("#listing-course-error")).startsWith("Course code"));

  section("Preview before publishing");
  await go("create-listing.html");
  const beforeCount = (await storedListings()).length;
  await page.type("#listing-title", "Wooden Desk Chair");
  await page.type("#listing-price", "25");
  await page.select("#listing-category", "furniture");
  await page.select("#listing-condition", "Used");
  await page.select("#listing-pickup", "Near Campus");
  await page.type("#listing-pickup-spot", "  Memorial   Union ");
  await page.type("#listing-description", "Sturdy chair, a few scratches on the legs.");
  await (await page.$("#listing-image")).uploadFile(await writePng(tmp, "chair.png", "#8a5a2b"));
  await page.waitForSelector("#image-preview:not([hidden])", { timeout: 5000 });
  check("A chosen photo shows a preview with Replace and Remove", (await visible("#replace-image")) && (await visible("#remove-image")) && !(await visible("#listing-image")));
  await page.click("#preview-listing");
  await page.waitForSelector("#listing-preview:not([hidden])");
  const previewText = await text("#listing-preview-body");
  check("Preview shows the listing as buyers will see it", ["Wooden Desk Chair", "$25", "Furniture", "Used", "Near Campus", "Memorial Union", "Test Student", "a few scratches"].every(t => previewText.includes(t)) && (await page.$eval("#listing-preview-body img", i => i.src.startsWith("data:image/jpeg"))), previewText);
  check("Preview moves focus to its heading and hides the form", (await page.evaluate(() => document.activeElement.id)) === "listing-preview-heading" && !(await visible("#listing-form")));
  check("Nothing is saved while previewing", (await storedListings()).length === beforeCount);
  await page.click("#back-to-edit");
  const keptValues = [await fieldValue("#listing-title"), await fieldValue("#listing-price"), await fieldValue("#listing-pickup-spot"), await fieldValue("#listing-description"), await fieldValue("#listing-category")];
  check("'Back to editing' keeps everything entered (photo included)", keptValues.join("|") === "Wooden Desk Chair|25|  Memorial   Union |Sturdy chair, a few scratches on the legs.|furniture" && (await visible("#image-preview")), keptValues.join("|"));
  await page.click("#preview-listing");
  await page.waitForSelector("#listing-preview:not([hidden])");
  await page.evaluate(() => { const b = document.querySelector("#post-listing"); b.click(); b.click(); b.click(); });
  await page.waitForSelector("#listing-success:not([hidden])");
  const afterPost = await storedListings();
  check("Clicking Post several times saves exactly one listing", afterPost.length === beforeCount + 1, `${beforeCount} -> ${afterPost.length}`);
  const chair = afterPost[afterPost.length - 1];
  check("The landmark is saved, tidied", chair.pickupSpot === "Memorial Union" && chair.pickupArea === "Near Campus", JSON.stringify(chair.pickupSpot));
  check("Success view links to the new listing", (await page.$eval("#view-posted", a => a.getAttribute("href"))) === "details.html?id=" + encodeURIComponent(chair.id));
  await go("details.html?id=" + encodeURIComponent(chair.id));
  check("The new listing's details show the landmark", (await text("#detail-landmark")) === "Memorial Union" && (await text("#detail-pickup")) === "Near Campus");
  await page.click("#favorite-button");
  check("The new listing can be saved to Favorites", (await text("#favorite-button")) === "Saved to Favorites");

  // ---------- V1.3: editing ----------
  section("My Listings: View, Edit, Delete");
  await go("my-listings.html");
  const chairCard = `#my-listings-grid .product-card:has(a.product-link[href="details.html?id=${chair.id}"])`;
  const actions = await page.$$eval(`${chairCard} .product-actions > *`, es => es.map(e => [e.textContent, e.getAttribute("aria-label"), e.getAttribute("href")]));
  check("Each card has View, Edit and Delete, named for the item", JSON.stringify(actions.map(a => a[0])) === '["View","Edit","Delete"]' && actions.every(a => a[1].endsWith("Wooden Desk Chair")), JSON.stringify(actions));
  check("View opens the listing; Edit opens the form for it", actions[0][2] === "details.html?id=" + encodeURIComponent(chair.id) && actions[1][2] === "create-listing.html?edit=" + encodeURIComponent(chair.id));
  check("The header 'Sell an item' button shows when there are listings", await visible("#my-listings-sell"));
  const cardHeights = await page.$$eval("#my-listings-grid .product-card", cs => new Set(cs.slice(0, 3).map(c => Math.round(c.getBoundingClientRect().height))).size);
  check("My Listings cards in a row line up", cardHeights === 1);
  await submitAndWait(`${chairCard} a[aria-label="Edit Wooden Desk Chair"]`);

  section("Editing a listing");
  check("Edit opens the same form, titled 'Edit listing'", url() === "create-listing.html?edit=" + encodeURIComponent(chair.id) && (await text("h1")) === "Edit listing" && (await text("#preview-listing")) === "Preview changes");
  const filled = [await fieldValue("#listing-title"), await fieldValue("#listing-price"), await fieldValue("#listing-category"), await fieldValue("#listing-condition"), await fieldValue("#listing-pickup"), await fieldValue("#listing-pickup-spot"), await fieldValue("#listing-description")];
  check("Every field is filled in with the saved values", filled.join("|") === "Wooden Desk Chair|25|furniture|Used|Near Campus|Memorial Union|Sturdy chair, a few scratches on the legs.", filled.join("|"));
  check("The current photo is shown", (await visible("#image-preview")) && (await page.$eval("#image-preview-img", i => i.src)) === chair.image);
  await submitAndWait("#cancel-listing");
  check("Cancel with no changes goes straight back to My Listings", url() === "my-listings.html");
  await go("create-listing.html?edit=" + encodeURIComponent(chair.id));
  await clearAndType("#listing-price", "99");
  await page.click("#cancel-listing");
  await page.waitForSelector("#discard-dialog[open]");
  check("Cancel with changes asks first", true);
  await page.click("#discard-dialog button[value=cancel]");
  await sleep(100);
  check("'Keep editing' keeps the changes on the page", url().startsWith("create-listing.html") && (await fieldValue("#listing-price")) === "99");
  await page.click("#cancel-listing");
  await page.waitForSelector("#discard-dialog[open]");
  await submitAndWait("#confirm-discard");
  check("'Discard' leaves without saving", url() === "my-listings.html" && JSON.stringify((await storedListings()).find(l => l.id === chair.id)) === JSON.stringify(chair));
  await go("create-listing.html?edit=" + encodeURIComponent(chair.id));
  await clearAndType("#listing-title", "Changed but not saved");
  const promptsBefore = dialogsSeen.filter(t => t === "beforeunload").length;
  await submitAndWait('.nav-links a[href="index.html"]');
  check("Leaving through the menu with unsaved changes shows the browser's warning", dialogsSeen.filter(t => t === "beforeunload").length === promptsBefore + 1);
  check("…and nothing was saved", (await storedListings()).find(l => l.id === chair.id).title === "Wooden Desk Chair");

  await go("create-listing.html?edit=" + encodeURIComponent(chair.id));
  await clearAndType("#listing-price", "30");
  await clearAndType("#listing-description", "Sturdy chair, a few scratches. Seat was just tightened.");
  await clearAndType("#listing-pickup-spot", "Union South");
  await page.select("#listing-condition", "Good");
  await (await page.$("#listing-image")).uploadFile(await writePng(tmp, "chair-2.png", "#2b8a4a"));
  await page.waitForFunction(old => document.querySelector("#image-preview-img").src !== old, { timeout: 5000 }, chair.image);
  check("Replacing the photo previews the new one", (await text("#image-preview-status")).includes("replaces the old one"));
  const listingsBeforeSave = (await storedListings()).length;
  await previewAndSave();
  check("Saving shows 'Changes saved'", (await text("#listing-success-heading")) === "Changes saved" && !(await visible("#post-another")));
  const edited = (await storedListings()).find(l => l.id === chair.id);
  check("No duplicate is created", (await storedListings()).length === listingsBeforeSave);
  check("Price, description, condition and landmark are updated", edited.price === 30 && edited.description.endsWith("tightened.") && edited.condition === "Good" && edited.pickupSpot === "Union South");
  check("The new photo replaced the old one", edited.image.startsWith("data:image/jpeg") && edited.image !== chair.image);
  check("ID, owner, seller and posting date are kept; an edit date is added", edited.id === chair.id && edited.ownerEmail === chair.ownerEmail && edited.seller === chair.seller && edited.createdAt === chair.createdAt && Boolean(edited.updatedAt));
  check("The edited listing keeps its place in storage", (await storedListings()).findIndex(l => l.id === chair.id) === afterPost.length - 1);
  await submitAndWait("#view-posted");
  check("Details show the changes", (await text("#detail-price")) === "$30" && (await text("#detail-landmark")) === "Union South" && (await text("#detail-condition")) === "Good");
  check("The listing is still in Favorites after editing", (await text("#favorite-button")) === "Saved to Favorites");
  await page.reload({ waitUntil: "networkidle0" });
  check("Edits persist after refresh", (await text("#detail-price")) === "$30" && (await text("#detail-description")).endsWith("tightened."));
  await go("favorites.html");
  check("Favorites shows the updated listing", (await text("#favorites-grid")).includes("$30"));
  await go("index.html?q=wooden");
  check("The homepage card shows the updated price", JSON.stringify(await cardPrices()) === '["$30"]');
  await go("my-listings.html");
  check("My Listings shows the edit date", (await text(chairCard)).includes("Edited "));

  await go("create-listing.html?edit=" + encodeURIComponent(chair.id));
  await page.click("#remove-image");
  check("Remove photo clears the preview and returns focus to the file picker", !(await visible("#image-preview")) && (await page.evaluate(() => document.activeElement.id)) === "listing-image");
  await previewAndSave();
  check("Saving without a photo removes it", (await storedListings()).find(l => l.id === chair.id).image === "");
  await go("details.html?id=" + encodeURIComponent(chair.id));
  check("Details fall back to the placeholder", (await page.$$("#detail-image img")).length === 0 && (await visible("#detail-image .listing-image-placeholder")));

  section("Listings saved before V1.3 can be edited");
  await go("create-listing.html?edit=user-legacy-1");
  check("An old listing opens with its category converted", (await fieldValue("#listing-category")) === "school-supplies" && (await fieldValue("#listing-title")) === "Old Format Desk Organizer");
  await clearAndType("#listing-price", "7");
  await previewAndSave();
  const legacy = (await storedListings()).find(l => l.id === "user-legacy-1");
  check("Saving it keeps its id and date and stores the new category id", legacy.price === 7 && legacy.category === "school-supplies" && legacy.createdAt === "2026-11-01T12:00:00.000Z");

  section("Editing is limited to your own listings");
  await go("create-listing.html?edit=1");
  check("Sample listings can't be edited", (await text("#listing-edit-error-title")) === "Sample listings can't be edited" && !(await visible("#listing-form")) && (await page.$eval("#listing-edit-error-view", a => a.getAttribute("href"))) === "details.html?id=1");
  await go("create-listing.html?edit=user-missing");
  check("An unknown id shows 'Listing not found'", (await text("#listing-edit-error-title")) === "Listing not found" && !(await visible("#listing-form")));
  await page.evaluate(() => {
    const listings = JSON.parse(localStorage.getItem("uwmUserListings"));
    listings.push({ id: "user-other-1", title: "Someone Else's Lamp", price: 9, category: "dorm-household", condition: "Good", courseCode: "", pickupArea: "On Campus", pickupSpot: "", description: "Belongs to another account.", seller: "Other Badger", ownerEmail: "other.badger@wisc.edu", image: "", createdAt: "2026-12-01T12:00:00.000Z" });
    localStorage.setItem("uwmUserListings", JSON.stringify(listings));
  });
  const withOther = JSON.stringify(await storedListings());
  await go("create-listing.html?edit=user-other-1");
  check("Another account's listing can't be edited", (await text("#listing-edit-error-title")) === "You can only edit your own listings" && !(await visible("#listing-form")));
  await go("details.html?id=user-other-1");
  check("…and its details page shows no Edit link", !(await visible("#detail-edit-link")));
  const storeGuards = await page.evaluate(() => ({
    other: updateUserListing("user-other-1", "test.student@wisc.edu", { price: 1 }),
    sample: updateUserListing("1", "test.student@wisc.edu", { price: 1 }),
    sampleCan: canEditListing(findListingById("1"), "test.student@wisc.edu")
  }));
  check("The store refuses updates to other accounts' and sample listings", storeGuards.other === null && storeGuards.sample === null && storeGuards.sampleCan === false && JSON.stringify(await storedListings()) === withOther);
  const sneaky = await page.evaluate(id => updateUserListing(id, "test.student@wisc.edu", { id: "hacked", ownerEmail: "x@wisc.edu", createdAt: "2000-01-01", seller: "X", price: 31 }), chair.id);
  const afterSneaky = (await storedListings()).find(l => l.id === chair.id);
  check("An update can't change id, owner, seller or posting date", sneaky.id === chair.id && afterSneaky && afterSneaky.ownerEmail === chair.ownerEmail && afterSneaky.seller === chair.seller && afterSneaky.createdAt === chair.createdAt && afterSneaky.price === 31);
  await page.evaluate(() => localStorage.setItem("uwmUserListings", JSON.stringify(JSON.parse(localStorage.getItem("uwmUserListings")).filter(l => l.id !== "user-other-1"))));

  section("Deleting a listing");
  await go("my-listings.html");
  const beforeDelete = (await storedListings()).length;
  await page.click(`${chairCard} .btn-danger-outline`);
  await page.waitForSelector("#delete-dialog[open]");
  check("Delete still asks for confirmation, naming the item", (await text("#delete-dialog-name")) === "Wooden Desk Chair");
  await page.click("#confirm-delete");
  await sleep(200);
  check("Confirming deletes only that listing", (await storedListings()).length === beforeDelete - 1 && !(await storedListings()).some(l => l.id === chair.id));
  await go("details.html?id=" + encodeURIComponent(chair.id));
  check("Its details page now shows 'not found'", await visible("#details-error"));
  await go("create-listing.html?edit=" + encodeURIComponent(chair.id));
  check("Its edit link now shows 'Listing not found'", (await text("#listing-edit-error-title")) === "Listing not found");

  section("Favorite hearts: size and keyboard focus");
  await go("index.html");
  const heartSize = await page.$eval("#home-listing-grid .favorite-toggle", b => { const r = b.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; });
  check("Hearts are 44 × 44 px touch targets", heartSize[0] >= 44 && heartSize[1] >= 44, heartSize.join("×"));
  await page.focus("#home-listing-grid .product-card:nth-child(1) .product-link");
  await page.keyboard.press("Tab");
  const heartFocus = await page.evaluate(() => {
    const el = document.activeElement;
    const style = getComputedStyle(el);
    return { isHeart: el.classList.contains("favorite-toggle"), visible: el.matches(":focus-visible"), outline: style.outlineStyle + " " + style.outlineWidth };
  });
  await go("favorites.html"); // where the next section expects to start
  check("Tab reaches the heart and shows a clear focus ring", heartFocus.isHeart && heartFocus.visible && heartFocus.outline === "solid 3px", JSON.stringify(heartFocus));

  // ---------- Session ----------
  section("Session behavior");
  await page.reload({ waitUntil: "networkidle0" });
  check("Login persists after refresh", url() === "favorites.html");
  const tab2 = await context.newPage();
  watch(tab2);
  await gotoRetry(tab2, BASE + "my-listings.html");
  check("A new tab starts logged out (sessionStorage, by design)", tab2.url().replace(BASE, "").startsWith("login.html?notice=login-required"), tab2.url().replace(BASE, ""));
  await tab2.close();

  section("Log out and account separation");
  await go("index.html");
  await logOutViaNav();
  check("Logout returns to login with a notice", url() === "login.html?notice=logged-out" && (await text("#login-message")) === "You have been logged out.");
  await go("index.html");
  check("Homepage stays public after logout", url() === "index.html");
  check("Hearts show as not saved after logout", (await page.$$eval("#home-listing-grid .favorite-toggle", bs => bs.every(b => b.getAttribute("aria-pressed") === "false"))));
  await go("my-listings.html");
  check("Member pages are blocked after logout", url().startsWith("login.html?notice=login-required"));
  await go("details.html?id=" + encodeURIComponent(chemId));
  check("Visitors see a student listing but no Edit link", (await text("#detail-title")) === "Organic Chemistry 8th Ed" && !(await visible("#detail-edit-link")) && (await text(".detail-favorite-button")) === "Log in to save favorites");
  await go("create-listing.html?edit=" + encodeURIComponent(chemId));
  check("Visitors opening an edit link are asked to log in", url() === "login.html?notice=login-required&next=" + encodeURIComponent("create-listing.html?edit=" + chemId), url());
  await logIn("other.badger@wisc.edu", "Other#Pass99");
  check("After logging in as someone else, the edit is still refused", url() === "create-listing.html?edit=" + chemId && (await text("#listing-edit-error-title")) === "You can only edit your own listings" && !(await visible("#listing-form")));
  await logOutViaNav();
  await go("my-listings.html");
  await logIn("other.badger@wisc.edu", "Other#Pass99");
  check("Login from a blocked page returns to it", url() === "my-listings.html", url());
  check("Another account sees none of the first account's listings", await visible("#my-listings-empty"));
  check("Empty My Listings has one 'Sell an item' button, in the empty state", !(await visible("#my-listings-sell")) && (await page.$$eval("main a.btn", as => as.filter(a => a.textContent.trim() === "Sell an item" && a.getClientRects().length > 0).length)) === 1);
  await go("favorites.html");
  check("Favorites are separate per account", (await text("#favorites-count")) === "0 saved listings");
  await go("login.html");
  check("Login page shows the signed-in panel", await visible("#signed-in-view"));
  await page.click("#logout-button");
  await page.waitForSelector("#logout-dialog[open]");
  await submitAndWait("#logout-dialog button[value=logout]");

  section("Unsafe return addresses are ignored");
  await go("login.html?next=" + encodeURIComponent("https://example.com/"));
  await logIn("other.badger@wisc.edu", "Other#Pass99", "login.html?next=");
  check("External ?next= is ignored", url() === "index.html", url());
  await logOutViaNav();
  await go("login.html?next=" + encodeURIComponent("//example.com/x.html"));
  await logIn("other.badger@wisc.edu", "Other#Pass99", "login.html?next=");
  check("Protocol-relative ?next= is ignored", url() === "index.html", url());
  await logOutViaNav();
  await go("login.html?next=" + encodeURIComponent("javascript:alert(1)"));
  await logIn("other.badger@wisc.edu", "Other#Pass99", "login.html?next=");
  check("javascript: ?next= is ignored", url() === "index.html", url());
  await logOutViaNav();

  // ---------- Guest ----------
  section("Browse without an account");
  await submitAndWait("#guest-button");
  check("'Browse without an account' goes to the homepage", url() === "index.html");
  check("Guest nav: Browse, Log in, Sign up, Sell an item", JSON.stringify(await navLinks()) === JSON.stringify(["Browse", "Log in", "Sign up", "Sell an item"]));
  await submitAndWait(".nav-sell");
  check("Guest clicking 'Sell an item' is asked to log in", url() === "login.html?notice=login-required&next=create-listing.html", url());
  check("Login page offers 'Continue browsing' to guests", (await text("#guest-button")) === "Continue browsing");
  await logIn("other.badger@wisc.edu", "Other#Pass99", "login.html");
  check("After logging in, the guest lands on Sell an item", url() === "create-listing.html", url());
  await logOutViaNav();

  // ---------- Accessibility ----------
  section("Accessibility");
  await go("index.html");
  await page.keyboard.press("Tab");
  check("First Tab stop is the skip link", (await page.evaluate(() => document.activeElement.className)) === "skip-link");
  const headings = await page.$$eval("h1, h2, h3", hs => hs.map(h => h.tagName));
  check("Homepage heading order starts with one h1", headings[0] === "H1" && headings.filter(h => h === "H1").length === 1, headings.slice(0, 5).join(","));
  const labelled = await page.evaluate(() => [...document.querySelectorAll("#main input, #main select")].every(i => i.labels && i.labels.length > 0));
  check("Every homepage filter control has a label", labelled);
  const navLabelled = [];
  for (const p of ["index.html", "details.html?id=1", "login.html", "signup.html"]) {
    await go(p);
    navLabelled.push(await page.$eval("nav.site-nav", n => n.getAttribute("aria-label")));
  }
  check("Main navigation is labelled on every page", navLabelled.every(l => l === "Main navigation"));

  section("Photo credits");
  const footerLinks = [];
  for (const p of ["index.html", "details.html?id=1", "favorites.html", "create-listing.html", "my-listings.html", "login.html", "signup.html", "credits.html"]) {
    await go(p);
    footerLinks.push(await page.$eval(".site-footer a[href='credits.html']", a => a.textContent.trim()).catch(() => "missing on " + p));
  }
  check("Every page's footer links to Photo credits", footerLinks.every(t => t === "Photo credits"), [...new Set(footerLinks)].join(", "));
  await go("credits.html");
  check("The credits page is public", url() === "credits.html" && (await text("h1")) === "Photo credits");
  const creditRows = await page.$$eval(".credits-table tbody tr", rows => rows.map(r => ({
    id: new URL(r.querySelector("td a").href).searchParams.get("id"),
    title: r.querySelector("td a").textContent,
    file: r.querySelector(".credits-file").textContent,
    license: r.cells[3].textContent
  })));
  check("It lists all 24 photos, each linked to its listing with the right file", creditRows.length === SAMPLE_COUNT && creditRows.every(r => { const b = BASELINE.find(x => x.id === r.id); return b && b.title === r.title && b.fileName === r.file; }));
  const licenseFor = id => (creditRows.find(r => r.id === id) || {}).license || "";
  check("Wikimedia photos (3, 12) credit CC BY-SA 4.0 and note the changes; Pexels photos (8, 24) credit the Pexels License", ["3", "12"].every(id => licenseFor(id).includes("CC BY-SA 4.0") && licenseFor(id).includes("resized and padded")) && ["8", "24"].every(id => licenseFor(id).includes("Pexels License")));
  check("The other 20 photos are clearly marked as not verified", creditRows.filter(r => /not verified/i.test(r.license)).length === 20 && (await text("main")).includes("unknown permissions"));

  // ---------- Responsive ----------
  section("Responsive layouts (320, 390, 768, 1024, 1440 px)");
  await go("login.html");
  await logIn("test.student@wisc.edu", "Demo!Pass123");
  const memberPages = ["index.html", "index.html?category=textbooks&condition=good&max=60&sort=price-asc", "details.html?id=19", "details.html?id=" + chemId, "favorites.html", "create-listing.html", "create-listing.html?edit=" + chemId, "my-listings.html"];
  const guestPages = ["index.html", "index.html?q=winter&free=1", "details.html?id=1", "login.html", "signup.html", "search.html", "credits.html"];
  const widths = [[320, 640, 2], [390, 844, 2], [768, 1024, 3], [1024, 768, 3], [1440, 900, 4]];
  const guestContext = await browser.createBrowserContext();
  const guestPage = await guestContext.newPage();
  watch(guestPage);
  for (const [w, h, cols] of widths) {
    const overflow = [];
    for (const [who, p, pagesList] of [["member", page, memberPages], ["guest", guestPage, guestPages]]) {
      await p.setViewport({ width: w, height: h, isMobile: w < 768, hasTouch: w < 768 });
      for (const target of pagesList) {
        if (process.env.DEBUG_NAV) console.log("    goto", who, w, target);
        await gotoRetry(p, BASE + target);
        if (await p.evaluate(() => document.documentElement.scrollWidth > document.documentElement.clientWidth)) overflow.push(`${who}:${target}`);
      }
    }
    check(`${w}px: no sideways scrolling on any guest or member page`, overflow.length === 0, overflow.join(", "));
    await gotoRetry(guestPage, BASE + "index.html");
    const layout = await guestPage.evaluate(() => {
      const grid = document.querySelector("#home-listing-grid");
      const card = grid.querySelector(".product-card");
      const title = card.querySelector(".product-title");
      return {
        cols: getComputedStyle(grid).gridTemplateColumns.split(" ").length,
        firstTop: Math.round(card.getBoundingClientRect().top),
        cardWidth: Math.round(card.getBoundingClientRect().width),
        titleSize: parseFloat(getComputedStyle(title).fontSize)
      };
    });
    check(`${w}px: ${cols} product columns`, layout.cols === cols, `${layout.cols} columns, cards ${layout.cardWidth}px`);
    check(`${w}px: first listing visible without scrolling, readable text`, layout.firstTop < h && layout.titleSize >= 14 && layout.cardWidth >= 130, `top ${layout.firstTop}px, title ${layout.titleSize}px`);
    const sidebar = await guestPage.evaluate(() => {
      const toggle = document.querySelector("#filters-toggle");
      return { toggle: toggle.getClientRects().length > 0, panel: document.querySelector("#filter-more").getClientRects().length > 0 };
    });
    if (w >= 1024) {
      check(`${w}px: filters shown in the sidebar`, !sidebar.toggle && sidebar.panel);
    } else {
      check(`${w}px: filters folded behind a Filters button`, sidebar.toggle && !sidebar.panel);
      await guestPage.click("#filters-toggle");
      const opened = await guestPage.evaluate(() => ({
        panel: document.querySelector("#filter-more").getClientRects().length > 0,
        expanded: document.querySelector("#filters-toggle").getAttribute("aria-expanded"),
        overflow: document.documentElement.scrollWidth > document.documentElement.clientWidth
      }));
      check(`${w}px: Filters button opens the panel without overflow`, opened.panel && opened.expanded === "true" && !opened.overflow);
    }
  }

  section("Responsive: details, preview, edit form and My Listings");
  const noOverflow = () => page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth);
  for (const [w, h] of widths) {
    await page.setViewport({ width: w, height: h, isMobile: w < 768, hasTouch: w < 768 });
    await gotoRetry(page, BASE + "details.html?id=2");
    const d = await page.evaluate(() => {
      const r = s => document.querySelector(s).getBoundingClientRect();
      const m = r(".detail-media .listing-image"), i = r(".detail-information"), ds = r(".detail-description"), fav = r("#favorite-button");
      const heart = r("#related-grid .favorite-toggle");
      return { mediaH: Math.round(m.height), stacked: i.top >= m.bottom && ds.top >= i.bottom, side: i.left >= m.right, favH: Math.round(fav.height), heart: Math.round(heart.width) };
    });
    if (w <= 768) {
      check(`${w}px details: photo, then details, then description; photo at most 360px tall`, d.stacked && d.mediaH <= 360, JSON.stringify(d));
    } else {
      check(`${w}px details: photo and details side by side`, d.side, JSON.stringify(d));
    }
    check(`${w}px details: 44px Save button and hearts`, d.favH >= 44 && d.heart >= 44, `button ${d.favH}px, heart ${d.heart}px`);

    await gotoRetry(page, BASE + "create-listing.html?edit=" + chemId);
    check(`${w}px edit form: filled in (price shown as 42.50), no sideways scrolling`, (await fieldValue("#listing-title")) === "Organic Chemistry 8th Ed" && (await fieldValue("#listing-price")) === "42.50" && await noOverflow());
    await page.click("#preview-listing");
    await page.waitForSelector("#listing-preview:not([hidden])");
    const preview = await page.evaluate(() => ({
      buttons: [...document.querySelectorAll("#listing-preview .btn")].map(b => Math.round(b.getBoundingClientRect().height)),
      photoH: Math.round(document.querySelector("#listing-preview-body .listing-image").getBoundingClientRect().height)
    }));
    check(`${w}px preview: fits the screen with 44px buttons`, (await noOverflow()) && preview.buttons.every(b => b >= 44) && preview.photoH <= 400, JSON.stringify(preview));

    await gotoRetry(page, BASE + "my-listings.html");
    const mine = await page.evaluate(() => {
      const card = document.querySelector("#my-listings-grid .product-card");
      const buttons = [...card.querySelectorAll(".product-actions .btn")].map(b => b.getBoundingClientRect());
      return { heights: buttons.map(b => Math.round(b.height)), inside: buttons.every(b => b.right <= card.getBoundingClientRect().right + 1) };
    });
    check(`${w}px My Listings: View/Edit/Delete fit their card at 44px`, (await noOverflow()) && mine.inside && mine.heights.every(x => x >= 44), JSON.stringify(mine));
  }
  await page.setViewport({ width: 1280, height: 800 });

  await guestPage.setViewport({ width: 390, height: 844, isMobile: true, hasTouch: true });
  await gotoRetry(guestPage, BASE + "index.html");
  const menu = await guestPage.evaluate(() => ({ toggle: document.querySelector(".nav-toggle").getClientRects().length > 0, nav: document.querySelector("#site-nav").getClientRects().length > 0 }));
  check("Mobile: menu button shown and links folded away", menu.toggle && !menu.nav);
  await guestPage.click(".nav-toggle");
  check("Mobile: Menu opens the navigation", (await guestPage.$eval("#site-nav", n => n.getClientRects().length > 0)) && (await guestPage.$eval(".nav-toggle", b => b.getAttribute("aria-expanded"))) === "true");
  await guestPage.keyboard.press("Escape");
  check("Mobile: Esc closes the menu", !(await guestPage.$eval("#site-nav", n => n.getClientRects().length > 0)));
  await gotoRetry(guestPage, BASE + "index.html?category=other");
  const stripScrolled = await guestPage.$eval("#category-list", l => l.scrollLeft > 0 && l.scrollWidth > l.clientWidth);
  check("Mobile: the chosen category is scrolled into view in the category strip", stripScrolled);
  await guestContext.close();
} catch (error) {
  check("Test run finished without crashing", false, (process.env.DEBUG_NAV ? error.stack : error.stack.split("\n").slice(0, 3).join(" | ")));
}

await close();

check("No JavaScript errors in the console", consoleErrors.length === 0, [...new Set(consoleErrors)].join(" | "));
check("No failed or external requests", badRequests.length === 0, [...new Set(badRequests)].join(" | "));

if (retriedLoads.length) console.log(`\nNote: ${retriedLoads.length} page load(s) were retried after Puppeteer reported a detached frame: ${retriedLoads.join(", ")}`);
const failed = results.filter(r => !r.pass);
console.log(`\n${results.length - failed.length} passed, ${failed.length} failed`);
process.exitCode = failed.length ? 1 : 0;
