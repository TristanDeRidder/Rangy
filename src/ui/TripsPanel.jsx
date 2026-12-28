import { Fragment, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { STATUS_COLOR, STATUS_LABEL } from '../scene/shared/theme.js';
import { DAYS, isComplete } from '../scenario/trips.js';
import { KG_PER_PASSENGER, KG_PER_BAG, MAX_PASSENGERS, MAX_BAGS, extraKgOf } from '../scenario/vehicle.js';
import { placeOf } from '../route/municipalities.js';
import PlaceSearch from './PlaceSearch.jsx';
import DayChips from './DayChips.jsx';
import Stepper from './Stepper.jsx';
import Switch from './Switch.jsx';
import { HintButton } from './HintDialog.jsx';
import { IconChevronDown, IconLock } from './icons.jsx';
import { useHeightTransition } from './motion.jsx';
import { btnPrimary, eyebrow } from './cls.js';

const round10 = (km) => Math.round(km / 10) * 10;
const label = 'font-mono text-[10.5px] text-muted tracking-[0.1em]';
const link = 'min-h-8 font-mono text-[10.5px] font-semibold tracking-[0.05em] underline underline-offset-2';
const NAMES = ['maandag', 'dinsdag', 'woensdag', 'donderdag', 'vrijdag', 'zaterdag', 'zondag'];
const listNl = (items) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} en ${items.at(-1)}`);

/** "MA–VR" voor opeenvolgende dagen, anders "DI, DO". */
function daysText(days) {
  if (!days.length) return 'AF EN TOE';
  const runs = [];
  for (const d of days) {
    const last = runs.at(-1);
    if (last && d === last[1] + 1) last[1] = d;
    else runs.push([d, d]);
  }
  return runs.map(([a, b]) => (b - a >= 2 ? `${DAYS[a]}–${DAYS[b]}` : a === b ? DAYS[a] : `${DAYS[a]}, ${DAYS[b]}`)).join(', ');
}

// Thuis een laadpunt: JA of NEE. Nog niets gekozen ('onbekend') = rekenen zonder thuislader, geen knop ingedrukt.
const CHARGING = [
  { id: 'ja', label: 'JA', text: 'thuis laden' },
  { id: 'nee', label: 'NEE', text: 'niet thuis laden' },
];
// niets gekozen: Rangy rekent zonder laadpunt thuis, en zegt dat ook (testronde #13)
const CHARGING_NONE = 'rekent zonder laadpunt thuis';

/**
 * Mijn ritten: "Jouw situatie" bovenaan, daaronder de ritten als uitklapmenu (één tegelijk open),
 * van licht naar zwaar, met de grenzen van het zekere en het mogelijke bereik ertussen.
 * Ritten zonder afstand staan onderaan als "nog in te vullen": ze tellen nog niet mee (walkthrough #3).
 * Alles blijft op het toestel (zie scenario/storage.js).
 * @param {{ open?: boolean, plan: object, trips: object[], situation: object, actions: object, focus?: string|null, onHint?: Function }} props
 *        open: of het paneel open staat; de volgorde wordt alleen bij het openen bepaald
 *        focus: wat bij het openen al open staat, 'situatie' of het id van een rit
 *        onHint: opent de "?" (bv. uitleg bij de mix van wegen)
 */
export default function TripsPanel({ open = true, plan, trips, situation, actions, focus, onHint }) {
  const [openId, setOpenId] = useState(focus ?? null);
  // welke ritten net open- of dichtklapten: hun pijltje draait mee (animatie 5)
  const [changed, setChanged] = useState([]);
  const toggle = (id) => {
    setChanged([openId, id]);
    setOpenId((cur) => (cur === id ? null : id));
  };
  const stats = plan.tripStats;
  // volgorde van licht naar zwaar, maar alleen bepaald bij het openen van Mijn ritten (walkthrough #13):
  // zolang het paneel open is, blijft elke rit op zijn plaats, ook na het dichtklappen of aanpassen.
  // Wat je veranderde, staat bij het volgende openen op zijn nieuwe plaats.
  // ook de groep (ingevuld of nog in te vullen) wordt alleen dan bepaald: een rit die je net invult, blijft staan
  const sortIds = () => {
    const done = trips.filter(isComplete).sort((a, b) => stats[a.id].share.worst - stats[b.id].share.worst);
    return { ids: done.map((t) => t.id), todo: trips.filter((t) => !isComplete(t)).map((t) => t.id) };
  };
  const [order, setOrder] = useState(sortIds);
  // vóór het tekenen, zodat de oude volgorde niet even zichtbaar is terwijl het paneel binnenschuift
  useLayoutEffect(() => {
    if (open) setOrder(sortIds());
  }, [open]); // eslint-disable-line react-hooks/exhaustive-deps
  const byId = Object.fromEntries(trips.map((t) => [t.id, t]));
  const known = new Set([...order.ids, ...order.todo]);
  const fresh = trips.filter((t) => !known.has(t.id));
  const sorted = [...order.ids.filter((id) => byId[id]).map((id) => byId[id]), ...fresh.filter(isComplete)];
  const todoTrips = [...order.todo.filter((id) => byId[id]).map((id) => byId[id]), ...fresh.filter((t) => !isComplete(t))];
  const hasWeekly = trips.some((t) => t.days.length && isComplete(t));
  // de volgorde blijft staan, maar kop en teller tellen meteen mee: een net ingevulde rit is niet meer "nog in te vullen" (testronde #2)
  const todoCount = todoTrips.filter((t) => !isComplete(t)).length;

  /** Nieuwe rit met de naam die net ingevuld is, meteen open om aan te vullen (#28). */
  const add = (name) => {
    const t = actions.addTrip({ name, km: 0, days: [] });
    setChanged([openId, t.id]);
    setOpenId(t.id);
  };
  const item = (t) => (
    <TripItem key={t.id} trip={t} stat={stats[t.id]} open={openId === t.id} flip={changed.includes(t.id)} onToggle={() => toggle(t.id)} hasHome={situation.home != null} actions={actions} />
  );

  let shownSafe = false;
  let shownHigh = false;
  const cut = (key, text) => (
    <li key={key} className="flex items-center gap-2.5 pl-0.5 font-mono text-[10px] font-semibold tracking-widest" aria-hidden="true">
      <span className="size-3.5 bg-reach shrink-0 relative z-1" />
      <span className="flex-1 border-t-[1.5px] border-dashed border-reach" />
      {text}
    </li>
  );
  const safeText = `ZEKER BEREIK · ${round10(plan.rangeKm.safe)} KM`;
  const highText = `MOGELIJK BEREIK · ${round10(plan.rangeKm.high)} KM`;

  return (
    <>
      <Situation
        open={openId === 'situatie'}
        onToggle={() => toggle('situatie')}
        situation={situation}
        suggested={plan.week?.suggested ?? []}
        actions={actions}
      />

      <p className="text-[14px] leading-5">Kies een rit om hem aan te passen.</p>
      {/* "?" bij de mix: wat de standaardmix of jouw mix is (onderwerp "mix" in uitleg.json) */}
      <p className={`${eyebrow} flex flex-wrap items-center gap-x-1.5`}>
        <span>GRENZEN: {hasWeekly ? 'JOUW MIX' : 'STANDAARDMIX'}</span>
        {onHint && <HintButton topic="mix" onHint={onHint} light />}
        <span>· {plan.inputs.tempC} °C</span>
      </p>

      <ol className="relative flex flex-col gap-3.5 before:absolute before:left-[8.5px] before:top-3 before:bottom-5.5 before:border-l before:border-dashed before:border-ink">
        {sorted.map((t) => {
          const st = stats[t.id];
          const before = [];
          if (!shownSafe && st.status !== 'haalbaar') {
            shownSafe = true;
            before.push(cut('safe', safeText));
          }
          if (!shownHigh && st.status === 'laadstop') {
            shownHigh = true;
            before.push(cut('high', highText));
          }
          return (
            <Fragment key={t.id}>
              {before}
              {item(t)}
            </Fragment>
          );
        })}
        {!shownSafe && cut('safe', safeText)}
        {!shownHigh && cut('high', highText)}
        {todoCount > 0 && (
          // Scheiding: een nieuwe groep, bewust anders dan de groene stippellijnen van het bereik.
          <li className="flex flex-col gap-1.5 pl-8 pt-3.5 pb-0.5">
            <span className="flex items-center gap-2.5 font-mono text-[11px] font-semibold tracking-widest">
              NOG IN TE VULLEN · {todoCount}
              <span className="h-[1.5px] flex-1 bg-ink" aria-hidden="true" />
            </span>
            <span className="text-[13px] text-muted">
              {todoCount === 1 ? 'Telt' : 'Tellen'} nog niet mee tot je een afstand invult.
            </span>
          </li>
        )}
        {todoTrips.map(item)}
        <AddTrip onAdd={add} />
      </ol>

      {trips.length > 0 && <ClearAll onClear={actions.clearTrips} />}
    </>
  );
}

/**
 * Rondje met pijltje, zelfde als bij Omstandigheden: na de gebruikerstest hebben Jouw situatie en elke rit
 * dezelfde kaart als de balk Omstandigheden, zodat gebruikers één aantikbaar element leren herkennen.
 * Pijltje naar beneden = klapt naar beneden open; open draait het naar boven (350 ms).
 * `flip`: het rondje is net nieuw getekend door het open- of dichtklappen (rit): draai dan vanuit de vorige stand.
 */
const ToggleCircle = ({ open, flip = false }) => (
  <span className="size-9 shrink-0 rounded-full bg-[#efefef] grid place-items-center">
    <span className={`flex transition-[rotate] duration-350 ease-soft ${open ? 'rotate-180' : ''} ${flip ? (open ? 'animate-chev-open' : 'animate-chev-close') : ''}`}>
      <IconChevronDown />
    </span>
  </span>
);

/**
 * "+ Rit toevoegen": eerst de naam (#28), dan komt de rit erbij, open om de afstand en de dagen in te vullen.
 * Enter of TOEVOEGEN voegt toe; Escape of een leeg veld verlaten annuleert.
 * Escape in het veld sluit enkel het veld (niet het paneel) en zet de focus terug op "+ Rit toevoegen".
 * Staat het veld niet open, dan sluit Escape zoals altijd het paneel.
 */
function AddTrip({ onAdd }) {
  const [editing, setEditing] = useState(false);
  const [name, setName] = useState('');
  const btnRef = useRef(null);
  const refocus = useRef(false);
  useEffect(() => {
    if (!editing && refocus.current) {
      refocus.current = false;
      btnRef.current?.focus();
    }
  }, [editing]);
  const close = () => {
    setEditing(false);
    setName('');
  };
  const onKeyDown = (e) => {
    if (e.key !== 'Escape') return;
    e.stopPropagation(); // anders sluit Panel (luistert op window) meteen mee
    refocus.current = true;
    close();
  };
  const submit = (e) => {
    e.preventDefault();
    const n = name.trim();
    if (!n) return;
    onAdd(n);
    close();
  };
  return (
    <li className="flex items-center gap-3.5">
      <span className="size-4.5 shrink-0 rounded-full border-[1.5px] border-ink border-dashed bg-white relative z-1" aria-hidden="true" />
      {editing ? (
        <form className="flex-1 min-w-0 flex items-center gap-2" onSubmit={submit}>
          <label className="sr-only" htmlFor="nieuwe-rit">Naam van de nieuwe rit</label>
          <input
            id="nieuwe-rit"
            autoFocus
            className="flex-1 min-w-0 h-11 px-3 rounded-xl border border-ink bg-surface font-mono text-[16px] font-semibold tracking-[0.06em] uppercase outline-none placeholder:normal-case placeholder:font-normal placeholder:tracking-normal placeholder:text-muted"
            placeholder="Bv. Werk"
            value={name}
            onChange={(e) => setName(e.target.value)}
            onKeyDown={onKeyDown}
            onBlur={() => !name.trim() && close()}
          />
          <button type="submit" disabled={!name.trim()} className="h-11 px-4 rounded-3xl bg-ink text-white font-mono text-[11px] font-semibold tracking-[0.08em] disabled:opacity-40">
            TOEVOEGEN
          </button>
        </form>
      ) : (
        <button ref={btnRef} type="button" className="min-h-11 font-mono text-[12px] font-semibold tracking-[0.08em]" onClick={() => setEditing(true)}>
          + RIT TOEVOEGEN
        </button>
      )}
    </li>
  );
}

/** "Jouw situatie": thuisgemeente, laden (en laaddagen of voorverwarmen). */
function Situation({ open, onToggle, situation, suggested, actions }) {
  const home = placeOf(situation.home, situation.homePart);
  const charging = CHARGING.find((c) => c.id === situation.charging);
  const summary = [home?.name ?? 'Nog geen gemeente', charging?.text ?? CHARGING_NONE, situation.preheat ? 'voorverwarmen' : null].filter(Boolean).join(' · ');
  const [homeStatus, setHomeStatus] = useState(null);
  const ref = useHeightTransition(open);

  const chooseHome = async ({ nis, part }) => {
    setHomeStatus('Routes worden opnieuw berekend…');
    const results = await actions.setHome(nis, part);
    const failed = results.filter((r) => !r.ok);
    setHomeStatus(failed.length ? `${failed.length} route(s) lukten niet: ${failed[0].error}` : null);
  };

  return (
    <section ref={ref} className={`rounded-2xl bg-surface border transition-[border-color] duration-350 ease-soft ${open ? 'border-ink' : 'border-line'}`}>
      <button type="button" className="flex items-center gap-3 w-full py-3 pr-3 pl-4 text-left" aria-expanded={open} aria-controls="jouw-situatie" onClick={onToggle}>
        <span className="flex-1 min-w-0 flex flex-col gap-0.75">
          <span className={label}>JOUW SITUATIE</span>
          <span className="text-[14.5px] font-medium truncate">{summary}</span>
        </span>
        <ToggleCircle open={open} />
      </button>
      {open && (
        <div id="jouw-situatie" className="flex flex-col gap-3.5 px-3.5 pb-4 animate-fade-in">
          <div className="flex flex-col gap-1">
            <PlaceSearch label="VERTREK VANAF" value={situation.home} part={situation.homePart} onSelect={chooseHome} placeholder="Je gemeente" />
            <p className="text-[12.5px] text-muted leading-[1.35]" role="status">
              {homeStatus ?? 'Gemeente of deelgemeente. Rangy rekent ritten van hier naar hun bestemming.'}
            </p>
          </div>

          <div className="flex flex-col gap-1.5">
            <p id="laden-label" className={label}>HEB JE THUIS EEN LAADPUNT?</p>
            <div className="flex gap-1.5" role="group" aria-labelledby="laden-label">
              {CHARGING.map((c) => (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={situation.charging === c.id}
                  className="h-9 w-16 px-1.5 rounded-full border border-ink font-mono text-[10.5px] tracking-[0.04em] aria-pressed:bg-ink aria-pressed:text-white aria-pressed:font-semibold"
                  onClick={() => actions.setSituation({ charging: c.id })}
                >
                  {c.label}
                </button>
              ))}
            </div>
          </div>

          {situation.charging === 'ja' ? (
            <div className="flex items-center gap-3">
              <div className="flex-1 flex flex-col gap-0.75">
                <p id="voorverwarmen-label" className="font-mono text-[11.5px] tracking-[0.07em]">VOORVERWARMEN AAN DE LADER</p>
                <p className="text-[12.5px] text-muted leading-[1.35]">Spaart in de winter, vooral bij korte ritten. Alleen met een laadpunt thuis.</p>
              </div>
              <Switch checked={situation.preheat} onChange={(preheat) => actions.setSituation({ preheat })} label="Voorverwarmen aan de lader" />
            </div>
          ) : (
            <div className="flex flex-col gap-1.5">
              <p className={label}>OP WELKE DAGEN ZOU JE LADEN?</p>
              <DayChips value={situation.chargeDays} onChange={(chargeDays) => actions.setSituation({ chargeDays })} label="Laaddagen" suggested={suggested} />
              <p className="text-[12.5px] text-muted leading-[1.35]">
                {situation.chargeDays.length
                  ? 'Je vertrekt op die dagen met 90 %. Volstaat dat niet, dan toont de week een extra laadbeurt.'
                  : suggested.length
                    ? `Nog geen dag gekozen: Rangy stelt ${listNl(suggested.map((d) => NAMES[d]))} voor.`
                    : 'Nog geen dag gekozen. Met vaste ritten stelt Rangy laaddagen voor.'}
              </p>
            </div>
          )}
        </div>
      )}
    </section>
  );
}

/**
 * Eén rit: ingeklapt een regel, uitgeklapt alle velden.
 * Animatie 5: de kaart groeit (350 ms) en de ritten eronder schuiven mee, de velden komen binnen, het pijltje draait.
 */
function TripItem({ trip, stat, open, flip, onToggle, hasHome, actions }) {
  const ref = useHeightTransition(open);
  const dest = placeOf(trip.dest, trip.destPart);
  const weekly = trip.days.length > 0;
  const todo = !isComplete(trip);
  const showStatus = todo || !weekly || stat.status !== 'haalbaar';
  let sub = weekly
    ? `${dest ? `→ ${dest.name.toUpperCase()}` : 'ZELF INGEGEVEN'} · ${Math.round(trip.km)} KM · ${daysText(trip.days)}`
    : `${Math.round(stat.distanceKm)} KM · AF EN TOE`;
  if (todo) sub = weekly ? daysText(trip.days) : 'AF EN TOE';

  return (
    <li ref={ref} className="flex gap-3.5 items-start">
      <span
        className={`size-4.5 shrink-0 rounded-full border-[1.5px] border-ink relative z-1 transition-[margin] duration-350 ease-soft ${
          todo ? 'border-dashed bg-white' : 'bg-[radial-gradient(circle,var(--color-ink)_0_4px,#fff_4.5px)]'
        } ${open ? 'mt-3.5' : 'mt-5.25'}`}
        aria-hidden="true"
      />
      {open ? (
        <TripEditor trip={trip} flip={flip} onToggle={onToggle} hasHome={hasHome} actions={actions} />
      ) : (
        <button
          type="button"
          className="flex-1 min-w-0 flex items-center gap-3 py-3 pr-3 pl-4 text-left bg-surface border border-line rounded-2xl"
          aria-expanded={false}
          onClick={onToggle}
        >
          <span className="flex-1 min-w-0 flex flex-col gap-1">
            <span className="font-mono text-[13px] font-semibold tracking-[0.09em] truncate">{trip.name.toUpperCase()}</span>
            <span className="flex items-center gap-2 min-w-0">
              {showStatus && (
                <span className="shrink-0 px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider" style={{ background: todo ? '#e6e6e6' : STATUS_COLOR[stat.status] }}>
                  {todo ? 'NOG IN TE VULLEN' : STATUS_LABEL[stat.status].toUpperCase()}
                </span>
              )}
              <span className="font-mono text-[11px] text-muted tracking-[0.04em] truncate">{sub}</span>
            </span>
          </span>
          <ToggleCircle open={false} flip={flip} />
        </button>
      )}
    </li>
  );
}

function TripEditor({ trip, flip, onToggle, hasHome, actions }) {
  const update = (patch) => actions.updateTrip(trip.id, patch);
  const extraKg = extraKgOf(trip.load);

  return (
    <div className="flex-1 min-w-0 flex flex-col gap-3.5 pt-3 pb-3.5 pr-3 pl-4 bg-surface border border-ink rounded-2xl [&>*:not(:first-child)]:animate-fade-in">
      <div className="flex items-center gap-2.5">
        <label className="sr-only" htmlFor={`naam-${trip.id}`}>Naam van de rit</label>
        <input
          id={`naam-${trip.id}`}
          className="flex-1 min-w-0 h-8 bg-transparent border-b border-dashed border-ink font-mono text-[16px] font-semibold tracking-[0.06em] uppercase outline-none"
          value={trip.name}
          onChange={(e) => update({ name: e.target.value })}
        />
        <button type="button" className="shrink-0" aria-expanded={true} aria-label={`${trip.name} sluiten`} onClick={onToggle}>
          <ToggleCircle open flip={flip} />
        </button>
      </div>

      <DistanceField trip={trip} hasHome={hasHome} actions={actions} />

      <div className="flex items-center gap-3">
        <div className="flex-1 flex flex-col gap-0.75">
          <p className="font-mono text-[11px] font-medium tracking-[0.07em]">HEEN EN TERUG</p>
          <p className="text-[12.5px] text-muted leading-[1.35]">Zet uit voor een rit in één richting, bv. op vakantie.</p>
        </div>
        <Switch checked={trip.roundTrip} onChange={(roundTrip) => update({ roundTrip })} label="Heen en terug" />
      </div>

      <DaysField trip={trip} actions={actions} />

      <div className="flex flex-col gap-0.5 pt-3">
        <div className="flex justify-between font-mono text-[10.5px]">
          <span className="text-muted tracking-widest">LADING VOOR DEZE RIT</span>
          <span className="font-semibold tracking-wider">{extraKg ? `BESTUURDER + ${extraKg} KG` : 'ALLEEN DE BESTUURDER'}</span>
        </div>
        <Stepper
          id={`passagiers-${trip.id}`}
          label="PASSAGIERS"
          item="passagier"
          hint={`+${KG_PER_PASSENGER} KG`}
          value={trip.load.passengers}
          max={MAX_PASSENGERS}
          onChange={(passengers) => update({ load: { ...trip.load, passengers } })}
        />
        <Stepper
          id={`bagage-${trip.id}`}
          label="BAGAGE"
          item="stuk bagage"
          hint={`+${KG_PER_BAG} KG`}
          value={trip.load.bags}
          max={MAX_BAGS}
          onChange={(bags) => update({ load: { ...trip.load, bags } })}
        />
      </div>

      <button type="button" className="self-start min-h-8 font-mono text-[11px] font-semibold tracking-[0.07em] underline underline-offset-2 text-[#bf3333]" onClick={() => actions.removeTrip(trip.id)}>
        RIT VERWIJDEREN
      </button>
    </div>
  );
}

/** Alles wissen, met een bevestiging op dezelfde plek (geen pop-up). */
function ClearAll({ onClear }) {
  const [ask, setAsk] = useState(false);
  const red = 'min-h-11 font-mono text-[11px] font-semibold tracking-[0.07em] underline underline-offset-2 text-[#bf3333]';
  return ask ? (
    <p className="flex items-center gap-4" role="group" aria-label="Alle ritten wissen?">
      <span className="font-mono text-[11px] tracking-[0.06em]">ALLE RITTEN WISSEN?</span>
      <button type="button" className={red} onClick={onClear}>JA, WISSEN</button>
      <button type="button" className="min-h-11 font-mono text-[11px] font-semibold tracking-[0.07em] underline underline-offset-2" onClick={() => setAsk(false)}>
        ANNULEREN
      </button>
    </p>
  ) : (
    <button type="button" className={`self-start ${red}`} onClick={() => setAsk(true)}>ALLES WISSEN</button>
  );
}

export function TripsFooter({ onDone }) {
  return (
    <>
      <button type="button" className={`${btnPrimary} justify-center`} onClick={onDone}>TOON OP DE BAAN</button>
    </>
  );
}

/**
 * Afstand van een rit: een bestemming (route vanaf de thuisgemeente) of zelf ingegeven km.
 * Gedeeld door de rit in Mijn ritten en het welkom (stap 4). Zonder thuisgemeente meteen "zelf ingeven".
 * @param {{ trip: object, hasHome: boolean, actions: object }} props
 */
export function DistanceField({ trip, hasHome, actions }) {
  const [manual, setManual] = useState(!trip.dest && (trip.km > 0 || !hasHome));
  const [routeMsg, setRouteMsg] = useState(null);
  const update = (patch) => actions.updateTrip(trip.id, patch);
  const dest = placeOf(trip.dest, trip.destPart);

  const chooseDest = async (place) => {
    setRouteMsg('Route berekenen…');
    const r = await actions.routeTrip(trip.id, place);
    setRouteMsg(r.ok ? null : r.error);
  };
  // niet gevonden (bv. in het buitenland): meteen naar zelf ingeven
  const toManual = () => {
    setManual(true);
    requestAnimationFrame(() => document.getElementById(`km-${trip.id}`)?.focus());
  };

  return manual ? (
    <div className="flex flex-col gap-1.5">
      <label htmlFor={`km-${trip.id}`} className={label}>AFSTAND IN ÉÉN RICHTING</label>
      <div className="flex items-center gap-2 h-11 px-3 rounded-xl border border-ink">
        <input
          id={`km-${trip.id}`}
          type="number"
          inputMode="numeric"
          min="0"
          className="flex-1 min-w-0 bg-transparent font-mono text-[16px] font-semibold outline-none [appearance:textfield] [&::-webkit-inner-spin-button]:appearance-none"
          value={trip.km || ''}
          onChange={(e) => update({ km: Math.max(0, Number(e.target.value) || 0), dest: null, segments: null })}
        />
        <span className="font-mono text-[11px] text-muted" aria-hidden="true">KM</span>
      </div>
      <p className="flex flex-wrap items-center gap-x-1.5 font-mono text-[10.5px] tracking-[0.04em]">
        <span className="font-medium">ZONDER ROUTE: STANDAARDMIX</span>
        <button type="button" className={link} onClick={() => setManual(false)}>BESTEMMING KIEZEN</button>
      </p>
    </div>
  ) : (
    <div className="flex flex-col gap-1.5">
      <PlaceSearch
        label="BESTEMMING"
        value={trip.dest}
        part={trip.destPart}
        onSelect={chooseDest}
        notFound={{ text: 'Ligt je bestemming in het buitenland, geef de afstand dan zelf in.', action: 'AFSTAND ZELF INGEVEN', onAction: toManual }}
        disabled={!hasHome}
        placeholder={hasHome ? 'Gemeente' : 'Kies eerst je thuisgemeente'}
      />
      <p className="flex flex-wrap items-center gap-x-1.5 font-mono text-[10.5px] tracking-[0.04em]" role="status">
        <span className={`font-medium ${routeMsg && routeMsg !== 'Route berekenen…' ? 'text-[#bf3333]' : ''}`}>
          {routeMsg ?? (dest && trip.segments ? `${Math.round(trip.km)} KM IN ÉÉN RICHTING · VIA DE ROUTE` : hasHome ? 'NOG GEEN BESTEMMING' : 'Kies je thuisgemeente bij Jouw situatie')}
        </span>
        <button type="button" className={link} onClick={() => setManual(true)}>ZELF INGEVEN</button>
      </p>
    </div>
  );
}

/**
 * Dagen van een rit (elke week), of af en toe als er geen dag gekozen is.
 * required: in het welkom is minstens één dag nodig, dus daar geen "af en toe".
 * @param {{ trip: object, actions: object, required?: boolean }} props
 */
export function DaysField({ trip, actions, required = false }) {
  const update = (patch) => actions.updateTrip(trip.id, patch);
  return (
    <div className="flex flex-col gap-1.5">
      <p className={label}>DAGEN</p>
      <DayChips value={trip.days} onChange={(days) => update({ days })} label={`Dagen van ${trip.name}`} />
      {trip.days.length === 0 ? (
        !required && <p className="font-mono text-[10px] text-muted tracking-[0.04em]">RIT WORDT AF EN TOE GEMAAKT, ER ZIJN GEEN VASTE DAGEN GEKOZEN</p>
      ) : (
        <p className="font-mono text-[10px] text-muted tracking-[0.04em]">RIT WORDT GEMAAKT OP {daysText(trip.days).toUpperCase()}</p>
      )}
    </div>
  );
}
