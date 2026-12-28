import { describe, it, expect } from 'vitest';
import { ROAD_KM } from './projection.js';
import { buildPlan } from '../../scenario/plan.js';
import { normalizeTrip } from '../../scenario/trips.js';

const plan = (over = {}, trip = {}) =>
  buildPlan({ trips: [normalizeTrip({ id: 'a', name: 'Rit', km: 150, days: [5], mix: { snel: 1 }, ...trip })], situation: {}, speedKmh: 110, tempC: 20, ...over });

describe('vaste schaal van de baan', () => {
  it('elk bereik past op de baan (alle snelheden, temperaturen en soorten weg)', () => {
    for (const mix of [{ kom: 1 }, { expres: 1 }, { snel: 1 }]) {
      for (let speedKmh = 70; speedKmh <= 130; speedKmh += 10) {
        for (let tempC = -10; tempC <= 30; tempC += 2) expect(plan({ speedKmh, tempC }, { mix }).rangeKm.high).toBeLessThan(ROAD_KM);
      }
    }
  });

  it('sneller rijden: het bereik wordt korter op de baan, de rit blijft staan', () => {
    const slow = plan({ speedKmh: 90 });
    const fast = plan({ speedKmh: 130 });
    expect(fast.rangeT.safe).toBeLessThan(slow.rangeT.safe);
    expect(fast.rangeT.high).toBeLessThan(slow.rangeT.high);
    expect(fast.markers[0].t).toBe(slow.markers[0].t);
  });

  it('een rit verder dan de baan staat aan het einde', () => {
    const [m] = plan({}, { km: 400 }).markers;
    expect(m.t).toBe(1);
    expect(m.beyond).toBe(true);
  });
});
