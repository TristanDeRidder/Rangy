/**
 * Inhoud van de Uitleg-pagina: staat in uitleg.json, zodat tekst aanpassen kan zonder de code te raken.
 *
 * Per onderwerp:
 *  - id, group (null = niet in het overzicht, alleen voor een "?"), title, sub
 *  - short: korte tekst voor de "?"-knop (HintDialog); more: welk onderwerp "Meer uitleg" opent (standaard het onderwerp zelf)
 *  - video: pad van een clip in /public voor de "?", bv. '/videos/temperatuur.mp4', of null
 *  - blocks: de volledige pagina (zie Blocks in parts.jsx): lead, p, h, note, items, bullets, table, bars, sources
 *  - aliases: oude id's die naar dit onderwerp leiden (bv. "terrein", nu deel van "soort-weg")
 * Cijfers staan als plaatshouder in de tekst ({res}, {range.low}, ...) en komen uit het rekenmodel (zie context.js).
 */
import content from './uitleg.json';

export const INTRO = content.intro;
export const GROUPS = content.groups;
export const TOPICS = content.topics;
export const SOURCES = content.sources;
export const BARS = content.bars;

export const topicById = (id) => TOPICS.find((t) => t.id === id || t.aliases?.includes(id));
