import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import type { State } from './types';
import { t } from './i18n';

type Line = { id: number; text: string; tone: 'cast' | 'land' | 'attack' | 'life' };

/**
 * Explains what the opponent just did, in plain Portuguese, by diffing consecutive snapshots:
 * new stack items, lands/permanents entering their battlefield, new attackers, life changes.
 */
export function useOpponentFeed(state: State | null) {
  const prev = useRef<State | null>(null);
  const seq = useRef(0);
  const announced = useRef(new Set<number>());
  const [lines, setLines] = useState<Line[]>([]);
  useEffect(() => {
    if (!state || state.me == null) return;
    const p = prev.current;
    prev.current = state;
    if (!p) return;
    const me = state.players.find((x) => x.id === state.me);
    const mePrev = p.players.find((x) => x.id === state.me);
    if (!me || !mePrev) return;
    const add: Line[] = [];
    const push = (text: string, tone: Line['tone']) => add.push({ id: ++seq.current, text, tone });
    const prevStack = new Set(p.stack.map((s) => s.id));
    const shrunk = state.players.filter((x) => x.id !== state.me && (p.players.find((y) => y.id === x.id)?.handCount ?? 0) > x.handCount).map((x) => x.id);
    // Every opponent (1v1 and multiplayer): casts, permanents entering, attacks, life lost.
    for (const opp of state.players) {
      if (opp.id === state.me) continue;
      const oppPrev = p.players.find((x) => x.id === opp.id);
      if (!oppPrev) continue;
      const oppCards = new Set([...oppPrev.hand, ...oppPrev.battlefield, ...(oppPrev.command ?? [])].map((c) => c.id));
      for (const s of state.stack) {
        if (prevStack.has(s.id) || !s.source || announced.current.has(s.source.id)) continue;
        // Owner by the source's previous zone; hand-count drop only when exactly one opponent lost a card.
        const known = oppCards.has(s.source.id);
        const fromHand = !known && shrunk.length === 1 && shrunk[0] === opp.id && !mePrev.hand.some((c) => c.id === s.source!.id) && !me.battlefield.some((c) => c.id === s.source!.id)
          && !p.players.some((x) => x.id !== opp.id && [...x.hand, ...x.battlefield, ...(x.command ?? [])].some((c) => c.id === s.source!.id));
        if (known || fromHand) { announced.current.add(s.source.id); push(t('{0} conjurou {1}', opp.name, s.source.name ?? t('uma mágica')), 'cast'); }
      }
      const before = new Set(oppPrev.battlefield.map((c) => c.id));
      for (const c of opp.battlefield) if (!before.has(c.id) && c.name && !announced.current.has(c.id)) push(c.land ? t('{0} jogou {1}', opp.name, c.name) : t('{1} entrou no campo de {0}', opp.name, c.name), c.land ? 'land' : 'cast');
      const attackers = opp.battlefield.filter((c) => c.attacking && !oppPrev.battlefield.find((o) => o.id === c.id)?.attacking);
      if (attackers.length) {
        const target = state.players.find((x) => x.id === attackers[0].defender);
        push(target && target.id !== state.me ? t('{0} atacou {2} com {1}', opp.name, attackers.map((c) => c.name).join(', '), target.name) : t('{0} atacou com {1}', opp.name, attackers.map((c) => c.name).join(', ')), 'attack');
      }
    }
    if (me.life < mePrev.life) push(t('Você perdeu {0} de vida', mePrev.life - me.life), 'life');
    if (add.length) setLines((l) => [...l, ...add].slice(-3));
  }, [state]);
  useEffect(() => { if (!lines.length) return; const t = setTimeout(() => setLines((l) => l.slice(1)), 4200); return () => clearTimeout(t); }, [lines]);
  return lines;
}

export function Feed({ lines }: { lines: Line[] }) {
  return (
    <div className="feed" aria-live="polite">
      <AnimatePresence initial={false}>
        {lines.map((l) => (
          <motion.p key={l.id} className={`feed-line ${l.tone}`} layout initial={{ opacity: 0, y: -8 }} animate={{ opacity: 1, y: 0 }} exit={{ opacity: 0 }} transition={{ type: 'spring', stiffness: 500, damping: 36 }}>
            {l.text}
          </motion.p>
        ))}
      </AnimatePresence>
    </div>
  );
}
