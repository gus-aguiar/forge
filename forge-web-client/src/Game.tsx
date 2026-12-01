import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Card, Lobby, Player, Prompt, Session, State } from './types';
import { AnimatePresence, LayoutGroup, motion as motionChip } from 'motion/react';
import { BoardCard, HandFan, LandGroup, Life, StackSpot } from './anim';
import { pt, t } from './i18n';
import { Feed, useOpponentFeed } from './feed';
import { OpponentsBar, Tables, targetCounts } from './multi';

const PHASES: Record<string, string> = {
  UNTAP: 'Desvirar', UPKEEP: 'Manutenção', DRAW: 'Compra', MAIN1: 'Principal 1', COMBAT_BEGIN: 'Início do combate',
  COMBAT_DECLARE_ATTACKERS: 'Atacantes', COMBAT_DECLARE_BLOCKERS: 'Bloqueadores', COMBAT_FIRST_STRIKE_DAMAGE: 'Dano (iniciativa)',
  COMBAT_DAMAGE: 'Dano de combate', COMBAT_END: 'Fim do combate', MAIN2: 'Principal 2', END_OF_TURN: 'Final', CLEANUP: 'Limpeza',
};
const PHASE_STRIP = ['UPKEEP', 'DRAW', 'MAIN1', 'COMBAT_DECLARE_ATTACKERS', 'COMBAT_DECLARE_BLOCKERS', 'COMBAT_DAMAGE', 'MAIN2', 'END_OF_TURN'];
const PHASE_SHORT: Record<string, string> = { UPKEEP: 'Man', DRAW: 'Cpr', MAIN1: 'P1', COMBAT_DECLARE_ATTACKERS: 'Atq', COMBAT_DECLARE_BLOCKERS: 'Blq', COMBAT_DAMAGE: 'Dano', MAIN2: 'P2', END_OF_TURN: 'Fim' };

const STOPS_KEY = 'forge.stops';
const STOP_PHASES = ['UPKEEP', 'DRAW', 'MAIN1', 'COMBAT_BEGIN', 'COMBAT_DECLARE_ATTACKERS', 'COMBAT_DECLARE_BLOCKERS', 'COMBAT_DAMAGE', 'MAIN2', 'END_OF_TURN'];

/** Autopilot settings: on/off plus per-phase stops for my turn and the opponents' turns. */
function StopsSheet({ ap, onChange, onClose }: { ap: { on: boolean; my: string[]; opp: string[] }; onChange: (v: { on: boolean; my: string[]; opp: string[] }) => void; onClose: () => void }) {
  const toggle = (side: 'my' | 'opp', ph: string) => onChange({ ...ap, [side]: ap[side].includes(ph) ? ap[side].filter((x) => x !== ph) : [...ap[side], ph] });
  return (
    <div className="sheet-wrap" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={t('Piloto automático')}>
        <h2 className="ask">{t('Piloto automático')}</h2>
        <label className="ap-row"><input type="checkbox" checked={ap.on} onChange={(e) => onChange({ ...ap, on: e.target.checked })} /> {t('Passar sozinho quando não houver jogada possível')}</label>
        <p className="fine">{t('Paradas: o jogo sempre para nestas fases, mesmo sem jogada.')}</p>
        <table className="stops"><thead><tr><th></th><th>{t('Meu turno')}</th><th>{t('Oponentes')}</th></tr></thead>
          <tbody>{STOP_PHASES.map((ph) => (
            <tr key={ph}><td>{t(PHASES[ph] ?? ph)}</td>
              <td><input type="checkbox" aria-label={`${t('Meu turno')} ${t(PHASES[ph])}`} checked={ap.my.includes(ph)} onChange={() => toggle('my', ph)} /></td>
              <td><input type="checkbox" aria-label={`${t('Oponentes')} ${t(PHASES[ph])}`} checked={ap.opp.includes(ph)} onChange={() => toggle('opp', ph)} /></td></tr>
          ))}</tbody></table>
        <button className="btn big" onClick={() => onChange({ ...ap, my: [...new Set([...ap.my, 'COMBAT_BEGIN', 'COMBAT_DECLARE_BLOCKERS', 'COMBAT_DAMAGE'])] })}>{t('Sempre parar no meu combate')}</button>
        <button className="btn primary big" onClick={onClose}>{t('Pronto')}</button>
      </div>
    </div>
  );
}

function saveStops(v: { on: boolean; my: string[]; opp: string[] }) {
  try { localStorage.setItem(STOPS_KEY, JSON.stringify({ on: v.on, my: v.my, opp: v.opp })); } catch { /* ignore */ }
}

/** One contextual primary action for a priority window (Runeterra/Arena style). */
function contextLabel(s: State, myTurn: boolean) {
  if (s.stack.length > 0) return t('Deixar resolver');
  if (myTurn && s.phase === 'MAIN1') return t('Ir para o combate');
  if (myTurn && (s.phase === 'MAIN2' || s.phase === 'END_OF_TURN')) return t('Encerrar turno');
  return t('Passar');
}

function autoLabel(s: State) {
  const ap = s.autopilot;
  if (ap?.until === 'eot') return t('Auto: fim do turno');
  if (ap?.until === 'myturn') return t('Auto: meu turno');
  return ap?.on === false ? t('Manual') : 'Auto';
}

export const img = (name?: string) => name ? `https://api.scryfall.com/cards/named?exact=${encodeURIComponent(name)}&format=image&version=normal` : '';

function wsUrl(s: Session) {
  const proto = location.protocol === 'https:' ? 'wss' : 'ws';
  return `${proto}://${location.host}/ws?room=${s.code}&token=${s.token}`;
}

function useForgeSocket(session: Session) {
  const [state, setState] = useState<State | null>(null);
  const [prompt, setPrompt] = useState<Prompt | null>(null);
  const [lobby, setLobby] = useState<Lobby | null>(null);
  const [conn, setConn] = useState<'connecting' | 'open' | 'closed'>('connecting');
  const [toast, setToast] = useState<string | null>(null);
  const [fatal, setFatal] = useState<string | null>(null);
  const ws = useRef<WebSocket | null>(null);
  useEffect(() => {
    let stop = false, retry = 0, timer: number | undefined;
    const open = () => {
      setConn('connecting');
      const w = new WebSocket(wsUrl(session));
      ws.current = w;
      w.onopen = () => {
        retry = 0; setConn('open');
        try { const st = JSON.parse(localStorage.getItem(STOPS_KEY) ?? 'null'); if (st) w.send(JSON.stringify({ t: 'stops', ...st })); } catch { /* ignore */ }
      };
      w.onmessage = (e) => {
        const m = JSON.parse(e.data);
        if (m.t === 'state') { setState(m); if (m.toast) setToast(m.toast); }
        else if (m.t === 'prompt') setPrompt(m);
        else if (m.t === 'lobby') setLobby(m);
      };
      w.onclose = (e) => {
        setConn('closed');
        if (e.code === 4004) { setFatal(t('Esta partida não existe mais.')); return; }
        if (!stop) timer = window.setTimeout(open, Math.min(8000, 500 * 2 ** retry++));
      };
    };
    open();
    return () => { stop = true; clearTimeout(timer); ws.current?.close(); };
  }, [session]);
  useEffect(() => { if (!toast) return; const t = setTimeout(() => setToast(null), 2600); return () => clearTimeout(t); }, [toast]);
  const send = useCallback((m: object) => { if (ws.current?.readyState === WebSocket.OPEN) ws.current.send(JSON.stringify(m)); }, []);
  const answer = useCallback((pid: number, value: number[] | null) => { send({ t: 'answer', pid, value }); setPrompt(null); }, [send]);
  return { state, prompt, lobby, conn, toast, fatal, send, answer };
}

/* ------------------------------------------------------------------ cards */
function CardFace({ c, size = 'md' }: { c: Card; size?: 'sm' | 'md' | 'lg' }) {
  const [broken, setBroken] = useState(false);
  if (c.hidden) return <div className={`face back ${size}`} aria-label="Carta oculta" />;
  return (
    <div className={`face ${size}`}>
      {!broken && <img src={img(c.name)} alt={c.name} loading="lazy" draggable={false} onError={() => setBroken(true)} />}
      {broken && <div className="face-fallback"><b>{c.name}</b><span>{c.cost}</span><small>{c.type}</small></div>}
    </div>
  );
}

function Battlefield({ p, mine, hot, onAct, onInspect }: { p: Player; mine: boolean; hot?: boolean; onAct: (c: Card) => void; onInspect: (c: Card) => void }) {
  const lands = p.battlefield.filter((c) => c.land);
  const others = p.battlefield.filter((c) => !c.land);
  const groups = useMemo(() => {
    const m = new Map<string, Card[]>();
    for (const c of lands) { const k = c.name ?? String(c.id); m.set(k, [...(m.get(k) ?? []), c]); }
    return [...m.values()];
  }, [lands]);
  const landsRow = <div className="row lands">{groups.map((g) => <LandGroup key={g[0].name} cards={g} Face={CardFace} onAct={onAct} onInspect={onInspect} />)}</div>;
  const creaturesRow = (
    <div className="row creatures">
      <AnimatePresence initial={false}>{others.map((c) => <BoardCard key={c.id} c={c} mine={mine} Face={CardFace} onAct={onAct} onInspect={onInspect} />)}</AnimatePresence>
    </div>
  );
  return <section id={mine ? 'my-field' : undefined} className={`bf ${mine ? 'mine' : 'theirs'} ${hot ? 'drop-hot' : ''}`}>{mine ? <>{creaturesRow}{landsRow}</> : <>{landsRow}{creaturesRow}</>}</section>;
}

function PlayerBar({ p, active, priority, onSelect }: { p: Player; active: boolean; priority: boolean; onSelect: () => void }) {
  const mana = Object.entries(p.mana);
  return (
    <button className={`pbar ${p.selectable ? 'can' : ''} ${active ? 'active' : ''}`} onClick={() => p.selectable && onSelect()} aria-label={`${p.name}, ${p.life} de vida`}>
      <span className="pname">{p.name}{priority && <i className="prio" title="Com prioridade" />}</span>
      <span className="stats">
        <span title="Mão">✋ {p.handCount}</span>
        <span title="Grimório">📚 {p.library}</span>
        <span title="Cemitério">🪦 {p.graveyard.length}</span>
        {mana.length > 0 && <span className="mana">{mana.map(([k, v]) => <b key={k} className={`m-${k}`}>{v}</b>)}</span>}
      </span>
      <Life value={p.life} />
    </button>
  );
}

/* ------------------------------------------------------------------ overlays */
function Inspect({ c, onClose, action }: { c: Card; onClose: () => void; action?: { label: string; run: () => void } }) {
  return (
    <div className="sheet-wrap" onClick={onClose}>
      <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={c.name}>
        <CardFace c={c} size="lg" />
        {c.text && <p className="rules">{c.text}</p>}
        <div className="sheet-actions">
          {action && <button className="btn primary big" onClick={() => { action.run(); onClose(); }}>{action.label}</button>}
          <button className="btn big" onClick={onClose}>{t('Fechar')}</button>
        </div>
      </div>
    </div>
  );
}

function PromptSheet({ p, cardsById, onAnswer }: { p: Prompt; cardsById: Map<number, Card>; onAnswer: (v: number[] | null) => void }) {
  const [picked, setPicked] = useState<number[]>([]);
  const single = p.max <= 1;
  const toggle = (i: number) => {
    if (single) { onAnswer([i]); return; }
    setPicked((x) => (x.includes(i) ? x.filter((y) => y !== i) : x.length < p.max ? [...x, i] : x));
  };
  return (
    <div className="sheet-wrap">
      <div className="sheet" role="dialog" aria-label={p.message}>
        <h2 className="ask">{pt(p.message) || t('Escolha')}</h2>
        <div className={`opts ${p.cards ? 'with-cards' : ''}`}>
          {p.options.map((o, i) => {
            const cid = p.cards?.[i];
            const c = cid != null ? cardsById.get(cid) : undefined;
            return (
              <button key={i} className={`opt ${picked.includes(i) ? 'on' : ''}`} onClick={() => toggle(i)}>
                {c && <CardFace c={c} size="sm" />}
                <span>{pt(o)}</span>
              </button>
            );
          })}
        </div>
        <div className="sheet-actions">
          {!single && <button className="btn primary big" disabled={picked.length < p.min} onClick={() => onAnswer(picked)}>{t('Confirmar ({0})', picked.length)}</button>}
          {p.min === 0 && <button className="btn big" onClick={() => onAnswer([])}>{t('Nenhum')}</button>}
        </div>
      </div>
    </div>
  );
}

function WaitingRoom({ session, lobby, onLeave, onStart }: { session: Session; lobby: Lobby | null; onLeave: () => void; onStart: () => void }) {
  const link = `${location.origin}/r/${session.code}`;
  const [copied, setCopied] = useState(false);
  const share = async () => {
    try { if (navigator.share) { await navigator.share({ title: 'Forge', text: t('{0} te chamou para uma partida', session.name), url: link }); return; } } catch { /* cancelled */ }
    try { await navigator.clipboard.writeText(link); setCopied(true); } catch { /* ignore */ }
  };
  const cmd = session.mode === 'commander';
  const friend = session.mode === 'friend' || cmd;
  const cap = lobby?.capacity ?? session.capacity ?? 2;
  const n = lobby?.players.length ?? 1;
  return (
    <main className="home">
      <h1 className="wait-title">{friend ? t('Chame seu amigo') : t('Preparando a partida…')}</h1>
      {friend && <>
        <p className="tag">{cmd ? t('Commander para {0}. Mande o link; lugares vazios viram IA quando você começar.', cap) : t('Mande este link. A partida começa quando ele entrar.')}</p>
        <div className="code">{session.code}</div>
        <button className="btn primary big" onClick={share}>{copied ? t('Link copiado ✓') : t('Compartilhar link')}</button>
        <p className="fine">{link}</p>
      </>}
      <ul className="seats">{(lobby?.players ?? [session.name]).map((n, i) => <li key={i}>✓ {n}</li>)}{friend && Array.from({ length: Math.max(0, cap - n) }).map((_, i) => <li key={`p${i}`} className="pending">{cmd ? t('livre (IA se ninguém entrar)') : t('aguardando…')}</li>)}</ul>
      {cmd && session.seat === 0 && !lobby?.started && <button className="btn primary big" onClick={onStart}>{t('Começar agora ({0} IA)', cap - n)}</button>}
      <button className="btn ghost" onClick={onLeave}>{t('Sair')}</button>
    </main>
  );
}

/* ------------------------------------------------------------------ game */
export function Game({ session, onLeave, onRematch }: { session: Session; onLeave: () => void; onRematch: () => void }) {
  const { state, prompt, lobby, conn, toast, fatal, send, answer } = useForgeSocket(session);
  const [inspect, setInspect] = useState<Card | null>(null);
  const [stackOpen, setStackOpen] = useState(false);
  const [menu, setMenu] = useState(false);
  const [stopsOpen, setStopsOpen] = useState(false);
  const [untilOpen, setUntilOpen] = useState(false);
  const [localToast, setLocalToast] = useState<string | null>(null);
  useEffect(() => { if (!localToast) return; const h = setTimeout(() => setLocalToast(null), 1600); return () => clearTimeout(h); }, [localToast]);
  const press = useRef<number | undefined>(undefined);
  const longFired = useRef(false);
  const [hot, setHot] = useState(false);
  const feed = useOpponentFeed(state);
  const [hover, setHover] = useState<number | null>(null);
  const wide = typeof window !== 'undefined' && window.matchMedia('(min-width: 1024px) and (hover: hover)').matches;
  const [pending, setPending] = useState<{ id: number; at: number } | null>(null);
  const [rejectedId, setRejectedId] = useState<number | null>(null);
  // An optimistic drop is rejected if the engine flashes an error, or the card is still in hand
  // with a plain priority prompt shortly after (e.g. not enough mana / not a legal moment).
  useEffect(() => {
    if (!pending || !state) return;
    const me0 = state.players.find((p) => p.id === state.me);
    const still = me0?.hand.some((h) => h.id === pending.id);
    if (!still) { setPending(null); return; }
    const reject = () => { setRejectedId(pending.id); setPending(null); setTimeout(() => setRejectedId(null), 600); };
    if (toast) { reject(); return; }
    const t = setTimeout(() => { if (!prompt && state.prompt.text.startsWith('Priority')) reject(); }, 1400);
    return () => clearTimeout(t);
  }, [state, toast, pending, prompt]);

  const cardsById = useMemo(() => {
    const m = new Map<number, Card>();
    state?.players.forEach((p) => [...p.hand, ...p.battlefield, ...p.graveyard, ...p.exile, ...(p.command ?? [])].forEach((c) => m.set(c.id, c)));
    state?.stack.forEach((s) => s.source && m.set(s.source.id, s.source));
    return m;
  }, [state]);

  if (fatal) return <main className="home"><p className="tag">{fatal}</p><button className="btn primary big" onClick={onLeave}>{t('Voltar')}</button></main>;
  if (!state || state.me == null || state.players.length === 0) return <WaitingRoom session={session} lobby={lobby} onLeave={onLeave} onStart={() => send({ t: 'start' })} />;

  const me = state.players.find((p) => p.id === state.me)!;
  const opp = state.players.find((p) => p.id !== state.me)!;
  const multi = state.players.length > 2 || (me.commanders?.length ?? 0) > 0;
  const opps = state.players.filter((p) => p.id !== state.me);
  const targets = targetCounts(state);
  const elsewhere = [...targets.entries()].filter(([id]) => id !== me.id).reduce((a, [, n]) => a + n, 0);
  const act = (c: Card) => { send({ t: 'card', id: c.id }); };
  const myTurn = state.activePlayer === me.id;
  const onBoard = new Set(state.players.flatMap((p) => [...p.hand, ...p.battlefield].map((c) => c.id)));
  const offBoard = (state.selection?.cards ?? []).filter((c) => !onBoard.has(c.id));
  const top = state.stack[0];
  const priority = state.prompt.text.startsWith('Priority');
  const stopWhy = state.autopilot?.stopReason?.split('|');

  return (
    <LayoutGroup><div className={`game ${multi ? 'multi' : ''} ${myTurn ? 'my-turn' : 'their-turn'}`}
      onMouseOver={wide ? (e) => { const el = (e.target as HTMLElement).closest('[data-card-id]'); setHover(el ? Number(el.getAttribute('data-card-id')) : null); } : undefined}
      onMouseLeave={wide ? () => setHover(null) : undefined}>
      {multi ? (
        <header className="top multi-top">
          <OpponentsBar me={me} opps={opps} state={state} targets={targets} onPick={(p) => { if (p.selectable) send({ t: 'player', id: p.id }); else document.getElementById(`table-${p.id}`)?.scrollIntoView({ behavior: 'smooth', inline: 'start', block: 'nearest' }); }} />
          <button className="icon" aria-label="Menu" onClick={() => setMenu(true)}>⋯</button>
          <Feed lines={feed} />
        </header>
      ) : <>
      <header className="top">
        <PlayerBar p={opp} active={!myTurn} priority={state.priorityPlayer === opp.id} onSelect={() => send({ t: 'player', id: opp.id })} />
        <button className="icon" aria-label="Menu" onClick={() => setMenu(true)}>⋯</button>
      </header>
      <div className="opp-hand" aria-label={`Mão do oponente: ${opp.handCount}`}>{Array.from({ length: Math.min(opp.handCount, 10) }).map((_, i) => <span key={i} />)}</div>

      <Feed lines={feed} />
      <Battlefield p={opp} mine={false} onAct={act} onInspect={setInspect} />
      </>}

      <div className="midline">
        <button className={`ap-chip ${state.autopilot?.on === false ? 'off' : ''}`} onClick={() => setUntilOpen(true)} aria-label={t('Piloto automático e paradas')}>{autoLabel(state)}</button>
        <span className="turn">T{state.turn} · {myTurn ? t('Seu turno') : t('Turno de {0}', state.players.find((p) => p.id === state.activePlayer)?.name ?? opp.name)}</span>
        <ol className="phases">{PHASE_STRIP.map((ph) => {
          const ap = state.autopilot ?? { on: true, my: [], opp: [] };
          const side = myTurn ? 'my' : 'opp';
          const stop = ap[side].includes(ph);
          return <li key={ph} className={state.phase === ph || (ph === 'COMBAT_DAMAGE' && state.phase?.includes('DAMAGE')) ? 'now' : ''}>
            <button className={stop ? 'stop' : ''} aria-pressed={stop} title={myTurn ? t('Parada no seu turno') : t('Parada no turno dos oponentes')}
              onClick={() => { const v = { ...ap, [side]: stop ? ap[side].filter((x) => x !== ph) : [...ap[side], ph] }; saveStops(v); send({ t: 'stops', ...v }); setLocalToast(stop ? t('Sem parada em {0}', t(PHASES[ph])) : t('Parada em {0} ({1})', t(PHASES[ph]), myTurn ? t('seu turno') : t('oponentes'))); }}>{t(PHASE_SHORT[ph])}</button>
          </li>;
        })}</ol>
        <AnimatePresence>{state.stack.length > 0 && <motionChip.button key="chip" className="stack-chip" initial={{ scale: 0 }} animate={{ scale: 1 }} exit={{ scale: 0 }} onClick={() => setStackOpen(true)}>Pilha {state.stack.length}</motionChip.button>}</AnimatePresence>
      </div>

      {multi
        ? <Tables me={me} opps={opps} state={state} hot={hot} targets={targets} Face={CardFace} renderField={(p, mine) => <Battlefield p={p} mine={mine} hot={mine && hot} onAct={act} onInspect={setInspect} />} onAct={act} onInspect={setInspect} />
        : <Battlefield p={me} mine hot={hot} onAct={act} onInspect={setInspect} />}

      <PlayerBar p={me} active={myTurn} priority={state.priorityPlayer === me.id} onSelect={() => send({ t: 'player', id: me.id })} />

      <HandFan cards={me.hand} Face={CardFace} dropZone={() => document.getElementById('my-field')} onHot={setHot} rejectedId={rejectedId}
        onPlay={(c) => { setPending({ id: c.id, at: Date.now() }); act(c); }} onInspect={setInspect} />

      <footer className="action">
        <div className="prompt-text">
          {top && <button className="top-of-stack" onClick={() => setStackOpen(true)}>↳ {pt(top.text)}</button>}
          {stopWhy && priority && <b className="tg-hint">{t('Parei: {0} mirou você com {1}', stopWhy[0], stopWhy[1])}</b>}
          <span>{cleanPrompt(state.prompt.text, state.phase)}</span>
          {multi && elsewhere > 0 && <b className="tg-hint">{t('🎯 {0} alvo(s) em outras mesas: toque no 🎯 acima', elsewhere)}</b>}
        </div>
        <div className="buttons">
          {priority ? <>
            {state.prompt.cancel === 'Undo' && <button className="btn big" onClick={() => send({ t: 'cancel' })}>{label('Undo')}</button>}
            {state.prompt.ok && <button className="btn primary big main-act" onClick={() => { if (longFired.current) { longFired.current = false; return; } send({ t: 'ok' }); }}
              onPointerDown={() => { longFired.current = false; press.current = window.setTimeout(() => { longFired.current = true; setUntilOpen(true); }, 450); }}
              onPointerUp={() => window.clearTimeout(press.current)}
              onPointerLeave={() => window.clearTimeout(press.current)}
              onContextMenu={(e) => { e.preventDefault(); setUntilOpen(true); }}>
              {contextLabel(state, myTurn)}<small>{t('segure: passar até…')}</small></button>}
          </> : <>
            {state.prompt.cancel && <button className="btn big" onClick={() => send({ t: 'cancel' })}>{label(state.prompt.cancel)}</button>}
            {state.prompt.ok && <button className="btn primary big" onClick={() => send({ t: 'ok' })}>{label(state.prompt.ok)}</button>}
          </>}
          {!state.prompt.ok && !state.prompt.cancel && (conn !== 'open'
            ? <span className="waiting">{t('Reconectando…')}</span>
            : isWaiting(state) && <span className="waiting">{t('Aguardando {0}…', state.players.find((p) => p.id === state.priorityPlayer)?.name ?? opp.name)}</span>)}
        </div>
      </footer>

      {offBoard.length > 0 && (
        <div className="picker" role="dialog" aria-label="Escolha">
          <p className="picker-q">{cleanPrompt(state.prompt.text, state.phase)}</p>
          <div className="picker-row">
            {offBoard.map((c) => (
              <button key={c.id} className={`pick ${c.selected ? 'on' : ''}`} onClick={() => act(c)} onContextMenu={(e) => { e.preventDefault(); setInspect(c); }}>
                <CardFace c={c} size="md" />
              </button>
            ))}
          </div>
          <div className="buttons">
            {state.prompt.cancel && <button className="btn big" onClick={() => send({ t: 'cancel' })}>{label(state.prompt.cancel)}</button>}
            {state.prompt.ok && <button className="btn primary big" onClick={() => send({ t: 'ok' })}>{label(state.prompt.ok)}</button>}
          </div>
        </div>
      )}
      {wide && (
        <aside className="hover-preview" aria-hidden>
          {hover != null && cardsById.get(hover) && !cardsById.get(hover)!.hidden ? (
            <>
              <CardFace c={cardsById.get(hover)!} size="lg" />
              {cardsById.get(hover)!.text && <p className="rules">{cardsById.get(hover)!.text}</p>}
            </>
          ) : <p className="fine">{t('Passe o mouse sobre uma carta para ver os detalhes. Arraste da mão para o seu campo para jogar.')}</p>}
        </aside>
      )}
      <StackSpot top={top} Face={CardFace} onOpen={() => setStackOpen(true)} />
      <AnimatePresence>{(toast || localToast) && <motionChip.div key={toast ?? localToast!} className="toast" role="status" initial={{ opacity: 0, y: 12, x: '-50%' }} animate={{ opacity: 1, y: 0, x: '-50%' }} exit={{ opacity: 0, x: '-50%' }}>{toast ? t(pt(toast)) : localToast}</motionChip.div>}</AnimatePresence>
      {inspect && <Inspect c={cardsById.get(inspect.id) ?? inspect} onClose={() => setInspect(null)} action={(cardsById.get(inspect.id) ?? inspect).selectable ? { label: me.hand.some((h) => h.id === inspect.id) ? t('Jogar') : t('Selecionar'), run: () => act(inspect) } : undefined} />}
      {stackOpen && (
        <div className="sheet-wrap" onClick={() => setStackOpen(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <h2 className="ask">{t('Pilha (topo primeiro)')}</h2>
            {state.stack.length === 0 && <p className="fine">{t('Vazia.')}</p>}
            <ol className="stack-list">{state.stack.map((s) => <li key={s.id}>{s.source && <CardFace c={s.source} size="sm" />}<span>{s.text}</span></li>)}</ol>
            <button className="btn big" onClick={() => setStackOpen(false)}>{t('Fechar')}</button>
          </div>
        </div>
      )}
      {prompt && <PromptSheet key={prompt.pid} p={prompt} cardsById={cardsById} onAnswer={(v) => answer(prompt.pid, v)} />}
      {menu && (
        <div className="sheet-wrap" onClick={() => setMenu(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <h2 className="ask">{t('Sala {0}', session.code)}</h2>
            <button className="btn big" onClick={() => { setStopsOpen(true); setMenu(false); }}>{t('Piloto automático e paradas')}</button>
            <button className="btn big" onClick={() => { send({ t: 'concede' }); setMenu(false); }}>{t('Desistir da partida')}</button>
            <button className="btn big" onClick={onLeave}>{t('Sair para o início')}</button>
            <button className="btn ghost" onClick={() => setMenu(false)}>{t('Voltar ao jogo')}</button>
          </div>
        </div>
      )}
      {untilOpen && (
        <div className="sheet-wrap" onClick={() => setUntilOpen(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={t('Passar até…')}>
            <h2 className="ask">{t('Passar até…')}</h2>
            <button className="btn big" onClick={() => { send({ t: 'passUntil', until: 'stop' }); setUntilOpen(false); }}>{t('Próxima parada ou jogada')}</button>
            <button className="btn big" onClick={() => { send({ t: 'passUntil', until: 'eot' }); setUntilOpen(false); }}>{t('Fim deste turno')}</button>
            <button className="btn big" onClick={() => { send({ t: 'passUntil', until: 'myturn' }); setUntilOpen(false); }}>{t('Meu próximo turno')}</button>
            <p className="fine">{t('Sempre para se alguém mirar você ou suas permanentes, e em toda decisão.')}</p>
            <button className="btn ghost" onClick={() => { setUntilOpen(false); setStopsOpen(true); }}>{t('Paradas por fase')}</button>
            {state.autopilot?.on !== false
              ? <button className="btn ghost" onClick={() => { saveStops({ ...(state.autopilot ?? { my: [], opp: [] }), on: false }); send({ t: 'passUntil', until: 'off' }); setUntilOpen(false); }}>{t('Desligar (controle total)')}</button>
              : <button className="btn ghost" onClick={() => { saveStops({ ...(state.autopilot ?? { my: [], opp: [] }), on: true }); send({ t: 'stops', on: true }); setUntilOpen(false); }}>{t('Ligar piloto automático')}</button>}
          </div>
        </div>
      )}
      {stopsOpen && <StopsSheet ap={state.autopilot ?? { on: true, my: [], opp: [] }} onClose={() => setStopsOpen(false)}
        onChange={(v) => { saveStops(v); send({ t: 'stops', ...v }); }} />}
      {state.gameOver && (
        <div className="sheet-wrap">
          <div className="sheet over">
            <h2>{state.winner === me.name ? t('Vitória!') : state.winner ? t('{0} venceu', state.winner) : t('Fim de jogo')}</h2>
            <button className="btn primary big" onClick={onRematch}>{session.mode === 'ai' ? t('Revanche') : session.mode === 'commander' ? t('Nova mesa Commander') : t('Nova sala com link')}</button>
            <button className="btn big" onClick={onLeave}>{t('Voltar ao início')}</button>
          </div>
        </div>
      )}
    </div></LayoutGroup>
  );
}

/** "Waiting for X" only when the engine really is waiting on someone else (no open input of ours). */
function isWaiting(s: State) {
  return !s.prompt.text || s.prompt.text.startsWith('Waiting');
}

function label(s: string) {
  const m: Record<string, string> = { OK: 'OK', Cancel: 'Cancelar', 'End Turn': 'Passar turno', Keep: 'Manter mão', Mulligan: 'Mulligan', Play: 'Jogar primeiro', Draw: 'Comprar primeiro', Auto: 'Pagar auto', Undo: 'Desfazer', Yes: 'Sim', No: 'Não', 'Pass Priority': 'Passar' };
  return t(m[s] ?? s);
}

function cleanPrompt(text: string, phase: string | null) {
  if (text.startsWith('Priority:')) return phase ? t('{0}: jogue algo ou passe', t(PHASES[phase] ?? phase)) : t('Sua vez de agir');
  return pt(text).replace(/\n+/g, ' ');
}
