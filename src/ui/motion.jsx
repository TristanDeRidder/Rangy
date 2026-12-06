import { useEffect, useLayoutEffect, useRef, useState } from 'react';

/**
 * Gedeelde bouwstenen voor de animaties (zie Figma, Design · v6 en "Animaties · specificatie").
 * Alleen CSS-overgangen en wat React, geen bibliotheek. Staat "minder beweging" aan op het toestel,
 * dan zet styles.css alle overgangen uit en slaan de hooks hieronder de beweging over.
 */

/** Easing van de hele app (zelfde als --ease-soft in styles.css): snel vertrekken, zacht landen. */
export const EASE = 'cubic-bezier(0.2, 0.8, 0.2, 1)';

export function reducedMotion() {
  try {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  } catch {
    return false;
  }
}

/**
 * Hoogte die meegroeit bij het open- en dichtklappen (rit, Jouw situatie): de kaart groeit,
 * wat eronder staat schuift mee. Meet de hoogte voor en na de wijziging (FLIP) en laat de
 * overgang lopen; daarna is de hoogte weer automatisch, zodat een uitklaplijst erbuiten kan.
 * @param {unknown} dep  verandert die, dan beweegt de hoogte (bv. open/dicht)
 * @returns {React.RefObject<HTMLElement>}
 */
export function useHeightTransition(dep, ms = 350) {
  const ref = useRef(null);
  const last = useRef(null);
  const timer = useRef(0);

  useLayoutEffect(() => {
    const el = ref.current;
    if (!el || last.current === null) return;
    const animating = el.style.height !== '';
    const from = animating ? el.getBoundingClientRect().height : last.current;
    el.style.transition = '';
    el.style.height = '';
    const to = el.getBoundingClientRect().height;
    if (Math.abs(from - to) < 1 || reducedMotion()) {
      el.style.overflow = '';
      return;
    }
    el.style.overflow = 'clip';
    el.style.height = `${from}px`;
    el.getBoundingClientRect(); // eerst de oude hoogte vastleggen
    el.style.transition = `height ${ms}ms ${EASE}`;
    el.style.height = `${to}px`;
    clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      el.style.height = '';
      el.style.overflow = '';
      el.style.transition = '';
      last.current = el.getBoundingClientRect().height;
    }, ms + 30);
  }, [dep]); // eslint-disable-line react-hooks/exhaustive-deps

  // na elke render de hoogte bewaren (niet tijdens een overgang)
  useLayoutEffect(() => {
    const el = ref.current;
    if (el && el.style.height === '') last.current = el.getBoundingClientRect().height;
  });
  useEffect(() => () => clearTimeout(timer.current), []);
  return ref;
}

/**
 * Tekst die van inhoud wisselt: de oude regel schuift naar onder weg, de nieuwe komt van boven
 * (mode "slide", 300 ms), of de twee vervagen in elkaar (mode "fade", 250 ms).
 * De schermlezer leest alleen de nieuwe tekst.
 * @param {{ children: string, mode?: 'slide'|'fade', className?: string }} props
 */
export function SwapText({ children: text, mode = 'slide', className = '' }) {
  const [items, setItems] = useState(() => [{ text, key: 0 }]);
  const n = useRef(0);
  const shown = useRef(text);
  useEffect(() => {
    if (text === shown.current) return undefined;
    shown.current = text;
    n.current += 1;
    const key = n.current;
    setItems((cur) => [{ text, key }, { ...cur[0], out: true }]);
    const t = setTimeout(() => setItems((cur) => cur.filter((i) => !i.out)), mode === 'slide' ? 320 : 270);
    return () => clearTimeout(t);
  }, [text, mode]);

  const first = items[0].key === 0 && items.length === 1;
  const anim = mode === 'slide' ? ['animate-line-in', 'animate-line-out'] : ['animate-swap-in', 'animate-swap-out'];
  return (
    <span className={`inline-grid ${mode === 'slide' ? 'overflow-hidden' : ''} ${className}`}>
      {items.map((i) => (
        <span
          key={i.key}
          className={`[grid-area:1/1] ${i.out ? `${anim[1]} motion-reduce:hidden` : first ? '' : anim[0]}`}
          aria-hidden={i.out || undefined}
        >
          {i.text}
        </span>
      ))}
    </span>
  );
}

/**
 * Getal als een teller: elk cijfer dat verandert rolt naar zijn nieuwe waarde (450 ms).
 * Daalt het getal, dan rollen de cijfers naar beneden (360 → 310: de 6 rolt via 5, 4, 3, 2 naar 1),
 * stijgt het, dan naar boven. Cijfers die gelijk blijven, staan stil.
 * @param {{ value: number }} props
 */
export function RollingNumber({ value }) {
  const digits = String(Math.max(0, Math.round(value))).split('');
  return (
    <>
      <span className="sr-only">{digits.join('')}</span>
      <span className="inline-flex" aria-hidden="true">
        {digits.map((d, i) => (
          // sleutel per plaats van rechts (eenheden, tientallen, ...): zo blijft elke kolom dezelfde bij 99 → 100
          <span key={digits.length - i} className="inline-block h-[1lh] overflow-hidden">
            <span
              className="flex flex-col transition-[translate] duration-450 ease-soft"
              style={{ translate: `0 ${-Number(d) * 10}%` }}
            >
              {'0123456789'.split('').map((c) => (
                <span key={c} className="h-[1lh]">{c}</span>
              ))}
            </span>
          </span>
        ))}
      </span>
    </>
  );
}
