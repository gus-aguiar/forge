// Smoke + motion check for the web slice.
// Usage: node smoke.mjs <baseUrl> [--video dir] [--throttle 4]
// Plays vs AI at 390x844: keeps hand, reaches main phase, DRAGS a land onto the field, drags a spell,
// and measures frame times (rAF) during drags under CPU throttling.
import { chromium } from 'playwright';

const base = process.argv[2] || 'http://localhost:4173';
const vIdx = process.argv.indexOf('--video');
const videoDir = vIdx > 0 ? process.argv[vIdx + 1] : null;
const tIdx = process.argv.indexOf('--throttle');
const throttle = tIdx > 0 ? Number(process.argv[tIdx + 1]) : 4;

const browser = await chromium.launch();
const ctx = await browser.newContext({
  viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'pt-BR',
  ...(videoDir ? { recordVideo: { dir: videoDir, size: { width: 390, height: 844 } } } : {}),
});
const page = await ctx.newPage();
const cdp = await ctx.newCDPSession(page);
const log = (...a) => console.log('[smoke]', ...a);
const fail = async (msg) => { log('FAIL', msg); await ctx.close(); await browser.close(); process.exit(1); };

await page.goto(base + '/');
await page.evaluate(() => localStorage.clear());
await page.goto(base + '/');
await page.fill('input', 'Gus');
await page.getByRole('button', { name: 'Jogar contra a IA' }).click();

const clickBtn = async (label) => { const b = page.locator('.buttons button', { hasText: label }); if (await b.count()) { await b.first().click(); return true; } return false; };
await page.waitForSelector('.buttons button', { timeout: 30000 });
await clickBtn('Jogar primeiro');
await page.waitForTimeout(1500);
await clickBtn('Manter mão');

// Pass until it's my main phase 1.
for (let i = 0; i < 40; i++) {
  const t = await page.locator('.turn').innerText().catch(() => '');
  const ph = await page.locator('.phases .now').innerText().catch(() => '');
  if (t.includes('Seu turno') && ph === 'P1') break;
  await clickBtn('OK');
  await page.waitForTimeout(700);
}

// Frame-time probe.
await page.evaluate(() => {
  window.__frames = []; let last = performance.now(); window.__rec = false;
  const tick = (t) => { if (window.__rec) window.__frames.push(t - last); last = t; requestAnimationFrame(tick); };
  requestAnimationFrame(tick);
});
if (throttle > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: throttle });

async function drag(selector, label) {
  const card = page.locator(selector).first();
  if (!(await card.count())) return false;
  const a = await card.boundingBox();
  const z = await page.locator('#my-field').boundingBox();
  const sx = a.x + a.width / 2, sy = a.y + a.height / 2;
  const tx = z.x + z.width / 2, ty = z.y + z.height * 0.6;
  await page.evaluate(() => { window.__frames = []; window.__rec = true; });
  await page.mouse.move(sx, sy);
  await page.mouse.down();
  const steps = 28;
  for (let i = 1; i <= steps; i++) {
    const k = i / steps, e = 1 - (1 - k) ** 3; // ease-out like a finger flick
    await page.mouse.move(sx + (tx - sx) * e + Math.sin(k * 6) * 10, sy + (ty - sy) * e);
    await page.waitForTimeout(16);
  }
  await page.waitForTimeout(150);
  await page.mouse.up();
  await page.waitForTimeout(1100);
  const f = await page.evaluate(() => { window.__rec = false; return window.__frames; });
  const s = f.slice(2).sort((x, y) => x - y);
  const p = (q) => s[Math.min(s.length - 1, Math.floor(q * s.length))]?.toFixed(1);
  const fps = (1000 / (s.reduce((x, y) => x + y, 0) / s.length)).toFixed(0);
  const dropped = s.filter((x) => x > 25).length;
  log(`${label}: frames=${s.length} avgFPS=${fps} p50=${p(0.5)}ms p95=${p(0.95)}ms >25ms=${dropped} (cpu x${throttle})`);
  return true;
}

const tracePath = (videoDir || '.') + '/trace-drag.json';
await browser.startTracing(page, { path: tracePath, screenshots: false, categories: ['devtools.timeline', 'disabled-by-default-devtools.timeline.frame'] });
const landsBefore = await page.locator('#my-field .land').count();
if (!(await drag('.hcard.can:has(img[alt="Mountain"])', 'drag land'))) await fail('no playable Mountain in hand');
await page.waitForTimeout(800);
await browser.stopTracing();
const landsAfter = await page.locator('#my-field .land').count();
const landCount = await page.locator('#my-field .land .count').allInnerTexts();
log('lands before/after:', landsBefore, landsAfter, landCount.join(','), '| sheet after land drag:', await page.locator('.sheet-wrap').count() > 0, await page.locator('.sheet-wrap').innerText().catch(()=>'' ).then(t=>t.slice(0,80)));
if (landsAfter < 1) await fail('land did not reach the battlefield');

// Cancel drag: drop back on the hand area; card must return.
const handN = await page.locator('.hcard').count();
const any = page.locator('.hcard').first(); const ab = await any.boundingBox();
await page.mouse.move(ab.x + 20, ab.y + 30); await page.mouse.down();
for (let i = 0; i < 10; i++) { await page.mouse.move(ab.x + 20 + i * 6, ab.y + 30 - i * 8); await page.waitForTimeout(16); }
await page.mouse.up(); await page.waitForTimeout(700);
log('cancel keeps hand size:', handN, '→', await page.locator('.hcard').count(), '| sheet opened by drag:', await page.locator('.sheet-wrap').count() > 0);
if (await page.locator('.sheet-wrap').count()) await page.keyboard.press('Escape'), await page.locator('.sheet-wrap').click({ position: { x: 5, y: 5 } }).catch(() => {});

// Not-enough-mana drop: drag a 2+ cost card (Hill Giant / Gray Ogre) — expect shake + return.
const pricey = page.locator('.hcard:has(img[alt="Hill Giant"]), .hcard:has(img[alt="Gray Ogre"])');
if (await pricey.count()) { await drag('.hcard:has(img[alt="Hill Giant"]), .hcard:has(img[alt="Gray Ogre"])', 'drag unaffordable'); log('unaffordable stays in hand:', await pricey.count() > 0); }

// One-mana spell: Raging Goblin creature, or Shock/Bolt (then target the opponent and pay).
if (await drag('.hcard.can:has(img[alt="Raging Goblin"])', 'drag creature')) {
  await page.waitForTimeout(800);
  log('stack spotlight visible:', await page.locator('.stack-spot').count() > 0, '| prompt:', (await page.locator('.prompt-text').innerText()).replace(/\n/g, ' ').slice(0, 60));
  const l = page.locator('#my-field .land.can').first();
  if (await l.count()) { await l.dispatchEvent('pointerdown'); await l.dispatchEvent('pointerup'); }
  await page.waitForTimeout(1000);
  await clickBtn('OK');
  await page.waitForTimeout(1800);
  log('creatures on my field:', await page.locator('#my-field .bcard').count());
} else if (await drag('.hcard.can:has(img[alt="Shock"]), .hcard.can:has(img[alt="Lightning Bolt"])', 'drag burn')) {
  await page.waitForTimeout(600);
  await page.locator('.top .pbar.can').click().catch(() => {});
  await page.waitForTimeout(600);
  const l = page.locator('#my-field .land.can').first();
  if (await l.count()) { await l.dispatchEvent('pointerdown'); await l.dispatchEvent('pointerup'); }
  await page.waitForTimeout(1200);
  await clickBtn('OK');
  await page.waitForTimeout(1500);
  log('life:', (await page.locator('.life').allInnerTexts()).join(' vs '));
}
// Accessibility path: a plain tap still opens the card sheet with a 'Jogar' action.
const first = page.locator('.hcard').nth(1);
if (await first.count()) { const fb = await first.boundingBox(); await page.mouse.click(fb.x + fb.width / 2, fb.y + 20); await page.waitForTimeout(500); log('tap opens sheet:', await page.locator('.sheet').count() > 0); await page.getByRole('button', { name: 'Fechar' }).click().catch(() => {}); }
if (throttle > 1) await cdp.send('Emulation.setCPUThrottlingRate', { rate: 1 });
await page.screenshot({ path: (videoDir || '.') + '/smoke-final.png' });
await ctx.close();
await browser.close();
log('OK');
