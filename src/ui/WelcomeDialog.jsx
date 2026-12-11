import { useEffect, useRef, useState } from 'react';
import { PRESETS } from '../scenario/trips.js';
import PlaceSearch from './PlaceSearch.jsx';
import { DistanceField, DaysField } from './TripsPanel.jsx';
import Slider from './Slider.jsx';
import { GUESS_DEFAULT, GUESS_MAX, GUESS_MIN } from '../scenario/verdict.js';
import { IconCheck, IconRadio } from './icons.jsx';
import { btnPrimary } from './cls.js';

/** Nieuwe sleutel voor v2: wie het welkom van v1 al zag, krijgt de drie stappen toch (thuisgemeente en laden zijn nieuw). */
const SEEN_KEY = 'rangy.v2.welcome';

/** Eerste bezoek? Zonder opslag (privévenster) tonen we het welkom gewoon elke keer. */
export function welcomeSeen() {
  try {
    return localStorage.getItem(SEEN_KEY) === '1';
  } catch {
    return false;
  }
}

function markSeen() {
  try {
    localStorage.setItem(SEEN_KEY, '1');
  } catch {
    /* niet bewaard: het welkom komt bij een volgend bezoek terug */
  }
}

const CHARGING = [
  { id: 'ja', label: 'JA', text: 'Dan begin je elke dag met een volle batterij' },
  { id: 'nee', label: 'NEE', text: 'Dan laad je onderweg of aan een publieke laadpaal' },
  { id: 'onbekend', label: 'WEET IK NOG NIET', text: 'Rangy rekent alsof je niet thuis laadt, en toont wat een thuislader verandert' },
];

const CHIP_LABEL = { kinderen: 'KINDEREN BRENGEN/HALEN' };
const OTHER = 'andere';

const eyebrow = 'font-mono text-[11px] text-muted tracking-[0.12em]';
const title = 'text-[22px] leading-[1.4] font-medium';
const note = 'text-[13px] leading-[1.35] text-muted';
const btnBack = 'w-[110px] h-12 shrink-0 rounded-3xl border border-ink bg-surface font-mono text-[12px] font-semibold tracking-[0.1em]';

const STEPS = 4;

/**
 * Welkom in vier stappen bij het eerste bezoek:
 *  1. een eerlijke schatting (referentiewagen, disclaimer)
 *  2. jouw inschatting: hoeveel km haalt een EV volgens jou? Komt terug op de Conclusie-pagina.
 *     Overslaan kan. Het overzicht achter het welkom is vervaagd, zodat het getal de inschatting niet stuurt.
 *  3. jouw situatie: thuisgemeente en laden
 *  4. je vaste ritten als chips; één ervan vul je meteen in (bestemming of afstand, dagen; bij "Andere" ook de naam).
 *     De andere staan in Mijn ritten als "nog in te vullen" en tellen niet mee tot ze een afstand hebben (walkthrough #3, #14).
 * Sluiten (Escape, naast het paneel tikken) mag altijd: dan blijven de standaardwaarden.
 *  - gsm: paneel dat onderaan binnenschuift; laptop: kaart in het midden
 * Gebouwd op <dialog> met showModal(): focus blijft erin.
 * @param {{ open: boolean, onClose: () => void, onMore: () => void, situation: object, trips: object[], actions: object,
 *   guessKm: number|null, onGuess: (km: number|null) => void, onDone: () => void }} props
 */
export default function WelcomeDialog({ open, onClose, onMore, situation, trips, actions, guessKm, onGuess, onDone }) {
  const ref = useRef(null);
  const headRef = useRef(null);
  const [step, setStep] = useState(0);
  const [picked, setPicked] = useState([]); // gekozen chips, in volgorde
  const [tripOf, setTripOf] = useState({}); // chip → { id, own }: own = hier aangemaakt (dus weg bij uitvinken)
  const [fillKey, setFillKey] = useState(null); // welke gekozen rit je hier invult
  const [guess, setGuess] = useState(guessKm ?? GUESS_DEFAULT);
  // stap 3: tekst in het gemeenteveld zonder keuze → Volgende wacht (ref: de blur komt net vóór de klik)
  const homePending = useRef(false);

  useEffect(() => {
    const d = ref.current;
    if (!d) return;
    if (open && !d.open) d.showModal();
    if (!open && d.open) d.close();
  }, [open]);

  // nieuwe stap: focus naar de titel, zodat een schermlezer hem voorleest
  useEffect(() => {
    if (open) headRef.current?.focus();
  }, [step, open]);

  const close = () => {
    markSeen();
    onClose();
  };

  const finish = () => {
    // "Andere" zonder naam: toch een herkenbare naam
    const other = tripOf[OTHER] && trips.find((t) => t.id === tripOf[OTHER].id);
    if (other && !other.name.trim()) actions.updateTrip(other.id, { name: 'Andere rit' });
    markSeen();
    onDone();
  };

  // Een chip aanvinken maakt de rit meteen aan (zonder afstand: "nog in te vullen", telt niet mee).
  // Bestaat een rit met dezelfde naam al, dan wordt die gebruikt en niet verwijderd bij uitvinken.
  const toggle = (key) => {
    if (picked.includes(key)) {
      const rest = picked.filter((k) => k !== key);
      if (tripOf[key]?.own) actions.removeTrip(tripOf[key].id);
      setTripOf(({ [key]: _gone, ...keep }) => keep);
      setPicked(rest);
      if (fillKey === key) setFillKey(rest[0] ?? null);
      return;
    }
    const name = key === OTHER ? null : PRESETS[key].name.toLowerCase();
    const existing = name && trips.find((t) => t.name.toLowerCase() === name);
    const id = existing ? existing.id : actions.addTrip(key === OTHER ? { name: '', km: 0, days: [] } : key).id;
    setTripOf((m) => ({ ...m, [key]: { id, own: !existing } }));
    setPicked([...picked, key]);
    if (!fillKey) setFillKey(key);
  };
  const chipText = (key) => (key === OTHER ? '+ ANDERE' : (CHIP_LABEL[key] ?? PRESETS[key].name.toUpperCase()));
  const fillTrip = fillKey && trips.find((t) => t.id === tripOf[fillKey]?.id);

  return (
    <dialog
      ref={ref}
      onClose={close}
      onClick={(e) => e.target === ref.current && close()}
      aria-labelledby="welkom-titel"
      className="mx-auto mt-auto mb-0 w-full max-w-120 max-h-[calc(100dvh-24px)] overflow-y-auto overscroll-contain p-0 rounded-t-3xl border border-line bg-surface text-ink shadow-[0_-4px_24px_rgb(0_0_0/0.12)] backdrop:bg-black/45 backdrop:backdrop-blur-xl open:animate-sheet-up wide:m-auto wide:rounded-3xl wide:shadow-[0_8px_32px_rgb(0_0_0/0.16)] wide:open:animate-fade-in"
    >
      <div className="flex flex-col gap-3.5 pt-3 px-5 pb-[calc(20px+env(safe-area-inset-bottom))] wide:p-7">
        <div className="w-10 h-1 rounded-full bg-line self-center wide:hidden" aria-hidden="true" />
        <div className="flex items-center gap-1.5" aria-label={`Stap ${step + 1} van ${STEPS}`}>
          {Array.from({ length: STEPS }, (_, i) => (
            <span key={i} className={`w-6 h-1 rounded-full ${i <= step ? 'bg-ink' : 'bg-line'}`} aria-hidden="true" />
          ))}
          <span className="ml-3 font-mono text-[10.5px] text-muted tracking-[0.08em]" aria-hidden="true">
            {step + 1} / {STEPS}
          </span>
        </div>

        {step === 0 && (
          <>
            <p className={eyebrow}>WELKOM BIJ RANGY</p>
            <h2 id="welkom-titel" ref={headRef} tabIndex={-1} className={`${title} outline-none`}>
              Een eerlijke schatting, geen belofte
            </h2>
            <p className="text-[15px] leading-[1.4]">
              Rangy rekent met één referentiewagen: een Tesla Model Y Standard RWD met 60 kWh bruikbare batterij. Je eigen wagen, je rijstijl en het weer
              kunnen het echte bereik doen afwijken. Daarom toont Rangy een marge in plaats van één getal.
            </p>
            <p className="text-[13.5px] leading-[1.4] text-muted">
              Rangy is een onafhankelijk studentenproject en staat los van Tesla. Vertrouw er niet blindelings op: volg onderweg het bereik dat je
              wagen zelf aangeeft en laad bij twijfel.
            </p>
            <button
              type="button"
              className="self-start min-h-11 font-mono text-[12px] font-semibold tracking-[0.08em] underline underline-offset-3"
              onClick={() => {
                markSeen();
                onMore();
              }}
            >
              HOE REKENT RANGY? →
            </button>
            <button type="button" className={`${btnPrimary} justify-center`} onClick={() => setStep(1)}>
              VOLGENDE
            </button>
          </>
        )}

        {step === 1 && (
          <>
            <p className={eyebrow}>JOUW INSCHATTING</p>
            <h2 id="welkom-titel" ref={headRef} tabIndex={-1} className={`${title} outline-none`}>
              Hoeveel km haalt een elektrische wagen volgens jou?
            </h2>
            <p className={note}>Op één volle batterij, vandaag. Een gok is goed genoeg.</p>
            <p className="flex items-baseline gap-2" aria-hidden="true">
              <span className="font-doto font-black text-[72px] leading-17 tracking-[-2px]">{guess}</span>
              <span className="font-mono text-[14px] font-semibold tracking-[0.08em]">KM</span>
            </p>
            <Slider
              id="inschatting"
              label="JOUW INSCHATTING"
              valueLabel={`${guess} KM`}
              min={GUESS_MIN}
              max={GUESS_MAX}
              step={10}
              value={guess}
              onChange={setGuess}
              ends={[`${GUESS_MIN} KM`, `${GUESS_MAX} KM`]}
            />
            <p className={note}>Er is geen fout antwoord. Als je ritten ingevuld zijn, zet Rangy jouw inschatting naast de zijne bij Conclusie.</p>
            <button
              type="button"
              className="self-start min-h-11 font-mono text-[12px] font-semibold tracking-[0.08em] underline underline-offset-3"
              onClick={() => {
                onGuess(null);
                setStep(2);
              }}
            >
              IK WEET HET NIET, SLA OVER
            </button>
            <div className="flex gap-2.5">
              <button type="button" className={btnBack} onClick={() => setStep(0)}>
                TERUG
              </button>
              <button
                type="button"
                className={`${btnPrimary} justify-center flex-1`}
                onClick={() => {
                  onGuess(guess);
                  setStep(2);
                }}
              >
                VOLGENDE
              </button>
            </div>
          </>
        )}

        {step === 2 && (
          <>
            <p className={eyebrow}>JOUW SITUATIE</p>
            <h2 id="welkom-titel" ref={headRef} tabIndex={-1} className={`${title} outline-none`}>
              Waar vertrek je meestal?
            </h2>
            <div className="flex flex-col gap-1.5 [&_label]:sr-only">
              <PlaceSearch
                id="welkom-thuis"
                label="Thuisgemeente"
                value={situation.home}
                part={situation.homePart}
                onSelect={({ nis, part }) => actions.setHome(nis, part)}
                onPendingChange={(p) => {
                  homePending.current = p;
                }}
                placeholder="Je gemeente"
              />
              <p className={note}>Gemeente of deelgemeente. Rangy rekent je ritten van hier naar hun bestemming.</p>
            </div>
            <p id="laden-vraag" className="text-[17px] leading-[1.4] font-medium">
              Kan je thuis of op het werk laden?
            </p>
            <div className="flex flex-col gap-2" role="radiogroup" aria-labelledby="laden-vraag">
              {CHARGING.map((c) => {
                const on = situation.charging === c.id;
                return (
                  <button
                    key={c.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    className={`flex items-center gap-3 px-3.5 py-3 rounded-[14px] bg-surface text-left ${on ? 'border-[1.5px] border-ink' : 'border border-line'}`}
                    onClick={() => actions.setSituation({ charging: c.id })}
                  >
                    <IconRadio on={on} />
                    <span className="flex-1 flex flex-col gap-0.5">
                      <span className="font-mono text-[12.5px] font-semibold tracking-[0.08em]">{c.label}</span>
                      <span className="text-[13.5px] text-muted">{c.text}</span>
                    </span>
                  </button>
                );
              })}
            </div>
            <p className={note}>Je kan dit later aanpassen bij Mijn ritten.</p>
            <div className="flex gap-2.5">
              <button type="button" className={btnBack} onClick={() => setStep(1)}>
                TERUG
              </button>
              <button
                type="button"
                className={`${btnPrimary} justify-center flex-1`}
                onClick={() => {
                  if (homePending.current) return document.getElementById('welkom-thuis')?.focus();
                  setStep(3);
                }}
              >
                VOLGENDE
              </button>
            </div>
          </>
        )}

        {step === 3 && (
          <>
            <p className={eyebrow}>JOUW VASTE RITTEN</p>
            <h2 id="welkom-titel" ref={headRef} tabIndex={-1} className={`${title} outline-none`}>
              Welke ritten maak je wekelijks?
            </h2>
            <div className="flex flex-wrap gap-2" role="group" aria-label="Vaste ritten">
              {[...Object.keys(PRESETS), OTHER].map((key) => {
                const on = picked.includes(key);
                const text = chipText(key);
                return (
                  <button
                    key={key}
                    type="button"
                    aria-pressed={on}
                    className={`flex items-center gap-1.5 h-10 px-3.5 rounded-full border border-ink font-mono text-[11.5px] tracking-wider ${
                      on ? 'bg-ink text-white font-semibold' : 'bg-surface'
                    }`}
                    onClick={() => toggle(key)}
                  >
                    {on && <IconCheck />}
                    {text}
                  </button>
                );
              })}
            </div>
            {fillTrip ? (
              <section className="flex flex-col gap-3 pt-3.5 border-t border-line" aria-labelledby="invullen-titel">
                <p id="invullen-titel" className={eyebrow}>VUL ER ALVAST ÉÉN IN</p>
                {picked.length > 1 && (
                  <div className="flex flex-wrap gap-1.5" role="radiogroup" aria-label="Welke rit vul je in?">
                    {picked.map((key) => {
                      const on = key === fillKey;
                      const t = trips.find((x) => x.id === tripOf[key]?.id);
                      const text = key === OTHER ? (t?.name.trim() ? t.name.toUpperCase() : 'ANDERE') : chipText(key);
                      return (
                        <button
                          key={key}
                          type="button"
                          role="radio"
                          aria-checked={on}
                          className={`flex items-center gap-1.5 h-8 px-3 rounded-full border font-mono text-[10.5px] tracking-wider ${
                            on ? 'border-ink font-semibold' : 'border-line text-muted'
                          }`}
                          onClick={() => setFillKey(key)}
                        >
                          <IconRadio on={on} />
                          {text}
                        </button>
                      );
                    })}
                  </div>
                )}
                {fillKey === OTHER && (
                  <div className="flex flex-col gap-1.5">
                    <label htmlFor="welkom-naam" className="font-mono text-[10.5px] text-muted tracking-[0.1em]">NAAM VAN DE RIT</label>
                    <input
                      id="welkom-naam"
                      className="h-11 px-3 rounded-xl border border-ink bg-surface font-mono text-[16px] font-semibold tracking-[0.06em] uppercase outline-none placeholder:normal-case placeholder:font-normal placeholder:tracking-normal placeholder:text-muted"
                      placeholder="Bv. Werk of Familie"
                      value={fillTrip.name}
                      onChange={(e) => actions.updateTrip(fillTrip.id, { name: e.target.value })}
                    />
                  </div>
                )}
                <DistanceField key={fillTrip.id} trip={fillTrip} hasHome={situation.home != null} actions={actions} />
                <DaysField trip={fillTrip} actions={actions} />
                <p className={note}>
                  {picked.length > 1
                    ? 'De andere ritten vul je later aan bij Mijn ritten. Zonder afstand tellen ze nog niet mee.'
                    : 'Zonder afstand telt de rit nog niet mee. Je kan hem ook later invullen bij Mijn ritten.'}
                </p>
              </section>
            ) : (
              <p className={note}>Kies je ritten. Eén ervan vul je hier meteen in, de rest later bij Mijn ritten.</p>
            )}
            <div className="flex gap-2.5">
              <button type="button" className={btnBack} onClick={() => setStep(2)}>
                TERUG
              </button>
              <button type="button" className={`${btnPrimary} justify-center flex-1`} onClick={finish}>
                KLAAR
              </button>
            </div>
          </>
        )}
      </div>
    </dialog>
  );
}
