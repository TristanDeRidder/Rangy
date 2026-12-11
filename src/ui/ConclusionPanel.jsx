import { HintButton } from './HintDialog.jsx';
import { compass, windKmh } from './Controls.jsx';
import { IconArrow } from './icons.jsx';
import { btnPrimary, card, eyebrow, mono } from './cls.js';
import { STATUS_COLOR, STATUS_LABEL } from '../scene/shared/theme.js';
import { compareGuess, compareScaleKm, factorImpacts, tripRows, round10, FACTOR_REF } from '../scenario/verdict.js';

const name = 'font-mono text-[12px] font-semibold tracking-[0.08em]';
const sub = 'font-mono text-[11px] text-muted tracking-[0.06em]';
const rowLine = 'py-3 border-b border-line last:border-b-0';

/** Label in de kleur van de status; "todo" (nog in te vullen) in grijs. */
function Chip({ tone, children }) {
  return (
    <span className="shrink-0 px-1.5 py-0.5 font-mono text-[10px] font-semibold tracking-wider whitespace-nowrap" style={{ background: STATUS_COLOR[tone] ?? '#e6e6e6' }}>
      {children}
    </span>
  );
}

/** Balk op de schaal 0 … scaleKm. `from`/`to` in km; `mark` = streepje (bv. het midden van de marge). */
function Bar({ from = 0, to, soft, mark, scaleKm, color }) {
  const pct = (km) => `${Math.min(100, (km / scaleKm) * 100)}%`;
  return (
    <div className="relative h-2 rounded-xs bg-[#e6e6e6] overflow-hidden" aria-hidden="true">
      {soft != null && <div className="absolute inset-y-0 left-0 rounded-xs opacity-45" style={{ width: pct(soft), background: color }} />}
      <div className="absolute inset-y-0 rounded-xs" style={{ left: pct(from), width: `calc(${pct(to)} - ${pct(from)})`, background: color }} />
      {mark != null && <div className="absolute inset-y-0 w-[1.5px] bg-ink" style={{ left: pct(mark) }} />}
    </div>
  );
}

/**
 * Jouw inschatting (uit het welkom) naast die van Rangy, op dezelfde schaal.
 * Met een gekozen temperatuur zegt de tekst "met jouw instellingen" in plaats van "vandaag" (walkthrough #7).
 */
function Compare({ plan, weather, guessKm }) {
  const today = weather?.mode !== 'chosen';
  const { rangeKm } = plan;
  const low = round10(rangeKm.safe);
  const high = round10(rangeKm.high);
  const scaleKm = compareScaleKm(guessKm, rangeKm);
  const cmp = compareGuess(guessKm, rangeKm, today);
  return (
    <section className={`${card} px-4`} aria-label="Jouw inschatting tegenover Rangy">
      {cmp && (
        <div className={`flex flex-col gap-2 ${rowLine}`}>
          <div className="flex justify-between items-center gap-3">
            <span className="flex flex-col gap-0.5">
              <span className={name}>JIJ DACHT</span>
              <span className={sub}>JOUW INSCHATTING BIJ DE START</span>
            </span>
            <span className={name}>{guessKm} KM</span>
          </div>
          <Bar to={guessKm} scaleKm={scaleKm} color="var(--color-ink)" />
        </div>
      )}
      <div className={`flex flex-col gap-2 ${rowLine}`}>
        <div className="flex justify-between items-center gap-3">
          <span className="flex flex-col gap-0.5">
            <span className={name}>RANGY SCHAT</span>
            <span className={sub}>
              {today ? `VANDAAG · ${plan.inputs.tempC} °C · ${Math.round(plan.mix.snel * 100)} % SNELWEG` : `JOUW INSTELLINGEN · ${plan.inputs.tempC} °C`}
            </span>
          </span>
          <span className={name}>
            {low}–{high} KM
          </span>
        </div>
        <Bar to={rangeKm.safe} soft={rangeKm.high} mark={rangeKm.mid} scaleKm={scaleKm} color="var(--color-reach)" />
      </div>
      <div className={`flex justify-between ${sub} pt-2 pb-3 border-b border-line`} aria-hidden="true">
        <span>0</span>
        <span>{scaleKm / 2}</span>
        <span>{scaleKm} KM</span>
      </div>
      <p className={`py-3 ${cmp ? 'text-[15px] leading-[1.35] font-medium' : 'text-[13.5px] leading-[1.35] text-muted'}`}>
        {cmp ? cmp.text : 'Je gaf bij de start geen eigen inschatting.'}
      </p>
    </section>
  );
}

const FACTOR_TEXT = {
  temperatuur: (i) => ({ title: 'TEMPERATUUR', value: `${i.tempC} °C · TEGENOVER ${FACTOR_REF.tempC} °C` }),
  snelheid: (i) => ({ title: 'SNELHEID OP DE SNELWEG', value: `${i.speedKmh} KM/H · TEGENOVER ${FACTOR_REF.speedKmh} KM/H` }),
  wind: (i) => ({ title: 'WIND', value: `${windKmh(i.wind)} KM/U · ${compass(i.wind.fromDeg)} · TEGENOVER WINDSTIL` }),
};

/** Wat elke omstandigheid kost of oplevert op het grote getal (zie factorImpacts). */
function Factors({ plan, onHint }) {
  const rows = factorImpacts(plan);
  const maxAbs = Math.max(...rows.map((r) => Math.abs(r.km)), 1);
  const biggest = rows[0]?.km > 0 ? rows[0].id : null;
  return (
    <section className={`${card} px-4`} aria-labelledby="waarom-titel">
      {rows.map((r) => {
        const t = FACTOR_TEXT[r.id](plan.inputs);
        const cost = r.km > 0;
        const small = Math.abs(r.km) < 5;
        const label = small ? 'WEINIG INVLOED' : cost ? `KOST ± ${r.km} KM` : `LEVERT ± ${-r.km} KM OP`;
        const color = small || !cost ? STATUS_COLOR.haalbaar : r.id === biggest ? STATUS_COLOR.laadstop : STATUS_COLOR.marge;
        return (
          <div key={r.id} className={`flex flex-col gap-2 ${rowLine}`}>
            <div className="flex justify-between items-center gap-3">
              <span className="flex flex-col gap-0.5 min-w-0">
                <span className={name}>{t.title}</span>
                <span className={sub}>{t.value}</span>
              </span>
              <span className="flex items-center gap-1.5 shrink-0">
                <span className="font-mono text-[10.5px] font-medium tracking-[0.06em]">{label}</span>
                <HintButton topic={r.id} onHint={onHint} />
              </span>
            </div>
            <div className="h-1.5 rounded-xs bg-[#e6e6e6] overflow-hidden" aria-hidden="true">
              <div className="h-full rounded-xs" style={{ width: `${(Math.abs(r.km) / maxAbs) * 100}%`, background: color }} />
            </div>
          </div>
        );
      })}
    </section>
  );
}

/**
 * Conclusie: de afsluiter, bereikbaar met de knop "Conclusie" op het overzicht.
 *  1. jouw inschatting (welkom) tegenover die van Rangy
 *  2. wat dit betekent voor je ritten (zelfde status als de baan en de week)
 *  3. waarom: wat elke omstandigheid kost tegenover een referentie
 *  4. hoe Rangy rekent, met een link naar de Uitleg
 * Rekent zelf niets: alles komt uit het plan (zie scenario/verdict.js).
 * @param {{ plan: import('../scenario/types.js').Plan, guessKm: number|null, onHint: Function, onExplain: Function }} props
 */
export default function ConclusionPanel({ plan, weather, guessKm, onHint, onExplain }) {
  const rows = tripRows(plan);
  return (
    <div className="flex flex-col gap-4.5">
      <h3 className={eyebrow}>{guessKm != null ? 'JOUW INSCHATTING TEGENOVER RANGY' : 'DE INSCHATTING VAN RANGY'}</h3>
      <p className="flex items-baseline gap-2" aria-label={`Rangy schat ${round10(plan.rangeKm.mid)} kilometer`}>
        <span className="font-doto font-black text-[72px] leading-17 tracking-[-2px]" aria-hidden="true">{round10(plan.rangeKm.mid)}</span>
        <span className="font-mono text-[14px] font-semibold tracking-[0.08em]" aria-hidden="true">KM</span>
      </p>
      <Compare plan={plan} weather={weather} guessKm={guessKm} />

      <h3 className={eyebrow}>WAT DIT BETEKENT VOOR JOUW RITTEN</h3>
      {rows.length ? (
        <section className={`${card} px-4`}>
          {rows.map((r) => (
            <div key={r.id} className={`flex justify-between items-start gap-3 ${rowLine}`}>
              <span className="flex flex-col gap-0.5 min-w-0">
                <span className={name}>{r.title.toUpperCase()}</span>
                <span className={sub}>{r.sub.toUpperCase()}</span>
              </span>
              {r.status && <Chip tone={r.status}>{STATUS_LABEL[r.status].toUpperCase()}</Chip>}
              {r.chip && <Chip tone={r.chip.tone}>{r.chip.text.toUpperCase()}</Chip>}
            </div>
          ))}
        </section>
      ) : (
        <p className="text-[13.5px] text-muted">Voeg je ritten toe om te zien wat je haalt.</p>
      )}

      <h3 id="waarom-titel" className={eyebrow}>WAAROM DIT RESULTAAT</h3>
      <Factors plan={plan} onHint={onHint} />

      <section className="flex flex-col gap-2 p-4 rounded-2xl bg-[#efefef]">
        <h3 className={`${mono} text-[12px] font-semibold`}>HOE RANGY DIT BEREKENT</h3>
        <p className="text-[13px] leading-[1.4] text-[#4a4a4a]">
          Een inschatting met testdata van een Tesla Model Y Standard RWD (60 kWh){' '}
          {weather?.mode === 'chosen' ? 'met jouw temperatuur en de wind van vandaag' : `en het weer van vandaag in ${weather?.place ?? 'Gent'}`}. Rangy staat los van Tesla. Volg onderweg het
          bereik dat je wagen zelf aangeeft.
        </p>
        <button type="button" className="self-start min-h-9 font-mono text-[11px] font-semibold tracking-[0.08em] underline underline-offset-3" onClick={onExplain}>
          HOE REKENT RANGY? →
        </button>
      </section>
    </div>
  );
}

/** Knoppen onderaan de Conclusie: terug naar het overzicht, of je ritten aanpassen. */
export function ConclusionFooter({ onDone, onTrips }) {
  return (
    <>
      <button type="button" className={`${btnPrimary} justify-between px-5`} onClick={onDone}>
        <span>NAAR OVERZICHT</span>
        <IconArrow />
      </button>
      <button
        type="button"
        className="w-full h-12 px-5 rounded-3xl border border-ink bg-surface flex items-center justify-between font-mono text-[12px] font-semibold tracking-[0.12em]"
        onClick={onTrips}
      >
        <span>RITTEN AANPASSEN</span>
        <IconArrow />
      </button>
    </>
  );
}
