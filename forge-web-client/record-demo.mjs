// Records a 390px demo of autopilot + 4-player Commander. Usage: node record-demo.mjs <baseUrl> <outDir>
import { chromium } from 'playwright';
const base = process.argv[2] || 'http://localhost:4173';
const out = process.argv[3] || 'demo-video';
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'en-US', recordVideo: { dir: out, size: { width: 390, height: 844 } } });
const page = await ctx.newPage();
const sleep = (ms) => page.waitForTimeout(ms);
const clickText = async (re, timeout = 60000) => { await page.getByRole('button', { name: re }).first().click({ timeout }); };
const log = (...a) => console.log('[demo]', ...a);

// ---- 1) Autopilot vs AI
await page.goto(base);
await page.evaluate(() => { localStorage.clear(); localStorage.setItem('forge.lang', 'en'); });
await page.goto(base);
await page.fill('input', 'Gus');
await clickText(/Play vs AI|Jogar contra a IA/);
for (let i = 0; i < 40; i++) {
  const b = page.locator('footer.action .btn.primary');
  if (await b.count()) { const txt = await b.first().innerText(); if (/Keep|Manter/.test(txt)) { await sleep(1200); await b.first().click(); break; } if (/Play|Jogar/.test(txt)) await b.first().click(); }
  await sleep(700);
}
log('kept hand');
await sleep(2500);
await page.locator('.ap-chip').click();
await sleep(1500);
await clickText(/Stops by phase|Paradas por fase/);
await sleep(1200);
await clickText(/Always stop in my combat|Sempre parar/);
await sleep(1200);
await clickText(/^(Done|Pronto)$/);
// tap a phase in the ladder to toggle a stop
await page.locator('.phases li button').nth(6).click();
await sleep(1500);
let held = false;
for (let i = 0; i < 40; i++) {
  const turn = await page.locator('.turn').innerText().catch(() => '');
  const main = page.locator('.main-act');
  if (!held && (await main.count())) {
    const box = await main.boundingBox();
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2); await page.mouse.down(); await sleep(800); await page.mouse.up();
    await sleep(1500); await clickText(/End of this turn|Fim deste turno/); held = true; log('hold menu used at', turn);
  }
  else if (await page.locator('.sheet .opt').count()) await page.locator('.sheet .opt').first().click();
  else if (await page.locator('footer.action .btn.primary').count()) await page.locator('footer.action .btn.primary').first().click();
  await sleep(900);
  if (/T[3-9]/.test(turn)) break;
}
log('autopilot part done', await page.locator('.turn').innerText().catch(() => ''));
await page.screenshot({ path: `${out}/autopilot.png` });

// ---- 2) Commander, 4 players (host + 3 AI)
await page.evaluate(() => localStorage.removeItem('forge.session'));
await page.goto(base);
await page.fill('input', 'Gus');
await sleep(800);
await page.locator('.seg button').nth(2).click();
await clickText(/Create Commander table|Criar mesa Commander/);
await sleep(2500);
await clickText(/Start now|Começar agora/);
for (let i = 0; i < 60; i++) {
  if (await page.locator('.pbar.can').count()) { await sleep(1000); await page.locator('.pbar.can').first().click(); }
  const b = page.locator('footer.action .btn.primary');
  if (await b.count()) { const txt = await b.first().innerText(); if (/Keep|Manter/.test(txt)) { await sleep(1500); await b.first().click(); break; } if (/Play|Jogar/.test(txt)) await b.first().click(); }
  await sleep(700);
}
await sleep(3000);
await page.screenshot({ path: `${out}/commander-me.png` });
const tables = page.locator('.tables');
for (let i = 1; i <= 3; i++) {
  // swipe sideways
  const box = await tables.boundingBox();
  await page.mouse.move(box.x + box.width - 30, box.y + box.height / 2);
  await tables.evaluate((el, i) => el.scrollTo({ left: i * el.clientWidth, behavior: 'smooth' }), i);
  await sleep(2200);
  await page.screenshot({ path: `${out}/commander-opp${i}.png` });
}
await page.locator('.opps .opp').first().click();
await sleep(1500);
await page.locator('.minimap button').first().click();
await sleep(1500);
// play a few turns of commander via autopilot + primary buttons
for (let i = 0; i < 25; i++) {
  if (await page.locator('.sheet .opt').count()) await page.locator('.sheet .opt').first().click();
  else if (await page.locator('footer.action .btn.primary').count()) await page.locator('footer.action .btn.primary').first().click();
  await sleep(900);
}
await page.screenshot({ path: `${out}/commander-later.png` });
const v = page.video();
await ctx.close();
log('video', await v.path());
await browser.close();
