export type Card = {
  id: number; hidden: boolean; name?: string; cost?: string; type?: string; text?: string; set?: string;
  power?: number; toughness?: number; damage?: number; land?: boolean; creature?: boolean; tapped?: boolean; sick?: boolean;
  counters?: Record<string, number>; selectable: boolean; selected: boolean; attacking?: boolean; defender?: number; blocking?: boolean;
};
export type Player = {
  id: number; name: string; life: number; poison: number; library: number; handCount: number; selectable: boolean;
  hand: Card[]; battlefield: Card[]; graveyard: Card[]; exile: Card[]; mana: Record<string, number>;
  command?: Card[]; commanders?: (Card & { tax: number; zone: string | null })[];
  commanderDamage?: { from: number; commander: number; name: string; damage: number }[];
};
export type StackItem = { id: number; text: string; source: Card | null };
export type State = {
  t: 'state'; me: number | null; turn: number; phase: string | null; activePlayer: number | null; priorityPlayer: number | null;
  gameOver: boolean; winner?: string; players: Player[]; stack: StackItem[];
  prompt: { text: string; ok: string | null; cancel: string | null }; toast?: string;
  selection?: { cards: Card[]; min: number; max: number };
  autopilot?: { on: boolean; my: string[]; opp: string[]; until?: 'eot' | 'myturn' | null; stopReason?: string };
};
export type Prompt = { t: 'prompt'; pid: number; kind: 'choose' | 'confirm'; message: string; options: string[]; cards?: (number | null)[]; min: number; max: number };
export type Mode = 'ai' | 'friend' | 'commander';
export type Lobby = { t: 'lobby'; code: string; mode: Mode; players: string[]; started: boolean; capacity?: number };
export type Session = { code: string; token: string; seat: number; mode: Mode; name: string; deck?: string; capacity?: number };
export type DeckInfo = { id: string; name: string; color: string; pitch: string };
