/**
 * De 565 Belgische gemeenten (na de fusies van 2025) en hun deelgemeenten, elk met een middelpunt,
 * voor routes van plaats naar plaats.
 * Zit in de app zelf: zoeken op naam stuurt niets naar buiten (geen geocoding-API).
 *
 * Gemeenten: FPS BOSA, BeST Address (open data, CC BY 4.0), via lekoala/belgian-geography (snapshot 2026-11-05).
 * Deelgemeenten (`parts`): de postnamen uit dezelfde bron. Middelpunt = gemiddelde van de adressen met die postnaam
 * (BeST OpenAddresses, gedownload 9 december 2026). Deelt een plaats haar postnaam met andere plaatsen
 * (bv. "Gentbrugge/Ledeberg"), dan de adressen in de deelgemeente of de sectoren met die naam uit
 * Statbel, statistische sectoren 2025. Zie meta in municipalities.json.
 * Middelpunt = gemiddelde van de adrescoördinaten: ligt waar de mensen wonen, niet in het geometrische midden.
 * Een route rekent van middelpunt tot middelpunt [eigen aanname].
 */
import data from './municipalities.json';

/**
 * @typedef {{ name: string, alt?: string[], lat: number, lon: number, approx?: true }} Part
 *   approx = geen eigen middelpunt gevonden: het midden van de gemeente (7 plaatsen)
 * @typedef {{ nis: number, name: string, region: 'VLG'|'BRU'|'WAL', lat: number, lon: number, alt?: string[], parts?: Part[] }} Municipality
 * @typedef {{ key: string, nis: number, part: string|null, name: string, municipality: string, lat: number, lon: number }} Place
 *   part = naam van de deelgemeente, of null voor de hele gemeente
 */

/** @type {Municipality[]} gesorteerd op naam */
export const MUNICIPALITIES = data.municipalities;
export const MUNICIPALITIES_SOURCE = data.meta;

const byNis = new Map(MUNICIPALITIES.map((m) => [m.nis, m]));

/** @returns {Municipality | null} */
export const municipalityByNis = (nis) => byNis.get(Number(nis)) ?? null;

/** Kleine letters, zonder accenten, koppeltekens en apostrofs als spatie. */
export const fold = (s) =>
  String(s ?? '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[-'’.]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();

/** Ook de korte vorm vinden: "St-Niklaas" = "Sint-Niklaas", "Ste-Ode" = "Sainte-Ode". */
const short = (f) => f.replace(/\b(sint|saint)\b/g, 'st').replace(/\b(sinte|sainte)\b/g, 'ste');

/** @returns {Place} */
const toPlace = (m, p) =>
  p
    ? { key: `${m.nis}:${fold(p.name)}`, nis: m.nis, part: p.name, name: p.name, municipality: m.name, lat: p.lat, lon: p.lon }
    : { key: String(m.nis), nis: m.nis, part: null, name: m.name, municipality: m.name, lat: m.lat, lon: m.lon };

/**
 * Plaats uit wat bewaard is: NIS-code van de gemeente en eventueel de naam van de deelgemeente.
 * Een onbekende deelgemeente valt terug op de gemeente.
 * @returns {Place | null}
 */
export function placeOf(nis, part) {
  const m = municipalityByNis(nis);
  if (!m) return null;
  const p = part ? m.parts?.find((x) => fold(x.name) === fold(part)) : null;
  return toPlace(m, p ?? null);
}

// zoekindex: per gemeente en per deelgemeente alle namen (gewone en korte vorm)
const index = MUNICIPALITIES.flatMap((m) => [
  { m, p: null, names: [m.name, ...(m.alt ?? [])].map(fold) },
  ...(m.parts ?? []).map((p) => ({ m, p, names: [p.name, ...(p.alt ?? [])].map(fold) })),
]).map((e) => ({ ...e, names: [...new Set(e.names.flatMap((n) => [n, short(n)]))] }));

/**
 * Plaatsen zoeken op (een deel van) de naam: gemeenten, ook in het Frans of Duits en op namen van voor een fusie,
 * en deelgemeenten (bv. "Gentbrugge" → deel van Gent). Volgorde: exacte naam, begint ermee (kortste eerst),
 * een woord begint ermee, bevat de zoekterm; bij gelijke stand eerst de gemeente.
 * @param {string} query
 * @param {number} [limit]
 * @returns {Place[]}
 */
export function searchPlaces(query, limit = 8) {
  const q = short(fold(query));
  if (!q) return [];
  const tier = (n) => (n === q ? 0 : n.startsWith(q) ? 1 : n.includes(` ${q}`) ? 2 : n.includes(q) ? 3 : 9);
  return index
    .map((e) => {
      const best = e.names.reduce((b, n) => {
        const t = tier(n);
        return t < b.t || (t === b.t && n.length < b.len) ? { t, len: n.length } : b;
      }, { t: 9, len: Infinity });
      return { e, ...best };
    })
    .filter((x) => x.t < 9)
    .sort(
      (a, b) =>
        a.t - b.t ||
        (a.e.p ? 1 : 0) - (b.e.p ? 1 : 0) ||
        a.len - b.len ||
        (a.e.p?.name ?? a.e.m.name).localeCompare(b.e.p?.name ?? b.e.m.name, 'nl') ||
        a.e.m.name.localeCompare(b.e.m.name, 'nl'),
    )
    .slice(0, limit)
    .map((x) => toPlace(x.e.m, x.e.p));
}

/**
 * De plaats waarvan de naam exact overeenkomt (hoofdletters, accenten, koppeltekens en St/Sint tellen niet).
 * Eén gemeente met die naam gaat voor; anders alleen als er precies één deelgemeente is (dus niet bij Deurne).
 * @returns {Place | null}
 */
export function exactPlace(query) {
  const q = short(fold(query));
  if (!q) return null;
  const hits = index.filter((e) => e.names.includes(q));
  const towns = hits.filter((e) => !e.p);
  if (towns.length === 1) return toPlace(towns[0].m, null);
  if (towns.length === 0 && hits.length === 1) return toPlace(hits[0].m, hits[0].p);
  return null;
}
