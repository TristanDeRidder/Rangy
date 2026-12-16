import { useCallback, useMemo, useRef, useState } from 'react';
import { buildPlan } from './plan.js';
import { PRESETS, normalizeTrip, normalizeSituation } from './trips.js';
import { loadTrips, saveTrips, loadSituation, saveSituation, loadGuess, saveGuess, loadTempChoice, saveTempChoice, loadSpeed, saveSpeed } from './storage.js';
import { placeOf } from '../route/municipalities.js';
import { fetchRoute } from '../route/routeApi.js';

/** Starttemperatuur van de slider, tot het echte weer binnen is (zie weather/useWeather.js). */
export const TODAY = { tempC: 8 };

/** Bij een eerste bezoek zijn er geen ritten: het welkom laat de vaste ritten kiezen (zie WelcomeDialog). */
const DEFAULT_TRIPS = [];

const storage = () => {
  try {
    return window.localStorage;
  } catch {
    return undefined;
  }
};

/**
 * Houdt de keuzes van de gebruiker bij en geeft terug wat de schermen nodig hebben.
 *  - plan: het rekenmodel v2 (buildPlan): eigen mix, dagen, zwaarste dag, week, ritten die af en toe terugkomen
 *  - guessKm: de eigen inschatting uit het welkom, voor de Conclusie-pagina
 * Ritten en "Jouw situatie" blijven op het toestel (localStorage), zonder account of server.
 */
export function useScenario(initial = {}) {
  // omstandigheden
  // snelheid blijft bewaard na herladen, net als een gekozen temperatuur (testronde #5)
  const [speedKmh, setSpeedState] = useState(() => initial.speedKmh ?? loadSpeed(storage()));
  const setSpeedKmh = useCallback((v) => {
    setSpeedState(v);
    saveSpeed(storage(), v);
  }, []);
  // temperatuur: 'today' = die van vandaag (App zet ze via setTodayTemp), 'chosen' = met de slider gekozen
  const [savedTemp] = useState(() => loadTempChoice(storage()));
  const [tempMode, setTempMode] = useState(initial.tempC != null ? 'chosen' : savedTemp.mode);
  const [tempC, setTempCState] = useState(initial.tempC ?? savedTemp.tempC ?? TODAY.tempC);
  /** Slider: de gekozen temperatuur geldt, ook na herladen. */
  const chooseTemp = useCallback((v) => {
    setTempCState(v);
    setTempMode('chosen');
    saveTempChoice(storage(), { mode: 'chosen', tempC: v });
  }, []);
  /** Terug naar het weer van vandaag (de waarde volgt via setTodayTemp). */
  const backToToday = useCallback(() => {
    setTempMode('today');
    saveTempChoice(storage(), { mode: 'today' });
  }, []);
  /** Temperatuur van vandaag binnen: geldt alleen als de toggle op VANDAAG staat. */
  const modeRef = useRef(tempMode);
  modeRef.current = tempMode;
  const setTodayTemp = useCallback((v) => {
    if (modeRef.current === 'today') setTempCState(Math.min(30, Math.max(-10, Math.round(v))));
  }, []);
  const [wind, setWind] = useState(initial.wind ?? null); // { speedMs, fromDeg } uit het weerbericht

  // ritten en situatie (v2)
  const [trips, setTripsState] = useState(() => loadTrips(storage(), DEFAULT_TRIPS));
  const [situation, setSituationState] = useState(() => loadSituation(storage()));
  // eigen inschatting uit het welkom (km), null = niet gegeven
  const [guessKm, setGuessState] = useState(() => loadGuess(storage()));
  const setGuessKm = useCallback((km) => {
    const v = Number.isFinite(km) ? km : null;
    saveGuess(storage(), v);
    setGuessState(v);
  }, []);


  /** Alle ritten vervangen (nieuw formaat). Accepteert ook een functie van de huidige ritten. */
  const setTrips = useCallback((next) => {
    setTripsState((cur) => {
      const list = (typeof next === 'function' ? next(cur) : next).map(normalizeTrip);
      saveTrips(storage(), list); // mislukt het, dan blijven de ritten tot de pagina sluit
      return list;
    });
  }, []);

  /** Rit toevoegen: een rit, of de naam van een voorbeeldrit (zie PRESETS). Geeft de nieuwe rit terug. */
  const addTrip = useCallback(
    (tripOrPreset) => {
      const t = normalizeTrip(typeof tripOrPreset === 'string' ? { ...PRESETS[tripOrPreset] } : tripOrPreset);
      setTrips((cur) => [...cur, t]);
      return t;
    },
    [setTrips],
  );
  const updateTrip = useCallback(
    (id, patch) => setTrips((cur) => cur.map((t) => (t.id === id ? { ...t, ...patch } : t))),
    [setTrips],
  );
  const removeTrip = useCallback((id) => setTrips((cur) => cur.filter((t) => t.id !== id)), [setTrips]);
  const clearTrips = useCallback(() => setTrips([]), [setTrips]);

  /** "Jouw situatie" aanpassen (alleen de velden die veranderen). */
  const setSituation = useCallback((patch) => {
    setSituationState((cur) => {
      const next = normalizeSituation({ ...cur, ...(typeof patch === 'function' ? patch(cur) : patch) });
      saveSituation(storage(), next);
      return next;
    });
  }, []);

  // laatste ritten en situatie, voor de route-functies (die lopen async, na een render)
  const latest = useRef({ trips, situation });
  latest.current = { trips, situation };

  /**
   * Route van thuis naar een bestemming voor één rit: een gemeente (NIS-code) en eventueel een deelgemeente.
   * Afstand en mix komen dan uit de route. Lukt het niet, dan blijft de rit zoals hij was.
   * @param {string} id
   * @param {{ nis: number, part?: string|null }} to
   * @returns {Promise<{ ok: true } | { ok: false, error: string }>}
   */
  const routeTrip = useCallback(
    async (id, to, signal) => {
      try {
        const { home: homeNis, homePart } = latest.current.situation;
        const home = placeOf(homeNis, homePart);
        const dest = placeOf(to?.nis, to?.part);
        if (!home) throw new Error('Kies eerst je thuisgemeente bij Jouw situatie.');
        if (!dest) throw new Error('Onbekende gemeente.');
        const { segments } = await fetchRoute(home, dest, signal);
        updateTrip(id, { dest: dest.nis, destPart: dest.part, segments });
        return { ok: true };
      } catch (err) {
        if (err.name === 'AbortError') throw err;
        return { ok: false, error: err.message };
      }
    },
    [updateTrip],
  );

  /**
   * Thuisgemeente (of deelgemeente) kiezen. Ritten met een bestemming krijgen een nieuwe route vanaf de nieuwe plaats.
   * @param {number} nis
   * @param {string|null} [part]  deelgemeente, bv. "Gentbrugge"
   * @returns {Promise<{ id: string, ok: boolean, error?: string }[]>}  uitkomst per herberekende rit
   */
  const setHome = useCallback(
    async (nis, part = null) => {
      const place = placeOf(nis, part);
      const patch = { home: place?.nis ?? null, homePart: place?.part ?? null };
      setSituation(patch);
      latest.current.situation = { ...latest.current.situation, ...patch };
      const withDest = latest.current.trips.filter((t) => t.dest != null);
      const results = await Promise.all(withDest.map((t) => routeTrip(t.id, { nis: t.dest, part: t.destPart })));
      return results.map((r, i) => ({ id: withDest[i].id, ...r }));
    },
    [setSituation, routeTrip],
  );

  const plan = useMemo(
    () => buildPlan({ speedKmh, tempC, wind, trips, situation }),
    [speedKmh, tempC, wind, trips, situation],
  );

  // omstandigheden (zie Controls): snelheid op de snelweg en temperatuur (vandaag of gekozen);
  // de wind komt altijd uit het weer van vandaag (setWind)
  const controls = useMemo(() => ({ setSpeedKmh, setTempC: chooseTemp, backToToday }), [chooseTemp, backToToday]);

  return {
    plan,
    trips,
    situation,
    setTrips,
    addTrip,
    updateTrip,
    removeTrip,
    clearTrips,
    setSituation,
    setHome,
    routeTrip,
    setWind,
    tempMode,
    setTodayTemp,
    guessKm,
    setGuessKm,
    controls,
  };
}
