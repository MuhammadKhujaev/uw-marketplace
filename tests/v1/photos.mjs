// Sample listing photos (V1.4): check them, and prepare them for the site.
//
//   npm run photos                          check v1-prototype/assets/listings/ against the baseline
//   npm run photos:optimize -- <folder>     resize + re-encode photos from <folder> into assets/listings/
//   npm run photos:optimize -- <folder> --out=<dir>   same, but write to <dir> (to try it first)
//   npm run photos:optimize -- <folder> --map=photo-sources.json   use a list of { id: file name }
//   npm run photos:credits                  rebuild v1-prototype/credits.html from assets/listings/CREDITS.md
//
// "optimize" picks up files whose names start with a listing id: "02.jpg", "2 calculator.png",
// "sample-02-anything.webp" all mean listing 2. With --map, the listed files are used instead.
// Each photo is re-encoded in the local Chrome (no uploads, no extra packages): JPG, PNG, WebP,
// and AVIF are decoded and saved as real JPEGs under 250 KB, with the listing's file name from
// MANIFEST.md. The whole photo is kept: it is scaled to fit inside a 4:3 frame of at most
// 1200 × 900 px and padded (never cropped), so product cards, which show 4:3, never cut it off.
// The padding uses the photo's own background colour when most of its edge is one plain colour,
// or light grey otherwise.
// Re-encoding drops all metadata, including camera GPS location. Existing files are kept
// unless you add --force. js/data.js is never changed by this script.
import { readFileSync, readdirSync, existsSync, writeFileSync, statSync } from "node:fs";
import path from "node:path";
import vm from "node:vm";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const SITE = path.resolve(here, "../../v1-prototype");
const PHOTO_DIR = path.join(SITE, "assets/listings");
const BASELINE = JSON.parse(readFileSync(path.join(here, "sample-listings.baseline.json"), "utf8"));
const DOC_FILES = new Set(["README.md", "MANIFEST.md", "CREDITS.md"]);
const MAX_WIDTH = 1200;
const MAX_HEIGHT = 900;
const MAX_BYTES = 250 * 1024;
const TARGET_RATIO = 4 / 3;

// ---------- Reading images without extra packages ----------

// Width, height, and whether metadata (EXIF, which can hold GPS location) is embedded.
function inspectImage(buffer) {
  // JPEG
  if (buffer[0] === 0xff && buffer[1] === 0xd8) {
    let exif = false;
    let offset = 2;
    while (offset < buffer.length) {
      if (buffer[offset] !== 0xff) { offset++; continue; }
      const marker = buffer[offset + 1];
      const length = buffer.readUInt16BE(offset + 2);
      if (marker === 0xe1 && buffer.toString("latin1", offset + 4, offset + 8) === "Exif") exif = true;
      // SOF0–SOF15, except DHT (C4), JPG (C8), DAC (CC)
      if (marker >= 0xc0 && marker <= 0xcf && ![0xc4, 0xc8, 0xcc].includes(marker)) {
        return { type: "jpeg", height: buffer.readUInt16BE(offset + 5), width: buffer.readUInt16BE(offset + 7), exif };
      }
      offset += 2 + length;
    }
    return { type: "jpeg", width: 0, height: 0, exif };
  }
  // WebP
  if (buffer.toString("latin1", 0, 4) === "RIFF" && buffer.toString("latin1", 8, 12) === "WEBP") {
    const chunk = buffer.toString("latin1", 12, 16);
    const exif = buffer.includes(Buffer.from("EXIF"));
    if (chunk === "VP8X") return { type: "webp", width: 1 + buffer.readUIntLE(24, 3), height: 1 + buffer.readUIntLE(27, 3), exif };
    if (chunk === "VP8 ") return { type: "webp", width: buffer.readUInt16LE(26) & 0x3fff, height: buffer.readUInt16LE(28) & 0x3fff, exif };
    if (chunk === "VP8L") {
      const bits = buffer.readUInt32LE(21);
      return { type: "webp", width: (bits & 0x3fff) + 1, height: ((bits >> 14) & 0x3fff) + 1, exif };
    }
  }
  return { type: "unknown", width: 0, height: 0, exif: false };
}

function readSampleListings() {
  const context = { window: {} };
  vm.createContext(context);
  vm.runInContext(readFileSync(path.join(SITE, "js/data.js"), "utf8"), context);
  return context.window.marketplaceListings;
}

const sameName = (a, b) => a.replace(/\.(jpe?g|webp)$/i, "") === b.replace(/\.(jpe?g|webp)$/i, "");

// ---------- credits.html (built from CREDITS.md, so the two never disagree) ----------

const CREDITS_PAGE = path.join(SITE, "credits.html");

function escapeHtml(text) {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

// The little Markdown CREDITS.md uses: [links](https://…), **bold**, `code`.
function renderInline(markdown) {
  return escapeHtml(markdown)
    .replace(/\[([^\]]+)\]\((https:\/\/[^)\s]+)\)/g, '<a href="$2" rel="noopener">$1</a>')
    .replace(/\*\*([^*]+)\*\*/g, "<strong>$1</strong>")
    .replace(/`([^`]+)`/g, "<code>$1</code>");
}

function buildCreditsPage() {
  const lines = readFileSync(path.join(PHOTO_DIR, "CREDITS.md"), "utf8").split("\n");
  const paragraphs = [];
  const rows = [];
  let current = [];
  for (const line of lines) {
    if (line.startsWith("# ")) continue;
    if (line.startsWith("|")) {
      const cells = line.trim().replace(/^\|\s*|\s*\|$/g, "").split(/\s+\|\s+/);
      if (cells[0] !== "File" && !/^-+$/.test(cells[0])) rows.push(cells);
      continue;
    }
    if (line.trim() === "") { if (current.length) paragraphs.push(current.join(" ")); current = []; continue; }
    current.push(line.trim());
  }
  if (current.length) paragraphs.push(current.join(" "));
  // The note about "Original photo" is for maintainers, not visitors.
  const intro = paragraphs.filter(p => !/^For photos you took yourself/.test(p) && !/^One row per photo/.test(p));

  const items = rows.map(([file, id, , source, author, license]) => {
    const listing = BASELINE.find(b => b.id === id);
    return `            <tr>
                <td data-label="Listing"><a href="details.html?id=${escapeHtml(id)}">${escapeHtml(listing ? listing.title : "Listing " + id)}</a><span class="credits-file">${escapeHtml(file)}</span></td>
                <td data-label="Source">${renderInline(source)}</td>
                <td data-label="Author">${renderInline(author)}</td>
                <td data-label="License">${renderInline(license)}</td>
            </tr>`;
  }).join("\n");

  return `<!DOCTYPE html>
<html lang="en">
<head>
    <meta charset="UTF-8">
    <meta name="viewport" content="width=device-width, initial-scale=1.0">
    <title>Photo Credits | UW Marketplace</title>
    <link rel="icon" href="assets/favicon.svg" type="image/svg+xml">
    <link rel="stylesheet" href="css/style.css">
    <script src="js/auth-guard.js"></script>
</head>
<!-- Built from assets/listings/CREDITS.md by "npm run photos:credits" in tests/v1. Edit CREDITS.md, not this file. -->
<body>
    <a class="skip-link" href="#main">Skip to main content</a>

    <header class="site-header">
        <div class="header-inner">
            <a class="brand" href="index.html">UW Marketplace</a>

            <form id="site-search-form" class="header-search" action="index.html" method="get" role="search">
                <label for="site-search" class="visually-hidden">Search listings</label>
                <input type="search" id="site-search" name="q" placeholder="Search listings" autocomplete="off">
                <button type="submit" class="header-search-button">Search</button>
            </form>

            <button type="button" class="nav-toggle" aria-expanded="false" aria-controls="site-nav">Menu</button>

            <nav id="site-nav" class="site-nav" aria-label="Main navigation">
                <ul class="nav-links">
                    <li><a href="index.html">Browse</a></li>
                    <li><a href="favorites.html">Favorites</a></li>
                    <li><a href="my-listings.html">My Listings</a></li>
                    <li><a href="login.html">Log in</a></li>
                    <li><a href="signup.html">Sign up</a></li>
                    <li><a href="create-listing.html" class="nav-sell">Sell an item</a></li>
                </ul>
            </nav>
        </div>
    </header>

    <main id="main" class="container">
        <div class="page-header">
            <div>
                <h1>Photo credits</h1>
                <p class="page-subtitle">Where the sample listing photos come from, and their licenses.</p>
            </div>
        </div>

${intro.map(p => `        <p class="credits-note">${renderInline(p)}</p>`).join("\n")}

        <table class="credits-table">
            <caption class="visually-hidden">Sample listing photo credits</caption>
            <thead>
                <tr><th scope="col">Listing</th><th scope="col">Source</th><th scope="col">Author</th><th scope="col">License</th></tr>
            </thead>
            <tbody>
${items}
            </tbody>
        </table>
    </main>

    <footer class="site-footer">
        <div class="footer-inner">
            <p>UW Marketplace is a student-built prototype. It is not affiliated with or endorsed by the University of Wisconsin–Madison.</p>
            <p>Sample listings are fictional. Accounts, favorites, and listings are stored only in this browser.</p>
            <p><a href="credits.html" aria-current="page">Photo credits</a></p>
        </div>
    </footer>
</body>
</html>
`;
}

function writeCreditsPage() {
  writeFileSync(CREDITS_PAGE, buildCreditsPage());
  console.log("Wrote v1-prototype/credits.html from assets/listings/CREDITS.md.");
}

// ---------- check ----------

function check() {
  const problems = [];
  const notes = [];
  const listings = readSampleListings();
  const credits = readFileSync(path.join(PHOTO_DIR, "CREDITS.md"), "utf8");

  if (listings.length !== BASELINE.length) problems.push(`data.js has ${listings.length} sample listings; expected ${BASELINE.length}.`);
  const rows = [];
  for (const expected of BASELINE) {
    const listing = listings.find(l => String(l.id) === expected.id);
    if (!listing) { problems.push(`Listing ${expected.id} is missing from data.js.`); continue; }
    if (listing.title !== expected.title) problems.push(`Listing ${expected.id}: title changed ("${listing.title}").`);
    if (listing.description !== expected.description) problems.push(`Listing ${expected.id}: description changed.`);

    const assigned = listing.imageFile || "";
    let status = "placeholder";
    if (assigned) {
      if (!sameName(assigned, expected.fileName)) problems.push(`Listing ${expected.id}: imageFile "${assigned}" doesn't match MANIFEST.md ("${expected.fileName}").`);
      const file = path.join(PHOTO_DIR, assigned);
      if (!existsSync(file)) {
        problems.push(`Listing ${expected.id}: ${assigned} is assigned in data.js but not in assets/listings/.`);
        status = "MISSING";
      } else {
        const info = inspectImage(readFileSync(file));
        const kb = Math.round(statSync(file).size / 1024);
        const ratio = info.height ? info.width / info.height : 0;
        status = `${info.width}×${info.height}, ${kb} KB`;
        if (info.type === "unknown") problems.push(`${assigned}: not a JPEG or WebP image.`);
        if (info.exif) problems.push(`${assigned}: contains metadata (may include GPS location). Run photos:optimize.`);
        if (kb * 1024 > MAX_BYTES) problems.push(`${assigned}: ${kb} KB is over 250 KB. Run photos:optimize.`);
        if (info.width > MAX_WIDTH || info.height > MAX_HEIGHT) problems.push(`${assigned}: ${info.width}×${info.height} is larger than ${MAX_WIDTH}×${MAX_HEIGHT}.`);
        if (ratio && Math.abs(ratio - TARGET_RATIO) > 0.08) notes.push(`${assigned}: shape ${ratio.toFixed(2)}:1 (cards crop to 4:3 = 1.33:1). Check the card crop.`);
        if (!credits.includes(assigned)) problems.push(`${assigned}: no row in CREDITS.md.`);
      }
    } else if (existsSync(path.join(PHOTO_DIR, expected.fileName))) {
      notes.push(`${expected.fileName} is in the folder but listing ${expected.id} doesn't use it yet (imageFile is "").`);
    }
    rows.push([expected.id.padStart(2, "0"), expected.fileName, status]);
  }

  if (!existsSync(CREDITS_PAGE) || readFileSync(CREDITS_PAGE, "utf8") !== buildCreditsPage()) {
    problems.push("credits.html doesn't match CREDITS.md. Run `npm run photos:credits`.");
  }

  const known = new Set(BASELINE.map(l => l.fileName.replace(/\.(jpe?g|webp)$/i, "")));
  for (const name of readdirSync(PHOTO_DIR)) {
    if (DOC_FILES.has(name) || name.startsWith(".")) continue;
    if (!known.has(name.replace(/\.(jpe?g|webp)$/i, ""))) problems.push(`Unexpected file in assets/listings/: ${name} (not in MANIFEST.md).`);
  }

  console.log("Sample listing photos\n");
  for (const [id, file, status] of rows) console.log(`  ${id}  ${file.padEnd(42)} ${status}`);
  const withPhotos = rows.filter(r => r[2] !== "placeholder").length;
  console.log(`\n${withPhotos} of ${rows.length} listings have a photo; IDs, titles, and descriptions ${problems.some(p => /title|description|missing from/.test(p)) ? "CHANGED" : "match the baseline"}.`);
  const unverified = BASELINE.filter(b => {
    const row = credits.split("\n").find(line => line.startsWith("| " + b.fileName.replace(/\.(jpe?g|webp)$/i, "")));
    return row && /not verified/i.test(row);
  }).length;
  if (unverified) notes.push(`${unverified} photo(s) have unverified source/license in CREDITS.md. Confirm permission or replace them before publishing.`);
  for (const note of notes) console.log("  note: " + note);
  for (const problem of problems) console.log("  PROBLEM: " + problem);
  console.log(problems.length ? `\n${problems.length} problem(s).` : "\nNo problems.");
  process.exitCode = problems.length ? 1 : 0;
}

// ---------- optimize ----------

async function optimize(inputDir, force, outDir, mapFile) {
  if (!inputDir || !existsSync(inputDir)) {
    console.error("Usage: npm run photos:optimize -- <folder with photos> [--force]");
    process.exitCode = 1;
    return;
  }
  const { start } = await import("./harness.mjs");
  const { browser, close } = await start();
  const page = await browser.newPage();
  const mime = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp", ".avif": "image/avif" };
  const done = new Set();

  // Which file goes with which listing: from --map, or from the leading id in each file name.
  let sources;
  if (mapFile) {
    const map = JSON.parse(readFileSync(mapFile, "utf8"));
    sources = Object.entries(map).map(([id, name]) => [name, String(Number(id))]);
    const mapped = new Set(Object.values(map));
    for (const name of readdirSync(inputDir).sort()) {
      if (!name.startsWith(".") && !mapped.has(name)) console.log(`  skip  ${name}: not in ${path.basename(mapFile)}`);
    }
  } else {
    sources = readdirSync(inputDir).sort().map(name => {
      const match = /^(?:sample-)?0?(\d{1,2})(?!\d)/i.exec(name);
      return match ? [name, String(Number(match[1]))] : null;
    }).filter(Boolean);
  }

  for (const [name, id] of sources) {
    const ext = path.extname(name).toLowerCase();
    if (!existsSync(path.join(inputDir, name))) { console.log(`  FAIL  ${name}: not found in ${inputDir}`); continue; }
    const listing = BASELINE.find(l => l.id === id);
    if (!listing) { console.log(`  skip  ${name}: no sample listing ${id}`); continue; }
    if ([".heic", ".heif"].includes(ext)) { console.log(`  skip  ${name}: HEIC can't be read here. Export it as JPEG first (Photos: File > Export).`); continue; }
    if (!mime[ext]) { console.log(`  skip  ${name}: use JPG, PNG, WebP, or AVIF`); continue; }
    if (done.has(listing.id)) { console.log(`  skip  ${name}: listing ${listing.id} already has a photo from this folder`); continue; }

    const outName = listing.fileName.replace(/\.(jpe?g|webp)$/i, ".jpg");
    const outFile = path.join(outDir, outName);
    if (existsSync(outFile) && !force) { console.log(`  keep  ${outName} (already exists; use --force to replace)`); done.add(listing.id); continue; }

    const dataUrl = `data:${mime[ext]};base64,` + readFileSync(path.join(inputDir, name)).toString("base64");
    const result = await page.evaluate(async (src, maxW, maxH, maxBytes) => {
      const image = new Image();
      image.src = src;
      await image.decode(); // applies the camera's rotation (EXIF orientation)
      const w = image.naturalWidth, h = image.naturalHeight;

      // Padding colour: the average of the photo's outer edge if that edge is plain
      // (a studio background), otherwise a light neutral grey.
      const probe = document.createElement("canvas");
      probe.width = w; probe.height = h;
      const probeContext = probe.getContext("2d");
      probeContext.drawImage(image, 0, 0);
      const edge = [];
      const take = (x, y, cw, ch) => { const d = probeContext.getImageData(x, y, cw, ch).data; for (let i = 0; i < d.length; i += 16) edge.push([d[i], d[i + 1], d[i + 2], d[i + 3]]); };
      const band = Math.max(1, Math.round(Math.min(w, h) * 0.01));
      take(0, 0, w, band); take(0, h - band, w, band); take(0, 0, band, h); take(w - band, 0, band, h);
      const opaque = edge.map(p => (p[3] < 128 ? [255, 255, 255] : p));
      // The edge's typical colour (per-channel median), and how much of the edge is close to it.
      const median = [0, 1, 2].map(c => opaque.map(p => p[c]).sort((a, b) => a - b)[Math.floor(opaque.length / 2)]);
      const close = opaque.filter(p => Math.hypot(p[0] - median[0], p[1] - median[1], p[2] - median[2]) < 24).length;
      // Mostly one colour (a studio or plain wall background, even if the product touches the edge)?
      const plainEdge = close / opaque.length >= 0.6;
      const fill = plainEdge ? `rgb(${median.join(",")})` : "#EEF0F2";

      // A 4:3 frame no larger than maxW × maxH (and never larger than the photo needs).
      const ratio = 4 / 3;
      let frameW, frameH;
      if (w / h >= ratio) { frameW = Math.min(maxW, w); frameH = Math.round(frameW / ratio); }
      else { frameH = Math.min(maxH, h); frameW = Math.round(frameH * ratio); }
      const scale = Math.min(frameW / w, frameH / h);
      const drawW = Math.round(w * scale), drawH = Math.round(h * scale);

      const canvas = document.createElement("canvas");
      canvas.width = frameW;
      canvas.height = frameH;
      const context = canvas.getContext("2d");
      context.fillStyle = fill;
      context.fillRect(0, 0, frameW, frameH);
      context.imageSmoothingQuality = "high";
      context.drawImage(image, Math.round((frameW - drawW) / 2), Math.round((frameH - drawH) / 2), drawW, drawH);
      let quality = 0.85;
      let out = canvas.toDataURL("image/jpeg", quality);
      while (out.length * 0.75 > maxBytes && quality > 0.55) {
        quality -= 0.05;
        out = canvas.toDataURL("image/jpeg", quality);
      }
      return { out, width: canvas.width, height: canvas.height, from: [w, h], quality, padded: drawW < frameW - 1 || drawH < frameH - 1, fill, plainEdge };
    }, dataUrl, MAX_WIDTH, MAX_HEIGHT, MAX_BYTES).catch(error => ({ error: error.message }));

    if (result.error) { console.log(`  FAIL  ${name}: couldn't read the image (${result.error})`); continue; }
    const bytes = Buffer.from(result.out.split(",")[1], "base64");
    writeFileSync(outFile, bytes);
    done.add(listing.id);
    console.log(`  saved ${outName}  ${result.from.join("×")} -> ${result.width}×${result.height}, ${Math.round(bytes.length / 1024)} KB, quality ${result.quality.toFixed(2)}` +
      (result.padded ? `, padded with ${result.plainEdge ? "edge colour " + result.fill : "light grey"}` : ""));
  }
  await close();
  const missing = BASELINE.filter(l => !done.has(l.id)).map(l => l.id);
  console.log(`\n${done.size} of ${BASELINE.length} listings have a photo in ${outDir === PHOTO_DIR ? "v1-prototype/assets/listings/" : outDir}.` + (missing.length ? ` Still needed: ${missing.join(", ")}.` : ""));
  console.log("Nothing in js/data.js was changed. Run `npm run photos` to check.");
}

const [command, ...rest] = process.argv.slice(2);
if (command === "credits") {
  writeCreditsPage();
} else if (command === "optimize") {
  const out = rest.find(a => a.startsWith("--out="));
  const map = rest.find(a => a.startsWith("--map="));
  await optimize(rest.find(a => !a.startsWith("--")), rest.includes("--force"), out ? path.resolve(out.slice(6)) : PHOTO_DIR, map ? path.resolve(map.slice(6)) : "");
} else {
  check();
}
