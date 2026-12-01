import { test } from 'node:test';
import assert from 'node:assert/strict';
import { targetCounts, tidy } from './rules.ts';

const card = (id: number, selectable = false) => ({ id, hidden: false, selectable, selected: false });
const player = (id: number, bf: ReturnType<typeof card>[], selectable = false) =>
  ({ id, name: `P${id}`, life: 40, poison: 0, library: 90, handCount: 7, selectable, hand: [], battlefield: bf, graveyard: [], exile: [], mana: {} });
const state = (text: string, players: ReturnType<typeof player>[]) =>
  ({ t: 'state', me: 1, turn: 3, phase: 'MAIN1', activePlayer: 1, priorityPlayer: 1, gameOver: false, players, stack: [], prompt: { text, ok: null, cancel: 'Cancel' } }) as never;

test('targets on another table are counted per player', () => {
  const s = state('Select target creature', [player(1, [card(10)]), player(2, [card(20, true), card(21, true)]), player(3, [card(30)], true)]);
  const m = targetCounts(s);
  assert.equal(m.get(1), undefined);
  assert.equal(m.get(2), 2);
  assert.equal(m.get(3), 1, 'a targetable player counts');
});

test('priority highlights are not targets', () => {
  assert.equal(targetCounts(state('Priority: Main 1', [player(2, [card(20, true)])])).size, 0);
});

test('engine "Card (id) - Card" prefix is cleaned', () => {
  assert.equal(tidy("Gryff's Boon (28) - Gryff's Boon Escolha uma criatura alvo"), "Gryff's Boon: Escolha uma criatura alvo");
  assert.equal(tidy('Plain text'), 'Plain text');
  assert.equal(tidy('Choose target for Shock (12) - Shock deals 2'), 'Choose target for Shock: deals 2');
  assert.equal(tidy('Shock (12) - Deal 2'), 'Shock: Deal 2');
});
