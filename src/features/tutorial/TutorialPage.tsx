import { useEffect, useRef, type ReactNode } from 'react';
import { navigate } from '../../app/router';
import { Icon, type IconName } from '../../components/Icon';

interface Section {
  id: string;
  title: string;
  icon: IconName;
  body: ReactNode;
}

function Tip({ children }: { children: ReactNode }) {
  return (
    <p className="tut-tip">
      <strong>Tip</strong> {children}
    </p>
  );
}

const SECTIONS: Section[] = [
  {
    id: 'quick-start',
    title: 'Your first game in five minutes',
    icon: 'bolt',
    body: (
      <>
        <ol className="tut-steps">
          <li>
            In the library, press <b>New game</b> and give it a name. It opens in <b>Edit mode</b>, where you build the table.
          </li>
          <li>
            Press the green <b>Add</b> button in the top bar (or <kbd>A</kbd>) to open the <b>object palette</b>. Click a tile to add that
            object in the middle of the view, or drag the tile onto the table to put it exactly there.
          </li>
          <li>
            Add a <b>Board from image</b> and choose a picture of your board (PNG, JPEG or WebP).
          </li>
          <li>
            Add a <b>Deck</b> for a standard 52-card deck, or a <b>Holder</b> that you fill with your own card images (see{' '}
            <i>Cards, holders and decks</i> below).
          </li>
          <li>
            Add some <b>Tokens</b>, a <b>Die</b> or a <b>Counter</b>, and drag everything where it belongs.
          </li>
          <li>
            Select an object and open the <b>Properties panel</b> (the sliders button in the top bar, or <kbd>I</kbd>) to change its image,
            colour, size, name and everything else about it.
          </li>
          <li>
            Switch to <b>Play</b> at the top and play. Every change is saved automatically.
          </li>
        </ol>
        <Tip>
          Press <b>Add sample game</b> in the library and open it in Edit mode to see a finished table and how it is put together.
        </Tip>
      </>
    ),
  },
  {
    id: 'modes',
    title: 'Edit mode and Play mode',
    icon: 'edit',
    body: (
      <>
        <p>
          <b>Edit mode</b> is for setting up: move objects freely, resize and rotate them with the handles, and change them in the
          properties panel. The right-click menu has every setup action: lock, zoom on hover, bring to front / send to back, duplicate,
          delete…
        </p>
        <p>
          <b>Play mode</b> only offers what you do during a game: draw, shuffle, flip, roll, move pieces. Boards and holders stay put there
          (dragging them pans the view), so you can't knock the table over by accident. Tick <i>Movable in Play mode</i> in an object's
          properties if it should move during play.
        </p>
        <ul>
          <li>
            <b>Click</b> an object to select it and show its small action bar. <b>Right-click</b> (long-press on a touch screen) for all its
            actions.
          </li>
          <li>
            <b>Undo</b> anything with <kbd>Ctrl+Z</kbd>, redo with <kbd>Ctrl+Shift+Z</kbd>.
          </li>
          <li>
            Edit and Play work on <b>the same saved game</b>: what you move in Play mode stays moved. Lay out the starting position in Edit
            mode, and use <b>Duplicate</b> in the library to keep an untouched copy of your setup.
          </li>
        </ul>
      </>
    ),
  },
  {
    id: 'boards',
    title: 'Boards and sheets',
    icon: 'board',
    body: (
      <>
        <ul>
          <li>
            <b>Board from image</b> asks for an image file and makes a board of it. Images up to 10 MB are accepted; very large ones are
            scaled down to 2048 px on their long side.
          </li>
          <li>
            <b>Blank board</b> is a coloured surface; give it an image later with <i>Image</i> in its properties (
            <i>Match image aspect ratio</i> fixes its proportions).
          </li>
          <li>
            <b>Image</b> is for anything else you want to show: a player aid, a rules summary, a score track.
          </li>
          <li>
            Lock a finished board (<kbd>L</kbd>, or the lock in its action bar) so you don't drag it by accident while placing pieces on it.
          </li>
        </ul>
        <p>
          <b>Roll-and-write</b>: the tool column on the left has a <b>Pen</b> (<kbd>P</kbd>), <b>Stamp</b> (<kbd>M</kbd>: ticks, crosses,
          circles…), <b>Text</b> (<kbd>T</kbd>) and <b>Eraser</b> (<kbd>E</kbd>). Marks made on a board belong to it and move with it. Go
          back to the Select tool with <kbd>V</kbd>.
        </p>
        <Tip>
          Change the table colour in the top bar's <b>⋯</b> menu.
        </Tip>
      </>
    ),
  },
  {
    id: 'cards',
    title: 'Cards, holders and decks',
    icon: 'deck',
    body: (
      <>
        <p>
          Cards live in <b>holders</b>. A holder is a zone on the table that cards are put into, shown <b>stacked</b> (a draw pile) or{' '}
          <b>spread out</b> side by side (a market row, a tableau). A <b>deck</b> is simply a holder with its own list of cards.
        </p>
        <h3>Make a deck of your own cards</h3>
        <ol className="tut-steps">
          <li>
            Add a <b>Holder</b> and open the <b>Properties panel</b>.
          </li>
          <li>
            Under <i>Card list → Fronts</i>, press <b>Add cards from images</b> and select all your card images at once: each image becomes
            a card. Got a print-and-play page with many cards on it? Use <b>Cut cards from a sheet…</b> and enter its columns and rows.
          </li>
          <li>
            Press <b>Show card list</b> and set how many <b>copies</b> of each card the deck has with − / + (e.g. 12, 10 and 8 copies of
            three images make a 30-card deck).
          </li>
          <li>
            Under <i>Backs</i>, choose a <b>Card back image</b> or colour (or <i>Different back for every card</i>).
          </li>
          <li>
            Under <i>Cards</i>, set the <b>Card width / height</b> (resizing the holder's zone never resizes its cards) and whether{' '}
            <b>Cards come out</b> as they lie, face up or face down.
          </li>
        </ol>
        <p>
          No images? <b>Blank card</b> and <b>Numbered…</b> (e.g. <code>1-20</code>) make cards with text on them, and the <b>Deck</b> tile
          gives you a ready standard 52. For a single one-off card, use the <b>Card</b> tile.
        </p>
        <h3>Using cards</h3>
        <ul>
          <li>Drag from a holder to take its top card (or the card you grab in a spread). Double-click a card to turn it over.</li>
          <li>
            Drop a card on a holder to put it in, or on another card to make a <b>pile</b>. Hold <kbd>Shift</kbd> while dropping to place it
            freely instead.
          </li>
          <li>
            <kbd>S</kbd> shuffles, <kbd>F</kbd> flips. Right-click a holder to draw several cards, pick specific cards, look at the top
            cards, sort them, or <b>Gather &amp; reset</b> to bring every card back.
          </li>
          <li>
            An empty holder makes a <b>discard pile</b> or a place for a row of cards. Set its <i>Card layout</i> to spread out for a market
            row, and <i>Cards come in</i> to always face up for a discard pile.
          </li>
        </ul>
        <Tip>
          Add → <b>Hand</b> gives the game a hand of cards at the bottom of the screen that stays put wherever you pan or zoom. Drag cards
          onto it and back out onto the table.
        </Tip>
      </>
    ),
  },
  {
    id: 'tokens',
    title: 'Tokens and pieces',
    icon: 'token',
    body: (
      <ul>
        <li>
          <b>Token</b>, <b>Pawn</b> and <b>Meeple</b> add a playing piece. In its properties choose the <i>Shape</i> (circle, square,
          hexagon, cube, cylinder, meeple…) and <i>Colour</i>, or give it an <i>Image</i> to make a token of your own artwork.
        </li>
        <li>
          Set <b>Tokens in stack</b> to make a supply, e.g. 30 coins as one stack with a count badge. In Play mode, dragging the stack takes
          one token off; drag the badge to move the whole stack. Drop a token on an identical one to stack it again.
        </li>
        <li>
          Make board spaces into <b>slots</b>: put an empty holder on the space. With <i>Snap pieces to the centre (slot)</i> on, a piece
          dropped there lands neatly in the middle.
        </li>
        <li>
          Need many of the same piece? Select it and press <kbd>Ctrl+D</kbd> to duplicate it.
        </li>
      </ul>
    ),
  },
  {
    id: 'dice',
    title: 'Dice',
    icon: 'dice',
    body: (
      <ul>
        <li>
          Add a <b>Die</b> and pick its <i>Sides</i> in the properties: d4, d6, d8, d10, d12 or d20.
        </li>
        <li>
          For special dice set <i>Type</i> to <b>Custom faces</b> and give each face a label and/or an image (<i>Add faces from images</i>{' '}
          adds several at once).
        </li>
        <li>
          Roll with a <b>double-click</b>, <kbd>R</kbd> or <i>Roll</i> in the action bar. A single click only selects, so dragging a die
          never rolls it by accident. To turn up a particular face, use the face button in the action bar.
        </li>
      </ul>
    ),
  },
  {
    id: 'trackers',
    title: 'Counters, checkboxes, timers and labels',
    icon: 'counter',
    body: (
      <ul>
        <li>
          <b>Counter</b>: a number with − / + buttons for scores, health or resources. Set its <i>Value</i>, <i>Step</i> and optional{' '}
          <i>Minimum</i> / <i>Maximum</i>.
        </li>
        <li>
          <b>Checkbox</b>: one click checks or unchecks it in Play mode. Set its <i>Box</i> to none to tick boxes printed on a sheet.
        </li>
        <li>
          <b>Timer</b>: a countdown or a stopwatch with start, pause and reset.
        </li>
        <li>
          <b>Text label</b>: titles, notes and reminders on the table.
        </li>
      </ul>
    ),
  },
  {
    id: 'bags',
    title: 'Bags',
    icon: 'bag',
    body: (
      <ul>
        <li>
          A <b>Bag</b> hides what is in it, for random draws of tiles, cubes or chits. Drop cards, tokens, dice… on it to put them in.
        </li>
        <li>
          In Play mode, drag from the bag to draw a random piece. <kbd>S</kbd> shuffles it, and <i>Recall everything to the bag</i> in its
          menu brings back everything that came out of it.
        </li>
        <li>In Edit mode its properties list what is inside, with a button to take each piece out.</li>
      </ul>
    ),
  },
  {
    id: 'automation',
    title: 'Automation buttons',
    icon: 'button',
    body: (
      <>
        <p>
          An <b>Automation button</b> does several things with one click in Play mode, such as setting up a round or dealing cards.
        </p>
        <ol className="tut-steps">
          <li>
            Add an <b>Automation button</b>, select it and press <b>Automations</b> (first in its properties panel and action bar).
          </li>
          <li>
            Add steps with the step buttons: <i>Move objects</i>, <i>Shuffle</i>, <i>Flip</i>, <i>Roll or set dice</i>,{' '}
            <i>Recall objects</i>, <i>Change counter</i> and more.
          </li>
          <li>
            Choose each step's objects on the table: press <b>Pick on table</b>, click the objects, then <b>Done picking</b>.
          </li>
          <li>
            Press <b>Run (test)</b> to try it. In Play mode one click runs every step, and one undo takes it all back.
          </li>
        </ol>
        <p>
          Example <i>New game</i> button: <i>Recall objects</i> (the deck) → <i>Shuffle</i> (the deck) → <i>Move objects</i> (top 5 cards of
          the deck to the hand).
        </p>
      </>
    ),
  },
  {
    id: 'saving',
    title: 'Saving, sharing and backups',
    icon: 'save',
    body: (
      <ul>
        <li>
          Games are saved automatically <b>in this browser only</b>. Clearing the site data or using a private window removes them.
        </li>
        <li>
          <b>Export</b> a game from the top bar's <b>⋯</b> menu or the download button on its card in the library: you get a{' '}
          <code>.tablenox.zip</code> file with all its images. <b>Export all</b> in the library backs up every game.
        </li>
        <li>
          Share that file with a friend: they press <b>Import</b> in their library to get the game.
        </li>
        <li>
          Select objects and press <kbd>Ctrl+C</kbd>, then <kbd>Ctrl+V</kbd> in another game, to reuse pieces between games.
        </li>
      </ul>
    ),
  },
  {
    id: 'tips',
    title: 'Handy tips',
    icon: 'help',
    body: (
      <ul>
        <li>
          Small print on cards? Set <b>Zoom on hover</b> on the deck (right-click menu or properties) to see a card enlarged when you rest
          the mouse on it. Or hold <kbd>Z</kbd> for a magnifier.
        </li>
        <li>
          Turn on <b>Snap to grid</b> (<kbd>G</kbd>) to line things up. Select several objects (<kbd>Shift</kbd> + drag a box, or{' '}
          <kbd>Ctrl</kbd> + click) and right-click to align or distribute them.
        </li>
        <li>
          The mouse wheel zooms, dragging the empty table pans, and <kbd>Shift+F</kbd> fits everything into view.
        </li>
        <li>
          <kbd>U</kbd> hides the interface while you play.
        </li>
        <li>
          Press <kbd>?</kbd> on the table (or ⋯ → <i>Controls &amp; shortcuts</i>) for the full list of controls.
        </li>
      </ul>
    ),
  },
];

export function TutorialPage() {
  const pageRef = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const previous = document.title;
    document.title = 'Tutorial · Tablenox';
    return () => {
      document.title = previous;
    };
  }, []);

  // Hash routing owns the URL fragment, so the contents jump with scrollIntoView instead of #anchors.
  const jumpTo = (id: string) => {
    const el = document.getElementById(`tut-${id}`);
    if (!el) return;
    el.scrollIntoView({ behavior: 'smooth', block: 'start' });
    el.focus({ preventScroll: true });
  };

  return (
    <div className="library tutorial" ref={pageRef}>
      <header className="library-header">
        <div className="brand">
          <img className="brand-logo" src={`${import.meta.env.BASE_URL}favicon.svg`} alt="" width={34} height={34} />
          <div className="brand-text">
            <h1>Tutorial</h1>
            <p className="brand-tagline">Set up your board game in Tablenox</p>
          </div>
        </div>
        <div className="library-actions">
          <button type="button" className="btn" onClick={() => navigate({ name: 'library' })}>
            <Icon name="home" size={16} /> Back to library
          </button>
        </div>
      </header>

      <div className="tut-layout">
        <nav className="tut-toc" aria-label="Tutorial contents">
          <h2>Contents</h2>
          <ol>
            {SECTIONS.map((s) => (
              <li key={s.id}>
                <button type="button" className="tut-toc-link" onClick={() => jumpTo(s.id)}>
                  {s.title}
                </button>
              </li>
            ))}
          </ol>
        </nav>

        <main className="tut-content">
          <p className="tut-intro">
            Tablenox is a solo tabletop: you build a game from boards, cards, tokens and dice, then play it, all in your browser. This page
            covers the essentials of setting up a game. Everything else is a right-click away.
          </p>
          {SECTIONS.map((s) => (
            <section key={s.id} className="tut-section" aria-labelledby={`tut-${s.id}`}>
              <h2 id={`tut-${s.id}`} tabIndex={-1}>
                <Icon name={s.icon} size={20} /> {s.title}
              </h2>
              {s.body}
            </section>
          ))}
          <div className="tut-end">
            <button type="button" className="btn btn-primary" onClick={() => navigate({ name: 'library' })}>
              <Icon name="library" size={16} /> Go to your games
            </button>
            <button type="button" className="btn" onClick={() => pageRef.current?.scrollTo({ top: 0, behavior: 'smooth' })}>
              <Icon name="chevronUp" size={16} /> Back to top
            </button>
          </div>
        </main>
      </div>
    </div>
  );
}
