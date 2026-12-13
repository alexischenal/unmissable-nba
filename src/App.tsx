// src/App.tsx
// Three pages, same app:
//   - home: the night on screen (best games first), from latest.json;
//   - next (/next): the next calendar night's games, with their tip-off times, from next.json;
//   - about (/how-it-works): where the percentages come from;
//   - legal (/legal): the legal notice.
// The header says where you are; the other pages are in the burger menu.

import { About } from './components/About.tsx';
import { EmptyNight } from './components/EmptyNight.tsx';
import { Legal } from './components/Legal.tsx';
import { MatchCard } from './components/MatchCard.tsx';
import { Help } from './components/Help.tsx';
import { Menu, type MenuItem } from './components/Menu.tsx';
import { useNextNight, useNight } from './hooks/useNight.ts';
import { emptyNightDate, isEmptyNow, staleAt } from './lib/empty.ts';
import { ABOUT_URL, HOME_URL, LEGAL_URL, NEXT_URL, PAGE, SHOWCASE, nightDates, nightLabel } from './lib/night.ts';
import { gameState, nightIsComplete, type GameState, type NightJson, type PublicGame } from './types/public.ts';

// Card states are computed once, at page load: no card changes under the visitor's eyes.
// In development only, ?now=2026-11-04T07:00Z pretends to be at that time (to preview the empty screen).
const DEV_NOW = import.meta.env.DEV ? Date.parse(new URLSearchParams(window.location.search).get('now') ?? '') : NaN;
const LOADED_AT = Number.isNaN(DEV_NOW) ? Date.now() : DEV_NOW;
// A specific night asked for in the URL (?date=…) is always shown as it is, never as "no games"
const DATE_IN_URL = new URLSearchParams(window.location.search).has('date') || SHOWCASE;

// The showcase is never indexed (it isn't a real night)
if (SHOWCASE) {
  const robots = document.createElement('meta');
  robots.name = 'robots';
  robots.content = 'noindex, nofollow';
  document.head.append(robots);
  document.title = 'Showcase — Unmissable';
}

// The text pages: their name next to the brand, and in the browser tab
const SECTION = PAGE === 'about' ? 'How it works' : PAGE === 'legal' ? 'Legal notice' : null;
if (SECTION) document.title = `${SECTION} — Unmissable`;

// The three groups, in display order. Rated games come first, without a heading;
// the next groups get an <h2> to separate them.
const GROUPS: { state: GameState; heading: string | null; label: string }[] = [
  { state: 'rated', heading: null, label: 'Finished games, most recommended first' },
  { state: 'waiting', heading: 'Waiting for more stats', label: 'Finished games, their rating is coming' },
  { state: 'live', heading: 'In progress', label: 'Games in progress' },
  { state: 'upcoming', heading: 'Coming up', label: 'Games not started yet' },
];

// The night label, twice: long on wide screens, short on phones (CSS shows one, display: none hides the other,
// so screen readers only read one).
function NightName({ date }: { date: string }) {
  return (
    <>
      <span className="header__long">{nightLabel(date)}</span>
      <span className="header__short">{nightLabel(date, { short: true })}</span>
    </>
  );
}

// "Next night: October 23–24": with its date, since it isn't always tomorrow (days off are skipped)
function NextNightName({ date }: { date: string }) {
  return (
    <>
      <span className="header__long">Next night: {nightDates(date)}</span>
      <span className="header__short">Next night: {nightDates(date, { short: true })}</span>
    </>
  );
}

const ABOUT_ITEM: MenuItem = { key: 'about', href: ABOUT_URL, label: 'How it works' };
const LEGAL_ITEM: MenuItem = { key: 'legal', href: LEGAL_URL, label: 'Legal notice' };

export function App() {
  const home = useNight();
  const next = useNextNight();

  const homeNight = home.status === 'ready' ? home.night : null;
  const nextNight = next.status === 'ready' ? next.night : null;
  // A whole night went by without games: the home page says so instead of showing yesterday's cards.
  // Decided once the next night is known (its first tip-off ends the empty screen).
  const stale = !DATE_IN_URL && homeNight !== null && LOADED_AT >= staleAt(homeNight);
  const homeEmpty = stale && next.status === 'ready' && isEmptyNow(homeNight, nextNight, LOADED_AT);
  const waitingForNext = stale && next.status === 'loading';
  // The night the home page stands for: the one without games when empty
  const homeDate = homeNight ? (homeEmpty ? emptyNightDate(homeNight, nextNight) : homeNight.date) : null;
  const showEmpty = PAGE === 'home' && homeEmpty;
  // The night on screen (none on the text pages)
  const night: NightJson | null =
    PAGE === 'next' ? nextNight : PAGE === 'home' && !homeEmpty && !waitingForNext ? homeNight : null;
  const complete = night !== null && nightIsComplete(night);

  // The games split by state, keeping the JSON's order (rated: best first; others: by tip-off)
  const byState = new Map<GameState, { game: PublicGame; index: number }[]>();
  night?.games.forEach((game, index) => {
    const s = gameState(game, LOADED_AT);
    byState.set(s, [...(byState.get(s) ?? []), { game, index }]);
  });

  let status: string | null = null;
  if (PAGE === 'home') {
    if (home.status === 'loading' || waitingForNext) status = 'Loading games…';
    else if (home.status === 'error') status = "Last night's games aren't available yet. Try again in a little while.";
    else if (!homeEmpty && homeNight?.games.length === 0) status = 'No games last night. Come back tomorrow morning.';
  } else if (PAGE === 'next') {
    if (next.status === 'loading') status = 'Loading games…';
    else if (next.status === 'error') status = "The next night's games aren't available yet. Try again in a little while.";
    else if (!nextNight) status = 'No games on the next night.';
  }

  // The menu: the other nights first, then the text pages (never the page you're on)
  const menuItems: MenuItem[] = [];
  if (PAGE !== 'home' && homeDate) menuItems.push({ key: 'home', href: HOME_URL, label: <NightName date={homeDate} /> });
  if (PAGE !== 'next' && nextNight) menuItems.push({ key: 'next', href: NEXT_URL, label: <NextNightName date={nextNight.date} /> });
  if (PAGE !== 'about') menuItems.push(ABOUT_ITEM);
  if (PAGE !== 'legal') menuItems.push(LEGAL_ITEM);

  // One <h1> per page: the brand on the night pages, the page title on the text pages
  const Brand = SECTION ? 'p' : 'h1';

  return (
    <>
      <main className="page">
        <header className="header">
          <div className="header__title">
            <div className="header__names">
              <Brand className="header__brand">
                <a className="header__home" href={HOME_URL}>Unmissable</a>
              </Brand>
              {/* Where you are, in plain text, under the brand on every page. The other pages are in the menu. */}
              <p className="header__night header__current">
                {SECTION
                  ?? (PAGE === 'next'
                    ? (nextNight ? <NextNightName date={nextNight.date} /> : 'Next night')
                    : SHOWCASE ? 'Showcase' : homeDate ? <NightName date={homeDate} /> : ' ')}
              </p>
            </div>
          </div>
          {/* On the right, side by side: the concept in a few lines (every page), then the menu */}
          <div className="header__actions">
            <Help link={PAGE !== 'about'} />
            <Menu items={menuItems} />
          </div>
        </header>

        {PAGE === 'about' && <About />}
        {PAGE === 'legal' && <Legal />}
        {showEmpty && <EmptyNight next={nextNight} />}

        <p className="page__status" role="status" hidden={status === null}>{status}</p>

        {GROUPS.map(({ state: groupState, heading, label }) => {
          const games = byState.get(groupState) ?? [];
          if (games.length === 0) return null;
          // On the Next page, no heading: the header already says where you are
          const title = PAGE === 'next' ? null : heading;
          return (
            <section className="games" key={groupState}>
              {title && (
                <h2 className="games__heading">{title}</h2>
              )}
              <ol className="games__list" aria-label={label}>
                {games.map(({ game, index }) => (
                  <li className="games__item" key={`${game.away}@${game.home}`}>
                    <MatchCard
                      game={game}
                      state={groupState}
                      rank={index + 1}
                      // A 100 is featured right away; otherwise the best game, once the whole night is rated.
                      featured={game.note === 100 || (complete && index === 0 && game.note !== undefined)}
                    />
                  </li>
                ))}
              </ol>
            </section>
          );
        })}
      </main>

      {/* On every page, the text pages included (the current one is marked) */}
      <footer className="footer">
        <a className="footer__link" href={NEXT_URL} aria-current={PAGE === 'next' ? 'page' : undefined}>Next night</a>
        <a className="footer__link" href={ABOUT_URL} aria-current={PAGE === 'about' ? 'page' : undefined}>How it works</a>
        <a className="footer__link" href={LEGAL_URL} aria-current={PAGE === 'legal' ? 'page' : undefined}>Legal notice</a>
      </footer>
    </>
  );
}
