/**
 * Cijfers voor de teksten in uitleg.json. De teksten staan in JSON, de cijfers komen altijd uit het
 * rekenmodel (scenario/explain.js, scenario/winter.js) of uit het plan, nooit vast in de tekst.
 *
 * In de JSON verwijst `{pad.naar.waarde}` naar een waarde in de context hieronder:
 *  - een getal of tekst komt er zoals het is
 *  - een bereik uit het model ({ low, high }) wordt "zeker–mogelijk", bv. "300–390" (afgerond op 10 km), of "± 300"
 *    als beide gelijk zijn. Zeker = low min 10 % reserve, zoals overal in Rangy (walkthrough #1).
 *    Wat tot een lege batterij gaat (referentiewagen, temperatuur), staat al als tekst in de context.
 * `*tekst*` staat cursief (titels in de bronnenlijst, zoals in APA).
 */
import { speedRows, speedVariation, roadRows, loadRows, terrainRows, carFacts, windRows, warmupRows, BASE } from '../../scenario/explain.js';
import { cityWinter, highwayWinter } from '../../scenario/winter.js';
import { TERRAIN, KG_PER_PASSENGER, KG_PER_BAG } from '../../scenario/vehicle.js';
import { RESERVE, EXPRES_LIMIT_KMH, SPEED_TOLERANCE_KMH } from '../../scenario/roads.js';
import { CHARGE_FROM, CHARGE_TO } from '../../scenario/plan.js';
import { DEFAULT_MIX, LONG_KM, LONG_MIX } from '../../scenario/trips.js';
import { STATUS_LABEL } from '../../scene/shared/theme.js';

export const r10 = (km) => Math.round(km / 10) * 10;
const r5 = (km) => Math.round(km / 5) * 5;
/** Temperatuur met een echt minteken (bv. "−5 °C"). */
export const degC = (t) => `${t < 0 ? '−' : ''}${Math.abs(t)} °C`;
/** Twee waarden als tekst: "330–390", of "± 330" als beide gelijk zijn. */
export const span = ({ low, high }, r = r10) => (r(low) === r(high) ? `± ${r(low)}` : `${r(low)}–${r(high)}`);
/** Zeker bereik bij een bereik uit het model: minst zuinige variant met nog 10 % in de batterij. */
export const zeker = (band) => band.low * (1 - RESERVE);
/** Bereik als "zeker–mogelijk", bv. "300–390". */
export const reach = (band) => span({ low: zeker(band), high: band.high });
const nl1 = (x) => x.toLocaleString('nl-BE', { maximumFractionDigits: 1 });
/** Deel van een volle batterij als percent, met één decimaal (bv. "4,6 %"). */
const pct1 = (x) => `${(x * 100).toLocaleString('nl-BE', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} %`;
const pct = (x) => Math.round(x * 100);

const isBand = (v) => v != null && typeof v === 'object' && 'low' in v && 'high' in v;

/** Waarde op een pad als "a.b.0.c", of undefined. */
export function lookup(ctx, path) {
  return path.split('.').reduce((v, k) => (v == null ? undefined : v[k]), ctx);
}

/** Vult de plaatshouders in een tekst. Een onbekende plaatshouder blijft zichtbaar staan, zodat ze opvalt. */
export function fill(text, ctx) {
  return String(text).replace(/\{([\w.]+)\}/g, (all, path) => {
    const v = lookup(ctx, path);
    if (v == null) return all;
    return isBand(v) ? reach(v) : String(v);
  });
}

/** De koude stadsrit opgesplitst in blokjes (zoals vroeger in WinterPanel): wat over is, de marge, verwarming, koude batterij. */
function winterContext() {
  const city = cityWinter();
  const hwy = highwayWinter(110);
  const warmMid = (city.warm.low + city.warm.high) / 2;
  const total = Math.round(r10(warmMid) / 10);
  const keepLow = Math.round(city.cold.low / 10);
  const keepHigh = Math.round(city.cold.high / 10);
  const coldBlocks = Math.round((city.coldLoss.low + city.coldLoss.high) / 2 / 10);
  const heatBlocks = total - keepHigh - coldBlocks;
  return {
    warm: r10(warmMid),
    cold: span(city.cold, r5),
    lossLow: r5(warmMid - city.cold.high),
    lossHigh: r5(warmMid - city.cold.low),
    heat: span(city.heatLoss),
    coldBattery: span(city.coldLoss),
    hwyCold: span(hwy.coldLoss),
    hwyHeat: span(hwy.heatLoss),
    // in km (1 blokje = 10 km)
    km: { total: total * 10, keep: keepLow * 10, margin: (keepHigh - keepLow) * 10, heat: heatBlocks * 10, cold: coldBlocks * 10 },
  };
}

function buildStatic() {
  const variation = speedVariation();
  const warmup = warmupRows();
  const coldRow = warmup[warmup.length - 1];
  const [w] = windRows([10]);
  const roads = roadRows().map((r) => ({ ...r, temp: degC(r.tempC) }));
  const { extraKg, rows: loadRowsList } = loadRows();
  const [city, hwy] = loadRowsList;
  const terrain = Object.fromEntries(terrainRows().map((r) => [r.terrain, { ...r, label: TERRAIN[r.terrain].label.toUpperCase() }]));

  return {
    res: Math.round(RESERVE * 100),
    maxShare: 100 - Math.round(RESERVE * 100),
    from: Math.round(CHARGE_FROM * 100),
    to: Math.round(CHARGE_TO * 100),
    kgPassenger: KG_PER_PASSENGER,
    kgBag: KG_PER_BAG,
    tol: SPEED_TOLERANCE_KMH,
    expres: EXPRES_LIMIT_KMH,
    baseTemp: BASE.tempC,
    baseSpeed: BASE.speedKmh,
    mix: { kom: pct(DEFAULT_MIX.kom), expres: pct(DEFAULT_MIX.expres), snel: pct(DEFAULT_MIX.snel) },
    long: { km: LONG_KM, kom: pct(LONG_MIX.kom), expres: pct(LONG_MIX.expres), snel: pct(LONG_MIX.snel) },
    label: Object.fromEntries(Object.entries(STATUS_LABEL).map(([k, v]) => [k, v.toUpperCase()])),
    speed: speedRows(),
    variation: { ...variation, loss: nl1(variation.lossPct) },
    warmup: {
      rows: warmup.map((r) => [degC(r.tempC), pct1(r.zonder.worst), pct1(r.opwarmen.worst), pct1(r.voorverwarmd.worst)]),
      coldTemp: degC(coldRow.tempC),
      coldRatio: nl1(coldRow.opwarmen.worst / coldRow.zonder.worst),
    },
    car: Object.fromEntries(Object.entries(carFacts()).map(([k, band]) => [k, span(band)])), // tot een lege batterij
    wind: { ...w, kmh: Math.round(w.kmh) },
    roads,
    roadsMax: Math.max(...roads.flatMap((r) => [r.kom.high, r.expres.high, r.snel.high])),
    load: { extraKg, city: { ...city, loss: Math.round(city.lossPct) }, hwy: { ...hwy, loss: Math.round(hwy.lossPct) } },
    terrain,
    terrainGrade: { glooiend: TERRAIN.glooiend.gradePct, heuvelachtig: TERRAIN.heuvelachtig.gradePct },
    winter: winterContext(),
  };
}

let cache = null;
/** Cijfers die niet van de keuzes van de gebruiker afhangen. Eén keer berekend. */
export function staticContext() {
  if (!cache) cache = buildStatic();
  return cache;
}

/** Alle cijfers voor een onderwerp: de vaste plus wat uit het plan komt (zeker en mogelijk bereik, zwaarste dag, jouw mix). */
export function planContext(plan) {
  const ctx = { ...staticContext() };
  if (!plan) return ctx;
  const b = plan.rangeKm;
  ctx.range = { safe: r10(b.safe), high: r10(b.high), mid: r10(b.mid) };
  const busy = plan.busiest;
  if (busy && busy.km > 0) ctx.busy = { km: Math.round(busy.km), pct: Math.round(busy.share.worst * 100) };
  // jouw mix (Mix van wegen), alleen met vaste ritten; anders geldt de standaardmix
  if (busy && busy.km > 0) ctx.own = { kom: pct(plan.mix.kom), expres: pct(plan.mix.expres), snel: pct(plan.mix.snel) };
  return ctx;
}
