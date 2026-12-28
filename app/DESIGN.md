# Design

**Painted home** (28 Dec 2026, chosen by Guy from three drawn directions). The parent app is a painted house: every place is a room with its own wall colour and its own gouache painting, and the page lies on a pale sheet of that colour. It replaces the Arbor 2035 Sapphire look (serif type, satin ribbons, white cards on grey). Kids Studio keeps its own look.

Token layer: `src/design/painted.css` over the frozen base in `src/index.css` and `src/design/ds.css`. Build against token names, never raw hex. Guard: `src/design/painted.test.ts`.

## Principles

1. **The painting is the head of the page.** `PlaceScene` runs edge to edge; the wall colour continues into the header. One per screen. `size="full"` for a landing view, `"strip"` for a deeper view, `"stage"` for Now's whole first screen.
2. **One thing to do.** One bright primary per screen: butter on navy, cobalt on a light sheet. Everything else is a text link or a quiet pill.
3. **Say it big, then stop.** A title in Bricolage Grotesque, a sentence in Figtree, no kicker above a kicker. Fewer words than you think.
4. **Flat paint.** Shapes and colour separate things. No shadows on cards, no hairline boxes inside boxes, no gradients. Only what floats (menus, sheets, the Ask button) has a shadow.
5. **Never a verdict.** Colour names a place, an area or a kind of record, never good or bad. Counts, never scores or percentages. The eight area tiles are the same size and equally strong.

## Colour

| Place | Wall `--wall` | Sheet `--arbor-paper` |
|---|---|---|
| Now | cobalt (four hours, four blues) | pale blue |
| Week | sky | pale sky |
| My child | butter yellow | cream |
| Together | leaf green | pale leaf |
| Family | coral | pale peach |
| For you | pink | pale pink |
| Care, Safety | mint | pale mint |

- The Shell sets `data-ground` (`lib/placeScenes groundFor`); the CSS sets `--wall`, `--wall-ink`, `--wall-soft`, `--wall-on` and the sheet's papers. On the wall use the `--wall-*` inks; on the sheet use `--arbor-ink` / `--arbor-muted`.
- `--arbor-clay` is cobalt: links, primary buttons, focus. Cards are white (`--arbor-paper-elevated`) on the sheet; a well is `--arbor-paper-deep`.
- Navy ground: put `.on-night` on the block. It re-points the same tokens (white ink, butter primary), so components need no variants.
- Areas: `--arbor-domain-<id>` marks, `-ink` text, `-soft` grounds; `--arbor-tile-<id>` + `-on` for a flat painted tile.
- The paint box: `--paint-cobalt / night / navy / butter / tomato / coral / pink / mint / sky / periwinkle / peach / leaf / cream`.
- Normal text holds 4.5:1 on every wall, sheet, tile and wash. `tokens.contrast.test.ts` holds the base; `painted.test.ts` holds the paint. White-label consumers: `whiteLabelContrast.test.ts`.

## Typography

- Display `--font-display` Bricolage Grotesque 700 (Hebrew: Rubik 800). Body `--font-sans` Figtree (Hebrew: Rubik). Self-hosted, SIL OFL.
- `.display-title`: 42 px phone, up to 84 px desk, leading .96, tracking -.04em. No italics; an `<i>` second half reads upright.
- Scale: cap 13 · sm 14 · body 16 · lede 18 · h3 24 · h2 34 · h1 60. Chrome never under 12.
- Context lines (`.eyebrow`, `.kicker`) are sentences in sentence case, never tracked capitals.
- The family's own words take the display face, larger than Arbor's.
- Numerals `tabular-nums lining-nums` on `time`, `table`, `.arbor-num`.

## Shape and space

- Radii `--r-sm` 14 · `--r` 18 · `--r-lg` / `--r-tile` 24 · `--r-xl` 28 · `--r-sheet` / `--r-focus` 32. Buttons are pills, 52 px tall (44 px floor `--touch-min`).
- Rhythm: 40 between sections, 12 between tiles, 20 inside a card. Let the sheet breathe; a divider line inside one card beats three small cards.

## Artwork

- Place paintings: `lib/placeScenes` + `components/scene/PlaceScene`; provenance `docs/design/painted-home-v1.json`. The people are invented by the image model, never a real family's photo, and the picture carries no information (`alt=""`).
- Object still lifes: `lib/parentArt` (areas, empty states) and `lib/guideArt` (guides). They are opaque: let them fill their frame edge to edge with `object-fit: cover`; never float one on a card.
- Family photos always win over artwork.

## Chrome

- Phone: the header is the child's picture and name, the place's views and the Kids Studio button, straight on the wall. The foot is five line icons and one round Ask button.
- Desktop: a 104 px navy rail (Safety pinned at its foot), the views in the band, an "Ask Arbor" pill at the foot of the page.
- The Ask button opens the Arbor Line (type, talk, photo, search). It never opens a microphone by itself. Safety has no Ask button.
- Safety is one tap away everywhere.

## Kid register (v30, 16 Nov 2026)

Kids Studio wears the v30 kit register (Horizon Valley: a white and glass garden village in daylight). Source of truth: `src/components/kidmode/studioV2/studioTokens.css`, the only kid stylesheet with raw colour (ten source colours).

- Surfaces pearl `--studio-pearl` / mist `--studio-mist` / white `--studio-surface` / frosted `--studio-frost`; type graphite `--studio-graphite` (soft `-soft`); hairline `--studio-line`, depth `--studio-shade`
- Meaning, never decoration: the primary action is graphite (`--studio-action`, label `--studio-action-ink`); done or chosen is teal (`--studio-done`, rings `--studio-teal-ink`); the lit or next cue is `--studio-signal`, which marks a thing and never fills a surface. No gold, no yellow wash, no glow
- Art: daylight valley and door pictures under `public/visuals/studio-v2/v30/`, game covers and scenes under `bop/`; props felt, knit or ceramic; the companions are Aya, Chock and Pep. People never appear in shell art, and no picture carries text
- Makers (the twelve authored activities under `studioV2/games/makers/`): their chrome follows the rules above; their scene art draws from one material palette, `games/makers/makerPalette.css` (`--mk-*`), the only other kid stylesheet with raw colour. A maker never uses `--mk-*` for chrome
  - Play (the Game Cut): a maker's scene fills the view under the top bar and its only chrome is the shared play kit, `games/makers/play/` (`PlayStage`, the `Hud*` pieces, `makerPlay.css`): frosted glass on the scene in the tokens above, one graphite primary action at a time, quest pips for things done (never a score), the host as a kit expression head
- Openings and finishes (Dec 2026): one felt opening for games and makers, `OpeningHem` in `games/makers/play/PlayActs.tsx` (the picture at full colour, a cream felt hem with the title, up to three picture steps and one coral felt play button; the whole picture stays the control). One felt finish card in `StudioGame.tsx` (crew cheer, `FeltConfetti`, two picture buttons), never a score. The cloth and pictures are the art table's `STUDIO3_OPEN_FELT`
- Guard: `kidDesign.audit.test.ts` freezes raw colour per kid stylesheet (shrink-only), fails a pre-v30 gold token or night-sky class in the Studio, and fails a `--studio-*` token used but not defined

## Motion

- `motion/react`, app-wide `MotionConfig reducedMotion="user"`
- Tab crossfade 0.16s handled by Shell (never add an outer wrapper transition)
- Card entrance: `initial={{opacity:0, y:10}} animate={{opacity:1, y:0}}`; list stagger via `arbor-fade-up` on main children
- Hover lift `motion-safe:hover:-translate-y-0.5`; press `active:scale-[0.98]`; 150–250ms state transitions
- Confetti (`canvas-confetti` + BRAND_CONFETTI) reserved for completion moments, reduced-motion gated

## RTL

`html[lang="he"]` swaps the display face (the body stack is shared), mirrors the shell and sets no `text-transform` anywhere in the app (Hebrew has no case; an upper-case kicker would only shout a Latin name; one rule in `index.css`); card roots set `dir`, content text `dir="auto"`; use logical properties (ms-/ps-/text-start); directional icons `rtl:-scale-x-100`. The icon class `.msr` sets `direction: ltr`: a glyph positioned with `inset-inline-*` (the shelf-page bleed glyph) needs `direction: inherit`.
