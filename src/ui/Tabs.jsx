import { useRef } from 'react';

/**
 * Tabs Baan · Week, als schakelaar (omlijnd, actief deel zwart): na de gebruikerstest zagen niet alle
 * gebruikers dat er een tweede tab was. Tikken op een tab of swipen over het paneel (zie useSwipe):
 * swipen is een extra, nooit de enige manier (WCAG 2.5.1). Pijltjestoetsen wisselen ook.
 * De zwarte indicator schuift naar de gekozen tab (250 ms).
 * @param {{ tabs: { id: string, label: string }[], value: string, onChange: (id: string) => void, idBase: string }} props
 */
export default function Tabs({ tabs, value, onChange, idBase }) {
  const refs = useRef({});
  const onKey = (e) => {
    const i = tabs.findIndex((t) => t.id === value);
    const next = e.key === 'ArrowRight' ? i + 1 : e.key === 'ArrowLeft' ? i - 1 : null;
    if (next === null) return;
    e.preventDefault();
    const t = tabs[(next + tabs.length) % tabs.length];
    onChange(t.id);
    refs.current[t.id]?.focus();
  };
  const index = Math.max(0, tabs.findIndex((t) => t.id === value));
  return (
    <div className="flex justify-center pt-2 pb-1">
      <div role="tablist" aria-label="Weergave" className="relative inline-flex p-0.75 rounded-full border border-ink bg-surface" onKeyDown={onKey}>
        <span
          className="absolute top-0.75 bottom-0.75 left-0.75 w-23 rounded-full bg-ink transition-[translate] duration-250 ease-soft"
          style={{ translate: `${index * 100}% 0` }}
          aria-hidden="true"
        />
        {tabs.map((t) => {
          const active = t.id === value;
          return (
            <button
              key={t.id}
              ref={(el) => (refs.current[t.id] = el)}
              type="button"
              role="tab"
              id={`${idBase}-tab-${t.id}`}
              aria-selected={active}
              aria-controls={`${idBase}-panel-${t.id}`}
              tabIndex={active ? 0 : -1}
              className={`relative h-8 w-23 rounded-full font-mono text-[12px] tracking-widest transition-colors duration-250 ease-soft ${
                active ? 'text-white font-semibold' : 'text-ink'
              }`}
              onClick={() => onChange(t.id)}
            >
              {t.label}
            </button>
          );
        })}
      </div>
    </div>
  );
}

/**
 * Horizontaal swipen over een element: links = volgende tab, rechts = vorige.
 * Tijdens het vegen volgt de rij panelen (trackRef) de vinger; aan de rand met weerstand.
 * Pas als de beweging duidelijk horizontaal is (meer horizontaal dan verticaal); wisselen vanaf 40 px.
 * Verticaal scrollen blijft bij de browser (touch-pan-y).
 * @param {() => void} onLeft
 * @param {() => void} onRight
 * @param {{ trackRef?: React.RefObject<HTMLElement>, index?: number, count?: number }} [follow]
 * @returns {{ onPointerDown: Function, onPointerMove: Function, onPointerUp: Function, onPointerCancel: Function }}
 */
export function useSwipe(onLeft, onRight, { trackRef, index = 0, count = 1 } = {}) {
  const start = useRef(null);
  const reset = () => {
    const el = trackRef?.current;
    if (el) {
      el.style.translate = '';
      el.style.transition = '';
    }
  };
  return {
    onPointerDown: (e) => {
      if (e.pointerType === 'mouse') return;
      start.current = { x: e.clientX, y: e.clientY, dir: null };
    },
    onPointerMove: (e) => {
      const s = start.current;
      if (!s) return;
      let dx = e.clientX - s.x;
      const dy = e.clientY - s.y;
      if (s.dir === null) {
        if (Math.abs(dx) > 8 && Math.abs(dx) > Math.abs(dy) * 1.5) s.dir = 'x';
        else if (Math.abs(dy) > 8) start.current = null; // verticaal: dat is scrollen
        return;
      }
      const el = trackRef?.current;
      if (!el) return;
      if ((index === 0 && dx > 0) || (index === count - 1 && dx < 0)) dx /= 3; // niets meer aan die kant
      el.style.transition = 'none';
      el.style.translate = `calc(${(-index * 100) / count}% + ${dx}px) 0`;
    },
    onPointerUp: (e) => {
      const s = start.current;
      start.current = null;
      reset(); // het paneel schuift vanaf de vinger verder (of terug) met de gewone overgang
      if (!s) return;
      const dx = e.clientX - s.x;
      const dy = e.clientY - s.y;
      if (Math.abs(dx) < 40 || Math.abs(dx) < Math.abs(dy) * 1.5) return;
      if (dx < 0) onLeft();
      else onRight();
    },
    onPointerCancel: () => {
      start.current = null;
      reset();
    },
  };
}
