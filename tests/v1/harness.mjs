// Shared setup for the V1 browser tests: starts a static server for
// v1-prototype/ and launches the locally installed Chrome.
import { spawn } from "node:child_process";
import { existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import net from "node:net";
import puppeteer from "puppeteer-core";

const here = path.dirname(fileURLToPath(import.meta.url));
export const SITE_DIR = path.resolve(here, "../../v1-prototype");

const CHROME_CANDIDATES = [
  process.env.CHROME_PATH,
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "/usr/bin/google-chrome",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe"
].filter(Boolean);

function freePort() {
  return new Promise((resolve, reject) => {
    const server = net.createServer();
    server.listen(0, "127.0.0.1", () => {
      const { port } = server.address();
      server.close(() => resolve(port));
    });
    server.on("error", reject);
  });
}

async function waitForServer(url, tries = 50) {
  for (let i = 0; i < tries; i++) {
    try {
      const res = await fetch(url);
      if (res.ok) return;
    } catch { /* not up yet */ }
    await new Promise(r => setTimeout(r, 100));
  }
  throw new Error("Static server did not start: " + url);
}

// Returns { base, browser, close() }.
export async function start() {
  const chrome = CHROME_CANDIDATES.find(p => existsSync(p));
  if (!chrome) {
    throw new Error("Chrome not found. Set CHROME_PATH to your Chrome or Chromium executable.");
  }
  const port = await freePort();
  const server = spawn("python3", ["-m", "http.server", String(port), "--bind", "127.0.0.1"], {
    cwd: SITE_DIR,
    stdio: "ignore"
  });
  const base = `http://127.0.0.1:${port}/`;
  await waitForServer(base + "index.html");
  const browser = await puppeteer.launch({ executablePath: chrome, headless: true });
  return {
    base,
    browser,
    async close() {
      await browser.close();
      server.kill();
    }
  };
}
