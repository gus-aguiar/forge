import { useEffect, useRef, useState } from 'react';
import { AnimatePresence, animate, motion, useMotionValue, useReducedMotion, useSpring, useTransform, useVelocity } from 'motion/react';
import type { Card, StackItem } from './types';

/** Springs tuned for "physical card" feel; only transform/opacity are animated. */
export const SPRING = { type: 'spring', stiffness: 520, damping: 34, mass: 0.7 } as const;
const SETTLE = { type: 'spring', stiffness: 380, damping: 26, mass: 0.8 } as const;
const BACK = { type: 'spring', stiffness: 420, damping: 30 } as const;

type Face = (p: { c: Card; size?: 'sm' | 'md' | 'lg' }) => JSX.Element;

/* ------------------------------------------------------------------ hand */
type HandProps = {
  cards: Card[];
  Face: Face;
  dropZone: () => HTMLElement | null;
  onPlay: (c: Card) => void;
  onInspect: (c: Card) => void;
  onHot: (hot: boolean) => void;
  rejectedId: number | null;
};

export function HandFan({ cards, Face, dropZone, onPlay, onInspect, onHot, rejectedId }: HandProps) {
  const n = cards.length;
  return (
    <div className="hand" role="list" aria-label="Sua mão" style={{ ['--n' as string]: n }}>
      <AnimatePresence initial={false}>
        {cards.map((c, i) => (
          <HandCard key={c.id} c={c} i={i} n={n} Face={Face} dropZone={dropZone} onPlay={onPlay} onInspect={onInspect} onHot={onHot} rejected={rejectedId === c.id} />
        ))}
      </AnimatePresence>
    </div>
  );
}

function inside(el: HTMLElement | null, x: number, y: number) {
  if (!el) return false;
  const r = el.getBoundingClientRect();
  return x >= r.left && x <= r.right && y >= r.top && y <= r.bottom;
}

function HandCard({ c, i, n, Face, dropZone, onPlay, onInspect, onHot, rejected }: { c: Card; i: number; n: number; Face: Face; dropZone: () => HTMLElement | null; onPlay: (c: Card) => void; onInspect: (c: Card) => void; onHot: (h: boolean) => void; rejected: boolean }) {
  const reduce = useReducedMotion();
  const x = useMotionValue(0);
  const y = useMotionValue(0);
  const [dragging, setDragging] = useState(false);
  const [settling, setSettling] = useState(false);
  const hot = useRef(false);
  const dragged = useRef(false); // a press that turned into a drag must not also count as a tap
  // Tilt follows horizontal velocity, smoothed so it feels like the card has weight.
  const vx = useVelocity(x);
  const tiltRaw = useTransform(vx, [-1800, 0, 1800], [-16, 0, 16], { clamp: true });
  const tilt = useSpring(tiltRaw, { stiffness: 300, damping: 24 });
  const mid = (n - 1) / 2;
  const fanRot = (i - mid) * Math.min(4, 22 / Math.max(n, 1));
  const fanY = Math.abs(i - mid) * Math.abs(i - mid) * 1.6;

  const back = (shake: boolean) => {
    if (shake && !reduce) {
      const x0 = x.get();
      animate(x, [x0, x0 - 14, x0 + 12, x0 - 8, x0 + 4, x0], { duration: 0.32, ease: 'easeOut' }).then(() => {
        animate(x, 0, BACK); animate(y, 0, BACK);
      });
    } else { animate(x, 0, BACK); animate(y, 0, BACK); }
  };

  // Server said no (e.g. not enough mana) after an optimistic drop: shake and come home.
  useEffect(() => { if (rejected) { setSettling(false); back(true); } }, [rejected]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    // Outer slot: fan geometry (reflows with layout when a card leaves the hand).
    <motion.div
      layout
      role="listitem"
      className="hslot"
      style={{ zIndex: dragging || settling ? 50 : undefined }}
      initial={{ opacity: 0, y: 60 }}
      animate={{ opacity: 1, rotate: dragging || settling ? 0 : fanRot, y: dragging || settling ? 0 : fanY }}
      exit={settling ? { opacity: 0, transition: { duration: 0.2, delay: 0.05 } } : { opacity: 0, y: -40, transition: { duration: 0.15 } }}
      transition={SPRING}
    >
      {/* Inner card: follows the finger; tilts with velocity; lifts while held. */}
      <motion.button
        className={`hcard ${c.selectable ? 'can' : ''} ${c.selected ? 'chosen' : ''} ${dragging ? 'lifted' : ''}`}
        style={{ x, y, rotate: tilt, touchAction: 'none' }}
        animate={{ scale: dragging ? 1.16 : settling ? 0.62 : 1 }}
        transition={settling ? SETTLE : SPRING}
        drag
        dragMomentum={false}
        dragElastic={1}
        onTapStart={() => { dragged.current = false; }}
        onDragStart={() => { dragged.current = true; setDragging(true); setSettling(false); }}
        onDrag={(_, info) => {
          const h = inside(dropZone(), info.point.x - window.scrollX, info.point.y - window.scrollY);
          if (h !== hot.current) { hot.current = h; onHot(h); }
        }}
        onDragEnd={(_, info) => {
          setDragging(false);
          const dropped = inside(dropZone(), info.point.x - window.scrollX, info.point.y - window.scrollY);
          hot.current = false; onHot(false);
          if (!dropped) { back(false); return; }
          if (!c.selectable) { back(true); return; }
          // Settle with a spring a little toward the field while the engine confirms.
          setSettling(true);
          animate(y, y.get() - 24, SETTLE);
          onPlay(c);
        }}
        onTap={() => { if (!dragged.current) onInspect(c); }}
        data-hand-id={c.id}
        data-card-id={c.id}
        aria-label={`${c.name}${c.selectable ? ', pode jogar' : ''}`}
      >
        <Face c={c} size="md" />
      </motion.button>
    </motion.div>
  );
}

/* ------------------------------------------------------------------ board */
export function useLongPress(onLong: () => void, onTap: () => void) {
  const t = useRef<number>();
  const fired = useRef(false);
  return {
    onPointerDown: () => { fired.current = false; t.current = window.setTimeout(() => { fired.current = true; onLong(); }, 450); },
    onPointerUp: () => { clearTimeout(t.current); if (!fired.current) onTap(); },
    onPointerLeave: () => clearTimeout(t.current),
    onContextMenu: (e: React.MouseEvent) => e.preventDefault(),
  };
}

export function BoardCard({ c, mine, Face, onAct, onInspect }: { c: Card; mine: boolean; Face: Face; onAct: (c: Card) => void; onInspect: (c: Card) => void }) {
  const lp = useLongPress(() => onInspect(c), () => (c.selectable ? onAct(c) : onInspect(c)));
  const cls = ['bcard', c.selectable && 'can', c.selected && 'chosen', c.attacking && 'attacking', c.blocking && 'blocking', c.sick && c.creature && 'sick'].filter(Boolean).join(' ');
  const lunge = c.attacking ? (mine ? -14 : 14) : 0;
  return (
    <motion.button
      layout
      className={cls}
      {...lp}
      initial={{ opacity: 0, scale: 1.35, y: mine ? 40 : -40 }}
      animate={{ opacity: c.tapped ? 0.8 : 1, scale: c.tapped ? 0.92 : 1, y: lunge, rotate: c.tapped ? 14 : 0 }}
      exit={{ opacity: 0, scale: 0.6, transition: { duration: 0.2 } }}
      transition={SETTLE}
      data-card-id={c.id}
      aria-label={`${c.name}${c.tapped ? ', virada' : ''}${c.attacking ? ', atacando' : ''}`}
    >
      <Face c={c} size="sm" />
      {c.creature && <DamageFlash dmg={c.damage ?? 0} />}
      {c.creature && <span className={`pt ${c.damage ? 'hurt' : ''}`}>{c.power}/{(c.toughness ?? 0) - (c.damage ?? 0)}</span>}
      {c.counters && <span className="ctr">{Object.entries(c.counters).map(([k, v]) => `${v} ${k}`).join(' · ')}</span>}
      <AnimatePresence>
        {c.attacking && <motion.span key="atk" className="badge atk" initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0, opacity: 0 }} transition={SPRING}>⚔</motion.span>}
        {c.blocking && <motion.span key="blk" className="badge blk" initial={{ scale: 0, opacity: 0 }} animate={{ scale: 1, opacity: 1 }} exit={{ scale: 0, opacity: 0 }} transition={SPRING}>🛡</motion.span>}
      </AnimatePresence>
    </motion.button>
  );
}

function DamageFlash({ dmg }: { dmg: number }) {
  const prev = useRef(dmg);
  const [k, setK] = useState(0);
  useEffect(() => { if (dmg > prev.current) setK((x) => x + 1); prev.current = dmg; }, [dmg]);
  return k === 0 ? null : <motion.span key={k} className="hit" initial={{ opacity: 0.85, scale: 0.6 }} animate={{ opacity: 0, scale: 1.4 }} transition={{ duration: 0.45 }} />;
}

export function LandGroup({ cards, Face, onAct, onInspect }: { cards: Card[]; Face: Face; onAct: (c: Card) => void; onInspect: (c: Card) => void }) {
  const untapped = cards.filter((c) => !c.tapped);
  const target = cards.find((c) => c.selectable && !c.tapped) ?? cards.find((c) => c.selectable);
  const rep = untapped[0] ?? cards[0];
  const lp = useLongPress(() => onInspect(rep), () => (target ? onAct(target) : onInspect(rep)));
  return (
    <motion.button
      layout
      className={`land ${target ? 'can' : ''}`}
      {...lp}
      initial={{ opacity: 0, scale: 1.35, y: 30 }}
      animate={{ opacity: untapped.length === 0 ? 0.5 : 1, scale: 1, y: 0 }}
      transition={SETTLE}
      data-card-id={rep.id}
      aria-label={`${rep.name}: ${untapped.length} de ${cards.length} desviradas`}
    >
      <Face c={rep} size="sm" />
      <motion.span key={`${untapped.length}/${cards.length}`} className="count" initial={{ scale: 1.6 }} animate={{ scale: 1 }} transition={SPRING}>{untapped.length}/{cards.length}</motion.span>
    </motion.button>
  );
}

/* ------------------------------------------------------------------ stack + life */
export function StackSpot({ top, Face, onOpen }: { top: StackItem | undefined; Face: Face; onOpen: () => void }) {
  return (
    <AnimatePresence>
      {top?.source && (
        <motion.button
          key={top.id}
          className="stack-spot"
          onClick={onOpen}
          initial={{ opacity: 0, scale: 0.4, y: 80, rotate: -8 }}
          animate={{ opacity: 1, scale: 1, y: 0, rotate: 0 }}
          // Resolution: a quick bloom, then gone.
          exit={{ opacity: 0, scale: 1.45, transition: { duration: 0.32, ease: 'easeOut' } }}
          transition={SETTLE}
          aria-label={`Na pilha: ${top.text}`}
        >
          <Face c={top.source} size="sm" />
          <motion.i className="spot-ring" animate={{ scale: [1, 1.18, 1], opacity: [0.7, 0.25, 0.7] }} transition={{ duration: 1.6, repeat: Infinity, ease: 'easeInOut' }} />
        </motion.button>
      )}
    </AnimatePresence>
  );
}

export function Life({ value }: { value: number }) {
  const prev = useRef(value);
  const delta = value - prev.current;
  useEffect(() => { prev.current = value; }, [value]);
  return (
    <span className="life">
      <motion.span key={value} style={{ display: 'inline-block' }} initial={delta ? { scale: 1.5, y: delta < 0 ? -4 : 4 } : false} animate={{ scale: 1, y: 0 }} transition={SPRING}>{value}</motion.span>
      <AnimatePresence>
        {delta !== 0 && (
          <motion.b key={`d${value}`} className={`delta ${delta < 0 ? 'neg' : 'pos'}`} initial={{ opacity: 1, y: 0 }} animate={{ opacity: 0, y: -26 }} transition={{ duration: 0.9 }}>{delta > 0 ? `+${delta}` : delta}</motion.b>
        )}
      </AnimatePresence>
    </span>
  );
}
