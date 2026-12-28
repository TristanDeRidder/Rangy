/**
 * Eén schaal voor afstanden op de baan.
 * t = 0 bij de auto, t = 1 aan het einde van de schaal; de SVG zet t om naar een y-positie in perspectief.
 */

/**
 * Lengte van de baan in km. Vast, zodat het bereik zichtbaar korter of langer wordt als je een omstandigheid verandert
 * en een rit altijd op dezelfde plaats staat [ontwerpkeuze].
 * 700 km dekt elk bereik dat het model kan geven (hoogstens ± 670 km, bij 70 km/u en 22 °C, zie projection.test.js).
 * Verdere ritten staan aan het einde van de baan, met hun echte afstand op het label.
 */
export const ROAD_KM = 700;

export function toT(km) {
  return Math.min(1, Math.max(0, km / ROAD_KM));
}

/**
 * Perspectief van de baan: verder weg = dichter bij de horizon.
 * Geeft de y-positie (0 = horizon, 1 = onderrand) voor een t; t = 1 ligt precies op de horizon.
 * Minder perspectief dan voorheen (walkthrough #11): het einde van het bereik krijgt meer plaats.
 * Met K = 1,2 is de strook tussen zeker (t ± 0,6) en mogelijk (t ± 0,8) ± 2,5 keer zo hoog als met
 * de vroegere 1 / (1 + 4t) [eigen berekening, ontwerpkeuze].
 */
export const PERSPECTIVE_K = 1.2;
export function perspectiveY(t) {
  return (1 - t) / (1 + PERSPECTIVE_K * t);
}
