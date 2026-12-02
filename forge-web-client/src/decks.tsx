import { useState } from 'react';
import { pt, t } from './i18n';

/** A deck the player imported; kept only in this browser. Validated again by the server when used. */
export type MyDeck = { id: string; name: string; format: 'constructed' | 'commander'; text: string; cards: number; commander?: string };
type Problem = { code: string; detail: string };

const KEY = 'forge.myDecks';
export function loadDecks(): MyDeck[] {
  try { const v = JSON.parse(localStorage.getItem(KEY) ?? '[]'); return Array.isArray(v) ? v : []; } catch { return []; }
}
export function saveDecks(d: MyDeck[]) {
  try { localStorage.setItem(KEY, JSON.stringify(d)); } catch { /* private mode */ }
}

/** Human message for a server problem code (pt-BR, EN via the i18n toggle). */
export function problemText(p: Problem): string {
  switch (p.code) {
    case 'unknown_card': return t('Carta desconhecida: {0}', p.detail);
    case 'illegal': return t('Deck inválido para o formato: {0}', pt(p.detail));
    case 'no_commander': return t('Não achei o comandante. Coloque uma seção "Commander" com a carta (ou a lista de 100 cartas com o comandante primeiro).');
    case 'empty': return t('Cole uma lista de cartas, uma por linha (ex.: 1 Sol Ring).');
    case 'too_long': return t('Lista grande demais.');
    default: return p.detail || p.code;
  }
}

export function ImportSheet({ onSaved, onClose }: { onSaved: (d: MyDeck) => void; onClose: () => void }) {
  const [name, setName] = useState('');
  const [format, setFormat] = useState<'constructed' | 'commander'>('constructed');
  const [text, setText] = useState('');
  const [link, setLink] = useState('');
  const [busy, setBusy] = useState(false);
  const [problems, setProblems] = useState<string[]>([]);
  const [info, setInfo] = useState('');

  const fromLink = async () => {
    setBusy(true); setProblems([]); setInfo('');
    try {
      const r = await fetch('/api/decks/moxfield', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ url: link }) });
      const j = await r.json();
      if (j.text) { setText(j.text); if (!name) setName(j.name ?? ''); setInfo(t('Lista carregada do Moxfield.')); }
      else if (j.error === 'moxfield_not_found') setProblems([t('Deck não encontrado no Moxfield (privado ou link errado). Você também pode usar "Exportar → Copiar texto" e colar a lista abaixo.')]);
      else if (j.error === 'moxfield_bad_link') setProblems([t('Link do Moxfield inválido. Use https://www.moxfield.com/decks/…')]);
      else setProblems([t('O Moxfield bloqueou a leitura automática (HTTP {0}). No Moxfield, abra o deck e use "Exportar → Copiar texto", depois cole a lista abaixo.', j.status ?? '?')]);
    } catch { setProblems([t('Não consegui falar com o servidor.')]); } finally { setBusy(false); }
  };

  const validate = async () => {
    setBusy(true); setProblems([]); setInfo('');
    try {
      const r = await fetch('/api/decks/validate', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ text, format, name }) });
      const j = await r.json();
      if (j.ok) {
        const d: MyDeck = { id: `my-${Date.now().toString(36)}`, name: name.trim() || (j.commander ?? t('Deck importado')), format, text, cards: j.cards, commander: j.commander };
        onSaved(d);
      } else setProblems((j.problems ?? []).map(problemText));
    } catch { setProblems([t('Não consegui falar com o servidor.')]); } finally { setBusy(false); }
  };

  return (
    <div className="sheet-wrap" onClick={onClose}>
      <div className="sheet import" onClick={(e) => e.stopPropagation()} role="dialog" aria-label={t('Importar deck')}>
        <h2 className="ask">{t('Importar deck')}</h2>
        <div className="seg" role="radiogroup" aria-label={t('Formato')}>
          <button role="radio" aria-checked={format === 'constructed'} className={format === 'constructed' ? 'on' : ''} onClick={() => setFormat('constructed')}>{t('Construído (60)')}</button>
          <button role="radio" aria-checked={format === 'commander'} className={format === 'commander' ? 'on' : ''} onClick={() => setFormat('commander')}>Commander (100)</button>
        </div>
        <label className="field"><span>{t('Nome do deck')}</span><input value={name} maxLength={20} onChange={(e) => setName(e.target.value)} placeholder={t('Ex.: Goblins')} /></label>
        <label className="field"><span>{t('Lista (Moxfield, Arena ou MTGO)')}</span>
          <textarea className="decklist" value={text} onChange={(e) => setText(e.target.value)} rows={9} spellCheck={false}
            placeholder={'Commander\n1 Krenko, Mob Boss\n\nDeck\n1 Sol Ring\n30 Mountain\n…'} /></label>
        <div className="link-row">
          <input value={link} onChange={(e) => setLink(e.target.value)} placeholder={t('ou link do Moxfield')} aria-label={t('Link do Moxfield')} />
          <button className="btn" disabled={busy || !link.trim()} onClick={fromLink}>{t('Buscar')}</button>
        </div>
        {info && <p className="fine">{info}</p>}
        {problems.length > 0 && <ul className="err problems" role="alert">{problems.slice(0, 12).map((p, i) => <li key={i}>{p}</li>)}{problems.length > 12 && <li>{t('…e mais {0}', problems.length - 12)}</li>}</ul>}
        <div className="sheet-actions">
          <button className="btn primary big" disabled={busy || !text.trim()} onClick={validate}>{busy ? t('Verificando…') : t('Validar e salvar')}</button>
          <button className="btn big" onClick={onClose}>{t('Fechar')}</button>
        </div>
      </div>
    </div>
  );
}
