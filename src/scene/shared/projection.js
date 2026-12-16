/**
 * Eén schaal voor afstanden op de baan.
 * t = 0 bij de auto, t = 1 aan het einde van de schaal; de SVG zet t om naar een y-positie in perspectief.
 */

/**
 * Lengte van de schaal: ruim genoeg voor het bereik en de verste rit, afgerond op 100 km.
 * Hoogstens anderhalve keer het mogelijke bereik: anders duwt één lange rit (bv. vakantie) de grenzen naar
 * onderen, waar de baan breed is en hun labels geen plaats hebben (walkthrough #11). Verdere ritten staan
 * aan het einde van de baan, met hun echte afstand op het label [ontwerpkeuze].
 */
export function scaleMaxKm(highKm, tripKms = []) {
  const farTrip = Math.min(Math.max(0, ...tripKms) * 1.1, highKm * 1.5);
  const far = Math.max(highKm * 1.25, farTrip, 300);
  return Math.ceil(far / 100) * 100;
}

export function toT(km, maxKm) {
  return Math.min(1, Math.max(0, km / maxKm));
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
