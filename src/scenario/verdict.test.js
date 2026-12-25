import { describe, expect, it } from 'vitest';
import { buildPlan } from './plan.js';
import { compareGuess, compareScaleKm, factorImpacts, tripRows } from './verdict.js';
import { PRESETS } from './trips.js';

// zeker 300, mogelijk 390, midden 345
const range = { safe: 301, high: 389, mid: 345 };

describe('compareGuess', () => {
  it('geeft niets zonder inschatting', () => {
    expect(compareGuess(null, range)).toBeNull();
  });

  it('binnen de afgeronde marge van het overzicht', () => {
    expect(compareGuess(300, range).kind).toBe('binnen');
    expect(compareGuess(390, range).kind).toBe('binnen');
  });

  it('Rangy hoger: verschil met het midden, afgerond op 10 km', () => {
    const c = compareGuess(250, range);
    expect(c).toMatchObject({ kind: 'hoger', diffKm: 100 });
    expect(c.text).toContain('100 km verder');
  });

  it('Rangy lager', () => {
    expect(compareGuess(450, range)).toMatchObject({ kind: 'lager', diffKm: 110 });
  });

  it('schaal: minstens 500 km, groter als een balk anders niet past', () => {
    expect(compareScaleKm(250, range)).toBe(500);
    expect(compareScaleKm(600, range)).toBe(600);
  });
});

describe('met een plan', () => {
  const trips = [
    { ...PRESETS.werk, km: 25, id: 'w' },
    { ...PRESETS.familie, km: 40, id: 'f' },
    { id: 'v', name: 'Vakantie', km: 600, roundTrip: false, days: [] },
  ];
  const plan = buildPlan({ speedKmh: 110, tempC: 0, trips, situation: { charging: 'ja' } });

  it('vaste ritten samen, ritten die af en toe terugkomen apart', () => {
    const rows = tripRows(plan);
    expect(rows.map((r) => r.id)).toEqual(['vast', 'v']);
    expect(rows[0].status).toBe(plan.busiest.status);
    expect(rows[1].status).toBe('laadstop');
  });

  it('laden staat er enkel bij zonder thuislader', () => {
    const noHome = buildPlan({ speedKmh: 110, tempC: 0, trips, situation: { charging: 'nee' } });
    expect(tripRows(noHome).some((r) => r.id === 'laden')).toBe(true);
    expect(tripRows(plan).some((r) => r.id === 'laden')).toBe(false);
  });

  it('koud weer kost km, tegenover 20 °C', () => {
    const t = factorImpacts(plan).find((f) => f.id === 'temperatuur');
    expect(t.km).toBeGreaterThan(0);
  });

  it('referentie = huidige instelling: geen invloed', () => {
    const ref = buildPlan({ speedKmh: 100, tempC: 20, trips, situation: { charging: 'ja' } });
    expect(factorImpacts(ref).every((f) => f.km === 0)).toBe(true);
  });

  it('wind enkel als er wind is', () => {
    expect(factorImpacts(plan).some((f) => f.id === 'wind')).toBe(false);
    const windy = buildPlan({ speedKmh: 110, tempC: 0, wind: { speedMs: 8, fromDeg: 225 }, trips });
    expect(factorImpacts(windy).some((f) => f.id === 'wind')).toBe(true);
  });
});
