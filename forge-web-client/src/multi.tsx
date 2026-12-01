import { useEffect, useRef, useState, type ComponentType, type ReactNode } from 'react';
import type { Card, Player, State } from './types';
import { t } from './i18n';

/** Commander damage `victim` has taken from `from`'s commanders (highest single commander; 21 loses). */
export function cmdDamage(victim: Player, fromId: number) {
  return Math.max(0, ...(victim.commanderDamage ?? []).filter((d) => d.from === fromId).map((d) => d.damage));
}

/**
 * Fixed strip of opponents for multiplayer: life, commander and the commander damage they have dealt to me.
 * Tapping a chip jumps to that opponent's table (or targets the player when the engine asks for one).
 */
export function OpponentsBar({ me, opps, state, onPick }: { me: Player; opps: Player[]; state: State; onPick: (p: Player) => void }) {
  return (
    <div className="opps" role="list" aria-label={t('Oponentes')}>
      {opps.map((p) => {
        const cd = cmdDamage(me, p.id);
        const cmd = p.commanders?.[0];
        return (
          <button key={p.id} role="listitem" className={`opp ${p.selectable ? 'can' : ''} ${state.activePlayer === p.id ? 'active' : ''} ${p.life <= 0 ? 'out' : ''}`}
            onClick={() => onPick(p)} aria-label={`${p.name}: ${p.life} ${t('de vida')}${cmd ? `, ${cmd.name}` : ''}, ${t('dano de comandante em você')} ${cd}`}>
            <span className="opp-name">{state.priorityPlayer === p.id && <i className="prio" />}{p.name}</span>
            <b className="opp-life">{p.life}</b>
            {cmd && <span className="opp-cmd" title={cmd.name}>{cmd.name}</span>}
            <span className={`opp-cd ${cd >= 15 ? 'hot' : ''}`} title={t('Dano de comandante em você')}>⚔ {cd}/21</span>
          </button>
        );
      })}
    </div>
  );
}

type FaceT = ComponentType<{ c: Card; size?: 'sm' | 'md' | 'lg' }>;

function CommandZone({ p, Face, onAct, onInspect }: { p: Player; Face: FaceT; onAct: (c: Card) => void; onInspect: (c: Card) => void }) {
  const cmds = p.commanders ?? [];
  const extra = (p.command ?? []).filter((c) => !cmds.some((k) => k.id === c.id));
  if (!cmds.length && !extra.length) return null;
  return (
    <div className="cmdzone" aria-label={t('Zona de comando')}>
      {cmds.map((c) => {
        const home = c.zone === 'Command';
        return (
          <button key={c.id} data-card-id={c.id} className={`cmdcard ${c.selectable ? 'can' : ''} ${home ? '' : 'away'}`}
            onClick={() => (c.selectable ? onAct(c) : onInspect(c))} onContextMenu={(e) => { e.preventDefault(); onInspect(c); }}>
            <Face c={c} size="sm" />
            <span className="cmd-meta"><b>{c.name}</b><small>{home ? t('Zona de comando') : t('Em jogo')} · {t('taxa')} +{c.tax}</small></span>
          </button>
        );
      })}
      {extra.map((c) => <button key={c.id} className="cmdcard" onClick={() => onInspect(c)}><Face c={c} size="sm" /></button>)}
    </div>
  );
}

/**
 * One full-width table per player, swiped sideways (scroll-snap). Mine is first and fills the screen;
 * never several boards squeezed together.
 */
export function Tables({ me, opps, state, Face, renderField, onAct, onInspect }: {
  me: Player; opps: Player[]; state: State; hot: boolean; Face: FaceT;
  renderField: (p: Player, mine: boolean) => ReactNode; onAct: (c: Card) => void; onInspect: (c: Card) => void;
}) {
  const all = [me, ...opps];
  const ref = useRef<HTMLDivElement>(null);
  const [idx, setIdx] = useState(0);
  useEffect(() => {
    const el = ref.current; if (!el) return;
    const on = () => setIdx(Math.round(el.scrollLeft / Math.max(1, el.clientWidth)));
    el.addEventListener('scroll', on, { passive: true });
    return () => el.removeEventListener('scroll', on);
  }, []);
  const go = (i: number) => ref.current?.scrollTo({ left: i * ref.current.clientWidth, behavior: 'smooth' });
  return (
    <div className="tables-wrap">
      <div className="tables" ref={ref}>
        {all.map((p, i) => {
          const mine = i === 0;
          return (
            <section key={p.id} id={`table-${p.id}`} className={`table ${mine ? 'mine' : 'theirs'} ${state.activePlayer === p.id ? 'active' : ''}`} aria-label={mine ? t('Sua mesa') : t('Mesa de {0}', p.name)}>
              <header className="table-head">
                <b>{mine ? t('Sua mesa') : t('Mesa de {0}', p.name)}</b>
                <span className="stats"><span>❤ {p.life}</span><span>✋ {p.handCount}</span><span>📚 {p.library}</span><span>🪦 {p.graveyard.length}</span>
                  {!mine && <span title={t('Dano de comandante que você causou')}>⚔ {cmdDamage(p, me.id)}</span>}</span>
              </header>
              <CommandZone p={p} Face={Face} onAct={onAct} onInspect={onInspect} />
              {renderField(p, mine)}
            </section>
          );
        })}
      </div>
      <div className="dots" role="tablist">
        {all.map((p, i) => <button key={p.id} role="tab" aria-selected={idx === i} aria-label={i === 0 ? t('Sua mesa') : t('Mesa de {0}', p.name)} className={idx === i ? 'on' : ''} onClick={() => go(i)} />)}
      </div>
    </div>
  );
}
