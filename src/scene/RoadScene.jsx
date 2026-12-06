import RoadSceneSVG from './svg/RoadSceneSVG.jsx';

/**
 * De baan. Krijgt het plan van het rekenmodel (buildPlan) en rekent zelf niets.
 * `play`: mag de baan uitrollen (eerste beeld)? Niet zolang het welkom open staat of de baan niet zichtbaar is.
 * @param {{ plan: import('../scenario/types.js').Plan, play?: boolean }} props
 */
export default function RoadScene({ plan, play }) {
  return <RoadSceneSVG plan={plan} play={play} />;
}
