// Captures full-page screenshots of every V1 page and state at desktop and mobile sizes.
//   npm run screenshots              -> tests/v1/screenshots/
//   npm run screenshots -- <folder>  -> a folder of your choice
//   npm run screenshots:readme       -> the four images used in the root README (docs/screenshots/)
import { mkdirSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { start } from "./harness.mjs";

const here = path.dirname(fileURLToPath(import.meta.url));
const README_MODE = process.argv.includes("--readme");
const OUT = README_MODE
  ? path.resolve(here, "../../docs/screenshots")
  : path.resolve(process.argv[2] || path.join(here, "screenshots"));
mkdirSync(OUT, { recursive: true });

const { base: BASE, browser, close } = await start();
const sleep = ms => new Promise(r => setTimeout(r, ms));

// README images: what a first-time visitor sees, at the size of the screen (not the whole page).
if (README_MODE) {
  const shots = [
    ["home-desktop", "index.html", { width: 1280, height: 800 }],
    ["details-desktop", "details.html?id=8", { width: 1280, height: 800 }],
    ["home-mobile", "index.html", { width: 390, height: 844, isMobile: true, hasTouch: true }],
    ["details-mobile", "details.html?id=8", { width: 390, height: 844, isMobile: true, hasTouch: true }]
  ];
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  for (const [name, target, viewport] of shots) {
    await page.setViewport(viewport);
    await page.goto(BASE + target, { waitUntil: "networkidle0" });
    await page.evaluate(async () => { await Promise.all([...document.images].map(i => { i.loading = "eager"; return i.complete ? null : new Promise(r => { i.onload = i.onerror = r; }); })); });
    await sleep(300);
    await page.screenshot({ path: path.join(OUT, name + ".png") });
  }
  await close();
  console.log("README screenshots saved to " + OUT);
  process.exit(0);
}

// One fictional account with two student listings (no photos) and three favorites.
async function seedMember(page) {
  await page.goto(BASE + "signup.html", { waitUntil: "networkidle0" });
  await page.type("#signup-name", "Test Student");
  await page.type("#signup-email", "test.student@wisc.edu");
  await page.type("#signup-password", "Demo!Pass123");
  await page.type("#signup-confirm", "Demo!Pass123");
  await page.click("#signup-form button[type=submit]");
  await page.waitForFunction(() => document.querySelector("#signup-message").textContent.includes("test.student"));
  await page.goto(BASE + "login.html", { waitUntil: "networkidle0" });
  await page.type("#login-email", "test.student@wisc.edu");
  await page.type("#login-password", "Demo!Pass123");
  await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), page.click("#login-form button[type=submit]")]);
  await page.evaluate(() => {
    const now = Date.now();
    localStorage.setItem("uwmUserListings", JSON.stringify([
      { id: "user-demo-a", title: "Organic Chemistry 8th Ed", price: 42.5, category: "textbooks", condition: "Good", courseCode: "CHEM 343", pickupArea: "On Campus", pickupSpot: "College Library", description: "Some highlighting in chapters 1-4, otherwise clean.", seller: "Test Student", ownerEmail: "test.student@wisc.edu", image: "", createdAt: new Date(now).toISOString() },
      { id: "user-demo-b", title: "Mini Fridge 3.1 cu ft", price: 0, category: "dorm-household", condition: "Like New", courseCode: "", pickupArea: "Near Campus", description: "Moving out, works perfectly.", seller: "Test Student", ownerEmail: "test.student@wisc.edu", image: "", createdAt: new Date(now - 60000).toISOString() }
    ]));
    localStorage.setItem("uwmFavorites:test.student@wisc.edu", JSON.stringify(["2", "6", "19", "user-demo-a"]));
  });
}

const viewports = [
  { name: "desktop", width: 1440, height: 900, isMobile: false },
  { name: "mobile", width: 390, height: 844, isMobile: true }
];

for (const vp of viewports) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  // Accept "Leave this page?" prompts from forms with unsaved changes.
  page.on("dialog", d => (d.type() === "beforeunload" ? d.accept() : d.dismiss()));
  await page.setViewport({ width: vp.width, height: vp.height, isMobile: vp.isMobile, hasTouch: vp.isMobile });
  const go = p => page.goto(BASE + p, { waitUntil: "networkidle0" });
  // Photos load lazily (as a visitor scrolls), so scroll through the page first and wait for them.
  const loadAllImages = async () => {
    await page.evaluate(async () => {
      for (let y = 0; y < document.body.scrollHeight; y += window.innerHeight / 2) {
        window.scrollTo(0, y);
        await new Promise(r => setTimeout(r, 60));
      }
      window.scrollTo(0, 0);
      await Promise.all([...document.images].map(i => (i.complete ? null : new Promise(r => { i.onload = i.onerror = r; }))));
    });
  };
  const shot = async name => {
    await loadAllImages();
    await sleep(200);
    await page.screenshot({ path: path.join(OUT, `${name}-${vp.name}.png`), fullPage: true });
  };

  // Visitor
  await go("index.html");             await shot("01-home-visitor");
  await go("index.html?category=textbooks&max=50&condition=good,like-new&sort=price-asc");
  await shot("02-home-filtered");
  if (vp.isMobile) {
    await page.click("#filters-toggle");
    await shot("02b-home-filters-open");
  }
  await go("index.html?q=kayak");      await shot("02c-home-no-results");
  await go("index.html");
  await page.type("#min-price", "80");
  await page.type("#max-price", "20");
  if (vp.isMobile) await page.click("#filters-toggle");
  await shot("02d-home-invalid-price");
  await go("index.html");
  await Promise.all([page.waitForNavigation({ waitUntil: "networkidle0" }), page.click("#home-listing-grid .favorite-toggle")]);
  await shot("02e-guest-save-prompt");
  await go("details.html?id=2");      await shot("03-details-visitor");
  await go("details.html?id=999");    await shot("04-details-not-found");
  await go("login.html");             await shot("05-login");
  await go("my-listings.html");       await shot("06-login-required");
  await go("credits.html");           await shot("09-photo-credits");
  await go("signup.html");
  await page.type("#signup-password", "abc1");
  await page.click("#signup-form button[type=submit]");
  await shot("07-signup-errors");
  if (vp.isMobile) {
    await go("index.html");
    await page.click(".nav-toggle");
    await page.screenshot({ path: path.join(OUT, `08-mobile-menu-open-${vp.name}.png`) });
  }

  // Member
  await seedMember(page);
  await go("index.html");             await shot("10-home-member");
  await go("index.html?free=1");      await shot("10b-home-free-items");
  await go("details.html?id=2");      await shot("11-details-member");
  await go("details.html?id=user-demo-a"); await shot("11b-details-own-listing");
  await go("favorites.html");         await shot("12-favorites");
  await go("create-listing.html");    await shot("13-create-listing");
  await page.click("#preview-listing"); await shot("14-create-listing-errors");
  await go("create-listing.html");
  await page.type("#listing-title", "Desk Lamp with USB Port");
  await page.type("#listing-price", "15");
  await page.select("#listing-category", "dorm-household");
  await page.select("#listing-condition", "Like New");
  await page.select("#listing-pickup", "On Campus");
  await page.type("#listing-pickup-spot", "Memorial Union");
  await page.type("#listing-description", "Adjustable arm, warm and cool light settings. Bulb included.");
  await shot("13b-create-listing-filled");
  await page.click("#preview-listing");
  await page.waitForSelector("#listing-preview:not([hidden])");
  await shot("14b-listing-preview");
  await go("my-listings.html");       await shot("15-my-listings");
  await go("create-listing.html?edit=user-demo-a"); await shot("15b-edit-listing");
  await page.$eval("#listing-price", e => { e.value = ""; });
  await page.type("#listing-price", "38");
  await page.click("#cancel-listing");
  await page.waitForSelector("#discard-dialog[open]");
  await page.screenshot({ path: path.join(OUT, `15c-edit-discard-dialog-${vp.name}.png`) });
  await page.keyboard.press("Escape");
  await go("create-listing.html?edit=1"); await shot("15d-edit-sample-refused");
  await go("my-listings.html");
  await page.click(".btn-danger-outline");
  await page.screenshot({ path: path.join(OUT, `16-delete-dialog-${vp.name}.png`) });
  await page.keyboard.press("Escape");
  await page.evaluate(() => {
    localStorage.removeItem("uwmUserListings");
    localStorage.removeItem("uwmFavorites:test.student@wisc.edu");
  });
  await go("my-listings.html");       await shot("17-my-listings-empty");
  await go("favorites.html");         await shot("18-favorites-empty");

  await context.close();
}

// Homepage at every checked width
const widthContext = await browser.createBrowserContext();
const widthPage = await widthContext.newPage();
for (const [w, h] of [[320, 640], [390, 844], [768, 1024], [1024, 768], [1440, 900]]) {
  await widthPage.setViewport({ width: w, height: h, isMobile: w < 768, hasTouch: w < 768 });
  await widthPage.goto(BASE + "index.html", { waitUntil: "networkidle0" });
  await widthPage.evaluate(async () => { await Promise.all([...document.images].slice(0, 12).map(i => { i.loading = "eager"; return i.complete ? null : new Promise(r => { i.onload = i.onerror = r; }); })); });
  await sleep(200);
  await widthPage.screenshot({ path: path.join(OUT, `20-home-${w}px.png`) });
}
await widthContext.close();

await close();
console.log("Screenshots saved to " + OUT);
