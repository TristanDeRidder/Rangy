/**
 * Bouwstenen voor de onderwerpen in de Uitleg. Eén stijl voor alle onderwerpen:
 *  - tekst zoals bij "Hoe werkt Rangy?": openingszin, kopjes, alinea's, labels met een kleur, noten
 *  - tabellen zoals bij "Referentiewagen": omlijnd, labels grijs links, waarden vet rechts
 *  - balken zoals bij "Temperatuur": blokjes van 10 km, met het bereik in groot
 * De inhoud staat in uitleg.json; `Blocks` zet elk blok om naar de juiste bouwsteen.
 */
import { Fragment } from 'react';
import { COLORS } from '../../scene/shared/theme.js';
import { eyebrow, mono } from '../cls.js';
import { BARS, SOURCES } from './topics.js';
import { fill, lookup, reach, zeker } from './context.js';

/** Kleuren die de JSON bij naam gebruikt. */
const COLOR = { reach: COLORS.reach, margin: COLORS.margin, charge: COLORS.charge, grey: '#9A9A9A' };

/** Tekst met plaatshouders ingevuld; `*tekst*` cursief. */
function Text({ text, ctx }) {
  const parts = fill(text, ctx).split(/(\*[^*]+\*)/g);
  return parts.map((p, i) => (p.startsWith('*') && p.endsWith('*') && p.length > 2 ? <i key={i}>{p.slice(1, -1)}</i> : <Fragment key={i}>{p}</Fragment>));
}

/** Grote openingszin bovenaan een onderwerp. */
const Lead = ({ children }) => <p className="text-[17px] leading-6">{children}</p>;
/** Gewone alinea. */
const P = ({ children }) => <p className="text-[15px] leading-5.5">{children}</p>;
/** Kopje binnen een onderwerp. */
const H = ({ children }) => <h3 className="mt-2 font-mono text-[12px] font-semibold tracking-widest">{children}</h3>;
/** Aanname of bron, kleiner en grijs. */
const Note = ({ children }) => <p className="text-[12.5px] leading-4.5 text-muted">{children}</p>;

/** Label in de kleur van de baan (of zonder kleur), met uitleg eronder. */
function Items({ items, ctx }) {
  return (
    <ul className="flex flex-col gap-2.5">
      {items.map((it) => (
        <li key={it.label} className="flex flex-col gap-1">
          <span
            className={`self-start font-mono text-[12px] font-semibold tracking-[0.06em] ${it.color ? 'px-1.75 py-0.75' : ''}`}
            style={it.color ? { background: COLOR[it.color] } : undefined}
          >
            <Text text={it.label} ctx={ctx} />
          </span>
          <P>
            <Text text={it.text} ctx={ctx} />
          </P>
        </li>
      ))}
    </ul>
  );
}

function Bullets({ items, ctx }) {
  return (
    <ul className="flex flex-col gap-1.5 list-disc pl-5 text-[15px] leading-5.5">
      {items.map((t) => (
        <li key={t}>
          <Text text={t} ctx={ctx} />
        </li>
      ))}
    </ul>
  );
}

const caption = (text, ctx) => text && <figcaption className={eyebrow}>{fill(text, ctx)}</figcaption>;

/**
 * Tabel zoals bij de referentiewagen: omlijnd, eerste kolom als label (grijs), de rest als waarden (vet, rechts).
 * `rows`: een lijst in de JSON, of een pad naar rijen in de context (bv. "warmup.rows").
 */
function Table({ head, rows, caption: cap, ctx }) {
  const list = typeof rows === 'string' ? lookup(ctx, rows) : rows;
  const cell = `${mono} text-[12px] font-semibold text-right`;
  const label = `${mono} text-[11px] font-normal text-muted text-left`;
  return (
    <figure className="flex flex-col gap-2">
      <div className="bg-surface border border-ink rounded-xl px-3.5 py-1">
        <table className="w-full border-collapse">
          {head && (
            <thead>
              <tr className="border-b border-line">
                {head.map((h, i) => (
                  <th key={i} scope="col" className={`py-2.75 ${mono} text-[11px] font-normal text-muted ${i ? 'text-right pl-2' : 'text-left'}`}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
          )}
          <tbody>
            {list.map(([first, ...cells]) => (
              <tr key={first} className="border-b border-line last:border-b-0">
                <th scope="row" className={`py-2.75 pr-3 whitespace-nowrap ${label}`}>
                  {fill(first, ctx)}
                </th>
                {cells.map((c, i) => (
                  <td key={i} className={`py-2.75 pl-2 ${cell}`}>
                    {fill(c, ctx)}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {caption(cap, ctx)}
    </figure>
  );
}

/** Stukken van een balk in blokjes van 10 km; afronden op het totaal, zodat de stukken samen kloppen. */
function cellsOf(segments) {
  const cells = [];
  let km = 0;
  for (const { color, km: part } of segments) {
    const before = Math.round(km / 10);
    km += Math.max(0, part);
    for (let i = before; i < Math.round(km / 10); i += 1) cells.push(COLOR[color]);
  }
  return cells;
}

/**
 * Balken zoals bij Temperatuur: blokjes van 10 km, het bereik in groot rechts.
 * Een rij met `band` (pad naar { low, high } uit het model) wordt groen tot zeker (met 10 % reserve) en geel tot mogelijk;
 * een rij met `segments` krijgt de stukken zoals opgegeven. Alle rijen in een blok hebben dezelfde schaal
 * (`max`: een pad naar een gedeelde schaal over meerdere blokken).
 */
function Bars({ rows, legend, caption: cap, max, ctx }) {
  const prepared = rows.map((r) => {
    if (r.band) {
      const band = lookup(ctx, r.band);
      return {
        label: r.label,
        value: reach(band),
        segments: [
          { color: 'reach', km: zeker(band) },
          { color: 'margin', km: band.high - zeker(band) },
        ],
      };
    }
    return {
      label: r.label,
      value: fill(r.value, ctx),
      segments: r.segments.map((s) => ({ color: s.color, km: lookup(ctx, s.km) })),
    };
  });
  const totalKm = (r) => r.segments.reduce((sum, s) => sum + Math.max(0, s.km), 0);
  const slots = Math.ceil((max ? lookup(ctx, max) : Math.max(...prepared.map(totalKm))) / 10);
  return (
    <figure className="flex flex-col gap-3 mt-1.5">
      {prepared.map((r) => {
        const cells = cellsOf(r.segments);
        const label = fill(r.label, ctx);
        return (
          <div key={label} className="flex flex-col gap-1.5">
            <div className="flex justify-between items-baseline gap-3 text-[12px]">
              <span className={mono}>{label}</span>
              <span className="shrink-0 font-doto font-black text-[34px] leading-8.5">
                {r.value}
                <small className={`${mono} text-[12px] font-semibold`}> KM</small>
              </span>
            </div>
            <div className="flex gap-0.5" role="img" aria-label={`${label}: ${r.value} km`}>
              {Array.from({ length: Math.max(slots, cells.length) }, (_, i) => (
                <span key={i} className="flex-1 h-5.5 max-w-1.5" style={{ background: cells[i] ?? 'transparent' }} />
              ))}
            </div>
          </div>
        );
      })}
      <ul className="grid grid-cols-2 gap-x-3 gap-y-1.5 font-mono text-[12px] tracking-[0.06em]">
        {(legend ?? BARS.legend).map((l) => (
          <li key={l.label} className="flex items-center gap-1.5">
            <i className="size-2.5 inline-block" style={{ background: COLOR[l.color] }} />
            {l.label}
          </li>
        ))}
      </ul>
      <p className={eyebrow}>{BARS.scale}</p>
      {caption(cap, ctx)}
    </figure>
  );
}

/** Bronnenlijst in APA, in een kader zoals de tabellen. Titels die in APA cursief staan, staan in de JSON tussen *sterretjes*. */
function Sources({ ctx }) {
  return (
    <ul className="bg-surface border border-ink rounded-xl px-3.5 py-1">
      {SOURCES.map(({ ref, url, use }) => (
        <li key={url} className="flex flex-col gap-1 py-2.75 border-b border-line last:border-b-0">
          <span className={`${mono} text-[11px] text-muted uppercase`}>{use}</span>
          <p className="text-[13.5px] leading-4.75">
            <Text text={ref} ctx={ctx} />{' '}
            <a href={url} target="_blank" rel="noreferrer" className="underline underline-offset-3 break-all">
              {url}
            </a>
          </p>
        </li>
      ))}
    </ul>
  );
}

/**
 * Zet de blokken van een onderwerp (uitleg.json) om naar bouwstenen.
 * Een blok met `if` verschijnt alleen als die waarde in de context bestaat (bv. "busy": er is een zwaarste dag).
 * @param {{ blocks: object[], ctx: object }} props
 */
export function Blocks({ blocks, ctx }) {
  return blocks
    .filter((b) => !b.if || lookup(ctx, b.if) != null)
    .map((b, i) => {
      switch (b.type) {
        case 'lead':
          return <Lead key={i}><Text text={b.text} ctx={ctx} /></Lead>;
        case 'p':
          return <P key={i}><Text text={b.text} ctx={ctx} /></P>;
        case 'h':
          return <H key={i}>{fill(b.text, ctx)}</H>;
        case 'note':
          return <Note key={i}><Text text={b.text} ctx={ctx} /></Note>;
        case 'items':
          return <Items key={i} items={b.items} ctx={ctx} />;
        case 'bullets':
          return <Bullets key={i} items={b.items} ctx={ctx} />;
        case 'table':
          return <Table key={i} head={b.head} rows={b.rows} caption={b.caption} ctx={ctx} />;
        case 'bars':
          return <Bars key={i} rows={b.rows} legend={b.legend} caption={b.caption} max={b.max} ctx={ctx} />;
        case 'sources':
          return <Sources key={i} ctx={ctx} />;
        default:
          return null;
      }
    });
}
