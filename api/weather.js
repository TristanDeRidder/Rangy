/**
 * Online versie van de Vite-proxy voor het weer (zie vite.config.js): /api/weather → API Ninjas.
 * De sleutel (API_NINJAS_KEY) staat als omgevingsvariabele in Vercel en komt nooit in de browser.
 */
const TARGET = 'https://api.api-ninjas.com/v1/weather';
// zelfde plek binnen 10 minuten: antwoord uit de cache van Vercel (spaart het maandquotum)
const CACHE = 'public, max-age=0, s-maxage=600';

/** Getal uit de URL, afgerond op 2 decimalen (± 1 km), of null als het ontbreekt of niet klopt. */
function coord(params, name, max) {
  const raw = params.get(name);
  if (raw === null || raw.trim() === '') return null;
  const value = Number(raw);
  return Number.isFinite(value) && Math.abs(value) <= max ? value.toFixed(2) : null;
}

export async function GET(request) {
  const key = process.env.API_NINJAS_KEY;
  if (!key) return Response.json({ message: 'API_NINJAS_KEY ontbreekt.' }, { status: 503 });

  const { searchParams } = new URL(request.url);
  const lat = coord(searchParams, 'lat', 90);
  const lon = coord(searchParams, 'lon', 180);
  if (lat === null || lon === null) return Response.json({ message: 'Ongeldige plaats.' }, { status: 400 });

  try {
    const res = await fetch(`${TARGET}?${new URLSearchParams({ lat, lon })}`, {
      headers: { 'X-Api-Key': key },
      signal: AbortSignal.timeout(8000),
    });
    return new Response(await res.text(), {
      status: res.status,
      headers: { 'Content-Type': 'application/json', 'Cache-Control': res.ok ? CACHE : 'no-store' },
    });
  } catch {
    return Response.json({ message: 'De weerdienst antwoordt niet.' }, { status: 502 });
  }
}
