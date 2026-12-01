import { StrictMode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';
import type { Session } from './types';
import { Game } from './Game';
import { MotionConfig } from 'motion/react';

const KEY = 'forge.session';
const NAME = 'forge.name';
const store = {
  get<T>(k: string): T | null { try { const v = localStorage.getItem(k); return v ? (JSON.parse(v) as T) : null; } catch { return null; } },
  set(k: string, v: unknown) { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* private mode */ } },
  del(k: string) { try { localStorage.removeItem(k); } catch { /* ignore */ } },
};

async function post(path: string, body: unknown) {
  const r = await fetch(path, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) });
  const j = await r.json();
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
  const go = async (fn: () => Promise<any>, mode?: 'ai' | 'friend') => {
    if (!name.trim()) { setErr('Coloque seu nome'); return; }
    store.set(NAME, name.trim());
    setBusy(true); setErr('');
    try { const r = await fn(); onSession({ code: r.code, token: r.token, seat: r.seat, mode: r.mode ?? mode, name: name.trim() }); }
    catch (e) { setErr((e as Error).message); } finally { setBusy(false); }
  };
  return (
    <main className="home">
      <div className="brand"><img src="/icon.svg" alt="" width={56} height={56} /><h1>Forge</h1></div>
      <p className="tag">{joinCode ? <>Você foi chamado para a sala <b>{joinCode}</b></> : 'Partida 1×1 no celular. Sem conta: só seu nome.'}</p>
      <label className="field">
        <span>Seu nome</span>
        <input autoFocus value={name} maxLength={20} onChange={(e) => setName(e.target.value)} placeholder="Ex.: Gus" enterKeyHint="go" />
      </label>
      {joinCode ? (
        <button className="btn primary big" disabled={busy} onClick={() => go(() => post(`/api/rooms/${joinCode}/join`, { name }))}>Entrar na partida</button>
      ) : (
        <>
          <button className="btn primary big" disabled={busy} onClick={() => go(() => post('/api/rooms', { name, mode: 'ai' }), 'ai')}>Jogar contra a IA</button>
          <button className="btn big" disabled={busy} onClick={() => go(() => post('/api/rooms', { name, mode: 'friend' }), 'friend')}>Chamar um amigo (link)</button>
        </>
      )}
      {err && <p className="err" role="alert">{err}</p>}
      <p className="fine">Decks fixos desta versão: Fúria Vermelha × Força Verde. Motor de regras: Forge (open source).</p>
    </main>
  );
}

function App() {
  const [session, setSession] = useState<Session | null>(() => store.get<Session>(KEY));
  useEffect(() => { if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {}); }, []);
  // A /r/<code> link for a different room overrides a stale session.
  useEffect(() => { const c = roomFromPath(); if (c && session && session.code !== c) { store.del(KEY); setSession(null); } }, []); // eslint-disable-line
  if (!session) return <Home onSession={(s) => { store.set(KEY, s); setSession(s); history.replaceState(null, '', `/r/${s.code}`); }} />;
  return <Game session={session} onLeave={() => { store.del(KEY); setSession(null); history.replaceState(null, '', '/'); }} />;
}

createRoot(document.getElementById('root')!).render(<StrictMode><MotionConfig reducedMotion="user"><App /></MotionConfig></StrictMode>);
