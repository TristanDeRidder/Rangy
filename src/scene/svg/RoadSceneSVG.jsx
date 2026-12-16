import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react';
import { perspectiveY } from '../shared/projection.js';
import { COLORS, STATUS_COLOR, STATUS_LABEL } from '../shared/theme.js';
import Tag, { tagLayout } from '../shared/Tag.jsx';
import { rangeLabel, sceneBox, sceneOverlay } from '../../ui/cls.js';
import { reducedMotion } from '../../ui/motion.jsx';

// Afmetingen van de tekening (zelfde verhoudingen als in Figma)
const W = 393;
const H = 350;
const HOR = 30; // horizon
const BOT = 340; // onderrand van de baan
const CX = W / 2;
const HW_BOTTOM = 110; // halve breedte van de baan vooraan
const HW_TOP = 14; // halve breedte aan de horizon: breder dan vroeger (5), alsof je meer van bovenaf kijkt
const POLE = 34; // basislengte van een paal
const TAG_H = 58; // hoogte van een label in tekeningeenheden (bij de ontwerpbreedte), nagemeten in de browser

const yOf = (t) => HOR + (BOT - HOR) * perspectiveY(t);
const hwOf = (y) => HW_TOP + ((HW_BOTTOM - HW_TOP) * (y - HOR)) / (BOT - HOR);
const xAt = (f, y) => CX + f * hwOf(y);
const quad = (y1, y2) =>
  `${xAt(-1, y1)},${y1} ${xAt(1, y1)},${y1} ${xAt(1, y2)},${y2} ${xAt(-1, y2)},${y2}`;
const pct = (v, total) => `${(v / total) * 100}%`;
const r10 = (km) => Math.round(km / 10) * 10;

/**
 * SVG-weergave van de baan: zeker bereik (groen, met raster, met 10 % reserve inbegrepen), van zeker tot
 * mogelijk (geel) en markeringen voor de zwaarste dag en de ritten die af en toe terugkomen.
 * Overal dezelfde twee grenzen: zeker = rangeKm.safe, mogelijk = rangeKm.high (walkthrough #1).
 * De labels staan als HTML erboven (Tag).
 * Eerste beeld: de baan rolt uit vanaf de auto naar voren (useRoadReveal), zodra `play` waar is.
 * @param {{ plan: import('../../scenario/types.js').Plan, play?: boolean }} props
 */
export default function RoadSceneSVG({ plan, play = true }) {
  const { rangeKm, rangeT, markers } = plan;
  const [boxRef, k, textScale] = useLabelScale();
  const clipId = `baan-${useId().replace(/:/g, '')}`;
  const [revealRef, shownAtStart] = useRoadReveal(play);
  const ySafe = yOf(rangeT.safe);
  const yHigh = yOf(rangeT.high);

  const cross = [];
  for (let t = 0; t <= rangeT.safe; t += 0.05) cross.push(yOf(t));
  const along = [-1, -2 / 3, -1 / 3, 0, 1 / 3, 2 / 3, 1];

  // Een label rechts mag niet over de bereiklabels (rechts van de baan) vallen.
  // k: hoe groot de labels zijn tegenover de tekening (1 = zoals in Figma). Groter op gsm (baan kleiner, labels niet)
  // en op een kleine baan (minimum lettergrootte).
  const tagH = TAG_H * k;
  const yHighLabel = Math.min(yHigh, ySafe - 14 * k); // bovenste bereiklabel, opgeschoven als het te dicht bij het onderste staat
  const labelZone = [yHighLabel - 10 * k, ySafe + 16 * k]; // met wat lucht onder het onderste label
  const safeText = `${r10(rangeKm.safe)} KM`;
  const highText = `${r10(rangeKm.high)} KM`;
  // hulplijn van de rand van de baan tot het begin van het label (labels: ± 0,6 em per teken, rechts 8 px)
  const lineTo = (text) => W - (8 + text.length * 7.3 * textScale + 4);
  // Plaats per label: eerst de eigen kant, dan de andere kant, dan onder de bereiklabels (kortere paal).
  // Een label rechts mag niet over de bereiklabels vallen, en geen label over een ander label aan dezelfde kant.
  // Het label hangt boven zijn paal: het beslaat [top - tagH, top].
  const placed = [];
  // een label blijft binnen de tekening: anders raakt een verre rit de zin boven de baan (testronde #9).
  // Is er boven de paal geen plaats meer, dan hangt het label lager, met de paal naar beneden.
  // een label met "VERDER DAN DE BAAN" is een regel hoger (± 0,22 × de labelhoogte)
  const heightOf = (marker) => tagH * (marker.beyond ? 1.22 : 1);
  const free = (side, top, h = tagH) =>
    !(side === 'right' && top - h < labelZone[1] && top > labelZone[0]) &&
    placed.every((p) => p.side !== side || top <= p.top - p.h || top - h >= p.top);
  const marks = markers.map((marker, i) => {
    const layout = tagLayout(i);
    const other = layout.side === 'left' ? 'right' : 'left';
    const y = yOf(marker.t);
    const h = heightOf(marker);
    const minTop = h + 2;
    const s = Math.max(5, (12 * hwOf(y)) / HW_BOTTOM);
    const top = Math.max(minTop, y - POLE * layout.pole - s / 2);
    const below = labelZone[1] + h;
    const options = [
      { side: layout.side, top },
      { side: other, top },
      ...(below <= y - s ? [{ side: layout.side, top: below }, { side: other, top: below }] : []),
    ];
    // niets vrij (kleine baan, bv. iPhone SE): de dichtstbijzijnde vrije hoogte, net boven of onder een ander label
    const nearest = () => {
      const tops = [layout.side, other].flatMap((side) =>
        placed.filter((p) => p.side === side).flatMap((p) => [p.top - p.h, p.top + h]).map((t) => ({ side, top: t })),
      );
      return tops
        .filter((o) => o.top >= minTop && o.top <= Math.max(y - s, minTop) && free(o.side, o.top, h))
        .sort((a, b) => Math.abs(a.top - top) - Math.abs(b.top - top))[0];
    };
    const pick = options.find((o) => free(o.side, o.top, h)) ?? nearest() ?? options[0];
    placed.push({ ...pick, h });
    const x = xAt(pick.side === 'left' ? -0.45 : 0.45, y);
    return { marker, side: pick.side, x, y, s, top: pick.top };
  });

  const label = `Baan met zeker bereik tot ${r10(rangeKm.safe)} km, met 10 % reserve, en mogelijk bereik tot ${r10(
    rangeKm.high,
  )} km.${marks.map(({ marker }) => ` ${marker.name} ${Math.round(marker.distanceKm)} km${marker.beyond ? ', verder dan de baan' : ''}: ${STATUS_LABEL[marker.status]}.`).join('')}`;

  return (
    <div ref={boxRef} className={sceneBox}>
      <svg viewBox={`0 0 ${W} ${H}`} role="img" aria-label={label}>
        <defs>
          {/* onthulling: de rechthoek groeit van onder de auto naar de horizon (zie useRoadReveal) */}
          <clipPath id={clipId}>
            <rect ref={revealRef} x="0" width={W} y={shownAtStart ? 0 : BOT} height={shownAtStart ? H : H - BOT} />
          </clipPath>
        </defs>

        {/* De baan zelf rolt uit; de hulplijnen, markeringen en labels staan er meteen */}
        <g clipPath={`url(#${clipId})`}>
          <polygon points={quad(BOT, HOR)} fill={COLORS.road} />
          <g stroke="#fff" strokeOpacity="0.55" strokeWidth="1.2">
            <line x1={xAt(-0.95, BOT)} y1={BOT} x2={xAt(-0.95, HOR)} y2={HOR} />
            <line x1={xAt(0.95, BOT)} y1={BOT} x2={xAt(0.95, HOR)} y2={HOR} />
          </g>

          {/* Zeker bereik met raster (de 10 % reserve zit erin) */}
          <polygon points={quad(BOT, ySafe)} fill={COLORS.reach} fillOpacity="0.3" />
          <g stroke={COLORS.reach} strokeOpacity="0.9" strokeWidth="1">
            {along.map((f) => (
              <line key={f} x1={xAt(f, BOT)} y1={BOT} x2={xAt(f, ySafe)} y2={ySafe} />
            ))}
            {cross.map((y) => (
              <line key={y} x1={xAt(-1, y)} y1={y} x2={xAt(1, y)} y2={y} />
            ))}
          </g>

          <line x1={xAt(-1, ySafe)} y1={ySafe} x2={xAt(1, ySafe)} y2={ySafe} stroke={COLORS.reach} strokeWidth="2" />

          {/* Van zeker tot mogelijk */}
          <polygon points={quad(ySafe, yHigh)} fill={COLORS.margin} fillOpacity="0.55" />
        </g>

        {/* Hulplijnen van de labels zeker / mogelijk naar de baan (weg als er geen plaats is) */}
        <g stroke={COLORS.ink} strokeDasharray="3 3">
          {[
            [safeText, ySafe, ySafe],
            [highText, yHighLabel, yHigh],
          ].map(([text, yLabel, yEdge]) => {
            const x1 = xAt(1, yEdge) + 2;
            const x2 = lineTo(text);
            return x2 - x1 > 6 && <line key={text} x1={x1} y1={yEdge} x2={x2} y2={yLabel} />;
          })}
        </g>

        {/* Markeringen op de baan en palen */}
        {marks.map(({ marker, x, y, s, top }) => (
          <g key={marker.id}>
            <rect x={x - s / 2} y={y - s / 2} width={s} height={s} fill={STATUS_COLOR[marker.status]} />
            <line x1={x} y1={y} x2={x} y2={top} stroke={STATUS_COLOR[marker.status]} strokeWidth="1.5" />
          </g>
        ))}

        <Car />
      </svg>

      {/* HTML-laag: bereiklabels en markeringen (voor de schermlezer staat alles in het aria-label van de svg) */}
      <div className={sceneOverlay} aria-hidden="true">
        <span className={rangeLabel} style={{ top: pct(yHighLabel, H) }}>{highText}</span>
        <span className={rangeLabel} style={{ top: pct(ySafe, H) }}>{safeText}</span>
        {marks.map(({ marker, side, x, top }) => (
          <Tag key={marker.id} marker={marker} side={side} x={pct(x, W)} y={pct(top, H)} />
        ))}
      </div>
    </div>
  );
}

// De baan rolt maar één keer per bezoek uit: niet opnieuw bij elke wijziging of bij het wisselen van tab.
let roadShown = false;
const REVEAL_MS = 600;
const REVEAL_DELAY = 100;

/** cubic-bezier(0.2, 0.8, 0.2, 1), zoals --ease-soft: x(t) oplossen met Newton, dan y(t). */
function easeSoft(x) {
  const [x1, y1, x2, y2] = [0.2, 0.8, 0.2, 1];
  const bez = (t, a, b) => 3 * a * t * (1 - t) ** 2 + 3 * b * t ** 2 * (1 - t) + t ** 3;
  const dBez = (t, a, b) => 3 * a * (1 - t) ** 2 + 6 * (b - a) * t * (1 - t) + 3 * (1 - b) * t ** 2;
  let t = x;
  for (let i = 0; i < 8; i += 1) {
    const d = dBez(t, x1, x2);
    if (Math.abs(d) < 1e-6) break;
    t = Math.min(1, Math.max(0, t - (bez(t, x1, x2) - x) / d));
  }
  return bez(t, y1, y2);
}

/**
 * Animatie 1: de baan rolt uit vanaf de auto naar voren (600 ms), alleen het eerste beeld.
 * Beweegt de rechthoek van het clipPath rechtstreeks (requestAnimationFrame), zonder React opnieuw te laten
 * tekenen. Met "minder beweging" staat de baan er meteen.
 * @returns {[React.RefObject<SVGRectElement>, boolean]} ref voor de rechthoek, en of de baan er bij de start al stond
 */
function useRoadReveal(play) {
  const ref = useRef(null);
  const [shownAtStart] = useState(() => roadShown);
  useEffect(() => {
    const rect = ref.current;
    if (!play || roadShown || !rect) return undefined;
    const set = (p) => {
      const y = BOT * (1 - p);
      rect.setAttribute('y', y);
      rect.setAttribute('height', H - y);
    };
    if (reducedMotion()) {
      set(1);
      roadShown = true;
      return undefined;
    }
    let raf = 0;
    const t0 = performance.now() + REVEAL_DELAY;
    const step = (now) => {
      const p = Math.min(1, Math.max(0, (now - t0) / REVEAL_MS));
      set(easeSoft(p));
      if (p < 1) raf = requestAnimationFrame(step);
      else roadShown = true;
    };
    raf = requestAnimationFrame(step);
    return () => cancelAnimationFrame(raf);
  }, [play]);
  return [ref, shownAtStart];
}

/**
 * Verhouding tussen de werkelijke lettergrootte van de labels en die bij de ontwerpverhouding (12 px op 393).
 * Gemeten op de overlay; volgt de grootte van de baan (ResizeObserver).
 * k: nooit onder 1 (voor de plaatsing van de labels); text: de echte verhouding (voor de breedte van een label).
 * @returns {[React.RefObject<HTMLDivElement>, number, number]}
 */
function useLabelScale() {
  const ref = useRef(null);
  const [scale, setScale] = useState({ k: 1, text: 1 });
  useLayoutEffect(() => {
    const box = ref.current;
    if (!box || typeof ResizeObserver === 'undefined') return undefined;
    const measure = () => {
      const w = box.getBoundingClientRect().width;
      const overlay = box.lastElementChild;
      const font = overlay ? parseFloat(getComputedStyle(overlay).fontSize) : 0;
      // nooit onder 1: op een grote baan (laptop) blijft de plaatsing zoals in Figma
      if (w > 0 && font > 0) {
        const text = Math.round((font / ((w * 12) / W)) * 100) / 100;
        setScale((s) => (s.text === text ? s : { k: Math.max(1, text), text }));
      }
    };
    measure();
    const ro = new ResizeObserver(measure);
    ro.observe(box);
    return () => ro.disconnect();
  }, []);
  return [ref, scale.k, scale.text];
}

function Car() {
  const cx = CX;
  const by = BOT - 4;
  return (
    <g aria-hidden="true">
      <ellipse cx={cx} cy={by} rx="54" ry="7" fill="#000" fillOpacity="0.35" />
      <rect x={cx - 46} y={by - 22} width="14" height="22" rx="3" fill="#111" />
      <rect x={cx + 32} y={by - 22} width="14" height="22" rx="3" fill="#111" />
      <path
        d={`M${cx - 33} ${by - 52}L${cx - 23} ${by - 76}Q${cx - 21} ${by - 81} ${cx - 15} ${by - 81}L${cx + 15} ${by - 81}Q${cx + 21} ${by - 81} ${cx + 23} ${by - 76}L${cx + 33} ${by - 52}Z`}
        fill={COLORS.car}
      />
      <path
        d={`M${cx - 25} ${by - 54}L${cx - 18} ${by - 71}Q${cx - 17} ${by - 75} ${cx - 12} ${by - 75}L${cx + 12} ${by - 75}Q${cx + 17} ${by - 75} ${cx + 18} ${by - 71}L${cx + 25} ${by - 54}Z`}
        fill={COLORS.carGlass}
      />
      <rect x={cx - 50} y={by - 56} width="100" height="40" rx="14" fill={COLORS.car} />
      <rect x={cx - 42} y={by - 46} width="84" height="4" rx="2" fill={COLORS.ink} />
      <rect x={cx - 32} y={by - 31} width="64" height="7" rx="3.5" fill="#E6E6E6" />
    </g>
  );
}
