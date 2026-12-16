import { useEffect, useState } from 'react';
import { fetchWeather } from './weatherApi.js';

/**
 * Weer van vandaag voor een plaats: de thuisgemeente of -deelgemeente uit Jouw situatie (zelfde middelpunt
 * als de routes), of Gent zolang er geen thuisgemeente is (zie App). Geen eigen keuze van stad of locatie meer
 * (walkthrough #16): het weer volgt de plaats waar je ritten beginnen.
 * @param {{ name: string, lat: number, lon: number }} place
 */
export function useWeather(place) {
  const [state, setState] = useState({ status: 'loading', data: null, error: null });

  useEffect(() => {
    const ctrl = new AbortController();
    setState({ status: 'loading', data: null, error: null });
    fetchWeather(place, ctrl.signal).then(
      (data) => setState({ status: 'ready', data, error: null }),
      (err) => {
        if (err.name !== 'AbortError') setState({ status: 'error', data: null, error: err.message });
      },
    );
    return () => ctrl.abort();
  }, [place.lat, place.lon]); // eslint-disable-line react-hooks/exhaustive-deps

  return { place, ...state };
}
