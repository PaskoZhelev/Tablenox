import { createContext, useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { navigate } from '../../app/router';
import { Icon, type IconName } from '../../components/Icon';
import { SHOT_SIZES } from './shots';

/** Opens a screenshot full size. */
const ZoomContext = createContext<(name: string, alt: string) => void>(() => undefined);

const shotSrc = (name: string) => `${import.meta.env.BASE_URL}tutorial/${name}.webp`;

/** A screenshot from public/tutorial/ (made by `npm run tutorial:shots`); click to enlarge. `width` fixes its display width. */
function Shot({
  name,
  alt,
  caption,
  width,
  className = '',
}: {
  name: string;
  alt: string;
  caption?: ReactNode;
  width?: number;
  className?: string;
}) {
  const zoom = useContext(ZoomContext);
  const [w, h] = SHOT_SIZES[name] ?? [1600, 1000];
  return (
    <figure className={`tut-figure ${className}`} style={width ? { width } : undefined}>
      {/* Screenshots are taken at 2× and never shown larger than their real size. */}
      <button type="button" className="tut-shot" style={{ maxWidth: w / 2 }} onClick={() => zoom(name, alt)} title="Click to enlarge">
        <img src={shotSrc(name)} alt={alt} width={w} height={h} loading="lazy" decoding="async" />
      </button>
      {caption && <figcaption>{caption}</figcaption>}
    </figure>
  );
}

function Keys({ keys }: { keys: string[] }) {
  return (
    <span className="tut-keys-combo">
      {keys.map((k) => (
        <kbd key={k}>{k}</kbd>
      ))}
    </span>
  );
}

function Tip({ children }: { children: ReactNode }) {
  return (
    <p className="tut-tip">
      <Icon name="bolt" size={15} />
      <span>{children}</span>
    </p>
  );
}

const QUICK_STEPS: { shot: string; alt: string; text: ReactNode; position?: string }[] = [
  {
    shot: 'library',
    alt: 'The library with the New game button highlighted',
    text: (
      <>
        Press <b>New game</b> and name it.
      </>
    ),
    position: 'left top',
  },
  {
    shot: 'palette',
    alt: 'The object palette open next to the tool column',
    text: (
      <>
        Press <b>Add</b> and click a tile (or drag it onto the table).
      </>
    ),
    position: 'left top',
  },
  {
    shot: 'edit-select',
    alt: 'A selected die with its action bar and the properties panel',
    text: (
      <>
        Select it and open <b>Properties</b> to change it.
      </>
    ),
    position: 'right top',
  },
  {
    shot: 'hero',
    alt: 'A finished game in Play mode',
    text: (
      <>
        Switch to <b>Play</b>. It saves by itself.
      </>
    ),
    position: 'center',
  },
];

const SCREEN_PARTS: [string, string][] = [
  ['Back to library', 'All your games'],
  ['Edit / Play', 'Build the table, or play on it'],
  ['Undo / redo', 'Ctrl+Z takes anything back'],
  ['Add', 'Open the object palette'],
  ['Properties', 'Change what is selected'],
  ['More', 'Export, table colour, grid, help'],
  ['Tools', 'Select, pan, pen, stamp, eraser, text, zoom'],
];

const OBJECTS: { group: string; items: [IconName, string, string][] }[] = [
  {
    group: 'Cards',
    items: [
      ['card', 'Card', 'One card, front and back'],
      ['deck', 'Deck', 'A standard 52, ready to play'],
      ['holder', 'Holder', 'A zone for your own cards'],
      ['hand', 'Hand', 'Your cards, always in view'],
    ],
  },
  {
    group: 'Pieces',
    items: [
      ['token', 'Token', 'Any shape, colour or image'],
      ['meeple', 'Pawn & meeple', 'Player pieces'],
      ['dice', 'Die', 'd4 to d20, or custom faces'],
      ['counter', 'Counter', 'Score, health, resources'],
      ['checkbox', 'Checkbox', 'Tick it with a click'],
      ['timer', 'Timer', 'Countdown or stopwatch'],
      ['bag', 'Bag', 'Hidden pieces, random draws'],
    ],
  },
  {
    group: 'Table',
    items: [
      ['board', 'Board', 'Your board or score sheet'],
      ['image', 'Image', 'Player aids, artwork'],
      ['label', 'Text label', 'Titles and notes'],
      ['button', 'Automation button', 'Many steps, one click'],
    ],
  },
];

const SHORTCUTS: [string[], string][] = [
  [['A'], 'Add objects'],
  [['I'], 'Properties panel'],
  [['S'], 'Shuffle'],
  [['F'], 'Flip'],
  [['R'], 'Roll / rotate'],
  [['L'], 'Lock'],
  [['Ctrl', 'Z'], 'Undo'],
  [['Ctrl', 'D'], 'Duplicate'],
  [['Shift', 'drop'], 'Place freely'],
  [['Z'], 'Magnifier'],
  [['U'], 'Hide interface'],
  [['?'], 'All shortcuts'],
];

interface Section {
  id: string;
  title: string;
  icon: IconName;
  body: ReactNode;
}

const SECTIONS: Section[] = [
  {
    id: 'quick-start',
    title: 'Your first game in 4 steps',
    icon: 'bolt',
    body: (
      <ol className="tut-quick">
        {QUICK_STEPS.map((s, i) => (
          <li key={s.shot} className="tut-quick-step">
            <QuickShot name={s.shot} alt={s.alt} position={s.position} />
            <p>
              <span className="tut-num">{i + 1}</span>
              <span>{s.text}</span>
            </p>
          </li>
        ))}
      </ol>
    ),
  },
  {
    id: 'screen',
    title: 'Know your screen',
    icon: 'tiles',
    body: (
      <>
        <div className="tut-row">
          <Shot name="screen" alt="The table in Edit mode with its controls numbered 1 to 7" />
          <ol className="tut-legend">
            {SCREEN_PARTS.map(([name, what]) => (
              <li key={name}>
                <b>{name}</b> <span>{what}</span>
              </li>
            ))}
          </ol>
        </div>
        <div className="tut-compare">
          <div className="tut-mode">
            <h3>
              <Icon name="edit" size={16} /> Edit mode
            </h3>
            <p>Build: add, move, resize, rotate, delete.</p>
          </div>
          <div className="tut-mode">
            <h3>
              <Icon name="play" size={16} /> Play mode
            </h3>
            <p>Play: draw, roll, shuffle. Boards and holders stay put.</p>
          </div>
        </div>
        <Tip>
          Both modes change <b>the same saved game</b>. Use <b>Duplicate</b> in the library to keep a clean copy.
        </Tip>
      </>
    ),
  },
  {
    id: 'objects',
    title: 'What you can add',
    icon: 'plus',
    body: (
      <div className="tut-gallery">
        {OBJECTS.map((g) => (
          <div key={g.group} className="tut-gallery-group">
            <h3>{g.group}</h3>
            <ul>
              {g.items.map(([icon, name, what]) => (
                <li key={name} className="tut-tile">
                  <Icon name={icon} size={22} />
                  <b>{name}</b>
                  <span>{what}</span>
                </li>
              ))}
            </ul>
          </div>
        ))}
      </div>
    ),
  },
  {
    id: 'cards',
    title: 'Cards and decks',
    icon: 'deck',
    body: (
      <>
        <div className="tut-row tut-row-narrow">
          <Shot name="card-list" alt="A holder's card list with Add cards from images highlighted" width={270} />
          <div>
            <h3>Make a deck from your own images</h3>
            <ol className="tut-steps">
              <li>
                Add a <b>Holder</b>.
              </li>
              <li>
                <b>Add cards from images</b>: pick them all at once.
              </li>
              <li>
                Set the <b>copies</b> of each card with − / +.
              </li>
              <li>
                Choose a <b>card back</b> and the <b>card size</b> below.
              </li>
            </ol>
            <p className="tut-note">No images? The Deck tile is a standard 52.</p>
          </div>
        </div>
        <div className="tut-row tut-row-narrow tut-row-reverse">
          <Shot name="cut-sheet" alt="Cutting a print-and-play sheet into six cards" width={380} />
          <div>
            <h3>Print-and-play sheet?</h3>
            <p>
              <b>Cut cards from a sheet…</b> turns one image into separate cards. Enter the columns and rows and check the preview.
            </p>
          </div>
        </div>
        <div className="tut-pair">
          <Shot name="deck-menu" alt="A deck's right-click menu" caption="Right-click a deck to draw, shuffle, pick or reset." />
          <Shot
            name="market-hand"
            alt="A spread-out market row above the hand"
            caption={
              <>
                Spread a holder out for a market row. <b>Add → Hand</b> gives you a hand.
              </>
            }
          />
        </div>
        <ul className="tut-actions">
          <li>
            <Keys keys={['Drag']} /> take the top card
          </li>
          <li>
            <Keys keys={['Double-click']} /> flip
          </li>
          <li>
            <Keys keys={['S']} /> shuffle
          </li>
          <li>
            <Keys keys={['Shift', 'drop']} /> don't stack
          </li>
        </ul>
      </>
    ),
  },
  {
    id: 'pieces',
    title: 'Tokens, dice and trackers',
    icon: 'token',
    body: (
      <>
        <Shot
          name="tokens"
          alt="Tokens in every shape, and a stack of 25 coins"
          caption={
            <>
              Pick a shape and colour, or upload an image. Set <b>Tokens in stack</b> for a supply (drag one off, drag the badge to move
              all).
            </>
          }
        />
        <Shot
          name="dice"
          alt="Dice from d4 to d20 and a custom die"
          caption={
            <>
              d4 to d20, or <b>Custom faces</b> with your own labels or images. Roll with a double-click or <kbd>R</kbd>.
            </>
          }
        />
        <Shot
          name="trackers"
          alt="A counter, checkboxes, a timer, a label, a bag and an automation button"
          caption="Counter, checkboxes, timer, label, bag (drag from it to draw at random) and automation button."
        />
        <Tip>
          Put an empty holder on a board space to make a <b>slot</b>: pieces dropped there snap to its centre.
        </Tip>
      </>
    ),
  },
  {
    id: 'roll-write',
    title: 'Roll and write',
    icon: 'pen',
    body: (
      <>
        <Shot name="roll-write" alt="A score sheet with crosses stamped on it and the Stamp tool options" />
        <ul className="tut-actions">
          <li>
            <Keys keys={['P']} /> pen
          </li>
          <li>
            <Keys keys={['M']} /> stamp ✓ ✕ ○
          </li>
          <li>
            <Keys keys={['T']} /> text
          </li>
          <li>
            <Keys keys={['E']} /> eraser
          </li>
        </ul>
        <p className="tut-note">Marks on a board belong to it and move with it.</p>
      </>
    ),
  },
  {
    id: 'automation',
    title: 'Automation buttons',
    icon: 'button',
    body: (
      <div className="tut-row tut-row-narrow">
        <Shot name="automation" alt="The automations panel of a New round button with five steps" width={300} />
        <div>
          <p>One click in Play mode runs a list of steps, e.g. a whole new round.</p>
          <ol className="tut-steps">
            <li>
              Add an <b>Automation button</b> and press <b>Automations</b>.
            </li>
            <li>Add steps: move, shuffle, roll, recall…</li>
            <li>
              <b>Pick on table</b> the objects each step uses.
            </li>
            <li>
              <b>Run (test)</b> it. One undo takes it all back.
            </li>
          </ol>
        </div>
      </div>
    ),
  },
  {
    id: 'saving',
    title: 'Save and share',
    icon: 'save',
    body: (
      <div className="tut-row tut-row-narrow tut-row-reverse">
        <Shot name="export" alt="The More menu with Export game highlighted" width={250} />
        <ul className="tut-icon-list">
          <li>
            <Icon name="check" size={18} />
            <span>
              Saved automatically, <b>in this browser only</b>.
            </span>
          </li>
          <li>
            <Icon name="download" size={18} />
            <span>
              <b>Export</b> a game as a <code>.tablenox.zip</code> to back it up or share it.
            </span>
          </li>
          <li>
            <Icon name="upload" size={18} />
            <span>
              <b>Import</b> it in the library on any device.
            </span>
          </li>
          <li>
            <Icon name="copy" size={18} />
            <span>
              <Keys keys={['Ctrl', 'C']} /> / <Keys keys={['Ctrl', 'V']} /> copies pieces between games.
            </span>
          </li>
        </ul>
      </div>
    ),
  },
  {
    id: 'keys',
    title: 'Handy shortcuts',
    icon: 'help',
    body: (
      <ul className="tut-shortcuts">
        {SHORTCUTS.map(([keys, what]) => (
          <li key={what}>
            <Keys keys={keys} />
            <span>{what}</span>
          </li>
        ))}
      </ul>
    ),
  },
];

/** A cropped preview for the quick-start cards; still opens the full screenshot. */
function QuickShot({ name, alt, position = 'center' }: { name: string; alt: string; position?: string }) {
  const zoom = useContext(ZoomContext);
  return (
    <button type="button" className="tut-quick-shot" onClick={() => zoom(name, alt)} title="Click to enlarge">
      <img src={shotSrc(name)} alt={alt} loading="lazy" decoding="async" style={{ objectPosition: position }} />
    </button>
  );
}

function Lightbox({ name, alt, onClose }: { name: string; alt: string; onClose: () => void }) {
  const ref = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    ref.current?.focus();
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);
  return (
    <div className="tut-lightbox" role="dialog" aria-modal="true" aria-label={alt} onClick={onClose}>
      <img src={shotSrc(name)} alt={alt} />
      <button ref={ref} type="button" className="tut-lightbox-close" aria-label="Close" onClick={onClose}>
        <Icon name="close" size={20} />
      </button>
    </div>
  );
}

export function TutorialPage() {
  const pageRef = useRef<HTMLDivElement>(null);
  const [zoomed, setZoomed] = useState<{ name: string; alt: string } | null>(null);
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
    <ZoomContext.Provider value={(name, alt) => setZoomed({ name, alt })}>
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

        <section className="tut-hero" aria-label="Introduction">
          <Shot name="hero" alt="A board game set up in Tablenox: a board, a deck, a market row, tokens, dice and a hand of cards" />
          <div className="tut-hero-text">
            <p>
              Build your table in <b>Edit mode</b>: boards, cards, tokens, dice. Then play it in <b>Play mode</b>.
            </p>
            <button type="button" className="btn btn-primary" onClick={() => jumpTo(SECTIONS[0].id)}>
              <Icon name="play" size={14} /> Start here
            </button>
          </div>
        </section>

        <div className="tut-layout">
          <nav className="tut-toc" aria-label="Tutorial contents">
            <h2>Contents</h2>
            <ol>
              {SECTIONS.map((s) => (
                <li key={s.id}>
                  <button type="button" className="tut-toc-link" onClick={() => jumpTo(s.id)}>
                    <Icon name={s.icon} size={14} /> {s.title}
                  </button>
                </li>
              ))}
            </ol>
          </nav>

          <main className="tut-content">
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
      {zoomed && <Lightbox name={zoomed.name} alt={zoomed.alt} onClose={() => setZoomed(null)} />}
    </ZoomContext.Provider>
  );
}
