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

export function pt(text: string): string {
  let out = text;
  for (const [re, rep] of RULES) out = out.replace(re, rep as never);
  return out;
}
