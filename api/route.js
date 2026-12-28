/**
 * Online versie van de Vite-proxy voor routes (zie vite.config.js): /api/route → GraphHopper.
 * De sleutel (GRAPHHOPPER_KEY) staat als omgevingsvariabele in Vercel en komt nooit in de browser.
 * Aanvaardt alleen twee punten in en rond België en stelt de vraag zelf samen,
 * zodat de dagelijkse credits niet voor andere routes gebruikt kunnen worden.
 */
const TARGET = 'https://graphhopper.com/api/1/route';
const AREA = { lon: [2.4, 6.5], lat: [49.4, 51.6] };

const inside = (value, [min, max]) => typeof value === 'number' && value >= min && value <= max;
const isPoint = (p) => Array.isArray(p) && p.length === 2 && inside(p[0], AREA.lon) && inside(p[1], AREA.lat);

export async function POST(request) {
  const key = process.env.GRAPHHOPPER_KEY;
  if (!key) return Response.json({ message: 'GRAPHHOPPER_KEY ontbreekt.' }, { status: 503 });

  const points = await request.json().then((b) => b?.points, () => null);
  if (!Array.isArray(points) || points.length !== 2 || !points.every(isPoint)) {
    return Response.json({ message: 'Ongeldige route.' }, { status: 400 });
  }

  try {
    const res = await fetch(`${TARGET}?${new URLSearchParams({ key })}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      // zelfde vraag als in src/route/routeApi.js
      body: JSON.stringify({
        profile: 'car',
        points,
        details: ['road_class', 'max_speed'],
        points_encoded: false,
        instructions: false,
        calc_points: true,
      }),
      signal: AbortSignal.timeout(8000),
    });
    return new Response(await res.text(), {
      status: res.status,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' },
    });
  } catch {
    return Response.json({ message: 'De routedienst antwoordt niet.' }, { status: 502 });
  }
}
