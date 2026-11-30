# Tablenox

Tablenox is an offline-first, **solo** virtual tabletop for the browser. Build a game from board images, cards, holders (decks), tokens, counters and dice in **Edit mode**, then play it in **Play mode**. Zoom deep into a roll-and-write score sheet, write and erase marks, and pick up where you left off.

Each game is **one save**. Edit and Play mode work on the same document, and every change overwrites it automatically. Use **Duplicate** in the library if you want to keep an untouched copy of a setup.

No account, no server and no cloud. Everything is stored in your browser (IndexedDB).

## Link
https://tablenox.pages.dev

## Screenshots
![Main Screen](screenshots/screenshot1.jpg)
![Game Screen](screenshots/screenshot2.jpg)
![Editor Screen](screenshots/screenshot3.jpg)

## Features

- **Library**: create, play, edit, rename, duplicate, delete, export and import games. Each game shows a sharp thumbnail of its table and when it was created and last played (opened in Play mode). **Search** games by title (case and accents ignored), **sort** them (last changed, last played, newest first, name) and switch between **grid and list view**; the sort order and view are remembered. Includes a built-in sample roll-and-write game.
- **Rotation angles**: every object (except dice, where `R` rolls) has *Rotation angles* in its properties: choose which of 0°, 45°, 90° … 315° the *Rotate* action and `R` / `Shift+R` step through (default 0° / 90° / 180° / 270°). Only 0° and 180° flips a piece end over end; a single angle turns rotation off (no *Rotate* action, `R` does nothing). Cards and piles use their deck's angles unless they have their own. Edit-mode handles and automation *Rotate* steps can still turn objects freely.
- **Game-first interface**: the table fills the window. The controls are a small floating top bar, one compact tool column (collapsible) and a properties panel that is hidden until you open it (Edit mode). Press `U` to hide everything.
- **Object actions where you need them**: selecting an object shows a small action bar next to it (flip, draw, shuffle, roll, set die value, counter −/+, lock…). Right-click any object, including locked ones, for its full menu. **Play mode only offers what you do in a game** (draw, shuffle, flip, roll, gather & reset…); setup actions (lock, zoom on hover, how a holder deals and shows its cards, stacking order, movable in Play mode, duplicate, delete) are in Edit mode, which also keeps the game actions for preparing the starting state.
- **Editor**: the green **Add** button (top bar), the green **+** at the top of the tool column or `A` opens the **object palette**: tiles for every object (cards: card, deck, holder; pieces: token, pawn, meeple, die, counter, checkbox, timer, bag; table: board from image, blank board, image, text label, automation button). Click a tile to add the object in the middle of the view, or **drag the tile onto the table** to place it there. The palette floats next to the tool column and starts **pinned open** the first time you open Edit mode; unpinned, it closes after adding (or with Esc / a click elsewhere). **Pin** it to keep it open while you build; closing it is remembered. A properties panel edits every property. Drag, resize and rotate objects with handles; lock/visibility; z-order. Undo/redo, optional grid.
- **Holders & decks**: a **holder** is a zone the cards live in; a **deck** is simply a holder filled with cards (Add → *Deck* gives you one with a standard 52). Its cards are shown **stacked** (drag takes the top card) or **spread out** side by side (drag takes the card you grab; a card or pile dropped on a spread goes **where you drop it**, and a gap opens there while you drag); switch with *Spread cards out / Show cards stacked* in its menu (Edit mode) or the properties panel. **Double-click** a holder or pile to turn its top card over in place (in a spread, the card you double-click). *Draw cards from top / bottom…* puts several cards next to the holder as **one pile** (in the order they had). A spread runs along the holder's longer side by default: left to right in a wide holder, top to bottom in a tall one; *Spread direction* can force it **horizontal** (a row) or **vertical** (a column) instead. *Card alignment* puts cards that don't fill it at the **left**, **center** (default) or **right** (top / center / bottom in a column); aligned right or bottom, the spread grows from that end, so each new card appears to the left of (or above) the previous one. *Card rotation in the holder* turns the cards it shows by any angle (presets 0° / 90° / 180° / 270°; e.g. 90° for a row of portrait cards lying on their side); they come out upright. An empty holder shows nothing but its outline (the fill is transparent and the outline 30% opaque by default; Edit mode always draws the outline clearly so holders stand out over the grid); an optional *Label* appears above or below it (*Label position*), and *Holder colour / opacity*, *Stroke colour / opacity* and *Stroke style* (dashed or solid) style the zone, and *Holder shape* makes it a **rectangle** (default), **circle / oval**, **hexagon** (point or flat side at the top), **octagon**, **triangle** or **diamond**, stretched to fill the holder's box (*Even out the shape* sets the width that makes it regular) (in the *Object* section, below *Rotation angles*). A shaped holder only catches what is dropped inside its shape, so slots can sit right next to each other (e.g. a hex grid). **In Edit mode** a holder with its own card list (a deck) shows a small *Deck (X cards)* note below it, with the size of the deck (counting cards that are out of it). New holders (decks included) are just a little larger than their cards so the zone stays visible. Resizing a holder never resizes its cards (set *Card width / height* instead; *Swap card width / height* turns portrait cards into landscape ones, and *Swap width / height* in the *Object* section does the same for any object). Cards put into a holder keep the side they had, unless its *Cards come in* setting says **always face up** or **always face down** (e.g. a discard holder whose cards always lie face up); it applies to every way a card gets in: dropped, moved there by an automation, returned from a pile, or gathered by *Gather & reset* (a *Recall* step's own face up / face down option still wins). Set it in the properties panel or cycle it with *Cards go in as they are / face up / face down* in the menu (Edit mode). Each holder's *Cards come out* setting decides the side a card has when taken out: **as it lies** (default; a new deck lies face down), **always face up** or **always face down**; cycle it with *Draws as they lie / face up / face down* in the action bar or menu (Edit mode). In the properties panel the *Card list* comes first, in two parts: **Fronts** (add cards from images, blank card, standard 52, numbered, clear, *Show / Hide card list* and the list itself, with ▲ / ▼ on every row to move it up or down (or type a new number into its position, e.g. 1, and press Enter to move it straight there) and a **copies** number with − / + (or type it, or ↑ / ↓): upload 3 images and set 12, 10 and 8 to get a 30-card deck; **Set copies for all cards…** (below the list) gives every card the same number of copies at once, e.g. 3 of each of 50 imported images; identical cards next to each other are shown as one row, and editing or removing a row changes all its copies; a row has the card's name and, for cards without a face image, the text printed on it) and, below it, **Backs** (card back colour / image, *Different back for every card* with *Set backs from images*, and *Use fronts as backs*: every card gets its face image and colour as its back too). Then the *Holder* section styles the zone (label, layout, colours, opacity), and the *Cards* section holds card size, *Cards come out*, shuffle and gather & reset. A pile only offers *Cards come out*, *Shuffle* and *Return cards to holders*: its cards keep the look of the deck they belong to. A pile's and a card's properties have a **Go to <holder>** button that selects the holder they belong to. In Play mode a card's menu has *Return to holder*, and a pile's menu *Return cards to their holders* (each card goes on top of the holder that owns it; cards without one stay in the pile). While you drag a card over a holder or another card, the target fades and gets a yellow outline; dropping puts the card into the holder, or makes a **pile** with the other card (a loose stack that disappears when empty). Hold **Shift** while dropping to place the card freely. In Play mode, drag a holder's black count badge (shown from 2 cards on) to lift its **whole stack** out as a pile (the holder stays where it is); drop the pile on any holder to put the cards in. Drag a pile onto a holder or another pile to put all its cards on top; drop it on a loose card and the card goes to the **bottom** of the pile (which lies where the card lay). To put a card at the bottom of a holder's deck in Play mode, drag the holder's count badge onto the card, then drop the pile back on the holder. "Gather & reset" brings a deck's cards back from the table, from piles and from other holders. Press `S` to shuffle the selected holder. Other pieces dropped on a holder take its rotation when *Rotate objects to match holder* is on and **go into it**: they move (and turn) with the holder, and in a **spread** holder dice, tokens, counters and other pieces line up side by side **after its cards**, in the order you drop them along it (the cards make room; take one out and the row closes up). In a stacked holder, with *Snap pieces to the centre (slot)* (on by default) tokens, dice, counters and other pieces dropped on it are **centred on it**, and identical tokens dropped into it join the token stack already there (its count badge goes up). Any **other pieces** stacked in it (different tokens, dice, counters…) form **one stack** too: the top piece shows a count badge with the number of pieces (a token stack counts each of its tokens), and dragging that badge moves the **whole stack**, into another holder or onto the table, where it stays a **pile** with its badge (dragging the top piece itself takes just that piece). On the table, dropping a token on a different token makes such a pile too, like a card dropped on a card (identical tokens merge into one token stack instead; Shift+drop places freely); the pile's badge moves it (dropped on another token or pile, it joins it: the token or pile underneath fades while you drag over it), and a piece taken off and put down elsewhere leaves it. So a holder works as a slot on a board (Shift+drop places freely and doesn't put the piece in; untick it for a plain zone). A holder lies right **on the board** (or image) under it, even when it only partly lies on it, and **below every piece** (cards, tokens, dice…), whatever their order, so you can lay out holders on a board and the cards put into them show on it; a holder on the bare table lies below everything. Anything you pick up and drop (a card, pile, token, die, holder, a selection moved together, or in Play mode a movable board) lands **on top** of what it is put on; in Edit mode a moved board keeps its level so the pieces on it stay visible (use *Bring to front* / *Send to back*).
- **Picked-up look** (Play mode): while you drag an object it tilts slightly, grows a little and casts a soft shadow; it settles back when dropped. In Edit mode objects move without the effect.
- **Token stacks**: set *Tokens in stack* on a token (e.g. 25 green circles, 10 red squares) to make a stack with a count badge (coloured tokens show the ones underneath peeking out; a token with its own image shows just the top token with the badge). In Play mode, dragging the stack takes one token off it; drag the badge (or Shift+drag) to move the whole stack; *Take a token* / *Take several tokens…* put tokens next to it. Dropping a token on an identical one (same shape, colour, image and size) stacks it again (Shift+drop places it freely). Tokens remember the stack they were taken off: *Return to stack* (on a token taken off a stack) and *Recall all tokens* (on the stack itself) in the menu, or a *Recall objects* automation step, put them back.
- **Bags**: Add → *Bag* is a container for cards, piles, tokens, dice, counters, labels and images. New bags have no name (give them one in the properties panel to print it on the bag). Drop a piece on it to put it in (identical tokens share one entry); the pieces are hidden and counted by a badge. In Play mode, drag from the bag (or use *Draw a random piece* / *Draw several pieces…* in its menu) to draw at random (a token stack counts once per token and gives up one token at a time); *Shuffle* (`S`) mixes the order; *Recall everything to the bag* brings back everything that came out of it (pieces also have *Return to bag*). Bags stay put in Play mode like holders unless *Movable in Play mode* is on (then Shift+drag moves them); in Edit mode the bag's properties list its contents with a *Take out* button per entry. Automation: *Move objects* can put things **into** a bag or take the top / bottom pieces **out** of it (onto a holder, a pile or any object), *Shuffle* mixes a bag, *Recall objects* sends pieces back to their bag (or empties everything out of the bag with the bag itself). A holder's *Gather & reset* also pulls its cards out of bags.
- **Pick card(s)**: *Pick card(s)…* in a holder's or pile's menu shows every card (top card first, red suits in red); switch between **Fronts** and **Backs** (handy when the cards have different backs), click the cards you want (click again to deselect) and press *Take N cards*: one card is placed next to the holder, several come out as one pile in the order they had, like *Draw cards from top / bottom…*.
- **Sort**: a holder's or pile's menu (Play and Edit mode) has one *Sort* entry; click it to choose *Original deck order*, *By card name* or *Reverse the order*.
- **Shuffle animation**: shuffling a holder, pile or bag (by hand or by an automation) plays a short riffle: the cards swing side to side for under half a second (a bag wobbles). It is skipped when the system asks for reduced motion.
- **Image thumbnails**: in the properties panel every uploaded image shows a small preview: image fields (boards, images, tokens, card faces / backs, deck backs), each card in a deck's card list, custom die faces and the object list. Rest the mouse on a thumbnail to see an enlarged copy of the image next to it (also in the *Pick card(s)* / die face picker).
- **Dice & counters**: a single click only selects, so dice drag reliably. Double-click or press Roll to roll. To choose the shown face, click the face button in the action bar, the right-click menu or the properties panel: every face is shown (pips, labels or images, like *Pick card(s)…*) and the one you click is turned up. **Custom dice**: in the properties panel set *Type → Custom faces* and give each face an image and/or a label (or add several faces at once from images). Counters have −/+ and an editable value.
- **Checkboxes**: Add → *Checkbox*. In Play mode a click checks or unchecks it (it doesn't move and shows no action bar there); in Edit mode double-click it to set how it starts. Choose the mark (*checkmark*, *cross*, *dot* or *filled*), the box (*square*, *circle* or *none*, which shows only the mark, handy for ticking boxes printed on a sheet), the mark and box colours and an optional background.
- **Token shapes**: circle, square, triangle, star, hexagon, diamond, heart and the figure-like **pawn**, **meeple**, **cube** and **cylinder** (*Shape* in the token's properties). The palette has *Pawn* and *Meeple* tiles that add one directly.
- **Timers**: Add → *Timer* is a **countdown** (5:00 by default; set minutes and seconds) or a **stopwatch** that counts up, with an optional label. Start / pause it with the ▶ / ❚❚ button on it and reset it with ↺ (in Edit and Play mode), or with *Start*, *Pause* and *Reset* in its action bar. A countdown flashes red at 0:00 and beeps (turn *Beep when it runs out* off for silence); starting it again begins a new countdown. A running timer keeps counting while the game is closed. Start, pause and reset are undo steps like any other game action. A *Timer* automation step can start, pause, reset or restart timers from a button.
- **Automation buttons**: Add → *Automation button*, then press **Automations** (first in its properties panel and its action bar) to open the automations panel, which holds only the steps. Add steps with the step-type buttons. In Play mode a click runs the steps from top to bottom as **one undo step**; the button sinks while you hold it. Its label size is automatic (fits the button) or set by you, and always shrinks to fit. Step types: *Move objects* (onto a holder, a pile or any object; a holder or pile gives up all its cards or N from the top/bottom, face up/down, and the holder itself stays where it is; a **token stack** (also one lying in a listed holder) gives up N tokens the same way, e.g. *Move 1 from Supply to Player* takes one token off the stack in Supply (a step keeps finding a token stack even after it was merged with another identical stack: it then moves the stack it joined; to gather every token back first, put a *Recall objects* step on the stack before the Move); several cards moved onto a non-holder object form a pile; with **several destinations** the cards are dealt one to each in turn, N each, or all of them when no number is set, e.g. one card to each of four holders; its summary always reads *Move…*), *Pick cards* (takes chosen cards from every listed holder or pile; *Cards are chosen* **now, with the step** (default: press *Choose cards…* next to each holder and click its cards, e.g. for a *Set up scenario 1* button; the button then takes them without asking, only the ones still in the holder at that point, so put a *Recall objects* step first to gather them) or **by the player when the button runs** (every listed holder or pile shows its cards in the *Pick card(s)* dialog; *Cancel* stops the whole button; earlier steps such as a shuffle are already applied in the dialog, and the run is still one undo step); the chosen cards go to the destination, dealt in turn with several, or next to the holder without one, as the holder gives them, face up or face down), *Recall objects* (cards back to the holder they belong to, tokens to their stack, pieces to their bag; a deck gathers all its cards, a token stack its tokens, a bag everything that came out of it; options: *Card rotation in the holders* turns the cards back to how they were set up (default) or keeps the turn a *Rotate* step gave them, *Face of recalled cards* face down (default) / face up / as they come back, and *Shuffle after recalling*), *Rotate* (by/to an angle; a holder itself never turns: the cards in it and the pieces lying on it do), *Flip* (toggle, face up, face down or **random**: each card, or a holder as a whole, turns over or not at random; optionally only the **first N cards**: the top N of each holder or pile, turned over where they lie, and the first N loose cards), *Shuffle*, *Sort* (original order, by name, or reverse the current order), *Roll or set dice* (roll them, or turn them to a chosen face: the value of a numbered die, the position in the list for custom faces; a die with fewer faces shows its last one), *Change counter* (add, subtract or set), *Check boxes* (check, uncheck or toggle; a board or holder stands for every checkbox on it, e.g. to clear a sheet) and *Timer* (start, pause, start or pause, reset, or restart timers, e.g. start a turn timer; *Start* also begins a new countdown when one ran out). Steps can be reordered with the arrows, edited by clicking them and deleted. **Numbers from the table**: the number of a *Move objects* or *Flip* step, the face of a *Set to a face* dice step and the amount of a *Change counter* step can be **a fixed number** you enter with the step, or **the value of objects on the table** (*Number to use* → *The value of objects on the table*, then *Pick values on table*): a die's face (a custom face's label when it is a number), a counter's value, the cards in a holder or pile, the pieces in a bag, the tokens in a stack, 1 for a checked box; several objects are added up. The value is read when the step runs, after the steps above it, so *Roll White die 1* followed by *Move top (value of White die 1) cards of Deck to Hand* deals as many cards as the die just rolled, and *Change Score by (value of White die 1 + White die 2)* adds the roll to a counter. Move steps are split into *What to move* and *Where to move it* (colour-coded) plus *Face of moved cards*. Choose a step's objects **on the table**: press *Pick on table* (or *Pick destinations on table*), then click objects to add or remove them, or **Shift+drag** a box to add several. Press *Done picking* or Esc to finish (objects are only chosen on the table). Click an object's name in a step to select and outline it on the table. A holder in a step's object list stands for its own cards plus the pieces lying on it, so *Flip* on a holder turns all its cards over. *Run (test)* tries a button in Edit mode.
- **Zoom on hover** (per object): pick *Off / Small / Medium / Large / Extra large* in an object's right-click menu (Edit mode) or properties panel. Works for decks, cards, boards, images, tokens, dice, counters and labels. Cards follow their deck's setting unless they have their own, and holders and piles without their own setting follow the deck of the card shown. Face-down cards show their back; in a spread the card under the mouse is shown. Once an object zooms, *Zoomed view* chooses whether the enlarged view is **always upright** (default) or **turned like on the table** (the object's rotation, plus the card rotation of a holder); cards, holders and piles can follow their deck's choice.
- **Multi-select (Edit mode)**: Ctrl/Shift+click objects, Shift+drag a selection box on the table, or (with the camera locked) just drag on the table. Drag any selected object to move them all (dropped on a holder, pile or bag they go in, as in Play mode); duplicate, lock or delete them all from the action bar, right-click menu, properties panel or `Ctrl+D` / `L` / `Delete`, or copy them with `Ctrl+C` (see *Copy & paste between games*). The right-click menu also has *Align*, *Distribute* and the game actions below (Play mode). `Ctrl+A` selects everything.
- **Align & distribute (Edit mode)**: with several objects selected, right-click → *Align* lines up their **left edges**, **centres**, **right edges**, **top edges**, **middles** or **bottom edges**, and *Distribute* (3 or more objects) spaces them evenly **horizontally** or **vertically** (the outermost two stay put). Rotated objects count by the box they cover on the table; locked objects don't move. The same buttons are in the properties panel of a multi-selection. Each is one undo step.
- **Grid & snapping (Edit mode)**: the grid's **spacing** (5–500, default 50) is set in the top bar's ⋯ menu → *Grid*, which also shows / hides it. Turn on **Snap to grid** there, with the magnet button in the tool column or with `G`: dragged objects land with the corner of the box they cover on the table on the grid (in a multi-selection the dragged object snaps and the others keep their places relative to it), resizing an unrotated object without a fixed aspect ratio snaps the edges you drag, new objects are placed on the grid and the arrow keys move by one grid step. Hold `Shift` while dragging to place freely. Grid settings are interface preferences, the same for every game.
- **Multi-select (Play mode)**: Shift+drag a selection box on the table (or just drag with the camera locked) to select every piece inside that you can move in Play mode (cards, piles, tokens and stacks, dice, counters, labels, images, and holders / bags / boards set to *Movable in Play mode*; locked objects, fixed boards and holders, buttons and checkboxes are left out). Drag any of them, even a pile or a token stack, to move them all as one undo step; drag them onto a holder, pile or bag (it is highlighted) and they **go in** as if dropped one by one: cards and piles join it, dice and other pieces go into a holder (lined up in a spread), a bag takes what it can hold (Shift+drop just moves them). The selection's action bar and right-click menu (a right-click on a selected piece keeps the selection) offer **Form a pile** (2+ cards / piles: they become one pile where the right-clicked one lies, the others on top in their stacking order), **Flip cards**, **Return cards to their holders** and **Roll dice**, each one undo step. A click elsewhere clears the selection.
- **Lock camera**: toggle it in the tool column (or press `C`) so that dragging the table never pans (in Edit mode it draws a selection box instead). The wheel, the Pan tool and Space+drag still move the view.
- **Place freely** (for touch screens without a `Shift` key): toggle it in the tool column and every drop acts like `Shift` + drop: no stacking, nothing goes into a holder, slot or bag, and no grid snapping. Click it again to stack again. It is never remembered after a reload, and while it is on it stays visible even with the tools collapsed. It only changes where things land: taking a card off a holder or pile still works as usual (drag the count badge to move a whole pile or stack).
- **Magnifier**: hold `Z` (Play and Edit mode) and a lens centred on the mouse shows the table under it enlarged (3× to start), following the mouse until you let go; text, pips and card images stay sharp. While `Z` is held the wheel sets how much it enlarges (1.5× to 8×, remembered) instead of zooming the table. You can keep dragging pieces while it is shown.
- **Table colour**: choose it in the top bar's ⋯ menu (grey by default; 16 colours from near black to white, plus any custom colour). It is saved with each game. On light tables the Edit-mode grid uses dark lines.
- **Back to the library**: the house button at the left of the top bar (separate from the Edit / Play switch).
- **Moving and locking**: boards and holders move freely in Edit mode but stay put in Play mode (dragging them pans the view), unless you tick *Movable in Play mode* in the properties panel or right-click menu. Lock any object so it can't be dragged in either mode (dragging a locked object pans the view). Lock or unlock in Edit mode via the action bar, the right-click menu or `L`.
- **Zoom & pan**: the mouse wheel zooms about the cursor (5%–400%, so big tables still fit on a phone screen). Drag empty table space, hold Space, middle-drag, or use the Pan tool to pan. Fit and 100% controls are included; *Fit everything* keeps the scene clear of the floating top bar and tool column. The **Full screen** button below it (corner brackets) shows the page full screen in the browser; press it again or Esc to leave (it is hidden where the browser can't do it, e.g. on iPhones).
- **Phones & tablets**: play with touch. Tap an object for its action bar (its ⋯ opens every action), double-tap to flip / roll, long-press for the full menu (like right-click; on a card whose deck has *Zoom on hover*, whether it lies loose, in a holder or in a pile, a long-press shows the card enlarged until you lift your finger instead, and the menu is in the action bar's ⋯), pinch to zoom and drag with two fingers to pan (one finger on the empty table pans too). Dragging cards, tokens and pieces, drawing with the pen and typing text all work with a finger. On narrow screens the top bar becomes one compact row (icon-only mode switch; the palette opens from the tool column's **+**), the tool column scrolls when the screen is short, panels open below the top bar, and touch screens get larger buttons.
- **Copy & paste between games (Edit mode)**: select one or more objects and press `Ctrl+C` (or *Copy* in the right-click menu), open another game (or another tab) and press `Ctrl+V` (or ⋯ menu → *Paste copied objects*): the copies arrive in the middle of the view, selected, as one undo step, keeping their layout. The copy is kept in the browser, so it survives switching games and reloading, and the images it uses stay stored even if the game it came from is deleted. A holder copied with its cards brings its whole card list; links to objects that weren't copied (a card's holder, an automation's other objects) are kept only when you paste into the same game. Pasting again in the same view puts each new copy a little further down and right.
- **Drawing & writing**: pen (colours, widths, highlighter, **straight lines**: with *Straight line* on in the pen options, each drag draws a straight line from where you press to where you let go), **stamps**, whole-stroke eraser and typed text annotations. Marks made **on a board or image (a sheet) belong to it**: they move, turn, lift and resize with it, are drawn under pieces lying on the sheet, and are deleted with it (undo brings both back); an image put into a bag takes its marks along. Marks made on the empty table stay where they are on the table. Drag a text mark onto a sheet (or off it) to move it there. Everything stays aligned at every zoom level. The tool's options panel next to the tool column closes with its ×; click the tool again to bring it back.
- **Stamps** (`M`): the Stamp tool puts a quick mark where you click: a **tick**, **cross**, **circle**, **dot**, **slash** or **star**, in any colour and five sizes or a custom one (*Custom…*, 4–400 px) (tool options; the shape buttons are drawn on a light or dark background so every colour shows, black included). A faint preview follows the pointer. The Text tool has preset font sizes and a custom one too (6–400 px). Stamps are pen marks drawn in one go, so they belong to the sheet they are on, and erase and undo like any stroke.
- **Autosave**: debounced saves to IndexedDB with a small status icon. On failure your work stays in memory, and a banner offers Retry and Export.
- **Portable files**: `.tablenox.zip` archives contain a JSON manifest plus all images. Imports are validated and transactional. **Export all** in the library saves every game (`tablenox-library-YYYY-MM-DD.tablenox.zip`; an image used by several games is stored once). A library over the 100 MB import limit is split into several files (`…-part-1-of-3.tablenox.zip`, …) that each import on their own; **Import** takes several files at once and reports which ones failed. A single game larger than 100 MB asks before downloading, since it couldn't be imported back.
- **Image storage**: an image is stored once however many times it is uploaded or imported (recognised by its content, SHA-256), and images larger than 2048 px on their long side are scaled down on upload (keeping PNG / JPEG / WebP, so transparency is kept). Cards whose image has transparent areas (a hexagon, a circle…) are drawn in that shape, with no white card behind them. The library thumbnail of a game is taken when you leave it.

## Getting started

Requires Node.js 20+.

```bash
npm install
npm run dev          # http://localhost:5173
```

### Commands

| Command             | Purpose                                                  |
| ------------------- | -------------------------------------------------------- |
| `npm run dev`       | Start the Vite dev server                                |
| `npm run build`     | Type-check and build static assets into `dist/`          |
| `npm run preview`   | Serve the production build locally                       |
| `npm run typecheck` | TypeScript project build (app, tests, e2e)               |
| `npm run lint`      | Lint with oxlint                                         |
| `npm test`          | Unit / component tests (Vitest)                          |
| `npm run test:coverage` | Unit tests with a coverage report (`coverage/index.html`) |
| `npm run test:e2e`  | End-to-end tests (Playwright, starts its own dev server) |
| `npm run format`    | Format with Prettier (`format:check` to verify)          |

Before the first E2E run, install the browsers: `npx playwright install chromium firefox`.

**After updating libraries**, run `npm run typecheck`, `npm run lint`, `npm test`, `npm run build` and `npm run test:e2e` (both browsers). The unit tests cover the domain rules, persistence, import / export, every object action (`objectActions.test.ts`) and every keyboard shortcut (`shortcuts.test.tsx`); the canvas, panels and dialogs (React, Konva) are only exercised by the E2E tests, so they must pass too.

**CI**: the *Tests* GitHub workflow (`.github/workflows/tests.yml`) runs typecheck, lint, the Prettier check, unit tests, the production build and the E2E tests in Chromium and Firefox. It is started by hand for now: *Actions → Tests → Run workflow* (e.g. after updating libraries). Traces of failed E2E tests are uploaded as artifacts.

## Controls & keyboard shortcuts

| Input                            | Action                                                        |
| -------------------------------- | ------------------------------------------------------------- |
| Drag                             | Move an object (locked objects, and boards/holders in Play mode, pan the view instead) |
| Drag a card onto a card / holder | Put it into the holder, or make a pile (target fades while hovering) |
| Drag a pile onto a holder / pile | Put all its cards on top (on a loose card: the card goes to the bottom) |
| `Shift` + drop                   | Place freely: no stacking, no holder rotation, no slot or grid snapping |
| Drop a piece on a slot holder    | It is centred on the holder (*Snap pieces to the centre*)     |
| Drag from a holder               | Take its top card (stacked) or the grabbed card (spread) (Play mode) |
| Drag a token stack               | Take one token off it; drag its badge or Shift+drag to move the whole stack (Play mode) |
| Drag a holder's count badge      | Lift its whole stack out as a pile; the holder stays (Play mode) |
| Drag the badge of a stack of pieces | Move the whole stack (into another holder, onto a loose token or pile to join it, or onto the table as a pile) |
| Drop a token on a different loose token | Make a pile with a count badge, like cards |
| Drag from a bag                  | Draw a random piece out of it (Play mode); drop a piece on a bag to put it in |
| Double-click                     | Flip card · roll die · turn over a holder's top card (in a spread: the clicked card) |
| Right-click                      | Action menu for an object (Play mode: game actions only; Edit mode: also lock, zoom on hover, order, delete…) |
| Right-click a selection          | Duplicate, lock, delete, **align** and **distribute** the selected objects (Edit mode) |
| `Ctrl/Shift` + click             | Add to / remove from the selection (Edit mode)                |
| `Shift` + drag table             | Selection box (plain drag when the camera is locked); in Play mode it selects the pieces you can move |
| `V` `H` `P` `M` `E` `T`          | Select, Pan, Pen, Stamp, Eraser, Text tool                    |
| Stamp tool: click                | Put a tick / cross / circle / dot / slash / star there (on a sheet it belongs to the sheet) |
| Pen tool with *Straight line*: drag | Draw a straight line from where you press to where you let go |
| Drag a text mark · double-click it | Move it (onto or off a sheet) · edit it                      |
| `F`                              | Flip selected card, or all cards of the selected holder       |
| `S`                              | Shuffle selected holder or bag                                |
| `R` / `Shift+R`                  | Roll selected die / rotate selected piece to its next (previous) allowed angle |
| `L`                              | Lock / unlock selected object(s) (Edit mode)                  |
| `U`                              | Hide / show the interface                                     |
| `C`                              | Lock camera on / off (dragging never pans)                    |
| Hold `Z`                         | Magnifier around the mouse (wheel: how much it enlarges)      |
| `I`                              | Properties panel (Edit mode)                                  |
| `A`                              | Object palette (Edit mode)                                    |
| `G`                              | Snap to grid on / off (Edit mode)                             |
| `?`                              | Controls & shortcuts dialog                                   |
| `Ctrl/Cmd+Z`                     | Undo                                                          |
| `Ctrl/Cmd+Shift+Z`, `Ctrl/Cmd+Y` | Redo                                                          |
| `Delete` / `Backspace`           | Delete selected object(s) (Edit mode) |
| `Ctrl/Cmd+D`                     | Duplicate selected object(s) (Edit mode)                      |
| `Ctrl/Cmd+C` · `Ctrl/Cmd+V`      | Copy selected object(s) · paste the last copy, also into another game (Edit mode) |
| `Ctrl/Cmd+A`                     | Select all (Edit mode)                                        |
| Arrow keys (`Shift` = 10)        | Nudge selected object(s) (Edit mode; one grid step with Snap to grid) |
| `+` `-` `0` `Shift+F`            | Zoom in, zoom out, 100%, fit everything                       |
| `Space` + drag                   | Pan                                                           |
| `Esc`                            | Stop picking / close menu / cancel text / deselect / back to Select tool |
| Touch: tap · double-tap          | Select and show the action bar · flip card, roll die, turn over a holder's top card |
| Touch: long-press                | Action menu for an object (like right-click); a card with zoom on hover (also in a holder or pile) is shown enlarged while held |
| Touch: pinch · two-finger drag   | Zoom · pan                                                    |

Shortcuts are ignored while typing in an input.

## Browser storage caveats

- Data lives **only in this browser profile** (IndexedDB database `tablenox`). It is not synced.
- When you first open this version, older data (separate templates and play sessions) is merged automatically: each template becomes one game, keeping whichever is newer, the template or its most recent session.
- Clearing site data, using a private/incognito window, or browser storage eviction can delete your games. **Export regularly.**
- The library shows current storage usage and offers a "keep data" button that calls `navigator.storage.persist()`. Browsers may decline this.
- Images are limited to 10 MB each (PNG, JPEG, WebP; SVG is rejected) and scaled down to 2048 px on their long side. Imports are limited to 100 MB per file.

## Import / export format

An export is a ZIP file named `<title>.tablenox.zip` (one game) or (`tablenox-library-YYYY-MM-DD.tablenox.zip`, or `…-part-N-of-M.tablenox.zip` when split under the import limit; *Export all*):

```
manifest.json
assets/<assetId>.png|jpg|webp
```

`manifest.json` of a single game:

```json
{
  "format": "tablenox",
  "schemaVersion": 1,
  "exportType": "game",
  "exportedAt": "2026-10-26T00:00:00.000Z",
  "data": { "...": "Game (see src/domain/types.ts)" },
  "assets": [{ "id": "…", "name": "sheet", "mimeType": "image/png", "sizeBytes": 12345, "path": "assets/….png" }]
}
```

A library archive has `"exportType": "library"` and `"games": [Game, …]` instead of `data`; every image is stored once in `assets/`, however many games use it.

Only files with the current schema version import (the app is still in testing, so there are no upgrades of older formats).

On import, Tablenox:

- rejects files over 100 MB, unsafe paths (anything other than `manifest.json` and `assets/<id>.<ext>`), archives with more than 5,000 entries, images larger than 10 MB, total uncompressed data over 250 MB (checked before inflating), unsupported schema versions, and images whose bytes don't match a PNG, JPEG or WebP signature;
- validates all game data with Zod (`src/domain/schema.ts`);
- assigns fresh IDs to the games, reuses images already stored in the browser (same content) and gives the others fresh IDs, then writes everything in one IndexedDB transaction (a library archive imports all of its games or none).

## Deploying to Cloudflare Pages

The app is a static site with no server code and no Cloudflare-specific APIs.

1. Push the repository to GitHub/GitLab.
2. In Cloudflare: **Workers & Pages → Create → Pages → Connect to Git** and pick the repository.
3. Build settings: **Framework preset** `Vite` (or None), **Build command** `npm run build`, **Build output directory** `dist`, environment variable `NODE_VERSION=20` (or newer).
4. Deploy. Hash-based routing (`#/edit/…`, `#/play/…`) means no SPA redirect rules are needed.

Alternatively, deploy with Wrangler: `npm run build && npx wrangler pages deploy dist --project-name tablenox`.

## Project layout

```
src/
  app/            router, shell, error boundary
  components/     general UI widgets (dialogs, fields, icons)
  canvas/         Konva stage, camera interaction, transformer, shared actions
  objects/        per-object renderers and the inspector
  drawing/        annotation layer and text editor overlay
  domain/         types, Zod schemas, commands, rules, camera, randomness, history (pure TS)
  persistence/    Dexie database, repository, asset validation, autosave
  import-export/  ZIP manifest export/import with validation
  features/       library page and table screen (edit/play)
  state/          Zustand stores
  tests/          unit and component tests + fixtures
e2e/              Playwright end-to-end tests
docs/adr/         architecture decision records
```

The `domain/` folder has no React or Konva dependencies. All mutations go through named commands (`src/domain/commands.ts`), and their random outcomes (shuffle order, die value) are computed before dispatch, so reloading never re-rolls.

See [docs/adr/README.md](docs/adr/README.md) (design decisions) and [docs/ACCEPTANCE_CHECKLIST.md](docs/ACCEPTANCE_CHECKLIST.md).

## Contributing

Contributions are welcome. See [CONTRIBUTING.md](CONTRIBUTING.md).

## License

[MIT](LICENSE). Games you build and the images you upload are your own; Tablenox stores them only in your browser.
