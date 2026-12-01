// Translates the engine's most common English prompts to pt-BR. Unknown text passes through unchanged.
const RULES: [RegExp, string | ((...m: string[]) => string)][] = [
  [/^(.+), you have won the coin toss\.\s*Would you like to play or draw\?/s, (_, n) => `${n}, você ganhou no cara ou coroa. Quer jogar primeiro ou comprar?`],
  [/^(.+), you have lost the coin toss\./s, (_, n) => `${n}, você perdeu no cara ou coroa.`],
  [/^(.+) is going first\.\s*(.+), you are going 2nd\.\s*Do you want to keep your hand\?/s, (_, a) => `${a} começa. Você joga em segundo. Manter esta mão?`],
  [/^(.+), you are going first!\s*Do you want to keep your hand\?/s, () => 'Você começa! Manter esta mão?'],
  [/Do you want to keep your hand\?/, 'Manter esta mão?'],
  [/^Waiting for (.+?)\.\.\.( \((.+)\))?$/s, (_, n, __, t) => `Aguardando ${n}…${t ? ` (${t})` : ''}`],
  [/^Waiting for actions\.\.\./, 'Aguardando…'],
  [/Select any target/g, 'Escolha um alvo'],
  [/Select target creature/g, 'Escolha uma criatura alvo'],
  [/Select targets? for (.+)/g, (_, x) => `Escolha os alvos de ${x}`],
  [/Pay Mana Cost: (.+)$/m, (_, c) => `Pague ${c} (toque nos terrenos ou em Pagar auto)`],
  [/^Declare attackers:?.*$/ms, 'Atacantes: toque nas criaturas que vão atacar e depois em OK'],
  [/^Declare blockers.*$/ms, 'Bloqueio: toque num atacante e depois na sua criatura que bloqueia; OK para confirmar'],
  [/Cleanup Phase\s*Select (\d+) card\(s\) to discard.*/s, (_, n) => `Limpeza: descarte ${n} carta(s)`],
  [/Select (\d+) card\(s\) to discard/g, (_, n) => `Descarte ${n} carta(s)`],
  [/Search your library for (.+?)\./g, (_, x) => `Procure no seu grimório: ${x}.`],
  [/^Choose an ability$/, 'Escolha uma habilidade'],
  [/ deals (\d+) damage to /g, (_, d) => ` causa ${d} de dano a `],
  [/Creature (\d+) \/ (\d+)/g, (_, p, t) => `Criatura ${p}/${t}`],
];

const KEY = 'forge.lang';
export type Lang = 'pt' | 'en';
function detect(): Lang {
  try { const v = localStorage.getItem(KEY); if (v === 'pt' || v === 'en') return v; } catch { /* ignore */ }
  return (navigator.language || 'pt').toLowerCase().startsWith('pt') ? 'pt' : 'en';
}
export let lang: Lang = detect();
export function setLang(l: Lang) { lang = l; try { localStorage.setItem(KEY, l); } catch { /* ignore */ } location.reload(); }
const EN: Record<string, string> = {
 "aguardando…": "waiting…",
 "A IA joga com outro deck sorteado. Motor de regras: Forge (open source).": "The AI plays a different random deck. Rules engine: Forge (open source).",
 "Chamar um amigo (link)": "Invite a friend (link)",
 "Desistir da partida": "Concede",
 "Entrar na partida": "Join the game",
 "Fechar": "Close",
 "Jogar contra a IA": "Play vs AI",
 "Mande este link. A partida começa quando ele entrar.": "Send this link. The game starts when they join.",
 "Nenhum": "None",
 "Passe o mouse sobre uma carta para ver os detalhes. Arraste da mão para o seu campo para jogar.": "Hover a card to see details. Drag from your hand onto your field to play.",
 "Pilha (topo primeiro)": "Stack (top first)",
 "Sair": "Leave",
 "Sair para o início": "Back to start",
 "Seu deck": "Your deck",
 "Seu nome": "Your name",
 "Vazia.": "Empty.",
 "Você foi chamado para a sala ": "You were invited to room ",
 "Voltar": "Back",
 "Voltar ao início": "Back to start",
 "Voltar ao jogo": "Back to the game",
 "Atacantes": "Attackers",
 "Atq": "Atk",
 "Bloqueadores": "Blockers",
 "Blq": "Blk",
 "Cancelar": "Cancel",
 "Chame seu amigo": "Invite your friend",
 "Coloque seu nome": "Enter your name",
 "Compartilhar link": "Share link",
 "Compra": "Draw",
 "Comprar primeiro": "Draw first",
 "Cpr": "Drw",
 "Dano": "Dmg",
 "Dano de combate": "Combat damage",
 "Dano (iniciativa)": "First-strike damage",
 "Desfazer": "Undo",
 "Desvirar": "Untap",
 "Escolha": "Choose",
 "Esta partida não existe mais.": "This game no longer exists.",
 "Fim": "End",
 "Fim de jogo": "Game over",
 "Fim do combate": "End of combat",
 "Final": "End step",
 "Início do combate": "Beginning of combat",
 "Jogar": "Play",
 "Jogar primeiro": "Play first",
 "Limpeza": "Cleanup",
 "Link copiado ✓": "Link copied ✓",
 "Man": "Upk",
 "Manter mão": "Keep hand",
 "Manutenção": "Upkeep",
 "Não": "No",
 "Nova sala com link": "New room with link",
 "Pagar auto": "Auto pay",
 "Partida 1×1 no celular. Sem conta: só seu nome.": "1v1 on your phone. No account — just your name.",
 "Passar": "Pass",
 "Passar turno": "End turn",
 "Preparando a partida…": "Setting up the game…",
 "Principal 1": "Main 1",
 "Principal 2": "Main 2",
 "Reconectando…": "Reconnecting…",
 "Revanche": "Rematch",
 "Selecionar": "Select",
 "Seu turno": "Your turn",
 "Sim": "Yes",
 "Sua vez de agir": "Your move",
 "Vitória!": "Victory!",
 "P1": "M1",
 "P2": "M2",
 "Turno de {0}": "{0}'s turn",
 "Aguardando {0}…": "Waiting for {0}…",
 "{0}: jogue algo ou passe": "{0}: play something or pass",
 "Sala {0}": "Room {0}",
 "Confirmar ({0})": "Confirm ({0})",
 "{0} venceu": "{0} won",
 "{0} conjurou {1}": "{0} cast {1}",
 "{0} jogou {1}": "{0} played {1}",
 "{1} entrou no campo de {0}": "{1} entered {0}'s battlefield",
 "{0} atacou com {1}": "{0} attacked with {1}",
 "Você perdeu {0} de vida": "You lost {0} life",
 "uma mágica": "a spell",
 "{0} te chamou para uma partida": "{0} invited you to a game",
 "Isso não é permitido agora": "That isn't allowed right now",
 "Ex.: Gus": "e.g. Gus",
 "Fúria Vermelha": "Red Fury", "Agressivo: goblins rápidos e raios": "Aggro: fast goblins and burn",
 "Força Verde": "Green Might", "Criaturas grandes e mana extra": "Big creatures and extra mana",
 "Céu Azul": "Blue Skies", "Voadores e truques": "Flyers and tricks",
 "Luz Branca": "White Light", "Exército eficiente e anjos": "Efficient army and angels",
 "Noite Negra": "Black Night", "Remoção e criaturas que voltam": "Removal and recursion"
};
/** UI string in the current language; {0},{1} are filled from args. Keys are the pt-BR text. */
export function t(key: string, ...args: (string | number)[]): string {
  const s = lang === 'en' ? (EN[key] ?? key) : key;
  return s.replace(/\{(\d)\}/g, (_, i) => String(args[Number(i)] ?? ''));
}

export function pt(text: string): string {
  if (lang === 'en') return text;
  let out = text;
  for (const [re, rep] of RULES) out = out.replace(re, rep as never);
  return out;
}
