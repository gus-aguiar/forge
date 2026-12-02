import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import type { DeckInfo, Session } from './types';
import { Game } from './Game';
import { ImportSheet, loadDecks, problemText, saveDecks, type MyDeck } from './decks';
import { lang, setLang, t } from './i18n';
import { MotionConfig } from 'motion/react';
import { FourP } from './lab/FourP';

const KEY = 'forge.session';
const NAME = 'forge.name';
const DECK = 'forge.deck';
const store = {
  get<T>(k: string): T | null { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : null; } catch { return null; } },
  set(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
  del(k: string) { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};

async function post(path: string, body: unknown) {
  const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json();
  if (r.status === 422 && j.problems) throw new Error(t('Seu deck não vale para esta sala: ') + j.problems.map(problemText).join(' · '));
  if (!r.ok) throw new Error(j.error || 'Erro');
  return j;
}

function roomFromPath(): string | null {
  const m = location.pathname.match(/^\/r\/([A-Za-z0-9]{4,8})/);
  return m ? m[1].toUpperCase() : null;
}

function Home({ onSession }: { onSession: (s: Session) => void }) {
  const joinCode = roomFromPath();
  const [name, setName] = useState(store.get<string>(NAME) ?? '');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');
  const [decks, setDecks] = useState<DeckInfo[]>([]);
  const [deck, setDeck] = useState(store.get<string>(DECK) ?? 'red');
  const [cmdPlayers, setCmdPlayers] = useState(4);
  const [mine, setMine] = useState<MyDeck[]>(loadDecks);
  const [importing, setImporting] = useState(false);
  const [cmdDeck, setCmdDeck] = useState<string>(store.get<string>('forge.cmdDeck') ?? 'random');
  const pickCmd = (id: string) => { setCmdDeck(id); store.set('forge.cmdDeck', id); };
  const custom = mine.find((d) => d.id === deck);
  const customCmd = mine.find((d) => d.id === cmdDeck);
  const withDeck = (d?: MyDeck) => (d ? { deckText: d.text, deckName: d.name } : {});
  const remove = (id: string) => { const n = mine.filter((d) => d.id !== id); setMine(n); saveDecks(n); if (deck === id) pick('red'); if (cmdDeck === id) pickCmd('random'); };
  useEffect(() => { fetch('/api/decks').then((r) => r.json()).then(setDecks).catch(() => {}); }, []);
  const pick = (id: string) => { setDeck(id); store.set(DECK, id); };
  const go = async (fn: () => Promise<any>, mode?: 'ai' | 'friend' | 'commander') => {
    if (!name.trim()) { setErr(t('Coloque seu nome')); return; }
    store.set(NAME, name.trim());
    setBusy(true); setErr('');
    try { const r = await fn(); onSession({ code: r.code, token: r.token, seat: r.seat, mode: r.mode ?? mode, name: name.trim(), deck, capacity: r.capacity }); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <main className="home">
      <div className="brand"><img src="/icon.svg" alt="" width={56} height={56} /><h1>Forge</h1><button className="btn ghost lang" onClick={() => setLang(lang === 'pt' ? 'en' : 'pt')} aria-label="Language">{lang === 'pt' ? 'EN' : 'PT'}</button></div>
      <p className="tag">{joinCode ? <>{t('Você foi chamado para a sala ')}<b>{joinCode}</b></> : t('Partida 1×1 no celular. Sem conta: só seu nome.')}</p>
      <label className="field">
        <span>{t('Seu nome')}</span>
        <input autoFocus value={name} maxLength={20} onChange={(e) => setName(e.target.value)} placeholder={t('Ex.: Gus')} enterKeyHint="go" />
      </label>
      {decks.length > 0 && (
        <fieldset className="decks">
          <legend>{t('Seu deck')}</legend>
          <div className="deck-row" role="radiogroup">
            {mine.filter((d) => d.format === 'constructed').map((d) => (
              <button key={d.id} role="radio" aria-checked={deck === d.id} className={`deck-chip mine ${deck === d.id ? 'on' : ''}`} onClick={() => pick(d.id)}
                onContextMenu={(e) => { e.preventDefault(); if (confirm(t('Apagar o deck {0}?', d.name))) remove(d.id); }}>
                <b>{d.name}</b><small>{t('Seu deck · {0} cartas', d.cards)}</small>
              </button>
            ))}
            <button className="deck-chip add" onClick={() => setImporting(true)}><b>＋ {t('Importar deck')}</b><small>{t('Moxfield, Arena ou MTGO')}</small></button>
            {decks.map((d) => (
              <button key={d.id} role="radio" aria-checked={deck === d.id} className={`deck-chip c-${d.color} ${deck === d.id ? 'on' : ''}`} onClick={() => pick(d.id)}>
                <b>{t(d.name)}</b><small>{t(d.pitch)}</small>
              </button>
            ))}
          </div>
        </fieldset>
      )}
      {joinCode ? (
        <button className="btn primary big" disabled={busy} onClick={() => go(() => post(`/api/rooms/${joinCode}/join`, { name, deck, ...withDeck(customCmd ?? custom) }))}>{t('Entrar na partida')}</button>
      ) : (
        <>
          <button className="btn primary big" disabled={busy} onClick={() => go(() => post('/api/rooms', { name, mode: 'ai', deck, ...withDeck(custom) }), 'ai')}>{t('Jogar contra a IA')}</button>
          <button className="btn big" disabled={busy} onClick={() => go(() => post('/api/rooms', { name, mode: 'friend', deck, ...withDeck(custom) }), 'friend')}>{t('Chamar um amigo (link)')}</button>
          <fieldset className="decks cmd">
            <legend>Commander</legend>
            <div className="seg" role="radiogroup" aria-label={t('Jogadores')}>
              {[2, 3, 4].map((n) => <button key={n} role="radio" aria-checked={cmdPlayers === n} className={cmdPlayers === n ? 'on' : ''} onClick={() => setCmdPlayers(n)}>{t('{0} jogadores', n)}</button>)}
            </div>
            <label className="field"><span>{t('Deck de Commander')}</span>
              <select value={cmdDeck} onChange={(e) => e.target.value === '__import' ? setImporting(true) : pickCmd(e.target.value)}>
                <option value="random">{t('Aleatório (gerado pelo Forge)')}</option>
                {mine.filter((d) => d.format === 'commander').map((d) => <option key={d.id} value={d.id}>{d.name}{d.commander ? ` · ${d.commander}` : ''}</option>)}
                <option value="__import">＋ {t('Importar deck')}</option>
              </select>
            </label>
            <button className="btn big" disabled={busy} onClick={() => go(() => post('/api/rooms', { name, mode: 'commander', players: cmdPlayers, ...withDeck(customCmd) }), 'commander')}>{t('Criar mesa Commander')}</button>
            <small className="fine">{t('40 de vida, zona de comando, dano de comandante e taxa. Chame amigos pelo link; lugares vazios viram IA.')}</small>
          </fieldset>
        </>
      )}
      {joinCode && mine.some((d) => d.format === 'commander') && (
        <label className="field"><span>{t('Se for mesa Commander, usar:')}</span>
          <select value={cmdDeck} onChange={(e) => pickCmd(e.target.value)}>
            <option value="random">{t('Aleatório (gerado pelo Forge)')}</option>
            {mine.filter((d) => d.format === 'commander').map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}
          </select>
        </label>
      )}
      {err && <p className="err" role="alert">{err}</p>}
      {importing && <ImportSheet onClose={() => setImporting(false)} onSaved={(d) => {
        const n = [...mine, d]; setMine(n); saveDecks(n); setImporting(false);
        if (d.format === 'commander') pickCmd(d.id); else pick(d.id);
      }} />}
      <p className="fine">{t('A IA joga com outro deck sorteado. Motor de regras: Forge (open source).')}</p>
    </main>
  );
}

function App() {
  const [session, setSession] = useState<Session | null>(() => store.get<Session>(KEY));
  useEffect(() => { if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {}); }, []);
  // A /r/<code> link for a different room overrides a stale session.
  useEffect(() => { const c = roomFromPath(); if (c && session && session.code !== c) { store.del(KEY); setSession(null); } }, []); // eslint-disable-line
  if (!session) return <Home onSession={(s) => { store.set(KEY, s); setSession(s); history.replaceState(null, '', `/r/${s.code}`); }} />;
  return <Game session={session} onLeave={() => { store.del(KEY); setSession(null); history.replaceState(null, '', '/'); }}
    onRematch={async () => {
      try {
        const id = session.mode === 'commander' ? store.get<string>('forge.cmdDeck') : session.deck;
        const d = loadDecks().find((x) => x.id === id);
        const r = await post('/api/rooms', { name: session.name, mode: session.mode, players: session.capacity, deck: session.deck ?? store.get<string>(DECK) ?? 'red', ...(d ? { deckText: d.text, deckName: d.name } : {}) });
        const s: Session = { code: r.code, token: r.token, seat: r.seat, mode: r.mode, name: session.name, deck: session.deck, capacity: r.capacity };
        store.set(KEY, s); setSession(s); history.replaceState(null, '', `/r/${s.code}`);
      } catch { store.del(KEY); setSession(null); history.replaceState(null, '', '/'); }
    }} />;
}

const isLab = location.pathname.startsWith('/lab/4p');
createRoot(document.getElementById('root')!).render(<StrictMode><MotionConfig reducedMotion="user">{isLab ? <FourP /> : <App />}</MotionConfig></StrictMode>);
