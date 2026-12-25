/**
 * Cijfers voor de Conclusie-pagina (zie ui/ConclusionPanel.jsx). Pure functies op het plan.
 *
 *  - compareGuess:  de eigen inschatting van de bezoeker (welkom, stap 2) naast het bereik van Rangy
 *  - tripRows:      wat het resultaat betekent voor de ritten: vaste ritten, ritten die af en toe terugkomen, laden
 *  - factorImpacts: hoeveel km elke omstandigheid kost of oplevert, tegenover een vaste referentie
 */
import { mixRange } from './roads.js';
import { isWeekly, tripDistance, DAYS } from './trips.js';

export const round10 = (km) => Math.round(km / 10) * 10;
const round5 = (km) => Math.round(km / 5) * 5;

/** Grenzen van de schuifregelaar in het welkom (km). */
export const GUESS_MIN = 100;
export const GUESS_MAX = 500;
export const GUESS_DEFAULT = 250;

/**
 * Eigen inschatting tegenover Rangy. Neutraal verwoord: hoger, lager of binnen de marge.
 * Binnen de marge = tussen zeker en mogelijk, afgerond zoals het overzicht ze toont. Het verschil telt vanaf het midden.
 * @param {number|null} guessKm
 * @param {{ safe: number, high: number, mid: number }} rangeKm
 * @param {boolean} [today]  true = met het weer van vandaag, false = met een gekozen temperatuur (walkthrough #7)
 * @returns {{ kind: 'binnen'|'hoger'|'lager', diffKm: number, text: string } | null}
 *          kind 'hoger' = Rangy schat hoger dan de bezoeker
 */
export function compareGuess(guessKm, rangeKm, today = true) {
  if (guessKm == null || !Number.isFinite(guessKm)) return null;
  const low = round10(rangeKm.safe);
  const high = round10(rangeKm.high);
  if (guessKm >= low && guessKm <= high) {
    return { kind: 'binnen', diffKm: 0, text: 'Mooi in de buurt: die schatting valt binnen de marge van Rangy.' };
  }
  const diffKm = Math.max(10, round10(Math.abs(rangeKm.mid - guessKm)));
  const kind = guessKm < low ? 'hoger' : 'lager';
  // menselijker verwoord (24 december): niet elke zin met "je" of "jouw" laten beginnen
  const when = today ? 'Vandaag' : 'Met deze instellingen';
  const more = kind === 'hoger' ? 'verder' : 'minder ver';
  return { kind, diffKm, text: `${when} kom je volgens Rangy zo'n ${diffKm} km ${more} dan je dacht.` };
}

/** Bovengrens van de schaal in de vergelijking: minstens 500 km, en altijd ruimte voor beide balken. */
export function compareScaleKm(guessKm, rangeKm) {
  return Math.max(GUESS_MAX, Math.ceil(Math.max(rangeKm.high, guessKm ?? 0) / 100) * 100);
}

/** Korte uitleg per status, onder de naam van een rit. */
export const STATUS_ADVICE = {
  haalbaar: 'Lukt zeker, met nog 10 % in de batterij',
  marge: 'Kan lukken, afhankelijk van snelheid en weer',
  laadstop: 'Te ver voor één batterij. Laden op de bestemming telt niet mee',
};

const listNl = (items) => (items.length < 2 ? items.join('') : `${items.slice(0, -1).join(', ')} en ${items.at(-1)}`);

/**
 * Rijen voor "Wat dit betekent voor jouw ritten".
 *  - vaste ritten samen, met de status van de zwaarste dag (een volle batterij, zoals de baan)
 *  - elke rit die af en toe terugkomt apart
 *  - laden, als je niet (zeker) thuis laadt: zoals in de week
 *  - ritten die nog in te vullen zijn (zonder afstand): samen, ze tellen niet mee
 * @param {import('./types.js').Plan} plan
 * @returns {{ id: string, title: string, sub: string, status?: string, chip?: { tone: string, text: string } }[]}
 */
export function tripRows(plan) {
  const rows = [];
  const weekly = plan.trips.filter((t) => isWeekly(t) && tripDistance(t) > 0);
  if (plan.busiest && plan.busiest.km > 0 && weekly.length) {
    rows.push({
      id: 'vast',
      title: weekly.length === 1 ? weekly[0].name : `Vaste ritten · ${weekly.length}`,
      sub: `${weekly.length > 1 ? `${listNl(weekly.map((t) => t.name))} · ` : ''}zwaarste dag ${DAYS[plan.busiest.day]}, ${Math.round(plan.busiest.km)} km`,
      status: plan.busiest.status,
    });
  }
  for (const o of plan.occasional.filter((x) => x.distanceKm > 0)) {
    rows.push({ id: o.id, title: `${o.name} · ${Math.round(o.distanceKm)} km`, sub: STATUS_ADVICE[o.status], status: o.status });
  }
  const { week } = plan;
  if (week && weekly.length) {
    const days = week.days.filter((d) => d.charged).map((d) => d.label);
    const n = week.charges + week.extra;
    // aantal laadbeurten neutraal, zoals in de week: geel betekent "hangt ervan af" (testronde #10)
    let chip = { tone: 'neutral', text: `± ${n}× per week` };
    if (week.enRoute) chip = { tone: 'laadstop', text: 'Onderweg laden' };
    else if (week.extra) chip = { tone: 'laadstop', text: `${week.extra}× extra laden` };
    rows.push({
      id: 'laden',
      title: 'Laden',
      sub: days.length ? `${week.planned ? 'Laden' : 'Voorstel: laden'} op ${listNl(days)}` : 'Geen laadbeurt nodig deze week',
      chip,
    });
  }
  const todo = plan.todo ?? [];
  if (todo.length) {
    rows.push({
      id: 'todo',
      title: todo.length === 1 ? todo[0].name : `Nog in te vullen · ${todo.length}`,
      sub: todo.length > 1 ? listNl(todo.map((t) => t.name)) : 'Nog in te vullen: geen afstand',
      chip: { tone: 'todo', text: 'Telt nog niet mee' },
    });
  }
  return rows;
}

/**
 * Referentie per omstandigheid [eigen keuze]: zacht weer, rustig op de snelweg, geen wind.
 * Telkens één omstandigheid naar de referentie, de rest zoals ingesteld (zelfde aanpak als de Uitleg).
 */
export const FACTOR_REF = { tempC: 20, speedKmh: 100 };

/**
 * Hoeveel km elke omstandigheid kost (positief) of oplevert (negatief) op het grote getal,
 * tegenover de referentie (FACTOR_REF, windstil). Afgerond op 5 km.
 * Wind staat er enkel in als er wind is.
 * @param {import('./types.js').Plan} plan
 * @returns {{ id: 'temperatuur'|'snelheid'|'wind', km: number }[]}  grootste kost eerst
 */
export function factorImpacts(plan) {
  const { speedKmh, tempC, expresLimitKmh, wind } = plan.inputs;
  const cond = { speedKmh, tempC, expresLimitKmh, wind };
  const now = mixRange(plan.mix, cond).mid;
  const lost = (over) => round5(mixRange(plan.mix, { ...cond, ...over }).mid - now);
  const rows = [
    { id: 'temperatuur', km: lost({ tempC: FACTOR_REF.tempC }) },
    { id: 'snelheid', km: lost({ speedKmh: FACTOR_REF.speedKmh }) },
  ];
  if (wind) rows.push({ id: 'wind', km: lost({ wind: null }) });
  return rows.sort((a, b) => b.km - a.km).map((r) => ({ ...r, km: r.km === 0 ? 0 : r.km })); // geen −0
}
