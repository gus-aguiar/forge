import { useEffect, useRef, useState } from 'react';
import './fourp.css';

/**
 * /lab/4p — static prototype (mock data, no server) of the proposed 4-player phone table:
 * opponents rail with "targets here" badges, readable event ticker with smart stop,
 * tappable phase ladder for stops, one contextual primary button + "pass until…".
 */
type Opp = { id: number; name: string; life: number; hand: number; cmd: string; cd: number; color: string; cards: { n: string; pt?: string; target?: boolean }[] };
type Scenario = 'mine' | 'target' | 'respond' | 'waiting';

const OPPS: Opp[] = [
  { id: 1, name: 'Ana', life: 34, hand: 5, cmd: 'Ironheart', cd: 6, color: '#5aa9ff', cards: [{ n: 'Ilha' }, { n: 'Ilha' }, { n: 'Waterscourer', pt: '2/3', target: true }] },
  { id: 2, name: 'IA 2', life: 40, hand: 6, cmd: 'K-9, Mark I', cd: 0, color: '#ffb35a', cards: [{ n: 'Montanha' }, { n: 'Goblin Guide', pt: '2/2', target: true }, { n: 'Ogro', pt: '3/3', target: true }] },
  { id: 3, name: 'IA 3', life: 22, hand: 2, cmd: 'Chromium', cd: 17, color: '#b48cff', cards: [{ n: 'Pântano' }, { n: 'Floresta' }] },
];
const ME = { name: 'Torre', life: 38, cards: [{ n: 'Planície' }, { n: 'Planície' }, { n: 'Kithkin', pt: '1/1', target: true }] };
const HAND = ["Gryff's Boon", 'Cerulean Sphinx', 'Ilha', 'Rise from the Tides', 'Saiba Trespassers'];
const PHASES = [['UP', 'Man'], ['DR', 'Cpr'], ['M1', 'P1'], ['CB', 'Cmb'], ['AT', 'Atq'], ['BL', 'Blq'], ['DM', 'Dano'], ['M2', 'P2'], ['EN', 'Fim']] as const;

const SCEN: Record<Scenario, { label: string; turn: string; phase: string; active: number; prio: number }> = {
  mine: { label: 'Meu turno', turn: 'Seu turno', phase: 'M1', active: 0, prio: 0 },
  target: { label: 'Mirando', turn: 'Seu turno', phase: 'M1', active: 0, prio: 0 },
  respond: { label: 'Responder', turn: 'Turno de IA 2', phase: 'M1', active: 2, prio: 0 },
  waiting: { label: 'Esperando', turn: 'Turno de Ana', phase: 'AT', active: 1, prio: 1 },
};

function Face({ n, pt, can, small }: { n: string; pt?: string; can?: boolean; small?: boolean }) {
  return <div className={`lf ${can ? 'can' : ''} ${small ? 'sm' : ''}`}><span>{n}</span>{pt && <b>{pt}</b>}</div>;
}

export function FourP() {
  const [sc, setSc] = useState<Scenario>('respond');
  const [view, setView] = useState(0); // 0 = my table, 1..3 = opponents
  const [stops, setStops] = useState<Set<string>>(new Set(['M1', 'BL']));
  const [until, setUntil] = useState<string | null>(null);
  const [menu, setMenu] = useState(false);
  const [toast, setToast] = useState('');
  const s = SCEN[sc];
  const targeting = sc === 'target';
  const say = (m: string) => { setToast(m); window.clearTimeout((say as any).t); (say as any).t = window.setTimeout(() => setToast(''), 1800); };
  const press = useRef<number>();

  useEffect(() => { if (sc !== 'target') setView(0); }, [sc]);
  const targetsOn = (i: number) => (i === 0 ? ME.cards : OPPS[i - 1].cards).filter((c) => c.target).length;
  const totalTargets = [0, 1, 2, 3].reduce((a, i) => a + targetsOn(i), 0);

  const primary = (() => {
    if (sc === 'waiting') return { text: 'Aguardando Ana…', kind: 'wait' };
    if (sc === 'target') return { text: 'Cancelar', kind: 'sec' };
    if (sc === 'respond') return { text: 'Deixar resolver', kind: 'go' };
    return { text: 'Ir para o combate', kind: 'go' };
  })();

  const table = view === 0 ? { name: 'Sua mesa', cards: ME.cards, color: 'var(--l-gold)' } : { name: `Mesa de ${OPPS[view - 1].name}`, cards: OPPS[view - 1].cards, color: OPPS[view - 1].color };

  return (
    <div className="lab4">
      <div className="lab-bar" role="radiogroup" aria-label="Cenário do protótipo">
        <small>LAB 4p</small>
        {(Object.keys(SCEN) as Scenario[]).map((k) => <button key={k} role="radio" aria-checked={sc === k} className={sc === k ? 'on' : ''} onClick={() => setSc(k)}>{SCEN[k].label}</button>)}
      </div>

      {/* 1. Opponents rail: who acts, who holds priority, where my targets are */}
      <div className="rail" role="list">
        {OPPS.map((o, i) => {
          const tg = targeting ? targetsOn(i + 1) : 0;
          return (
            <button key={o.id} role="listitem" className={`seat ${s.active === o.id ? 'active' : ''} ${s.prio === o.id ? 'prio' : ''} ${view === i + 1 ? 'viewing' : ''}`}
              style={{ ['--c' as string]: o.color }} onClick={() => setView(view === i + 1 ? 0 : i + 1)}
              aria-label={`${o.name}, ${o.life} de vida, ${o.hand} cartas, dano de comandante ${o.cd} de 21${tg ? `, ${tg} alvos` : ''}`}>
              <span className="who"><i className="dot" />{o.name}</span>
              <b className="life">{o.life}</b>
              <span className="meta"><span>✋{o.hand}</span><span className={o.cd >= 15 ? 'hot' : ''}>⚔{o.cd}</span></span>
              {tg > 0 && <span className="tg">🎯 {tg}</span>}
              {s.active === o.id && <span className="ribbon">turno</span>}
            </button>
          );
        })}
      </div>

      {/* 2. Event ticker: last opponent action in plain words; the smart stop explains why we stopped */}
      <div className={`ticker ${sc === 'respond' ? 'alert' : ''}`} role="status">
        {sc === 'respond' && <><b>IA 2</b> conjurou <u>Lightning Bolt</u> → alvo: <b>seu Kithkin</b>. <em>Parei porque mirou você.</em></>}
        {sc === 'waiting' && <><b>Ana</b> atacou com Waterscourer → <b>IA 3</b>. Você não tem resposta: passando sozinho.</>}
        {sc === 'mine' && <>Você comprou <u>Rise from the Tides</u>. 3 jogadas possíveis.</>}
        {sc === 'target' && <><b>Gryff's Boon</b>: escolha uma criatura. <em>{totalTargets} alvos em 3 mesas</em> — toque num 🎯.</>}
      </div>

      {/* 3. Phase ladder: current phase + tap to toggle a stop */}
      <div className="ladder">
        <span className="turnlbl">T12 · {s.turn}</span>
        <ol>{PHASES.map(([k, l]) => (
          <li key={k}><button className={`${s.phase === k ? 'now' : ''} ${stops.has(k) ? 'stop' : ''}`} aria-pressed={stops.has(k)}
            onClick={() => { const n = new Set(stops); n.has(k) ? n.delete(k) : n.add(k); setStops(n); say(n.has(k) ? `Parada em ${l}` : `Sem parada em ${l}`); }}>{l}</button></li>
        ))}</ol>
      </div>

      {/* 4. One table at a time, with a 2×2 minimap instead of anonymous dots */}
      <section className="board" style={{ ['--c' as string]: table.color }}>
        <header><b>{table.name}</b>{view !== 0 && <button className="back" onClick={() => setView(0)}>← sua mesa</button>}</header>
        <div className="lfield">
          {table.cards.map((c, i) => <Face key={i} n={c.n} pt={c.pt} can={targeting && c.target} />)}
        </div>
        <div className="minimap" role="tablist" aria-label="Mesas">
          {[0, 1, 2, 3].map((i) => (
            <button key={i} role="tab" aria-selected={view === i} className={view === i ? 'on' : ''} style={{ ['--c' as string]: i ? OPPS[i - 1].color : 'var(--l-gold)' }} onClick={() => setView(i)}>
              {i === 0 ? 'Eu' : OPPS[i - 1].name}{targeting && targetsOn(i) > 0 && <i>🎯{targetsOn(i)}</i>}
            </button>
          ))}
        </div>
      </section>

      <div className="me"><b>{ME.name}</b><span className="life">{ME.life}</span><span className="cmdz">Sokka · comando · taxa +0</span></div>
      <div className="lhand">{HAND.map((h, i) => <Face key={h} n={h} small can={sc === 'mine' && i !== 4} />)}</div>

      {/* 5. Action bar: autopilot state in words + one contextual button + "pass until" */}
      <footer className="lbar">
        <button className={`autop ${until ? 'on' : ''}`} onClick={() => setMenu(true)}>
          <small>Auto</small><b>{until ?? (sc === 'waiting' ? 'passando' : 'parado')}</b>
        </button>
        <button className={`main ${primary.kind}`} disabled={primary.kind === 'wait'}
          onPointerDown={() => { press.current = window.setTimeout(() => setMenu(true), 450); }}
          onPointerUp={() => window.clearTimeout(press.current)}
          onClick={() => say(primary.text === 'Cancelar' ? 'Mágica cancelada' : 'Prioridade passada')}>
          {primary.kind === 'wait' && <span className="fuse" aria-hidden />}{primary.text}
          {primary.kind !== 'wait' && primary.kind !== 'sec' && <small>segure: passar até…</small>}
        </button>
      </footer>

      {menu && (
        <div className="lsheet-wrap" onClick={() => setMenu(false)}>
          <div className="lsheet" onClick={(e) => e.stopPropagation()} role="dialog" aria-label="Passar até">
            <h3>Passar até…</h3>
            {['Fim deste turno', 'Meu próximo turno', 'Próxima parada (P1, Blq)'].map((o) => (
              <button key={o} onClick={() => { setUntil(o.split(' (')[0]); setMenu(false); say(`Auto: ${o}`); }}>{o}</button>
            ))}
            <p>Sempre para se alguém mirar você, suas permanentes ou seu comandante.</p>
            {until && <button className="ghost" onClick={() => { setUntil(null); setMenu(false); }}>Desligar (controle total)</button>}
          </div>
        </div>
      )}
      {toast && <div className="ltoast" role="status">{toast}</div>}
    </div>
  );
}
