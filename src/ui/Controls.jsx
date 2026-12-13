import Slider from './Slider.jsx';
import { HintButton } from './HintDialog.jsx';
import { IconChevronUp } from './icons.jsx';
import { card, eyebrow, mono } from './cls.js';
import { SPEED_TOLERANCE_KMH } from '../scenario/roads.js';

const TEMP_MARKS = [
  { value: 0, label: 'Winter' },
  { value: 20, label: 'Zomer' },
];

const note = 'font-mono text-[10.5px] text-muted tracking-[0.06em]';

const COMPASS = ['N', 'NO', 'O', 'ZO', 'Z', 'ZW', 'W', 'NW'];
/** Windrichting in woorden: waar de wind vandaan komt (zoals in het weerbericht). */
export const compass = (deg) => COMPASS[Math.round((((deg % 360) + 360) % 360) / 45) % 8];
export const windKmh = (wind) => Math.round(wind.speedMs * 3.6);

/** Korte samenvatting voor de ingeklapte balk (gsm), bv. "8 °C · 110 KM/U". De wind staat bij het resultaat. */
export function summaryOf(inputs) {
  return `${inputs.tempC} °C · ${inputs.speedKmh} KM/U`;
}

/**
 * Kleine toggle naast TEMPERATUUR: VANDAAG (weer van de thuisplaats) of GEKOZEN (met de slider).
 * Schuiven zet hem vanzelf op GEKOZEN; VANDAAG zet de temperatuur terug (walkthrough #7, #15).
 * Segmenten 24 px hoog: het minimum van WCAG 2.5.8.
 */
function TempToggle({ weather, onToday, onChosen }) {
  const seg = (on) =>
    `h-6 px-2.5 rounded-full font-mono text-[10.5px] tracking-[0.08em] ${on ? 'bg-ink text-white font-semibold' : 'text-ink disabled:text-muted'}`;
  const today = weather.mode === 'today';
  return (
    <span role="radiogroup" aria-label="Welke temperatuur" className="inline-flex p-0.5 ml-1 rounded-full border border-ink bg-surface">
      <button
        type="button"
        role="radio"
        aria-checked={today}
        className={seg(today)}
        disabled={!weather.ready}
        title={weather.ready ? `Weer van vandaag in ${weather.place}` : 'Geen weergegevens'}
        onClick={onToday}
      >
        VANDAAG
      </button>
      <button type="button" role="radio" aria-checked={!today} className={seg(!today)} onClick={onChosen}>
        GEKOZEN
      </button>
    </span>
  );
}

/**
 * De velden: snelheid op de snelweg en temperatuur (vandaag of gekozen). De wind van vandaag telt altijd mee
 * en staat bij het resultaat (zie Result).
 * @param {{ inputs: { speedKmh: number, tempC: number }, weather: { ready: boolean, place: string, mode: 'today'|'chosen' },
 *   setSpeedKmh: Function, setTempC: Function, backToToday: Function, onHint?: Function }} props
 */
function Fields({ inputs, weather, setSpeedKmh, setTempC, backToToday, onHint }) {
  const hint = (topic) => onHint && <HintButton topic={topic} onHint={onHint} />;
  const { speedKmh, tempC } = inputs;
  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <Slider
          id="snelheid"
          label="SNELHEID OP DE SNELWEG"
          hint={hint('snelheid')}
          valueLabel={`${speedKmh} KM/U`}
          min={70}
          max={130}
          step={1}
          value={speedKmh}
          onChange={setSpeedKmh}
          ends={['70', '130']}
        />
        <p className={note}>ANDERE WEGEN: SNELHEIDSLIMIET, ± {SPEED_TOLERANCE_KMH} KM/U</p>
      </div>

      <div className="flex flex-col gap-1">
        <Slider
          id="temperatuur"
          label="TEMPERATUUR"
          hint={
            <>
              {hint('temperatuur')}
              <TempToggle weather={weather} onToday={backToToday} onChosen={() => setTempC(tempC)} />
            </>
          }
          valueLabel={`${tempC} °C`}
          min={-10}
          max={30}
          step={1}
          value={tempC}
          onChange={setTempC}
          marks={TEMP_MARKS}
        />
        {weather.loading && weather.mode === 'today' && <p className={note}>WEER LADEN…</p>}
        {!weather.ready && !weather.loading && <p className={note}>GEEN WEER VAN VANDAAG: RANGY REKENT MET DEZE TEMPERATUUR EN ZONDER WIND</p>}
      </div>
    </div>
  );
}

/**
 * Omstandigheden.
 *  - variant "sheet" (gsm): ingeklapt als balk met de huidige instellingen, uitgeklapt als paneel.
 *    Open- en dichtvegen kan via de greep en de kop (dragHandlers, zie useSheetDrag).
 *    Animatie 4: de balk groeit uit tot het paneel (350 ms): de rand van de balk vervaagt, het paneel komt op
 *    zijn plaats, de velden schuiven binnen, "SLUITEN" verschijnt en het pijltje draait.
 *    Sluiten kan ook met Escape of door ernaast te tikken (zie App).
 *  - variant "panel" (laptop): altijd open.
 * @param {{ variant: 'sheet'|'panel', open?: boolean, onToggle?: Function, inputs: object, weather: object }} props
 */
export default function Controls({ variant, open, onToggle, dragHandlers, inputs, weather, ...rest }) {
  const summary = summaryOf(inputs);
  const fields = <Fields inputs={inputs} weather={weather} {...rest} />;

  if (variant === 'panel') {
    return (
      <section className={`${card} flex flex-col gap-4.5 pt-5 px-6 pb-5 low:gap-3.5 low:pt-4 low:pb-4`} aria-labelledby="omst-titel">
        <h2 id="omst-titel" className={eyebrow}>OMSTANDIGHEDEN</h2>
        {fields}
      </section>
    );
  }

  return (
    <section className="flex flex-col">
      {/* greep + kop: hier kan je vegen (touch-none: de browser scrolt dan niet mee) */}
      <div className="flex flex-col touch-none" {...dragHandlers}>
        <div className={`grid transition-[grid-template-rows,opacity] duration-350 ease-soft ${open ? 'grid-rows-[1fr]' : 'grid-rows-[0fr] opacity-0'}`} aria-hidden="true">
          <div className="min-h-0 overflow-hidden flex justify-center">
            <div className="w-12 h-1.25 mb-3.5 rounded-full bg-[#b8b8b8]" />
          </div>
        </div>
        <button
          type="button"
          className={`flex justify-between items-center gap-3 w-full text-left border rounded-2xl transition-[background-color,border-color,padding] duration-350 ease-soft ${
            open ? 'bg-transparent border-transparent p-0' : `${card} py-3 pr-3 pl-4`
          }`}
          id="omst-knop"
          aria-expanded={open}
          aria-controls="omstandigheden"
          // naam volgens de toestand (walkthrough #12): het verborgen "SLUITEN" telt niet mee
          aria-label={open ? 'Omstandigheden sluiten' : `Omstandigheden openen, ${summary}`}
          onClick={onToggle}
        >
          <span className="flex flex-col gap-1 text-[12px] min-w-0">
            <span className={eyebrow}>OMSTANDIGHEDEN</span>
            <span className={`${mono} font-semibold`}>{summary}</span>
          </span>
          {/* rondje met pijltje; open groeit het tot "SLUITEN ⌄" */}
          <span
            className={`h-9 min-w-9 shrink-0 inline-flex items-center justify-center rounded-full bg-[#efefef] font-mono text-[11px] font-semibold tracking-[0.06em] transition-[padding] duration-350 ease-soft ${
              open ? 'pl-3 pr-2' : 'px-2.25'
            }`}
          >
            <span className={`grid transition-[grid-template-columns,opacity] duration-350 ease-soft ${open ? 'grid-cols-[1fr]' : 'grid-cols-[0fr] opacity-0'}`}>
              <span className="min-w-0 overflow-hidden whitespace-nowrap">SLUITEN&nbsp;</span>
            </span>
            <span className={`flex transition-[rotate] duration-350 ease-soft ${open ? 'rotate-180' : ''}`}>
              <IconChevronUp />
            </span>
          </span>
        </button>
      </div>
      <div id="omstandigheden" className={`grid transition-[grid-template-rows,opacity] duration-350 ease-soft ${open ? 'grid-rows-[1fr] opacity-100' : 'grid-rows-[0fr] opacity-0'}`} inert={open ? undefined : 'true'}>
        <div className="min-h-0 overflow-hidden">
          {/* past dit niet op een kleine gsm, dan scrolt dit deel en blijft de knop eronder staan.
              px-1/-mx-1: ruimte voor de focusrand. */}
          <div className="max-h-[calc(100dvh-340px)] overflow-x-hidden overflow-y-auto overscroll-contain pt-4 pb-1 px-1 -mx-1">{fields}</div>
        </div>
      </div>
    </section>
  );
}
