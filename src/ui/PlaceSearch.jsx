import { useEffect, useId, useState } from 'react';
import { searchPlaces, exactPlace, placeOf, municipalityByNis } from '../route/municipalities.js';
import { IconPlace } from './icons.jsx';

const KNOWN = 'Rangy kent alleen Belgische gemeenten en deelgemeenten.';

/**
 * Gemeente of deelgemeente zoeken (combobox). Zoekt in de lijst in de app zelf: wat je typt gaat niet naar buiten.
 * Pijltjes kiezen, Enter bevestigt.
 * Een exacte naam (ook "St-Niklaas" of "Gentbrugge") wordt vanzelf gekozen bij Enter en bij het verlaten van het veld.
 * Zonder exacte naam blijft de tekst staan met een melding, en meldt `onPendingChange(true)` dat er nog niets gekozen is
 * (het welkom gaat dan niet verder). Twee plaatsen met dezelfde naam (Deurne): kiezen in de lijst.
 * Niets gevonden: een melding in plaats van de lijst, met eventueel een uitweg (`notFound`, bv. de afstand zelf ingeven).
 * Escape tijdens het typen stopt enkel het zoeken (terug naar de gekozen plaats) en sluit niet het paneel
 * of het welkom eromheen. Is er niets getypt, dan sluit Escape zoals altijd het paneel.
 * @param {{
 *   label: string, value: number|null, part?: string|null,
 *   onSelect: (place: { nis: number, part: string|null }) => void,
 *   onPendingChange?: (pending: boolean) => void,
 *   notFound?: { text: string, action: string, onAction: () => void },
 *   disabled?: boolean, placeholder?: string, id?: string,
 * }} props
 */
export default function PlaceSearch({ label, value, part = null, onSelect, onPendingChange, notFound, disabled, placeholder = 'Gemeente', id: idProp }) {
  const autoId = useId();
  const id = idProp ?? autoId;
  const current = placeOf(value, part);
  const [query, setQuery] = useState(null); // null = niet aan het typen, toon de gekozen plaats
  const [active, setActive] = useState(0);
  const [focused, setFocused] = useState(false);
  const [error, setError] = useState(null); // melding na het verlaten zonder keuze
  const results = query ? searchPlaces(query, 6) : [];
  const open = focused && query !== null && results.length > 0;
  const none = focused && query !== null && query.trim() !== '' && results.length === 0;

  // tekst staat er, maar er is nog niets gekozen
  const pending = query !== null && query.trim() !== '';
  useEffect(() => {
    onPendingChange?.(pending);
  }, [pending]); // eslint-disable-line react-hooks/exhaustive-deps

  const reset = () => {
    setQuery(null);
    setError(null);
    onPendingChange?.(false);
  };
  const choose = (p) => {
    reset();
    onSelect({ nis: p.nis, part: p.part });
  };
  /** Bij Enter of het verlaten van het veld: exacte naam kiezen, anders melden. */
  const settle = () => {
    if (query === null) return;
    if (!query.trim()) return reset();
    const hit = exactPlace(query);
    if (hit) return choose(hit);
    setError(searchPlaces(query, 1).length ? 'Kies je gemeente uit de lijst.' : `Niet gevonden. ${KNOWN}`);
    onPendingChange?.(true); // meteen, vóór de klik op Volgende verwerkt wordt
  };

  const onKey = (e) => {
    if (e.key === 'ArrowDown' && open) {
      e.preventDefault();
      setActive((a) => Math.min(results.length - 1, a + 1));
    } else if (e.key === 'ArrowUp' && open) {
      e.preventDefault();
      setActive((a) => Math.max(0, a - 1));
    } else if (e.key === 'Enter' && query !== null) {
      e.preventDefault();
      if (!exactPlace(query) && open) choose(results[active]);
      else settle();
    } else if (e.key === 'Escape' && query !== null) {
      e.preventDefault(); // <dialog> (welkom) niet laten sluiten
      e.stopPropagation(); // Panel (luistert op window) niet laten sluiten
      reset();
    }
  };

  const errorId = `${id}-melding`;
  const panel = 'absolute z-20 top-full mt-1 inset-x-0 bg-surface border border-ink rounded-xl shadow-[0_6px_20px_rgb(0_0_0/0.12)]';
  return (
    <div
      className="relative flex flex-col gap-1.5"
      onFocus={() => setFocused(true)}
      onBlur={(e) => {
        if (e.currentTarget.contains(e.relatedTarget)) return; // bv. naar de knop in de melding
        setFocused(false);
        settle();
      }}
    >
      <label htmlFor={id} className="font-mono text-[10.5px] text-muted tracking-widest">
        {label}
      </label>
      <div className="relative">
        <div className={`flex items-center gap-2.5 h-11 px-3 rounded-xl border bg-surface ${disabled ? 'border-line text-muted' : error ? 'border-[#bf3333]' : 'border-ink'}`}>
          <IconPlace />
          <input
            id={id}
            type="text"
            role="combobox"
            aria-expanded={open}
            aria-controls={`${id}-list`}
            aria-activedescendant={open ? `${id}-opt-${active}` : undefined}
            aria-autocomplete="list"
            aria-invalid={error ? true : undefined}
            aria-describedby={error ? errorId : undefined}
            autoComplete="off"
            spellCheck="false"
            disabled={disabled}
            placeholder={placeholder}
            className="flex-1 min-w-0 bg-transparent text-[16px] outline-none placeholder:text-muted"
            value={query ?? current?.name ?? ''}
            onChange={(e) => {
              setQuery(e.target.value);
              setActive(0);
              setError(null);
            }}
            onFocus={(e) => e.target.select()}
            onKeyDown={onKey}
          />
          {query === null && current?.part && (
            <span className="shrink-0 font-mono text-[10.5px] text-muted tracking-[0.08em] uppercase">
              <span className="sr-only">deel van </span>
              {current.municipality}
            </span>
          )}
        </div>
        {open && (
          <ul id={`${id}-list`} role="listbox" aria-label={label} className={`${panel} p-1 overflow-hidden`}>
            {results.map((p, i) => {
              const alt = municipalityByNis(p.nis)?.alt ?? [];
              const sub = p.part ? `DEEL VAN ${p.municipality}` : alt.slice(0, 2).join(' · ');
              return (
                <li
                  key={p.key}
                  id={`${id}-opt-${i}`}
                  role="option"
                  aria-selected={i === active}
                  className={`flex justify-between items-baseline gap-3 min-h-11 px-2.5 py-2.5 rounded-lg cursor-pointer ${i === active ? 'bg-[#efefef]' : ''}`}
                  onMouseDown={(e) => {
                    e.preventDefault(); // focus houden tot de keuze verwerkt is
                    choose(p);
                  }}
                  onMouseEnter={() => setActive(i)}
                >
                  <span className="text-[15px]">{p.name}</span>
                  {sub && (
                    <span className="font-mono text-[10.5px] text-muted tracking-[0.04em] uppercase truncate">
                      {p.part && <span className="sr-only">, </span>}
                      {sub}
                    </span>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {none && (
          <div role="status" className={`${panel} flex flex-col gap-2 p-3`}>
            <p className="font-mono text-[11px] font-semibold tracking-widest">NIET GEVONDEN</p>
            <p className="text-[13.5px] leading-[1.35] text-muted">
              {KNOWN}
              {notFound && ` ${notFound.text}`}
            </p>
            {notFound && (
              <button
                type="button"
                className="self-start h-10 px-3.5 rounded-3xl bg-ink text-white font-mono text-[11px] font-semibold tracking-[0.08em]"
                onMouseDown={(e) => e.preventDefault()} // focus in het veld laten tot de klik
                onClick={() => {
                  reset();
                  notFound.onAction();
                }}
              >
                {notFound.action}
              </button>
            )}
          </div>
        )}
      </div>
      <p id={errorId} className="text-[13px] leading-4.5 text-[#bf3333] empty:hidden" aria-live="polite">
        {error}
      </p>
    </div>
  );
}
