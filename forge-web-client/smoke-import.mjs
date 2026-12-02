// Smoke: paste a deck list, see a validation error, fix it, save it, and start a game vs AI with it (390px).
// Usage: node smoke-import.mjs <baseUrl> [screenshot.png]
import { chromium } from 'playwright';
const base = process.argv[2] || 'http://localhost:4173';
const shot = process.argv[3];
const CARDS = ['Mountain', 'Lightning Bolt', 'Shock', 'Raging Goblin', 'Goblin Piker', 'Gray Ogre', 'Hill Giant', 'Volcanic Hammer', 'Lava Axe'];
const LIST = 'Deck\n28 Mountain\n4 Lightning Bolt\n4 Shock\n4 Raging Goblin\n4 Goblin Piker\n4 Gray Ogre\n4 Hill Giant\n4 Volcanic Hammer\n4 Lava Axe\n';
let page;
const fail = async (m) => { console.log('[smoke-import] FAIL', m); if (page) await page.screenshot({ path: 'smoke-import-fail.png' }).catch(() => {}); process.exit(1); };
const browser = await chromium.launch();
const ctx = await browser.newContext({ viewport: { width: 390, height: 844 }, deviceScaleFactor: 2, isMobile: true, hasTouch: true, locale: 'pt-BR' });
page = await ctx.newPage();
page.on('pageerror', (e) => console.log('[smoke-import] pageerror', e.message));
await page.goto(base);
await page.evaluate(() => { localStorage.clear(); localStorage.setItem('forge.lang', 'pt'); });
await page.goto(base);
await page.fill('input', 'Smoke');
await page.getByRole('button', { name: /Importar deck/ }).first().click();
await page.fill('textarea.decklist', LIST.replace('4 Shock', '4 Shokc'));
await page.getByRole('button', { name: /Validar e salvar/ }).click();
const err = await page.locator('.problems').innerText({ timeout: 15000 }).catch(() => '');
console.log('[smoke-import] error shown:', JSON.stringify(err));
if (!/Carta desconhecida: Shokc/.test(err)) fail('no unknown-card error');
await page.fill('textarea.decklist', LIST);
await page.getByRole('textbox', { name: /Nome do deck/ }).fill('Smoke Red');
await page.getByRole('button', { name: /Validar e salvar/ }).click();
await page.locator('.deck-chip.mine.on').waitFor({ timeout: 15000 }).catch(() => fail('saved deck not selected'));
const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('forge.myDecks') || '[]'));
console.log('[smoke-import] saved decks:', saved.map((d) => `${d.name}/${d.format}/${d.cards}`).join(', '));
if (saved.length !== 1 || saved[0].cards !== 60) fail('deck not saved in localStorage');
await page.getByRole('button', { name: /Jogar contra a IA/ }).click();
let names = [];
for (let i = 0; i < 90 && names.length < 7; i++) {
  const b = page.locator('footer.action .btn.primary');
  if (await b.count()) { const txt = await b.first().innerText(); if (/^Jogar primeiro|^Play/.test(txt)) await b.first().click(); }
  names = await page.locator('.hand img').evaluateAll((els) => els.map((e) => e.getAttribute('alt')));
  if (names.length < 7) await page.waitForTimeout(1000);
}
console.log('[smoke-import] hand:', names.join(', '));
if (names.length < 7) fail('no opening hand');
if (!names.every((n) => CARDS.includes(n))) fail('hand has cards outside the imported deck');
if (shot) await page.screenshot({ path: shot });
console.log('[smoke-import] OK');
await browser.close();
