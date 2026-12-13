import { useCallback, useEffect, useRef, useState } from 'react';
import { useScenario } from './scenario/useScenario.js';
import { useWeather } from './weather/useWeather.js';
import { placeOf } from './route/municipalities.js';
import RoadScene from './scene/RoadScene.jsx';
import Topbar from './ui/Topbar.jsx';
import Result from './ui/Result.jsx';
import Tabs, { useSwipe } from './ui/Tabs.jsx';
import WeekCard from './ui/WeekCard.jsx';
import Controls from './ui/Controls.jsx';
import Panel from './ui/Panel.jsx';
import TripsPanel, { TripsFooter } from './ui/TripsPanel.jsx';
import ExplainPanel, { topicById } from './ui/explain/ExplainPanel.jsx';
import HintDialog from './ui/HintDialog.jsx';
import WelcomeDialog, { welcomeSeen } from './ui/WelcomeDialog.jsx';
import ConclusionPanel, { ConclusionFooter } from './ui/ConclusionPanel.jsx';
import { useSheetDrag } from './ui/useSheetDrag.js';
import { conclusion } from './scenario/conclusion.js';
import { IconArrow } from './ui/icons.jsx';
import { SwapText } from './ui/motion.jsx';
import { btnPrimary, card } from './ui/cls.js';

const WIDE = '(min-width: 900px)';
/** Laptop met plaats voor drie kolommen (resultaat, baan, week); smaller: baan en week in tabs. */
const FULL = '(min-width: 1280px)';
/** Weer zolang er geen thuisgemeente is. */
const GENT = placeOf(44021, null);
// ruimte voor de ingeklapte dock onderaan (balk 62 + tussenruimte 12 + knop 48 + onderrand 20),
// tot de echte hoogte gemeten is (zie useDockHeight)
const DOCK_DEFAULT = 'calc(142px + env(safe-area-inset-bottom))';
// animatie 4: de balk groeit uit tot het paneel
const DOCK_TRANSITION =
  'background-color 120ms, border-color 350ms var(--ease-soft), box-shadow 350ms var(--ease-soft), padding 350ms var(--ease-soft), translate 350ms var(--ease-soft)';

/**
 * Hoogte van de ingeklapte dock, zodat de baan er precies boven past.
 * Gaat de samenvatting naar twee regels, dan groeit de dock mee.
 * Open is de dock een paneel over de baan heen: die hoogte telt niet.
 */
function useDockHeight(ref, collapsed) {
  const [h, setH] = useState(null);
  useEffect(() => {
    const el = ref.current;
    if (!el || !collapsed) return undefined;
    const ro = new ResizeObserver(([e]) => setH(Math.ceil(e.borderBoxSize?.[0]?.blockSize ?? el.offsetHeight)));
    ro.observe(el);
    return () => ro.disconnect();
  }, [ref, collapsed]);
  return h;
}

function useMediaQuery(query) {
  const get = () => {
    try { return window.matchMedia(query).matches; } catch { return false; }
  };
  const [match, setMatch] = useState(get);
  useEffect(() => {
    const mq = window.matchMedia(query);
    const on = () => setMatch(mq.matches);
    mq.addEventListener('change', on);
    return () => mq.removeEventListener('change', on);
  }, [query]);
  return match;
}

export default function App() {
  // plan = het rekenmodel (resultaat, baan, week, Mijn ritten, Uitleg)
  const { plan, trips, situation, controls: setters, setWind, tempMode, setTodayTemp, guessKm, setGuessKm, ...actions } = useScenario();
  const wide = useMediaQuery(WIDE);
  const full = useMediaQuery(FULL);
  const [view, setView] = useState('overview'); // 'overview' | 'trips' | 'explain' | 'conclusion'
  const [tab, setTab] = useState('baan'); // gsm: 'baan' | 'week'
  const [tripsFocus, setTripsFocus] = useState(null); // wat open staat bij het openen van Mijn ritten: 'situatie' of een rit-id
  const openTrips = (focus = null) => {
    setTripsFocus(focus);
    setView('trips');
    setSheetOpen(false); // terug van Mijn ritten: omstandigheden dicht, zodat de baan en de week zichtbaar zijn
  };
  // gsm: Baan en Week staan naast elkaar in een rij die schuift (350 ms); bij vegen volgt de rij de vinger
  const trackRef = useRef(null);
  const swipe = useSwipe(
    () => setTab('week'),
    () => setTab('baan'),
    { trackRef, index: tab === 'week' ? 1 : 0, count: 2 },
  );
  const [topic, setTopic] = useState(null); // onderwerp in de Uitleg, null = overzicht
  const [hint, setHint] = useState(null); // onderwerp van de open "?"
  const [sheetOpen, setSheetOpen] = useState(false); // dicht bij de start: eerst de baan (gebruikerstest)
  const sheetDrag = useSheetDrag({ open: sheetOpen, onOpen: () => setSheetOpen(true), onClose: () => setSheetOpen(false) });
  // weer van de thuisplaats (zelfde middelpunt als de routes), Gent zolang er geen is (walkthrough #16)
  const weatherPlace = placeOf(situation.home, situation.homePart) ?? GENT;
  const weather = useWeather(weatherPlace);
  const [welcomeOpen, setWelcomeOpen] = useState(() => !welcomeSeen());
  const todayC = weather.status === 'ready' ? weather.data.tempC : undefined;
  // eerste beeld (baan uitrollen, balkjes vullen) pas als het welkom dicht is
  // "Hoe rekent Rangy?" in het welkom: welkom even dicht, na de Uitleg terug op dezelfde stap (walkthrough #6)
  const [resumeWelcome, setResumeWelcome] = useState(false);
  const intro = !welcomeOpen && !resumeWelcome;

  // nieuw weer binnen, of terug naar VANDAAG: de temperatuur van vandaag geldt (alleen als de toggle op VANDAAG staat)
  useEffect(() => {
    if (todayC !== undefined && tempMode === 'today') setTodayTemp(todayC);
  }, [todayC, tempMode, setTodayTemp]);
  /** Voor Omstandigheden en de Conclusie: waar het weer vandaan komt en of de temperatuur die van vandaag is. */
  const weatherInfo = {
    ready: weather.status === 'ready',
    // tijdens het laden staat VANDAAG al aan en toont Omstandigheden "WEER LADEN…" (testronde #7)
    loading: weather.status === 'loading',
    place: weatherPlace.name,
    todayC,
    mode: tempMode === 'today' && weather.status !== 'error' ? 'today' : 'chosen',
  };

  // wind van vandaag naar het rekenmodel (zie scenario/wind.js); geen weer = geen wind
  const windMs = weather.status === 'ready' ? weather.data.windMs : null;
  const windDeg = weather.status === 'ready' ? weather.data.windDeg : null;
  useEffect(() => {
    setWind(windMs != null ? { speedMs: windMs, fromDeg: windDeg ?? 0 } : null);
  }, [windMs, windDeg, setWind]);
  const mainRef = useRef(null);
  const dockRef = useRef(null);
  const dockH = useDockHeight(dockRef, !wide && !sheetOpen);

  const close = useCallback(() => setView('overview'), []);
  // gsm: Omstandigheden sluiten met Escape (walkthrough #12); een open "?", welkom of paneel gaat voor.
  // Stond de focus in het paneel, dan gaat ze terug naar de knop (de velden worden onbereikbaar).
  useEffect(() => {
    if (wide || !sheetOpen || view !== 'overview' || hint || welcomeOpen) return;
    const onKey = (e) => {
      if (e.key !== 'Escape' || e.defaultPrevented) return;
      if (document.getElementById('omstandigheden')?.contains(document.activeElement)) document.getElementById('omst-knop')?.focus();
      setSheetOpen(false);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, [wide, sheetOpen, view, hint, welcomeOpen]);
  // Uitleg dicht na "Hoe rekent Rangy?" in het welkom: welkom terug openen (zelfde stap, zelfde keuzes)
  useEffect(() => {
    if (resumeWelcome && view !== 'explain') {
      setResumeWelcome(false);
      setWelcomeOpen(true);
    }
  }, [resumeWelcome, view]);
  /** Uitleg openen, op het overzicht (null) of meteen bij een onderwerp. */
  const explain = (id = null) => {
    setTopic(id);
    setView('explain');
  };
  const explainTopic = topic && topicById(topic);

  // Op de gsm bedekt een paneel het hele scherm: het overzicht erachter is dan niet bereikbaar
  useEffect(() => {
    if (mainRef.current) mainRef.current.inert = !wide && view !== 'overview';
  }, [wide, view]);

  // Conclusie: pas als er een rit met een afstand is. Eerst kijkt de bezoeker naar de baan en de week,
  // daarna gaat hij met deze knop naar de afsluiter (gekozen na de vergelijking in Figma, v8 optie 1).
  const hasResult = (plan.busiest?.km ?? 0) > 0 || plan.occasional.some((o) => o.distanceKm > 0);
  const tripsBtn = (
    <button
      type="button"
      className={
        hasResult
          ? 'flex-1 min-w-0 h-12 px-4 rounded-3xl border border-ink bg-surface flex items-center justify-center font-mono text-[12px] font-semibold tracking-[0.12em]'
          : `${btnPrimary} justify-between px-5`
      }
      onClick={() => (view === 'trips' ? close() : openTrips())}
      aria-expanded={view === 'trips'}
    >
      <span className="truncate">MIJN RITTEN · {trips.length}</span>
      {!hasResult && <IconArrow />}
    </button>
  );
  const cta = hasResult ? (
    <div className="flex gap-2.5">
      {tripsBtn}
      {/* kleinste gsm (< 380 px): pijl weg, zodat "MIJN RITTEN · 4" niet afgekapt wordt (walkthrough #26) */}
      <button
        type="button"
        className={`${btnPrimary} shrink-0 justify-center gap-3 px-4 max-[379.98px]:w-auto max-[379.98px]:px-4 min-[380px]:flex-1 min-[380px]:min-w-0 min-[380px]:justify-between`}
        onClick={() => setView('conclusion')}
        aria-expanded={view === 'conclusion'}
      >
        <span>CONCLUSIE</span>
        <span className="max-[379.98px]:hidden">
          <IconArrow />
        </span>
      </button>
    </div>
  ) : (
    tripsBtn
  );

  return (
    <div>
      {/* gsm: precies één schermhoogte (dvh = zonder de balken van de browser), niets om te scrollen */}
      <div
        className={wide ? '' : 'flex flex-col h-dvh overflow-hidden'}
        style={wide ? undefined : { paddingBottom: dockH ?? DOCK_DEFAULT }}
        ref={mainRef}
      >
        <Topbar onInfo={() => (view === 'explain' ? close() : explain())} />

        {wide ? (
          // laptop: zin in gewone taal boven de baan (walkthrough #9). Vanaf 1280 px drie kolommen; smaller:
          // baan en week in tabs naast het resultaat. Een open paneel zweeft rechts; de baan houdt haar grootte
          // (geen scale meer, walkthrough #24). Smaller dan 1280 px schuift de baan naar links en wijkt de linkerkolom.
          <div
            className={`grid gap-8 items-center max-w-378 mx-auto pt-6 px-12 pb-10 low:pt-2 low:pb-5 min-h-[calc(100vh-80px)] ${
              full ? 'grid-cols-[380px_1fr_360px]' : 'grid-cols-[360px_1fr]'
            }`}
          >
            <div
              className={`flex flex-col gap-7 low:gap-4 transition-[opacity,translate] duration-350 ease-soft ${
                !full && view !== 'overview' ? 'opacity-0 -translate-x-8 pointer-events-none' : ''
              }`}
              inert={!full && view !== 'overview' ? 'true' : undefined}
            >
              <Result plan={plan} weatherReady={weatherInfo.ready} onCar={() => explain('referentiewagen')} />
              <Controls variant="panel" inputs={plan.inputs} weather={weatherInfo} onHint={setHint} {...setters} />
              {cta}
            </div>
            <div
              className={`flex flex-col items-center gap-4 min-w-0 transition-[translate] duration-350 ease-soft ${
                view === 'overview' ? '' : full ? '-translate-x-16' : '-translate-x-102'
              }`}
            >
              {!full && (
                <Tabs
                  idBase="laptop"
                  tabs={[
                    { id: 'baan', label: 'BAAN' },
                    { id: 'week', label: 'WEEK' },
                  ]}
                  value={tab}
                  onChange={setTab}
                />
              )}
              {(full || tab === 'baan') && (
                <div
                  className="w-full flex flex-col items-center"
                  {...(full ? {} : { role: 'tabpanel', id: 'laptop-panel-baan', 'aria-labelledby': 'laptop-tab-baan' })}
                >
                  <p className="max-w-100 mx-auto px-2 text-center text-balance text-[15px] leading-[1.4]">
                    <SwapText mode="fade">{conclusion(plan)}</SwapText>
                  </p>
                  {/* ruimte bovenaan: de labels van verre ritten steken boven de baan uit */}
                  <div className="w-full flex justify-center pt-10">
                    <RoadScene plan={plan} play={intro} />
                  </div>
                </div>
              )}
              {!full && tab === 'week' && (
                <section
                  className={`${card} py-2 w-full max-w-100`}
                  role="tabpanel"
                  id="laptop-panel-week"
                  aria-labelledby="laptop-tab-week"
                >
                  <WeekCard plan={plan} active={intro} onChangeCharging={() => openTrips('situatie')} onAddTrips={() => openTrips()} />
                </section>
              )}
            </div>
            {full && (
              <section className={`${card} py-2`} aria-label="Jouw week">
                <WeekCard plan={plan} active={intro} onChangeCharging={() => openTrips('situatie')} onAddTrips={() => openTrips()} />
              </section>
            )}
          </div>
        ) : (
          <>
            <Result plan={plan} weatherReady={weatherInfo.ready} onCar={() => explain('referentiewagen')} />
            <Tabs
              idBase="overzicht"
              tabs={[
                { id: 'baan', label: 'BAAN' },
                { id: 'week', label: 'WEEK' },
              ]}
              value={tab}
              onChange={setTab}
            />
            {/* vult de ruimte tussen tabs en omstandigheden. Swipen wisselt van tab (tikken op de tabs kan altijd).
                Baan en Week staan naast elkaar; de rij schuift (animatie 3). Het verborgen paneel is inert.
                relative: ook absoluut geplaatste delen (sr-only) blijven binnen de rand, anders wordt de pagina breder.
                Size-container: de baan schaalt mee met de hoogte die overblijft (zie sceneBox in cls.js).
                Ruimte bovenaan: de labels van verre ritten steken boven de baan uit. */}
            <div className="relative flex-1 min-h-0 w-full overflow-hidden touch-pan-y" {...swipe}>
              <div
                ref={trackRef}
                className={`flex w-[200%] h-full transition-[translate] duration-350 ease-soft ${tab === 'week' ? '-translate-x-1/2' : ''}`}
              >
                <div
                  role="tabpanel"
                  id="overzicht-panel-baan"
                  aria-labelledby="overzicht-tab-baan"
                  inert={tab === 'baan' ? undefined : 'true'}
                  className="w-1/2 h-full flex flex-col overflow-x-hidden overflow-y-auto"
                >
                  {/* conclusie in gewone taal (zie scenario/conclusion.js), wisselt zacht; de baan krimpt mee */}
                  <p className="shrink-0 max-w-88 mx-auto px-2 pt-2.5 pb-2.5 text-center text-balance text-[13.5px] leading-[1.35]">
                    <SwapText mode="fade">{conclusion(plan)}</SwapText>
                  </p>
                  <div className="flex-1 min-h-0 flex flex-col justify-center pt-9 pb-3 short:pt-8 short:pb-1.5 @container-size">
                    <RoadScene plan={plan} play={intro && tab === 'baan'} />
                  </div>
                </div>
                <div
                  role="tabpanel"
                  id="overzicht-panel-week"
                  aria-labelledby="overzicht-tab-week"
                  inert={tab === 'week' ? undefined : 'true'}
                  className="w-1/2 h-full overflow-x-hidden overflow-y-auto"
                >
                  <WeekCard plan={plan} active={intro && tab === 'week'} onChangeCharging={() => openTrips('situatie')} onAddTrips={() => openTrips()} />
                </div>
              </div>
            </div>
            {/* ernaast tikken sluit Omstandigheden (walkthrough #12); onzichtbaar, zodat de baan zichtbaar blijft */}
            {sheetOpen && <div className="fixed inset-0" aria-hidden="true" onClick={() => setSheetOpen(false)} />}
            <div
              ref={dockRef}
              className={`fixed inset-x-0 bottom-0 mx-auto max-w-120 flex flex-col gap-3 px-5 pb-[calc(20px+env(safe-area-inset-bottom))] border rounded-t-3xl ${
                sheetOpen ? 'bg-surface border-line shadow-[0_-4px_24px_rgb(0_0_0/0.12)] pt-3' : 'bg-transparent border-transparent shadow-none pt-0'
              }`}
              // achtergrond snel (120 ms), zodat de baan niet lang door het paneel schemert; de rest 350 ms
              style={{ translate: `0 ${sheetDrag.dy}px`, transition: sheetDrag.dragging ? 'none' : DOCK_TRANSITION }}
            >
              <Controls
                variant="sheet"
                open={sheetOpen}
                onToggle={() => setSheetOpen((o) => !o)}
                dragHandlers={sheetDrag.handlers}
                inputs={plan.inputs}
                weather={weatherInfo}
                onHint={setHint}
                {...setters}
              />
              {cta}
            </div>
          </>
        )}
      </div>

      <WelcomeDialog
        open={welcomeOpen}
        onClose={() => setWelcomeOpen(false)}
        onMore={() => {
          setResumeWelcome(true);
          setWelcomeOpen(false);
          explain('hoe-werkt');
        }}
        situation={situation}
        trips={trips}
        actions={actions}
        guessKm={guessKm}
        onGuess={setGuessKm}
        onDone={() => setWelcomeOpen(false)}
      />
      <HintDialog
        topic={hint}
        onClose={() => setHint(null)}
        onMore={(id) => {
          setHint(null);
          explain(id);
        }}
      />

      <Panel title="Mijn ritten" open={view === 'trips'} onClose={close} wide={wide} footer={<TripsFooter onDone={close} />}>
        <TripsPanel key={tripsFocus ?? 'ritten'} open={view === 'trips'} plan={plan} trips={trips} situation={situation} actions={actions} focus={tripsFocus} onHint={setHint} />
      </Panel>
      <Panel
        title="Conclusie"
        open={view === 'conclusion'}
        onClose={close}
        wide={wide}
        footer={<ConclusionFooter onDone={close} onTrips={() => openTrips()} />}
      >
        <ConclusionPanel plan={plan} weather={weatherInfo} guessKm={guessKm} onHint={setHint} onExplain={() => explain('hoe-werkt')} />
      </Panel>
      <Panel
        title={explainTopic ? explainTopic.title : 'Uitleg'}
        kicker={explainTopic ? 'Uitleg' : undefined}
        open={view === 'explain'}
        onClose={close}
        // vanuit het welkom ("Hoe rekent Rangy?") brengt Terug je meteen terug naar het welkom (testronde #16)
        onBack={explainTopic ? () => (resumeWelcome ? close() : setTopic(null)) : undefined}
        page={topic}
        wide={wide}
      >
        <ExplainPanel topic={topic} onTopic={setTopic} plan={plan} />
      </Panel>
    </div>
  );
}
