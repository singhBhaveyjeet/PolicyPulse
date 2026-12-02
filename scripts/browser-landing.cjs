const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const { chromium } = require("@playwright/test");
const { mockSupabase } = require("./browser-smoke.cjs");

const root = path.resolve(__dirname, "..");
const base = process.env.POLICYPULSE_BASE_URL || "http://localhost:3000";
const output = path.join(root, ".test-output", "browser", "landing");

async function noOverflow(page, label) {
  const size = await page.evaluate(() => ({ client: document.documentElement.clientWidth, scroll: document.documentElement.scrollWidth }));
  assert(size.scroll <= size.client, `${label}: root overflow (${size.scroll} > ${size.client})`);
}

async function settle(page) {
  await page.waitForFunction(() => [...document.getAnimations()].every((animation) => animation.playState !== "running"), undefined, { timeout: 5000 });
}

async function scrollTo(page, y) {
  await page.evaluate((top) => window.scrollTo({ top, behavior: "instant" }), y);
  // Observe actual geometry in subsequent frames, not a fixed animation sleep.
  await page.evaluate(() => new Promise((resolve) => requestAnimationFrame(() => requestAnimationFrame(resolve))));
}

async function anchor(page, id) {
  const target = page.locator(`#${id}`);
  await page.locator(`a[href="#${id}"]`).first().click();
  await page.waitForFunction((name) => {
    const item = document.getElementById(name);
    const header = document.querySelector(".marketing-nav");
    if (!item || !header) return false;
    const top = item.getBoundingClientRect().top;
    return top >= header.getBoundingClientRect().bottom - 1 && top < header.getBoundingClientRect().bottom + 65;
  }, id);
  assert(await target.isVisible(), `${id} target must remain visible`);
}

async function run() {
  fs.mkdirSync(output, { recursive: true });
  const browser = await chromium.launch({ channel: process.env.POLICYPULSE_BROWSER_CHANNEL || "chrome", headless: true });
  const contexts = [];
  const failures = [];
  const summaries = [];
  const newPage = async (options) => {
    const context = await browser.newContext(options);
    contexts.push(context);
    const page = await context.newPage();
    page.setDefaultTimeout(15000);
    page.on("pageerror", (error) => failures.push(error.message));
    page.on("console", (message) => { if (message.type() === "error") failures.push(message.text()); });
    await mockSupabase(page);
    return page;
  };

  try {
    const page = await newPage({ viewport: { width: 1440, height: 1000 }, reducedMotion: "no-preference" });
    await page.goto(base);
    await page.getByRole("heading", { name: /Less spreadsheet work/ }).waitFor();
    await page.waitForFunction(() => document.documentElement.dataset.landingMotion === "full");
    await page.evaluate(() => document.fonts.ready);
    await settle(page);
    await noOverflow(page, "Desktop");
    assert.equal(await page.locator('a[href="/signup"]').count() >= 4, true, "Existing signup destinations remain available");
    assert.equal(await page.locator('a[href="/login"]').count(), 2);
    assert.equal(await page.locator("[data-story]").getAttribute("data-pinned"), "true", "Tall desktop uses horizontal chapters");
    assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior), "smooth");
    await page.screenshot({ path: path.join(output, "desktop-hero.png"), fullPage: false });

    const hero = await page.locator("[data-hero-visual]").boundingBox();
    await page.mouse.move(hero.x + hero.width * 0.8, hero.y + hero.height * 0.3);
    await page.waitForFunction(() => document.querySelector("[data-pointer-halo]")?.parentElement?.dataset.pointerActive === "true");
    await page.waitForFunction(() => parseFloat(document.querySelector("[data-hero-visual]")?.style.getPropertyValue("--tilt-y") || "0") > 0.2);
    assert.equal(await page.locator("[data-pointer-halo]").evaluate((item) => getComputedStyle(item).pointerEvents), "none");
    assert.notEqual(await page.evaluate(() => getComputedStyle(document.body).cursor), "none");
    await page.mouse.move(5, 900);
    await anchor(page, "platform");
    await settle(page);
    await page.screenshot({ path: path.join(output, "desktop-chapter-organize.png"), fullPage: false });
    for (const [index, title] of [[1, /Know what's due/], [2, /Your portfolio/]]) {
      const button = page.locator(`[data-story-jump="${index}"]`);
      await button.click();
      await page.waitForFunction((chapter) => document.querySelector(`[data-story-jump="${chapter}"]`)?.getAttribute("aria-current") === "step", index);
      await page.waitForFunction((chapter) => {
        const panel = document.querySelectorAll("[data-story-panel]")[chapter];
        const viewport = document.querySelector("[data-story-viewport]");
        return panel && viewport && Math.abs(panel.getBoundingClientRect().left - viewport.getBoundingClientRect().left) < 2;
      }, index);
      await page.getByRole("heading", { name: title }).waitFor();
      await noOverflow(page, `Horizontal chapter ${index + 1}`);
      await page.screenshot({ path: path.join(output, `desktop-chapter-${index + 1}.png`), fullPage: false });
    }
    await page.getByRole("link", { name: "Beyond the overview" }).click();
    await page.waitForFunction(() => document.querySelector("#capabilities")?.getBoundingClientRect().top < 160);
    await settle(page);
    await page.screenshot({ path: path.join(output, "desktop-capabilities.png"), fullPage: false });
    await anchor(page, "how-it-works");
    await settle(page);
    await page.screenshot({ path: path.join(output, "desktop-workflow.png"), fullPage: false });
    await anchor(page, "security");
    await settle(page);
    await page.screenshot({ path: path.join(output, "desktop-data.png"), fullPage: false });
    const summary = page.locator("details summary").first();
    await summary.click();
    assert.equal(await page.locator("details").first().getAttribute("open"), "");
    await summary.focus();
    await page.keyboard.press("Enter");
    assert.equal(await page.locator("details").first().getAttribute("open"), null);
    await page.getByRole("heading", { name: /A clearer picture/ }).scrollIntoViewIfNeeded();
    await settle(page);
    await page.screenshot({ path: path.join(output, "desktop-final.png"), fullPage: false });

    // Change preference at runtime, not just before hydration.
    await page.emulateMedia({ reducedMotion: "reduce" });
    await page.waitForFunction(() => document.documentElement.dataset.landingMotion === "reduced" && !document.querySelector("[data-story]")?.hasAttribute("data-pinned"));
    assert.equal(await page.locator('[data-reveal="waiting"]').count(), 0);
    assert.equal(await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior), "auto");
    assert.equal(await page.locator("[data-pointer-halo]").evaluate((item) => getComputedStyle(item).display), "none");
    assert.equal(await page.locator("[data-hero-visual]").evaluate((item) => item.style.getPropertyValue("--tilt-y")), "");
    await scrollTo(page, 0);
    await noOverflow(page, "Reduced motion");
    await page.screenshot({ path: path.join(output, "desktop-reduced-full.png"), fullPage: true });

    for (const [width, height, slug] of [[768, 1024, "tablet"], [375, 812, "mobile"], [320, 740, "small-mobile"]]) {
      await page.setViewportSize({ width, height });
      await scrollTo(page, 0);
      await noOverflow(page, slug);
      assert.equal(await page.locator("[data-story]").getAttribute("data-pinned"), null);
      if (width < 640) {
        await page.getByRole("button", { name: "Open menu" }).click();
        assert.equal(await page.getByRole("button", { name: "Close menu" }).getAttribute("aria-expanded"), "true");
        await page.keyboard.press("Escape");
        assert.equal(await page.getByRole("button", { name: "Open menu" }).evaluate((item) => item === document.activeElement), true);
        await page.getByRole("button", { name: "Open menu" }).click();
        await anchor(page, "platform");
        assert.equal(await page.getByRole("button", { name: "Open menu" }).getAttribute("aria-expanded"), "false");
        await scrollTo(page, 0);
      }
      await page.screenshot({ path: path.join(output, `${slug}-full.png`), fullPage: true });
      summaries.push({ viewport: slug, overflow: false, layout: "stack" });
    }
    await page.setViewportSize({ width: 1440, height: 700 });
    await page.emulateMedia({ reducedMotion: "no-preference" });
    await page.waitForFunction(() => document.documentElement.dataset.landingMotion === "full");
    assert.equal(await page.locator("[data-story]").getAttribute("data-pinned"), null, "Short viewports must not clip a pinned stage");
    await noOverflow(page, "Short desktop");

    // Fine-pointer enhancement should never survive route navigation.
    await page.locator(".marketing-login").click();
    await page.getByRole("heading", { name: "Welcome back", exact: true }).waitFor();
    await page.waitForFunction(() => !document.documentElement.hasAttribute("data-landing-motion"));
    assert.equal(await page.locator("[data-pointer-halo]").count(), 0);
    await noOverflow(page, "Login after motion cleanup");

    const touch = await newPage({ viewport: { width: 390, height: 844 }, reducedMotion: "no-preference", isMobile: true, hasTouch: true });
    await touch.goto(base);
    await touch.waitForFunction(() => document.documentElement.dataset.landingMotion === "full");
    await touch.mouse.move(160, 250);
    assert.equal(await touch.locator("[data-pointer-halo]").evaluate((item) => getComputedStyle(item).display), "none");
    assert.equal(await touch.locator("[data-story]").getAttribute("data-pinned"), null);
    await noOverflow(touch, "Touch device");
    await touch.getByRole("button", { name: "Open menu" }).click();
    await anchor(touch, "security");
    await settle(touch);
    await touch.screenshot({ path: path.join(output, "touch-data.png"), fullPage: false });

    const noJS = await newPage({ viewport: { width: 1440, height: 1000 }, javaScriptEnabled: false });
    await noJS.goto(base);
    await noJS.getByRole("heading", { name: /Less spreadsheet work/ }).waitFor();
    assert.equal(await noJS.locator("[data-story]").getAttribute("data-pinned"), null);
    assert.equal(await noJS.locator('[data-reveal="waiting"]').count(), 0);
    for (const title of [/Different files/, /Know what's due/, /Your portfolio/]) {
      const heading = noJS.getByRole("heading", { name: title });
      await heading.scrollIntoViewIfNeeded();
      assert.equal(await heading.evaluate((item) => getComputedStyle(item).opacity), "1");
    }
    await noOverflow(noJS, "JavaScript disabled");
    await noJS.locator("details summary").first().click();
    assert.equal(await noJS.locator("details").first().getAttribute("open"), "");
    await noJS.screenshot({ path: path.join(output, "no-javascript-full.png"), fullPage: true });

    assert.deepEqual(failures, [], "Landing must not throw application or console errors");
    fs.writeFileSync(path.join(output, "verification.json"), JSON.stringify({ desktop: "horizontal", pointer: "verified", liveReducedMotion: "verified", touch: "verified", noJavaScript: "verified", cleanup: "verified", summaries, errors: failures }, null, 2));
    process.stdout.write(`Landing browser checks passed. Screenshots in ${output}.\n`);
  } catch (error) {
    for (let index = 0; index < contexts.length; index++) {
      const page = contexts[index].pages()[0];
      if (page) await page.screenshot({ path: path.join(output, `failure-${index}.png`), fullPage: true }).catch(() => {});
    }
    throw error;
  } finally { await browser.close(); }
}

run().catch((error) => { console.error(error); process.exitCode = 1; });
