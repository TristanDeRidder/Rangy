/**
 * Ritten en "Jouw situatie" bewaren op het toestel (localStorage), zonder account of server.
 * Pure functies met de opslag als parameter, zodat ze ook zonder browser te testen zijn.
 * Elke lees- en schrijfactie kan mislukken (privévenster, geblokkeerde opslag): dan gelden de standaardwaarden.
 */
import { normalizeTrip, migrateTrip, normalizeSituation } from './trips.js';

export const TRIPS_KEY = 'rangy.v2.trips';
export const SITUATION_KEY = 'rangy.v2.situation';
/** Eigen inschatting uit het welkom (km), voor de vergelijking op de Conclusie-pagina. */
export const GUESS_KEY = 'rangy.v2.guess';
/** Ritten uit versie 1 ({ id, name, km, type }). Blijven staan, zodat terugkeren naar v1 kan. */
export const TRIPS_KEY_V1 = 'rangy.trips';

const read = (storage, key) => {
  try {
    return JSON.parse(storage?.getItem(key) ?? 'null');
  } catch {
    return null;
  }
};

/** @returns {boolean} gelukt */
const write = (storage, key, value) => {
  try {
    storage?.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
};

/**
 * Ritten laden: eerst het nieuwe formaat, anders de ritten uit v1 omzetten, anders `fallback`.
 * @param {Storage | undefined} storage
 * @param {object[]} [fallback]  ritten bij een eerste bezoek (al in het nieuwe formaat of v1)
 */
export function loadTrips(storage, fallback = []) {
  const v2 = read(storage, TRIPS_KEY);
  if (Array.isArray(v2)) return v2.map(normalizeTrip);
  const v1 = read(storage, TRIPS_KEY_V1);
  // v1 bewaarde ritten soms zonder type: dat waren snelwegritten
  if (Array.isArray(v1) && v1.length) return v1.map((t) => migrateTrip({ type: 'snelweg', ...t }));
  return fallback.map(migrateTrip);
}

export const saveTrips = (storage, trips) => write(storage, TRIPS_KEY, trips);

export function loadSituation(storage) {
  return normalizeSituation(read(storage, SITUATION_KEY) ?? undefined);
}

export const saveSituation = (storage, situation) => write(storage, SITUATION_KEY, situation);

/** Eigen inschatting (km), of null: niet gevraagd of overgeslagen. */
export function loadGuess(storage) {
  const v = read(storage, GUESS_KEY);
  return Number.isFinite(v?.km) ? v.km : null;
}

export const saveGuess = (storage, km) => write(storage, GUESS_KEY, { km: Number.isFinite(km) ? km : null });

/**
 * Temperatuur in Omstandigheden: die van vandaag (weer van de thuisplaats) of een gekozen waarde.
 * Bewaard zodat een gekozen temperatuur na herladen blijft (walkthrough #15).
 */
export const TEMP_KEY = 'rangy.v2.temp';

/** @returns {{ mode: 'today'|'chosen', tempC: number|null }} */
export function loadTempChoice(storage) {
  const v = read(storage, TEMP_KEY);
  if (v?.mode === 'chosen' && Number.isFinite(v.tempC)) return { mode: 'chosen', tempC: Math.min(30, Math.max(-10, Math.round(v.tempC))) };
  return { mode: 'today', tempC: null };
}

export const saveTempChoice = (storage, choice) => write(storage, TEMP_KEY, choice);

/** Snelheid op de snelweg (km/u), ook na herladen, net als een gekozen temperatuur (testronde 13 december, #5). */
export const SPEED_KEY = 'rangy.v2.speed';
export const SPEED_DEFAULT = 110;

/** @returns {number} bewaarde snelheid, of 110 km/u */
export function loadSpeed(storage) {
  const v = read(storage, SPEED_KEY);
  return Number.isFinite(v?.kmh) ? Math.min(130, Math.max(70, Math.round(v.kmh))) : SPEED_DEFAULT;
}

export const saveSpeed = (storage, kmh) => write(storage, SPEED_KEY, { kmh });
