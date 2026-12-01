import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import type { Card, Lobby, Player, Prompt, Session, State } from './types';

const PHASES: Record<string, string> = {
  UNTAP: 'Desvirar', UPKEEP: 'Manutenção', DRAW: 'Compra', MAIN1: 'Principal 1', COMBAT_BEGIN: 'Início do combate',
  COMBAT_DECLARE_ATTACKERS: 'Atacantes', COMBAT_DECLARE_BLOCKERS: 'Bloqueadores', COMBAT_FIRST_STRIKE_DAMAGE: 'Dano (iniciativa)',
  COMBAT_DAMAGE: 'Dano de combate', COMBAT_END: 'Fim do combate', MAIN2: 'Principal 2', END_OF_TURN: 'Final', CLEANUP: 'Limpeza',
};
const PHASE_STRIP = ['UPKEEP', 'DRAW', 'MAIN1', 'COMBAT_DECLARE_ATTACKERS', 'COMBAT_DECLARE_BLOCKERS', 'COMBAT_DAMAGE', 'MAIN2', 'END_OF_TURN'];
const PHASE_SHORT: Record<string, string> = { UPKEEP: 'Man', DRAW: 'Cpr', MAIN1: 'P1', COMBAT_DECLARE_ATTACKERS: 'Atq', COMBAT_DECLARE_BLOCKERS: 'Blq', COMBAT_DAMAGE: 'Dano', MAIN2: 'P2', END_OF_TURN: 'Fim' };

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
      w.onopen = () => { retry = 0; setConn('open'); };
      w.onmessage = (e) => {
        const m = JSON.parse(e.data);
        if (m.t === 'state') { setState(m); if (m.toast) setToast(m.toast); }
        else if (m.t === 'prompt') setPrompt(m);
        else if (m.t === 'lobby') setLobby(m);
      };
      w.onclose = (e) => {
        setConn('closed');
        if (e.code === 4004) { setFatal('Esta partida não existe mais.'); return; }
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

function useLongPress(onLong: () => void, onTap: () => void) {
  const t = useRef<number>();
  const fired = useRef(false);
  return {
    onPointerDown: () => { fired.current = false; t.current = window.setTimeout(() => { fired.current = true; onLong(); }, 450); },
    onPointerUp: () => { clearTimeout(t.current); if (!fired.current) onTap(); },
    onPointerLeave: () => clearTimeout(t.current),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  };
}

function BoardCard({ c, onAct, onInspect }: { c: Card; onAct: (c: Card) => void; onInspect: (c: Card) => void }) {
  const lp = useLongPress(() => onInspect(c), () => (c.selectable ? onAct(c) : onInspect(c)));
  const cls = ['bcard', c.tapped && 'tapped', c.selectable && 'can', c.selected && 'chosen', c.attacking && 'attacking', c.blocking && 'blocking', c.sick && c.creature && 'sick'].filter(Boolean).join(' ');
  return (
    <button className={cls} {...lp} aria-label={`${c.name}${c.tapped ? ', virada' : ''}`}>
      <CardFace c={c} size="sm" />
      {c.creature && <span className={`pt ${c.damage ? 'hurt' : ''}`}>{c.power}/{(c.toughness ?? 0) - (c.damage ?? 0)}</span>}
      {c.counters && <span className="ctr">{Object.entries(c.counters).map(([k, v]) => `${v} ${k}`).join(' · ')}</span>}
      {c.attacking && <span className="badge atk">⚔</span>}
      {c.blocking && <span className="badge blk">🛡</span>}
    </button>
  );
}

function LandGroup({ cards, onAct, onInspect }: { cards: Card[]; onAct: (c: Card) => void; onInspect: (c: Card) => void }) {
  const untapped = cards.filter((c) => !c.tapped);
  const target = cards.find((c) => c.selectable && !c.tapped) ?? cards.find((c) => c.selectable);
  const rep = untapped[0] ?? cards[0];
  const lp = useLongPress(() => onInspect(rep), () => (target ? onAct(target) : onInspect(rep)));
  return (
    <button className={`land ${target ? 'can' : ''} ${untapped.length === 0 ? 'tapped' : ''}`} {...lp} aria-label={`${rep.name}: ${untapped.length} de ${cards.length} desviradas`}>
      <CardFace c={rep} size="sm" />
      <span className="count">{untapped.length}/{cards.length}</span>
    </button>
  );
}

function Battlefield({ p, mine, onAct, onInspect }: { p: Player; mine: boolean; onAct: (c: Card) => void; onInspect: (c: Card) => void }) {
  const lands = p.battlefield.filter((c) => c.land);
  const others = p.battlefield.filter((c) => !c.land);
  const groups = useMemo(() => {
    const m = new Map<string, Card[]>();
    for (const c of lands) { const k = c.name ?? String(c.id); m.set(k, [...(m.get(k) ?? []), c]); }
    return [...m.values()];
  }, [lands]);
  const landsRow = <div className="row lands">{groups.map((g) => <LandGroup key={g[0].name} cards={g} onAct={onAct} onInspect={onInspect} />)}</div>;
  const creaturesRow = (
    <div className="row creatures">
      
      {others.map((c) => <BoardCard key={c.id} c={c} onAct={onAct} onInspect={onInspect} />)}
    </div>
  );
  return <section className={`bf ${mine ? 'mine' : 'theirs'}`}>{mine ? <>{creaturesRow}{landsRow}</> : <>{landsRow}{creaturesRow}</>}</section>;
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
      <span className="life">{p.life}</span>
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
          <button className="btn big" onClick={onClose}>Fechar</button>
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
        <h2 className="ask">{p.message || 'Escolha'}</h2>
        <div className={`opts ${p.cards ? 'with-cards' : ''}`}>
          {p.options.map((o, i) => {
            const cid = p.cards?.[i];
            const c = cid != null ? cardsById.get(cid) : undefined;
            return (
              <button key={i} className={`opt ${picked.includes(i) ? 'on' : ''}`} onClick={() => toggle(i)}>
                {c && <CardFace c={c} size="sm" />}
                <span>{o}</span>
              </button>
            );
          })}
        </div>
        <div className="sheet-actions">
          {!single && <button className="btn primary big" disabled={picked.length < p.min} onClick={() => onAnswer(picked)}>Confirmar ({picked.length})</button>}
          {p.min === 0 && <button className="btn big" onClick={() => onAnswer([])}>Nenhum</button>}
        </div>
      </div>
    </div>
  );
}

function WaitingRoom({ session, lobby, onLeave }: { session: Session; lobby: Lobby | null; onLeave: () => void }) {
  const link = `${location.origin}/r/${session.code}`;
  const [copied, setCopied] = useState(false);
  const share = async () => {
    try { if (navigator.share) { await navigator.share({ title: 'Forge', text: `${session.name} te chamou para uma partida`, url: link }); return; } } catch { /* cancelled */ }
    try { await navigator.clipboard.writeText(link); setCopied(true); } catch { /* ignore */ }
  };
  const friend = session.mode === 'friend';
  return (
    <main className="home">
      <h1 className="wait-title">{friend ? 'Chame seu amigo' : 'Preparando a partida…'}</h1>
      {friend && <>
        <p className="tag">Mande este link. A partida começa quando ele entrar.</p>
        <div className="code">{session.code}</div>
        <button className="btn primary big" onClick={share}>{copied ? 'Link copiado ✓' : 'Compartilhar link'}</button>
        <p className="fine">{link}</p>
      </>}
      <ul className="seats">{(lobby?.players ?? [session.name]).map((n, i) => <li key={i}>✓ {n}</li>)}{friend && (lobby?.players.length ?? 1) < 2 && <li className="pending">aguardando…</li>}</ul>
      <button className="btn ghost" onClick={onLeave}>Sair</button>
    </main>
  );
}

/* ------------------------------------------------------------------ game */
export function Game({ session, onLeave }: { session: Session; onLeave: () => void }) {
  const { state, prompt, lobby, conn, toast, fatal, send, answer } = useForgeSocket(session);
  const [inspect, setInspect] = useState<Card | null>(null);
  const [stackOpen, setStackOpen] = useState(false);
  const [menu, setMenu] = useState(false);

  const cardsById = useMemo(() => {
    const m = new Map<number, Card>();
    state?.players.forEach((p) => [...p.hand, ...p.battlefield, ...p.graveyard, ...p.exile].forEach((c) => m.set(c.id, c)));
    state?.stack.forEach((s) => s.source && m.set(s.source.id, s.source));
    return m;
  }, [state]);

  if (fatal) return <main className="home"><p className="tag">{fatal}</p><button className="btn primary big" onClick={onLeave}>Voltar</button></main>;
  if (!state || state.me == null || state.players.length === 0) return <WaitingRoom session={session} lobby={lobby} onLeave={onLeave} />;

  const me = state.players.find((p) => p.id === state.me)!;
  const opp = state.players.find((p) => p.id !== state.me)!;
  const act = (c: Card) => { send({ t: 'card', id: c.id }); };
  const myTurn = state.activePlayer === me.id;
  const onBoard = new Set(state.players.flatMap((p) => [...p.hand, ...p.battlefield].map((c) => c.id)));
  const offBoard = (state.selection?.cards ?? []).filter((c) => !onBoard.has(c.id));
  const top = state.stack[0];

  return (
    <div className={`game ${myTurn ? 'my-turn' : 'their-turn'}`}>
      <header className="top">
        <PlayerBar p={opp} active={!myTurn} priority={state.priorityPlayer === opp.id} onSelect={() => send({ t: 'player', id: opp.id })} />
        <button className="icon" aria-label="Menu" onClick={() => setMenu(true)}>⋯</button>
      </header>
      <div className="opp-hand" aria-label={`Mão do oponente: ${opp.handCount}`}>{Array.from({ length: Math.min(opp.handCount, 10) }).map((_, i) => <span key={i} />)}</div>

      <Battlefield p={opp} mine={false} onAct={act} onInspect={setInspect} />

      <div className="midline">
        <span className="turn">T{state.turn} · {myTurn ? 'Seu turno' : `Turno de ${opp.name}`}</span>
        <ol className="phases">{PHASE_STRIP.map((ph) => <li key={ph} className={state.phase === ph || (ph === 'COMBAT_DAMAGE' && state.phase?.includes('DAMAGE')) ? 'now' : ''}>{PHASE_SHORT[ph]}</li>)}</ol>
        {state.stack.length > 0 && <button className="stack-chip" onClick={() => setStackOpen(true)}>Pilha {state.stack.length}</button>}
      </div>

      <Battlefield p={me} mine onAct={act} onInspect={setInspect} />

      <PlayerBar p={me} active={myTurn} priority={state.priorityPlayer === me.id} onSelect={() => send({ t: 'player', id: me.id })} />

      <div className="hand" role="list" aria-label="Sua mão">
        {me.hand.map((c, i) => (
          <button key={c.id} role="listitem" className={`hcard ${c.selectable ? 'can' : ''} ${c.selected ? 'chosen' : ''}`} style={{ ['--i' as string]: i, ['--n' as string]: me.hand.length }} onClick={() => setInspect(c)}>
            <CardFace c={c} size="md" />
          </button>
        ))}
      </div>

      <footer className="action">
        <div className="prompt-text">
          {top && <button className="top-of-stack" onClick={() => setStackOpen(true)}>↳ {top.text}</button>}
          <span>{cleanPrompt(state.prompt.text, state.phase)}</span>
        </div>
        <div className="buttons">
          {state.prompt.cancel && <button className="btn big" onClick={() => send({ t: 'cancel' })}>{label(state.prompt.cancel)}</button>}
          {state.prompt.ok && <button className="btn primary big" onClick={() => send({ t: 'ok' })}>{label(state.prompt.ok)}</button>}
          {!state.prompt.ok && !state.prompt.cancel && <span className="waiting">{conn === 'open' ? `Aguardando ${opp.name}…` : 'Reconectando…'}</span>}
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
      {toast && <div className="toast" role="status">{toast}</div>}
      {inspect && <Inspect c={cardsById.get(inspect.id) ?? inspect} onClose={() => setInspect(null)} action={(cardsById.get(inspect.id) ?? inspect).selectable ? { label: me.hand.some((h) => h.id === inspect.id) ? 'Jogar' : 'Selecionar', run: () => act(inspect) } : undefined} />}
      {stackOpen && (
        <div className="sheet-wrap" onClick={() => setStackOpen(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <h2 className="ask">Pilha (topo primeiro)</h2>
            {state.stack.length === 0 && <p className="fine">Vazia.</p>}
            <ol className="stack-list">{state.stack.map((s) => <li key={s.id}>{s.source && <CardFace c={s.source} size="sm" />}<span>{s.text}</span></li>)}</ol>
            <button className="btn big" onClick={() => setStackOpen(false)}>Fechar</button>
          </div>
        </div>
      )}
      {prompt && <PromptSheet key={prompt.pid} p={prompt} cardsById={cardsById} onAnswer={(v) => answer(prompt.pid, v)} />}
      {menu && (
        <div className="sheet-wrap" onClick={() => setMenu(false)}>
          <div className="sheet" onClick={(e) => e.stopPropagation()}>
            <h2 className="ask">Sala {session.code}</h2>
            <button className="btn big" onClick={() => { send({ t: 'concede' }); setMenu(false); }}>Desistir da partida</button>
            <button className="btn big" onClick={onLeave}>Sair para o início</button>
            <button className="btn ghost" onClick={() => setMenu(false)}>Voltar ao jogo</button>
          </div>
        </div>
      )}
      {state.gameOver && (
        <div className="sheet-wrap">
          <div className="sheet over">
            <h2>{state.winner === me.name ? 'Vitória!' : state.winner ? `${state.winner} venceu` : 'Fim de jogo'}</h2>
            <button className="btn primary big" onClick={onLeave}>Nova partida</button>
          </div>
        </div>
      )}
    </div>
  );
}

function label(s: string) {
  const m: Record<string, string> = { OK: 'OK', Cancel: 'Cancelar', 'End Turn': 'Passar turno', Keep: 'Manter mão', Mulligan: 'Mulligan', Play: 'Jogar primeiro', Draw: 'Comprar primeiro', Auto: 'Pagar auto', Undo: 'Desfazer', Yes: 'Sim', No: 'Não', 'Pass Priority': 'Passar' };
  return m[s] ?? s;
}

function cleanPrompt(text: string, phase: string | null) {
  if (text.startsWith('Priority:')) return phase ? `${PHASES[phase] ?? phase}: jogue algo ou passe` : 'Sua vez de agir';
  return text.replace(/\n+/g, ' ');
}
