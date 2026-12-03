/* Headless smoke test for the Museum Heist prototype (dev-only helper).
 * Exits non-zero when any required check fails. Never swallows a failure. */
const { chromium } = require('playwright-core');
const fs = require('node:fs');
const path = require('node:path');
const zlib = require('node:zlib');

const OUT_DIR = path.resolve(__dirname, '..', 'smoke-out');
const BASE = process.env.SMOKE_URL || 'http://127.0.0.1:4173/';
const SAVE_KEY = 'museum-heist:save:v1';

const report = { checks: [], errors: [], screenshots: [] };
let browser;

const record = (name, ok, details = {}) => {
  report.checks.push({ name, ok, ...details });
  const suffix = Object.keys(details).length ? ` ${JSON.stringify(details)}` : '';
  console.log(`${ok ? 'PASS' : 'FAIL'} ${name}${suffix}`);
  return ok;
};

/** Runs a check; stores success/failure and returns { ok, value }. */
const step = async (name, fn) => {
  try {
    const value = await fn();
    record(name, true, value && typeof value === 'object' ? value : {});
    return { ok: true, value };
  } catch (error) {
    record(name, false, { error: String(error.message).split('\n')[0] });
    return { ok: false, value: undefined };
  }
};

/** Check without throwing, for pure assertions. */
const expect = (name, condition, details = {}) => record(name, Boolean(condition), details);

const shot = async (page, file) => {
  const target = path.join(OUT_DIR, file);
  await page.screenshot({ path: target });
  report.screenshots.push(target);
};

const readCoins = async (page) => {
  const text = await page.locator('[aria-label^="Coins:"]').first().innerText();
  const digits = text.replace(/[^\d.]/g, '');
  const multiplier = text.includes('K') ? 1000 : 1;
  return Math.round(Number.parseFloat(digits) * multiplier);
};

/**
 * Minimal PNG decoder (8-bit RGB/RGBA) so canvas pixels can be inspected from a
 * Playwright screenshot clip. WebGL buffers are cleared once a frame ends, so
 * drawImage/toDataURL on the live canvas can return blank.
 */
const decodePng = (buffer) => {
  if (buffer.readUInt32BE(0) !== 0x89504e47) throw new Error('not a PNG');
  let width = 0;
  let height = 0;
  let bitDepth = 0;
  let colorType = 0;
  let offset = 8;
  const chunks = [];
  while (offset < buffer.length) {
    const length = buffer.readUInt32BE(offset);
    const type = buffer.toString('ascii', offset + 4, offset + 8);
    const data = buffer.subarray(offset + 8, offset + 8 + length);
    if (type === 'IHDR') {
      width = data.readUInt32BE(0);
      height = data.readUInt32BE(4);
      bitDepth = data[8];
      colorType = data[9];
    } else if (type === 'IDAT') {
      chunks.push(data);
    } else if (type === 'IEND') {
      break;
    }
    offset += 12 + length;
  }
  if (bitDepth !== 8 || (colorType !== 6 && colorType !== 2)) {
    throw new Error(`unsupported PNG ${bitDepth}/${colorType}`);
  }
  const channels = colorType === 6 ? 4 : 3;
  const stride = width * channels;
  const raw = zlib.inflateSync(Buffer.concat(chunks));
  const pixels = Buffer.alloc(height * stride);
  let previous = Buffer.alloc(stride);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[y * (stride + 1)];
    const line = Buffer.from(raw.subarray(y * (stride + 1) + 1, y * (stride + 1) + 1 + stride));
    for (let x = 0; x < stride; x += 1) {
      const left = x >= channels ? line[x - channels] : 0;
      const up = previous[x];
      const upLeft = x >= channels ? previous[x - channels] : 0;
      if (filter === 1) line[x] = (line[x] + left) & 255;
      else if (filter === 2) line[x] = (line[x] + up) & 255;
      else if (filter === 3) line[x] = (line[x] + ((left + up) >> 1)) & 255;
      else if (filter === 4) {
        const estimate = left + up - upLeft;
        const pa = Math.abs(estimate - left);
        const pb = Math.abs(estimate - up);
        const pc = Math.abs(estimate - upLeft);
        const predictor = pa <= pb && pa <= pc ? left : pb <= pc ? up : upLeft;
        line[x] = (line[x] + predictor) & 255;
      } else if (filter !== 0) {
        throw new Error(`unknown PNG filter ${filter}`);
      }
    }
    line.copy(pixels, y * stride);
    previous = line;
  }
  return { width, height, channels, pixels };
};

const readSave = (page) =>
  page.evaluate((key) => {
    try {
      return JSON.parse(window.localStorage.getItem(key) || 'null');
    } catch {
      return null;
    }
  }, SAVE_KEY);

(async () => {
  fs.mkdirSync(OUT_DIR, { recursive: true });
  browser = await chromium.launch({
    executablePath: 'C:/Program Files/Google/Chrome/Application/chrome.exe',
    headless: true,
    args: ['--use-angle=swiftshader', '--enable-unsafe-swiftshader', '--disable-lcd-text'],
  });

  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    deviceScaleFactor: 2,
    isMobile: true,
    hasTouch: true,
  });

  page.on('console', (message) => {
    if (message.type() === 'error') report.errors.push(`console: ${message.text()}`);
  });
  page.on('pageerror', (error) => report.errors.push(`pageerror: ${error.message}`));

  const EXPECTED_HEADING = {
    Museum: 'Your exhibits',
    Heists: 'Heist jobs',
    Collection: 'Collection',
    Defense: 'Defense',
    Ranks: 'Leaderboard',
  };

  const nav = async (label, file) => {
    const result = await step(`nav-${label}`, async () => {
      const stale = await page
        .locator('h1, h2')
        .first()
        .innerText()
        .catch(() => '');
      await page.locator('nav button', { hasText: label }).click();
      // AnimatePresence keeps the outgoing screen mounted briefly; wait until the
      // rendered heading actually belongs to the incoming screen.
      await page.waitForFunction(
        (previous) => {
          const node = document.querySelector('h1, h2');
          const text = node?.textContent?.trim() ?? '';
          return text !== '' && text !== previous;
        },
        stale,
        { timeout: 5000 },
      );
      return { heading: (await page.locator('h1, h2').first().innerText({ timeout: 5000 })).trim() };
    });
    expect(`nav-${label}-heading`, result.value?.heading === EXPECTED_HEADING[label], {
      expected: EXPECTED_HEADING[label],
      actual: result.value?.heading,
    });
    if (result.ok) await shot(page, file).catch(() => undefined);
    return result;
  };


  try {
    await page.goto(BASE, { waitUntil: 'load' });
    await page.waitForSelector('canvas', { timeout: 20000 });
    await page.waitForTimeout(4000);

    const canvasResult = await step('canvas-renders', async () => {
      const canvas = page.locator('canvas').first();
      const box = await canvas.boundingBox();
      const context = await page.evaluate(() => {
        const node = document.querySelector('canvas');
        const gl = node.getContext('webgl2') ?? node.getContext('webgl');
        return { renderer: gl ? gl.getParameter(gl.RENDERER) : 'none' };
      });
      return { ...context, width: Math.round(box?.width ?? 0), height: Math.round(box?.height ?? 0) };
    });
    expect(
      'canvas-sized',
      canvasResult.value && canvasResult.value.width > 250 && canvasResult.value.height > 180,
      canvasResult.value,
    );

    await step('canvas-pixels', async () => {
      const box = await page.locator('canvas').first().boundingBox();
      const image = decodePng(await page.screenshot({ clip: box }));
      const colors = new Set();
      let brightness = 0;
      for (let index = 0; index < image.pixels.length; index += image.channels) {
        colors.add(
          `${image.pixels[index] >> 4}:${image.pixels[index + 1] >> 4}:${image.pixels[index + 2] >> 4}`,
        );
        brightness += (image.pixels[index] + image.pixels[index + 1] + image.pixels[index + 2]) / 3;
      }
      return {
        width: image.width,
        height: image.height,
        distinctColors: colors.size,
        meanBrightness: Number((brightness / (image.pixels.length / image.channels)).toFixed(1)),
      };
    }).then(({ value }) =>
      expect(
        'canvas-has-content',
        value && value.distinctColors >= 20 && value.meanBrightness > 12,
        value,
      ),
    );

    const navCount = await page.locator('nav button').count();
    expect('nav-items-5', navCount === 5, { count: navCount });

    const layout = await page.evaluate(() => {
      const rect = (selector) => {
        const node = document.querySelector(selector);
        if (!node) return null;
        const box = node.getBoundingClientRect();
        return { top: box.top, bottom: box.bottom, left: box.left, right: box.right };
      };
      const collect = document.querySelector('section:has(button[aria-label^="Collect"])');
      const navButtons = [...document.querySelectorAll('nav button')].map((button) => {
        const box = button.getBoundingClientRect();
        return { width: box.width, height: box.height, bottom: box.bottom };
      });
      const clipped = [...document.querySelectorAll('h1, h2, h3, p, span, button')]
        .filter((node) => node.textContent?.trim() && !node.classList.contains('truncate'))
        .filter((node) => node.scrollWidth > node.clientWidth + 2 && node.clientWidth > 0)
        .map((node) => node.textContent.trim().slice(0, 40));

      return {
        overflowX: document.documentElement.scrollWidth - document.documentElement.clientWidth,
        cards: document.querySelectorAll('article').length,
        safeAreaVar: getComputedStyle(document.documentElement).getPropertyValue('--safe-bottom').trim(),
        viewportVar: getComputedStyle(document.documentElement).getPropertyValue('--app-height').trim(),
        header: rect('header'),
        scene: rect('canvas'),
        nav: rect('nav'),
        collect: collect ? collect.getBoundingClientRect().toJSON() : null,
        navButtons,
        clipped: clipped.slice(0, 8),
      };
    });

    expect('no-horizontal-overflow', layout.overflowX === 0, { overflowX: layout.overflowX });
    expect('eight-exhibit-cards', layout.cards === 8, { cards: layout.cards });
    expect('safe-area-vars', layout.viewportVar.endsWith('px') && layout.safeAreaVar !== '', {
      viewportVar: layout.viewportVar,
      safeAreaVar: layout.safeAreaVar,
    });
    expect('nav-buttons-tappable', layout.navButtons.every((box) => box.width >= 40 && box.height >= 36), {
      narrowest: Math.min(...layout.navButtons.map((box) => box.width)),
    });
    expect('nav-inside-viewport', layout.navButtons.every((box) => box.bottom <= 845), {
      lowest: Math.max(...layout.navButtons.map((box) => box.bottom)),
    });
    expect(
      'no-header-scene-overlap',
      !layout.header || !layout.scene || layout.header.bottom <= layout.scene.top + 1,
      { headerBottom: layout.header?.bottom, sceneTop: layout.scene?.top },
    );
    expect(
      'no-collect-nav-overlap',
      !layout.collect || !layout.nav || layout.collect.bottom <= layout.nav.top + 1,
      { collectBottom: layout.collect?.bottom, navTop: layout.nav?.top },
    );
    expect('no-clipped-text', layout.clipped.length === 0, { clipped: layout.clipped });
    await shot(page, '01-museum.png');

    const collect = await step('collect-increases-balance', async () => {
      const before = await readCoins(page);
      await page
        .locator('section', { has: page.getByText('Passive income') })
        .getByRole('button')
        .click();
      await page.waitForTimeout(800);
      const after = await readCoins(page);
      await shot(page, '02-collected.png');
      return { before, after, increased: after > before };
    });
    expect('collect-actually-increased', collect.value?.increased, collect.value);

    const firstCard = page.locator('article').first();
    const detail = await step('detail-panel-opens', async () => {
      await firstCard.click();
      await page.waitForTimeout(600);
      const open = await page.getByRole('dialog').isVisible();
      const level = await firstCard.locator('span', { hasText: /^Lv / }).first().innerText();
      await shot(page, '03-detail.png');
      return { open, level };
    });
    expect('detail-panel-visible', detail.value?.open, { open: detail.value?.open });

    const upgrade = await step('upgrade-deducts-and-levels-up', async () => {
      const before = await readCoins(page);
      await page.getByRole('dialog').getByRole('button', { name: /^Upgrade/ }).click();
      await page.waitForTimeout(700);
      const after = await readCoins(page);
      const level = await firstCard.locator('span', { hasText: /^Lv / }).first().innerText();
      return { before, after, level };
    });
    expect('upgrade-spent-coins', Boolean(upgrade.value) && upgrade.value.after < upgrade.value.before, upgrade.value);
    expect(
      'upgrade-raised-level',
      Boolean(upgrade.value) && detail.value && upgrade.value.level !== detail.value.level,
      { before: detail.value?.level, after: upgrade.value?.level },
    );
    const closeResult = await step('detail-panel-closes', async () => {
      await page.keyboard.press('Escape');
      const dialog = page.getByRole('dialog');
      return dialog.waitFor({ state: 'detached', timeout: 3000 }).then(() => ({ closed: true }));
    });
    expect('detail-panel-closed', closeResult.ok, closeResult.value);

    await nav('Heists', '04-heists.png');
    await nav('Collection', '05-collection.png');
    await nav('Defense', '06-defense.png');

    const defense = await step('defense-upgrade-spends', async () => {
      const before = await readCoins(page);
      const button = page.locator('article button').first();
      const enabled = await button.isEnabled();
      if (enabled) {
        await button.click();
        await page.waitForTimeout(500);
      }
      const after = await readCoins(page);
      return { before, after, enabled, spent: after < before };
    });
    expect('defense-upgrade-enabled', defense.value?.enabled, { enabled: defense.value?.enabled });
    expect('defense-upgrade-spent', defense.value?.spent, defense.value);

    await nav('Ranks', '07-ranks.png');
    await nav('Museum', '08-back-to-museum.png');
    expect('back-on-museum', (await page.locator('canvas').count()) === 1, {});

    const persistence = await step('persistence-after-reload', async () => {
      await page.waitForTimeout(900);
      const before = await readSave(page);
      const beforeCoins = await readCoins(page);
      await page.reload({ waitUntil: 'load' });
      await page.waitForSelector('canvas', { timeout: 20000 });
      await page.waitForTimeout(2500);
      const after = await readSave(page);
      const afterCoins = await readCoins(page);
      return {
        savedCoins: before?.player?.coins ?? null,
        restoredCoins: after?.player?.coins ?? null,
        savedLevel: before?.exhibits?.['prism-heart']?.level ?? null,
        restoredLevel: after?.exhibits?.['prism-heart']?.level ?? null,
        visibleBefore: beforeCoins,
        visibleAfter: afterCoins,
      };
    });
    expect('save-exists', persistence.value?.savedCoins != null, persistence.value);
    expect(
      'level-restored-after-reload',
      persistence.value?.savedLevel != null && persistence.value?.savedLevel === persistence.value?.restoredLevel,
      { saved: persistence.value?.savedLevel, restored: persistence.value?.restoredLevel },
    );
    expect(
      'balance-restored-after-reload',
      persistence.value?.savedCoins != null && persistence.value?.restoredCoins >= persistence.value.savedCoins - 2,
      { saved: persistence.value?.savedCoins, restored: persistence.value?.restoredCoins },
    );

    const desktop = await step('desktop-layout', async () => {
      await page.setViewportSize({ width: 1280, height: 860 });
      await page.waitForTimeout(1500);
      const overflowX = await page.evaluate(
        () => document.documentElement.scrollWidth - document.documentElement.clientWidth,
      );
      const canvasBox = await page.locator('canvas').first().boundingBox();
      const navVisible = await page
        .locator('nav button')
        .evaluateAll((nodes) => nodes.filter((node) => node.getBoundingClientRect().width > 0).length);
      await shot(page, '09-desktop.png');
      return { overflowX, canvasHeight: canvasBox?.height ?? 0, navVisible };
    });
    expect('desktop-no-overflow', desktop.value?.overflowX === 0, { overflowX: desktop.value?.overflowX });
    expect('desktop-scene-visible', (desktop.value?.canvasHeight ?? 0) > 150, {
      canvasHeight: desktop.value?.canvasHeight,
    });
    expect('desktop-nav-visible', desktop.value?.navVisible === 5, { navVisible: desktop.value?.navVisible });
  } catch (error) {
    record('run-completed', false, { error: String(error.message).split('\n')[0] });
    await shot(page, '99-failure.png').catch(() => undefined);
  } finally {
    const pageErrors = report.errors.filter((entry) => entry.startsWith('pageerror'));
    const consoleErrors = report.errors.filter((entry) => entry.startsWith('console'));
    expect('no-uncaught-page-errors', pageErrors.length === 0, { pageErrors });
    expect('no-console-errors', consoleErrors.length === 0, { consoleErrors });

    const failures = report.checks.filter((check) => !check.ok);
    report.summary = {
      total: report.checks.length,
      passed: report.checks.length - failures.length,
      failed: failures.length,
      failedChecks: failures.map((check) => check.name),
      pageErrors,
    };

    fs.writeFileSync(path.join(OUT_DIR, 'report.json'), JSON.stringify(report, null, 2));
    console.log(`\n${report.summary.passed}/${report.summary.total} checks passed`);
    if (failures.length) console.log(`FAILED: ${report.summary.failedChecks.join(', ')}`);

    await browser.close();
    process.exitCode = failures.length > 0 ? 1 : 0;
  }
})();
