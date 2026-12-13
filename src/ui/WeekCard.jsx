import { useEffect, useState } from 'react';
import { STATUS_COLOR } from '../scene/shared/theme.js';
import { IconBolt } from './icons.jsx';

const DAY_NAMES = ['maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag', 'zondag'];
/** "maandag, woensdag en vrijdag" */
const listNl = (items) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} en ${items.at(-1)}`);
const pct = (x) => `${Math.round(x * 100)}%`;
/** Batterij op het einde van de dag onder 20 %: geel [ontwerpkeuze]. */
const LOW_LEVEL = 0.2;

const HEADER = {
  ja: 'JOUW WEEK · THUIS LADEN',
  nee: 'JOUW WEEK · NIET THUIS LADEN',
  onbekend: 'JOUW WEEK · THUIS LADEN: NIET GEKOZEN',
};
const CHARGING_TEXT = { ja: 'Je laadt thuis', nee: 'Je laadt niet thuis', onbekend: 'Nog niet gekozen' };

/**
 * De week: met thuislader het verbruik per dag, zonder thuislader het batterijniveau en de laaddagen.
 * Leest alleen het plan (buildPlan); rekent zelf niets.
 * `active`: is de week te zien? De eerste keer vullen de balkjes dan van onder (useGrow).
 * @param {{ plan: import('../scenario/types.js').Plan, onChangeCharging: () => void, onAddTrips: () => void, active?: boolean }} props
 */
export default function WeekCard({ plan, onChangeCharging, onAddTrips, active = true }) {
  const hasWeekly = plan.days.some((d) => d.trips.length);
  const grow = useGrow(active && hasWeekly);
  if (!hasWeekly) return <EmptyWeek onAddTrips={onAddTrips} todo={plan.todo?.length ?? 0} />;
  return plan.charging === 'ja' ? (
    <DailyWeek plan={plan} onChangeCharging={onChangeCharging} grow={grow} />
  ) : (
    <ChargingWeek plan={plan} onChangeCharging={onChangeCharging} grow={grow} />
  );
}

// De balkjes vullen maar één keer per bezoek van onder; daarna bewegen ze alleen naar een nieuwe hoogte.
let weekGrown = false;
const GROW_MS = 500;
const STAGGER_MS = 40;
const BOLT_MS = 300;

/**
 * Animatie 2: 'wait' (leeg, nog niet te zien), 'grow' (eerste keer vullen, 40 ms tussen de dagen), 'done'.
 * Twee frames wachten, zodat de lege balkjes eerst getekend zijn en de overgang dan kan lopen.
 * @returns {'wait'|'grow'|'done'}
 */
function useGrow(active) {
  const [state, setState] = useState(() => (weekGrown ? 'done' : 'wait'));
  useEffect(() => {
    if (!active || state !== 'wait') return undefined;
    let raf2 = 0;
    const raf1 = requestAnimationFrame(() => {
      raf2 = requestAnimationFrame(() => setState('grow'));
    });
    return () => {
      cancelAnimationFrame(raf1);
      cancelAnimationFrame(raf2);
    };
  }, [active, state]);
  useEffect(() => {
    if (state !== 'grow') return undefined;
    weekGrown = true;
    const t = setTimeout(() => setState('done'), 6 * STAGGER_MS + GROW_MS + BOLT_MS + 100);
    return () => clearTimeout(t);
  }, [state]);
  return state;
}

function Shell({ header, title, sub, caption, legend, colors, status, charging, onChangeCharging, children, extra }) {
  return (
    <div className="flex flex-col gap-3 short:gap-2 h-full min-h-0 px-5 pt-3.5 short:pt-2 pb-1.5">
      <p className="font-mono text-[10.5px] text-muted tracking-[0.09em]">{header}</p>
      <p className="text-[24px] font-medium leading-tight">{title}</p>
      <p className="text-[14px] text-muted -mt-1">{sub}</p>
      <p className="font-mono text-[10.5px] text-ink tracking-[0.06em] -mb-1 short:mb-0">{caption}</p>
      <ol className="flex justify-between items-stretch pt-1 flex-1 min-h-25 max-h-57.5 wide:min-h-47.5" aria-label="Per dag">
        {children}
      </ol>
      <div className="flex flex-col gap-1.5 short:flex-row short:flex-wrap short:gap-x-2.5 short:gap-y-1 font-mono text-[9.5px] text-muted tracking-[0.04em]">
        <p className="flex items-center gap-1">{legend}</p>
        <ul className="flex items-center gap-2.5">
          {colors.map(([color, text]) => (
            <li key={text} className="flex items-center gap-1">
              <span className="size-2.25 rounded-xs" style={{ background: color }} aria-hidden="true" />
              {text}
            </li>
          ))}
        </ul>
      </div>
      <div className="flex items-center justify-between gap-3">
        {status}
        <p className="flex items-center gap-1.5 text-[13px] text-muted whitespace-nowrap">
          {charging}
          <button type="button" className="font-mono text-[11px] font-semibold text-ink tracking-[0.07em] underline underline-offset-2 min-h-8" onClick={onChangeCharging}>
            WIJZIG
          </button>
        </p>
      </div>
      {extra}
    </div>
  );
}

/** Statuschip; zonder `color` neutraal (wit met rand), bv. voor het aantal laadbeurten. */
function Chip({ color, children }) {
  return (
    <span
      className={`px-1.75 py-0.75 font-mono text-[11px] font-semibold tracking-[0.06em] whitespace-nowrap ${color ? '' : 'bg-white border border-ink'}`}
      style={color ? { background: color } : undefined}
    >
      {children}
    </span>
  );
}

/**
 * Eén dag: label boven, staaf met vulling van onder, lijn voor de reserve, dag eronder.
 * Op een laaddag (bolt) staat er een bliksem in het midden van de staaf; het percentage blijft erboven.
 * De bliksem springt zacht tevoorschijn (de eerste keer net nadat het balkje vol is) en vervaagt als de laaddag wegvalt.
 * @param {{ label: string, top: React.ReactNode, fill: number, color: string, line: number, strong?: boolean, outlined?: boolean,
 *   bolt?: boolean, i: number, grow: 'wait'|'grow'|'done', srText: string }} p
 */
function Bar({ label, top, fill, color, line, strong, outlined, bolt = false, i, grow, srText }) {
  const first = grow === 'grow';
  const boltShown = bolt && grow !== 'wait';
  const boltDelay = first ? i * STAGGER_MS + GROW_MS : 0;
  return (
    <li className="flex flex-col items-center gap-1.25 w-7.5">
      <span className={`h-3.5 font-mono text-[10.5px] text-center ${strong ? 'font-semibold text-ink' : 'text-muted'}`} aria-hidden="true">
        {top}
      </span>
      <span
        className={`relative flex-1 w-7 rounded-md bg-[#e8e8e8] overflow-hidden ${outlined ? 'border-[1.5px] border-ink' : ''}`}
        aria-hidden="true"
      >
        <span
          className="absolute inset-x-0 bottom-0"
          style={{
            height: grow === 'wait' ? 0 : `${Math.min(100, fill * 100)}%`,
            background: color,
            transition: first ? `height ${GROW_MS}ms var(--ease-soft) ${i * STAGGER_MS}ms` : 'height 250ms var(--ease-soft), background-color 250ms',
          }}
        />
        <span className="absolute inset-x-0 h-[1.5px] bg-ink/50" style={{ bottom: `${line * 100}%` }} />
        <span
          className={`absolute inset-0 grid place-items-center ${boltShown ? 'scale-100 opacity-100' : 'scale-20 opacity-0'}`}
          style={{
            transition: boltShown
              ? `scale ${BOLT_MS}ms var(--ease-back) ${boltDelay}ms, opacity 100ms ease-out ${boltDelay}ms`
              : 'scale 250ms var(--ease-soft), opacity 250ms var(--ease-soft)',
          }}
        >
          <IconBolt size={16} />
        </span>
      </span>
      <span className={`font-mono text-[11px] tracking-[0.06em] ${strong ? 'font-semibold' : ''}`} aria-hidden="true">
        {label}
      </span>
      <span className="sr-only">{srText}</span>
    </li>
  );
}

/** Met thuislader: elke dag begint vol. Staaf = batterijverbruik van die dag, lijn = 90 %. */
function DailyWeek({ plan, onChangeCharging, grow }) {
  const busiest = plan.busiest;
  const isBusiest = (d) => busiest && d.trips.length && Math.abs(d.share.worst - busiest.share.worst) < 1e-9;
  const busiestNames = plan.days.filter(isBusiest).map((d) => DAY_NAMES[d.day]);
  const ok = plan.daily.allDaysOk;
  return (
    <Shell
      header={HEADER.ja}
      title={`${Math.round(plan.weekKm)} km per week`}
      sub={`Zwaarste dag: ${listNl(busiestNames)}, ${Math.round(busiest.km)} km`}
      caption="VERBRUIK PER DAG"
      legend="— LIJN = MAXIMAAL 90 % VERBRUIKEN (10 % RESERVE)"
      colors={[
        [STATUS_COLOR.marge, 'HANGT ERVAN AF'],
        [STATUS_COLOR.laadstop, 'ONDERWEG LADEN'],
      ]}
      status={<Chip color={ok ? STATUS_COLOR.haalbaar : STATUS_COLOR.marge}>{ok ? 'ELKE DAG HAALBAAR' : 'NIET ELKE DAG ZEKER'}</Chip>}
      charging={CHARGING_TEXT.ja}
      onChangeCharging={onChangeCharging}
    >
      {plan.days.map((d, i) => {
        const strong = isBusiest(d);
        return (
          <Bar
            key={d.day}
            i={i}
            grow={grow}
            label={d.label}
            top={pct(d.share.worst)}
            fill={d.share.worst}
            color={STATUS_COLOR[d.status ?? 'haalbaar']}
            line={0.9}
            strong={strong}
            outlined={strong}
            srText={`${DAY_NAMES[d.day]}: ${Math.round(d.km)} km, ${pct(d.share.worst)} van de batterij${strong ? ', zwaarste dag' : ''}.`}
          />
        );
      })}
    </Shell>
  );
}

/** Zonder (zekere) thuislader: batterij op het einde van elke dag, laaddagen met een bliksem. */
function ChargingWeek({ plan, onChangeCharging, grow }) {
  const { week, charging } = plan;
  const chargeDays = week.days.filter((d) => d.charged).map((d) => DAY_NAMES[d.day]);
  const extraDays = week.days.filter((d) => d.extra).map((d) => DAY_NAMES[d.day]);
  const n = week.charges + week.extra;

  let sub = chargeDays.length ? `${week.planned ? 'Laden' : 'Voorstel: laden'} op ${listNl(chargeDays)}` : 'Geen laadbeurt nodig deze week';
  if (extraDays.length) sub += `, extra op ${listNl(extraDays)}`;

  let status = <Chip>± {n}× LADEN PER WEEK</Chip>;
  if (week.enRoute) status = <Chip color={STATUS_COLOR.laadstop}>ONDERWEG LADEN NODIG</Chip>;
  else if (week.extra) status = <Chip color={STATUS_COLOR.laadstop}>{week.extra}× EXTRA LADEN</Chip>;

  const compare =
    charging === 'onbekend' ? (
      <div className="flex items-center gap-2 px-3 py-2.5 short:py-1.5 bg-surface border border-line rounded-xl">
        <span className="size-2 rounded-full shrink-0" style={{ background: plan.daily.allDaysOk ? STATUS_COLOR.haalbaar : STATUS_COLOR.marge }} aria-hidden="true" />
        <p className="text-[13.5px] short:text-[12.5px]">
          {plan.daily.allDaysOk
            ? 'Met een laadpunt thuis: elke dag haalbaar, nooit onderweg laden.'
            : 'Met een laadpunt thuis vertrek je elke dag vol, al haal je niet elke dag alles zeker.'}
        </p>
      </div>
    ) : null;

  return (
    <Shell
      header={HEADER[charging]}
      title={`${Math.round(plan.weekKm)} km · ± ${n}× laden`}
      sub={sub}
      caption="BATTERIJ OP HET EINDE VAN DE DAG"
      colors={[
        [STATUS_COLOR.marge, 'ONDER 20 %'],
        [STATUS_COLOR.laadstop, 'EXTRA LADEN'],
      ]}
      legend={
        <>
          — LIJN = 10 % RESERVE · <IconBolt size={11} /> = LADEN
        </>
      }
      status={status}
      charging={CHARGING_TEXT[charging]}
      onChangeCharging={onChangeCharging}
      extra={compare}
    >
      {week.days.map((d, i) => {
        const color = d.extra ? STATUS_COLOR.laadstop : d.end < LOW_LEVEL ? STATUS_COLOR.marge : STATUS_COLOR.haalbaar;
        const strong = d.charged || d.extra;
        return (
          <Bar
            key={d.day}
            i={i}
            grow={grow}
            label={d.label}
            top={pct(d.end)}
            bolt={strong}
            fill={d.end}
            color={color}
            line={0.1}
            strong={strong}
            srText={`${DAY_NAMES[d.day]}: ${d.charged ? 'laden, ' : ''}${d.extra ? 'extra laden, ' : ''}${pct(d.end)} batterij op het einde van de dag.`}
          />
        );
      })}
    </Shell>
  );
}

/** Nog geen ingevulde vaste ritten. `todo`: aantal ritten zonder afstand (die tellen niet mee). */
function EmptyWeek({ onAddTrips, todo }) {
  return (
    <div className="flex flex-col gap-3 h-full px-5 pt-3.5">
      <p className="font-mono text-[10.5px] text-muted tracking-[0.09em]">JOUW WEEK</p>
      <p className="text-[24px] font-medium leading-tight">{todo ? 'Nog geen ingevulde ritten' : 'Nog geen vaste ritten'}</p>
      <p className="text-[14px] text-muted">
        {todo
          ? `Vul bij Mijn ritten de afstand en de dagen van je ${todo === 1 ? 'rit' : `${todo} ritten`} in. Dan toont Rangy hier je week.`
          : 'Geef bij Mijn ritten aan op welke dagen je een rit maakt. Dan toont Rangy hier je week.'}
      </p>
      <button type="button" className="self-start font-mono text-[11px] font-semibold tracking-[0.07em] underline underline-offset-2 min-h-8" onClick={onAddTrips}>
        NAAR MIJN RITTEN
      </button>
    </div>
  );
}
