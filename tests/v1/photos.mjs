// Sample listing photos (V1.4): check them, and prepare them for the site.
//
//   npm run photos                          check v1-prototype/assets/listings/ against the baseline
//   npm run photos:optimize -- <folder>     resize + re-encode photos from <folder> into assets/listings/
//   npm run photos:optimize -- <folder> --out=<dir>   same, but write to <dir> (to try it first)
//
// "optimize" picks up files whose names start with a listing id: "02.jpg", "2 calculator.png",
// "sample-02-anything.webp" all mean listing 2. Each photo is re-encoded in the local Chrome
// (no uploads, no extra packages): it is scaled to fit 1200 × 900 px without cropping, saved
// as JPEG under 250 KB, and written with the listing's file name from MANIFEST.md.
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

  const known = new Set(BASELINE.map(l => l.fileName.replace(/\.(jpe?g|webp)$/i, "")));
  for (const name of readdirSync(PHOTO_DIR)) {
    if (DOC_FILES.has(name) || name.startsWith(".")) continue;
    if (!known.has(name.replace(/\.(jpe?g|webp)$/i, ""))) problems.push(`Unexpected file in assets/listings/: ${name} (not in MANIFEST.md).`);
  }

  console.log("Sample listing photos\n");
  for (const [id, file, status] of rows) console.log(`  ${id}  ${file.padEnd(42)} ${status}`);
  const withPhotos = rows.filter(r => r[2] !== "placeholder").length;
  console.log(`\n${withPhotos} of ${rows.length} listings have a photo; IDs, titles, and descriptions ${problems.some(p => /title|description|missing from/.test(p)) ? "CHANGED" : "match the baseline"}.`);
  for (const note of notes) console.log("  note: " + note);
  for (const problem of problems) console.log("  PROBLEM: " + problem);
  console.log(problems.length ? `\n${problems.length} problem(s).` : "\nNo problems.");
  process.exitCode = problems.length ? 1 : 0;
}

// ---------- optimize ----------

async function optimize(inputDir, force, outDir) {
  if (!inputDir || !existsSync(inputDir)) {
    console.error("Usage: npm run photos:optimize -- <folder with photos> [--force]");
    process.exitCode = 1;
    return;
  }
  const { start } = await import("./harness.mjs");
  const { browser, close } = await start();
  const page = await browser.newPage();
  const mime = { ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".png": "image/png", ".webp": "image/webp" };
  const done = new Set();

  for (const name of readdirSync(inputDir).sort()) {
    const ext = path.extname(name).toLowerCase();
    const match = /^(?:sample-)?0?(\d{1,2})(?!\d)/i.exec(name);
    if (!match) continue;
    const listing = BASELINE.find(l => l.id === String(Number(match[1])));
    if (!listing) { console.log(`  skip  ${name}: no sample listing ${match[1]}`); continue; }
    if ([".heic", ".heif"].includes(ext)) { console.log(`  skip  ${name}: HEIC can't be read here. Export it as JPEG first (Photos: File > Export).`); continue; }
    if (!mime[ext]) { console.log(`  skip  ${name}: use JPG, PNG, or WebP`); continue; }
    if (done.has(listing.id)) { console.log(`  skip  ${name}: listing ${listing.id} already has a photo from this folder`); continue; }

    const outName = listing.fileName.replace(/\.(jpe?g|webp)$/i, ".jpg");
    const outFile = path.join(outDir, outName);
    if (existsSync(outFile) && !force) { console.log(`  keep  ${outName} (already exists; use --force to replace)`); done.add(listing.id); continue; }

    const dataUrl = `data:${mime[ext]};base64,` + readFileSync(path.join(inputDir, name)).toString("base64");
    const result = await page.evaluate(async (src, maxW, maxH, maxBytes) => {
      const image = new Image();
      image.src = src;
      await image.decode(); // applies the camera's rotation (EXIF orientation)
      const scale = Math.min(1, maxW / image.naturalWidth, maxH / image.naturalHeight);
      const canvas = document.createElement("canvas");
      canvas.width = Math.round(image.naturalWidth * scale);
      canvas.height = Math.round(image.naturalHeight * scale);
      const context = canvas.getContext("2d");
      context.fillStyle = "#FFFFFF";
      context.fillRect(0, 0, canvas.width, canvas.height);
      context.imageSmoothingQuality = "high";
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      let quality = 0.85;
      let out = canvas.toDataURL("image/jpeg", quality);
      while (out.length * 0.75 > maxBytes && quality > 0.55) {
        quality -= 0.05;
        out = canvas.toDataURL("image/jpeg", quality);
      }
      return { out, width: canvas.width, height: canvas.height, from: [image.naturalWidth, image.naturalHeight], quality };
    }, dataUrl, MAX_WIDTH, MAX_HEIGHT, MAX_BYTES).catch(error => ({ error: error.message }));

    if (result.error) { console.log(`  FAIL  ${name}: couldn't read the image (${result.error})`); continue; }
    const bytes = Buffer.from(result.out.split(",")[1], "base64");
    writeFileSync(outFile, bytes);
    done.add(listing.id);
    const ratio = result.width / result.height;
    console.log(`  saved ${outName}  ${result.from.join("×")} -> ${result.width}×${result.height}, ${Math.round(bytes.length / 1024)} KB, quality ${result.quality.toFixed(2)}` +
      (Math.abs(ratio - TARGET_RATIO) > 0.08 ? `  (shape ${ratio.toFixed(2)}:1; cards crop to 4:3)` : ""));
  }
  await close();
  const missing = BASELINE.filter(l => !done.has(l.id)).map(l => l.id);
  console.log(`\n${done.size} of ${BASELINE.length} listings have a photo in ${outDir === PHOTO_DIR ? "v1-prototype/assets/listings/" : outDir}.` + (missing.length ? ` Still needed: ${missing.join(", ")}.` : ""));
  console.log("Nothing in js/data.js was changed. Run `npm run photos` to check.");
}

const [command, ...rest] = process.argv.slice(2);
if (command === "optimize") {
  const out = rest.find(a => a.startsWith("--out="));
  await optimize(rest.find(a => !a.startsWith("--")), rest.includes("--force"), out ? path.resolve(out.slice(6)) : PHOTO_DIR);
} else {
  check();
}
