# Design

Captured from the live code (src/index.css "Arbor 2035 Sapphire", src/lib/tokens.ts). The active app-wide palette is the flat clinical override on `.arbor-app, .arbor-parent`; build against token names, not hex.

## Theme

Light only. No dark mode. Flat clinical surfaces; depth via a hairline ring + one neutral 2 px lift, never glass on content. **Glass on sticky chrome only** (B-DESIGN-02, framer decision 7 Oct): the sticky top bar and the dock may take `.arbor-chrome-glass` (`--arbor-chrome-glass` = paper at 80 % + `--arbor-chrome-blur` 14 px); every card, sheet and row under it stays opaque.

## Color

- The room (canvas) `--arbor-paper` #f4f6fb, the boards' `--z0` (polish 2 Dec; was #fbfaf7) · cards `--arbor-paper-elevated` #fff · recessed wells `--arbor-paper-deep` #eef3fb
- Ink `--arbor-ink` #14225a (navy) · `--arbor-ink-soft` #2d3a66 · `--arbor-muted` #4a5878 (7.1:1 on white; AA on every paper and tinted well) · `--arbor-faint` / `--arbor-muted-alt` alias muted for existing captions (polish 2 Dec: soft and muted take the boards' values)
- Hairlines `--arbor-rule` #e6ebf2 · `--arbor-rule-strong` #cfd8e3 (the boards' `--rule` / `--rule-strong`)
- Primary sapphire `--arbor-clay` #1558c0 (normal text + solid CTA) · hover/ink `--arbor-clay-deep` #124da8 · `--arbor-clay-ink` aliases deep · tint `--arbor-clay-dim` · `--accent` aliases clay
- Jewel accents, each `-soft` (tint bg) + `-ink` (AA text): green (success), peach, lav, yellow, pink, sky. CR-01 text inks: green #066446, peach/yellow #92400e, pink #9d174d, sky #075985; lavender #6d28d9 unchanged. Solid jewel accents remain decorative.
- Primary gradients `--gradient-cta` / `--arbor-gradient-primary`: sapphire #1a6be8 → #1558c0 → #124da8, with `--arbor-on-accent` labels. `--arbor-green-cta-start` retains its legacy name. Hero/coach washes and decorative progress retain their existing values.
- Shell chrome: active pill `--arbor-subtab-active` #14225a with `--arbor-subtab-on-ink` #fff
- Shelf washes (fixed strength, flat): `--arbor-sky-wash` · `--arbor-green-wash` · `--arbor-peach-wash` · `--arbor-lav-wash` · `--arbor-pink-wash` = the jewel 9 % into `--arbor-paper-elevated`, `--arbor-yellow-wash` 11 %; Body, Sleep and Food (tint deep) use `--arbor-paper-deep`; Words uses `--arbor-paper-tinted`. Shelf tiles and the shelf-page header now take their area's board soft (below); these jewel washes remain for non-area surfaces. Used on the Journal grid tiles and the shelf-page header ONLY: never on Milestones rows, never a strength chosen by count, answers or state. A glyph chip on a wash is a white chip. Contrast-pinned with muted / ink-soft / every -ink.

### The eight areas (polish 2 Dec)

Each area has ONE colour everywhere (its icon, leaves, wedge, chip, card edge, glyph chip and the area page), the board palette exactly (AB-Foundations › Colour by role, arbor2030.css `--a-*` / `--a-*-t`; the same hexes run through B-Portrait-D, CAP-Areas and DS-Objects). Identity, never a grade: the eight are the same strength and nothing reads a count or an answer.

| Area | Hue `--arbor-domain-<id>` (fills, marks) | Soft `-soft` (card grounds) | Ink `-ink` (text) |
|---|---|---|---|
| Talking | #1558c0 sapphire | #eef3fb | = hue |
| Moving | #0a7a55 green | #eaf6f0 | #0a7451 |
| Hands | #b45309 amber | #fdf3e6 | #a24b08 |
| Thinking | #6d28d9 violet | #f3effd | = hue |
| Playing | #0b766e teal | #e8f5f3 | #0a7068 |
| Feelings | #be185d rose | #fcedf4 | = hue |
| Body | #4338ca indigo | #efeefd | = hue |
| Family | #075985 deep blue | #e4f1f8 | = hue |

- The ink is the hue wherever it clears 4.5:1 on every paper, the tinted well and its own soft. Hands, Moving and Playing measure 4.26, 4.37 and 4.48 on the sunk well, so each takes a darker ink of the same hue (≤ 10 % darker); their fills and marks keep the board hue.
- One source: `lib/domains/visuals.ts` (`DOMAIN_PALETTE`, `domainHue` / `domainInk` / `domainSoft`, `DOMAIN_TINT` = the area itself). Shelf glyph chips (`SHELF_TONE`), `BrandChip` area tones, `DOMAIN_VARS`, the portrait (`areaHue` for leaves and dots, `areaInk` for text, `areaWash` for grounds) and the area page (`--ar-hue` / `--ar-ink` / `--ar-soft`) all read it. tokens.test pins the CSS to the table; tokens.contrast.test pins every ink.
- A hard moment is a KIND, not an area: its heart and dots take `--arbor-k-hard` #c2410c (the boards' `--k-hard`), its row the kind wash `--arbor-k-hard-w`. It used to share Playing's pink ink; no area colour marks a hard moment now.
- Kind colours (`--arbor-k-*`, ds.css) and answer headers (`--arbor-a-*`) are unchanged and match the boards.

### CR-01 contrast contract (authorized 2026-09-03)

Normal-size text uses a minimum 4.5:1 contrast in root, theme and flat parent cascades. Muted/faint captions share a readable ink; use type size/weight and spacing for hierarchy, never reduced opacity. Primary CTA labels use `--arbor-on-accent`; every declared primary gradient stop must meet the same floor. The recommended #1a6be8 is safe behind white labels (4.87:1), but fails as small text on the deep well (4.37:1); the darker sapphire text/fill resolves that case without a parallel palette.

`src/lib/tokens.contrast.test.ts` calculates declared foreground/background pairs, alpha tints over paper/deep/sunk wells, and samples through primary gradient segments. It resolves aliases at their declaring scope and includes pre-fix negative controls. Missing/unsupported colours and unmodelled colour scopes fail. `tokens.test.ts` retains the unrelated hex, rgba, font, layout and literal freezes; only authorized text/CTA expectations change. Decorative progress is pinned to its pre-CR-01 appearance in both scopes.

Parent benefit: the main action and its small supporting caption remain readable together on recessed/tinted cards. Source arithmetic found a 4.705:1 minimum across covered normal-text pairs; this is not a rendered accessibility verdict.

Rendered checks complement the source guard: compare the same Overview, Settings and Practice routes in English and Hebrew at 390px, measure actual control targets and inspect the console. Synthetic development data and CSS benchmarks must be identified as such in the release evidence.

Practice Studio uses `--arbor-coach-grad` behind its small heading/caption and retains the primary CTA gradient. Timeline filter counts inherit their opaque label ink; reducing count opacity can fail contrast even when the underlying tokens pass. The guard covers paper/tinted surfaces and primary CTAs; arbitrary consumer backgrounds, opacity/filter effects, artwork and other gradient families require rendered review.

`src/lib/whiteLabelContrast.test.ts` scans production source for white-label consumers. Direct opaque approved fills with audited neutral ancestry pass for the enabled, settled state. Actual wrapper imports/props, motion targets and reviewed CSS rules are checked; unknown presentation, token overrides and opacity effects fail. Initial/exit transitions and genuinely disabled controls are outside this settled-state claim; dynamic/inherited/alpha legacy cases remain an explicit sealed inventory. New or changed unresolved cases fail. The current inventory is 86 sites: 67 approved direct fills and 19 unverified legacy cases. This ratchet prevents regression; it does not certify the remaining cases. Sandbox help uses peach ink (7.09:1 against white); Original story badges use pink ink (7.88:1). Story badge positions and corner radii follow logical directions so Hebrew age pills do not cover them.

## Typography

Chosen 7 Oct (P7-DESIGN, Option A + three B elements; the 7 Oct design direction's option A+B blend, kept in the private product tree, is the design of record).

- Display `--font-display` Fraunces variable at `"SOFT" 0`, the boards' crisp cut (HE: Frank Ruhl Libre variable 300–900) — h1–h3 automatic, optical size auto; the page's one display line (h1, `.arbor-type-hero`, `.ds .hero`, `.arbor-display-xl`) is cut at `"opsz" 144` with −0.02em tracking (HE 0), as the boards' `.disp` (polish 2 Dec; was `"SOFT" 40`, opsz auto). H1 weight `--arbor-w-hero` 500, titles `--arbor-w-title` 600, quotes 400. The faces already match the boards (Fraunces / Instrument Sans; Frank Ruhl Libre / IBM Plex Sans Hebrew)
- Body `--font-sans` **Instrument Sans / IBM Plex Sans Hebrew** — ONE Latin-first stack for both locales (a Latin name on a Hebrew page keeps the Latin face). The kid register (`.arbor-play`) has its own voice, Fredoka; never cross them
- Editorial accent `--font-editorial` Instrument Serif with `font-size-adjust` `--arbor-editorial-adjust` .5 (none in HE)
- Scale: the bottom is unchanged (`--t-xs`…`--t-2xl`, utilities `.t-xs`…`.t-2xl`); the top opens to one loud step per screen: H1 `--t-hero` 34 px (44 px at ≥ 1280) · title `--t-title` 22 · the family's words `--t-say` 24 (HE 22) · kicker `--t-kicker` 12 uppercase tracked (HE 13, no uppercase). Upper case belongs to the kicker alone (`.kicker`, `.arbor-type-kicker`, and its shell twin `.eyebrow`: 12/700, .09em, muted, used for the shell's date line and the phone header's PLACE › VIEW), at most one per section; labels, tags, chips, day heads and dates are sentence case (B-DESIGN-09 R2, ruled 29 Nov over B-INF-06's 0 cap; the sweep's `uppercaseStray` must be 0). Utilities `.arbor-type-hero` / `-title` / `-say` / `-kicker` bundle face, weight and size
- One display title (SHELL-10, A-System §2): `.display-title` = Fraunces 500 at `--display-title-size` 28 px on the phone and `--display-title-size-desk` 52 px at ≥ 1024, leading 1.04, −0.02em; the second half in `<i>` is italic at 400. It is the h1 on every place (places adopt it from their own head). Hebrew never slants: Frank Ruhl lines are upright, `font-synthesis-style: none` on the app and `font-style: normal` resets in index.css (HEBREW-04)
- Numerals `tabular-nums lining-nums` on `time`, `table` and `.arbor-num` (times and counts align). A count is never a big numeral
- **Accent rule: one warm accent per screen** — the family's words in the editorial face on a 2 px ink rule (`.arbor-accent-rule`), shelf and day on their own line. A second accent (a chip, a coloured date) competes and is removed. On a shelf page the 96 px shelf glyph at 12 % is the accent instead

## Shape & Space

- Radii `--r-sm` 10px, `--r` 14px, `--r-lg` 18px, `--r-xl` 22px (Tailwind rounded-xl/2xl/3xl remapped to these)
- The boards' foundations as named tokens (ds.css, polish 2 Dec): radii `--r-control` 14 · `--r-tile` 22 · `--r-glass` 24 · `--r-focus` 28 · `--r-pill`; elevation `--arbor-e1` tile · `--arbor-e2` floating · `--arbor-e3` focus (`--e1…3` inside `.ds`); space `--space-1…6` = 4 · 8 · 12 · 16 · 24 · 32; motion `--t-tap` 120 · `--t-keep` 280 · `--t-open` 520 ms, `--ease-out`, `--ease-spring` (reduced motion: keep and open fall to 120 ms, no spring). `.ds .card` takes the tile radius 22; `.ds .card.primary` the focus radius 28
- Standard card chrome: `cardCls` from tokens.ts = white bg, 18px radius, `--arbor-rule` border, `--shadow-xs` (legacy; new cards take the depth below)
- Depth: `--arbor-shadow-card` = the boards' e1 (ink ring at 6 % + a 1 px lift) on every card (`.arbor-depth-card`); `--arbor-shadow-primary` = e3 (the focus sheet's long soft shadow) on the screen's ONE primary card (`.arbor-depth-primary`), never two (polish 2 Dec). Use the classes or an inline `boxShadow`: a Tailwind `shadow-*` class is remapped to `--shadow-sm` by index.css
- Shadows `--shadow-xs`…`--shadow-xl` (neutral) · focus `--ring` · touch floor `--touch-min` 44px
- Rhythm (8-pt): sections 32 · between cards 12 · card padding 20

## Components

- Cards: `cardCls` + `p-5`; header = 40×40 rounded-2xl icon chip in a `-soft` tint with `-ink` icon
- `ShelfGlyph` (components/ui): a shelf's mark at 44 px (`--arbor-glyph-chip`), duotone — the registry glyph FILL 1 in the jewel at 30 % under a 500-weight `-ink` outline, on the `-soft` chip (white chip when on a wash). The tint names the shelf, never the child: same chip for every count and answer
- `SectionHead` (components/ui): kicker row = glyph + title + hairline rule to the end edge; logical, EN + HE. Each section starts with one
- `SegmentedAnswers` (components/ui): the three answers Seen it / Not yet / Not sure as ONE segmented control — deep-well track, three 44 px cells, resting NEUTRAL (three equal plain cells, none reads pre-selected); the stored answer is the pressed cell (`--arbor-clay` fill, on-accent label, a leading check glyph, the same for all three); `aria-pressed`, arrow keys move between cells. Used wherever the three answers appear (Notice card, Milestones rows, shelf-page Notice, Now's Right now tonight question); a milestone is asked once per screen — when Now's day card (Right now tonight, or Tonight leading) holds it, "Waiting for you" does not repeat it (B-DESIGN-05 R1)
- Chips/pills: `rounded-full px-2.5 py-1 font-bold` in tint pairs, sentence case (no upper case outside the kicker)
- In-page tabs (CHILD-05, TOGETHER-03): a place's tabs sit in its page head, beside or under the title they read, drawn by `<PlaceTabs/>` (components/layout). While a place mounts it the shell's band draws none, so there is one tablist in the DOM; the shell band is the fallback for places that have not adopted it. A tab may carry a count of family actions (`useShellTabCounts`: a positive whole number of things to do, never a score, percent or verdict about the child). On the phone there is no pill row: the header eyebrow (PLACE › VIEW) opens the place's views
- Shell frame (SHELL-11, A-System §2/§3): below 768 px the phone frame (header chip · PLACE › VIEW · Kids, bottom tab bar); from 768 the rail and no tab bar, icons-only up to 1023 (Care and Safety included, names as tooltips) and named from 1024. Safety and Care sit in the avatar menu on the phone, People and sharing in the menu everywhere. One scope marker per screen: the shell's scope line steps aside where the page draws its own (`pageDrawsScope`, Week)
- Kit primitives (src/components/ui/kit.tsx): PageHeader, SectionCard, Chip, IconBadge, ProgressBar (count-based only), HubHero pattern in section files
- Shared Button: primary uses clay/on-accent and clay-deep hover; ghost uses muted. Both sizes use the existing `touch-target` floor, whose app-scoped selector wins over the shell's min-width reset.
- Artwork: Living Forms v2 uses satin sculpted leaf ribbons in sapphire, pearl, mint, periwinkle and restrained coral. `lib/parentArt.ts` maps eight domains and nine shelves (Body has a neutral form distinct from Sleep/Food). Use full art in expanded area introductions, guidance panels and first-use empty states. Keep compact controls as symbols. Twelve guidance compositions share the same masters; no family photos, avatars or assessment claims. Provenance: `docs/design/parent-art-v2.json` and `docs/design/guide-art-v1.json`.
- Place scenes, "one coral sun" (25 Dec 2026): each parent place opens on one Living Forms landscape through `components/scene/PlaceScene` (`lib/placeScenes.ts`: four for Now by day part, then week, together, child, family, foryou, care). The page keeps its own h1 and words as children, on the picture's open sky at the inline start (58% on the phone, 54% from 768 px); the forms sit at the inline end and mirror in Hebrew. One scene per screen, on a place's landing views only; an urgent-help state and a deep reading page have none. `lap` rests the first card (`place-scene-lap`) on the scene's lower edge, and cards share the scene's inline edges. The first card stays on the first phone screen. Decorative only: a scene never reads a record. Provenance: `docs/design/place-scenes-v1.json`.
- Parent chrome (25 Dec 2026): from 1024 px one row holds the scope chip, the place's views, the day and Kids Studio; nothing sits above the page's title. The day line is what gives up width. On the phone the header names the view in full; the tab bar already names the place. A page's `<aside>` draws its own surface (the shell's rail paint stops at `<main>`).
- Icons: Material Symbols Rounded via `<Icon name>` is the only icon family in parent mode; Kids Studio activity badges also use this family; lucide-react survives only inside game-specific Kid Mode content (`components/kidmode/`), held by `iconFamily.guard.test.ts`. The places (Now, Family, My child, Together, For you) plus Care and Safety take their glyphs from `lib/companionPlaces.ts` (`glyph`), drawn by `<PlaceIcon>` (components/ui): the boards' 1.9-stroke line set, unfilled in every state (rings for My child, one leaf for For you), in the rail and the phone tab bar alike; no two nav destinations share a glyph (SHELL-09). An `<Icon>` never leads a `dir="auto"` element (its ligature is Latin text): give that line the locale's `dir`. Other chrome icons (top bar, menus) are weight 300 outline and filled when active: `<Icon name chrome active={on}>`. Content glyphs are the duotone `ShelfGlyph`. A glyph outside the subset needs `npm run build:icon-font` (networked)

## Kid register: Colour Studio (28 Dec 2026; replaces v30 and the felt valley)

Kids Studio is five worlds, each one saturated colour, on cream paper with one deep ink. Source of truth: `src/components/kidmode/studioV2/studioTokens.css`, the only kid stylesheet with raw colour (eight source colours).

- Worlds: toybox red-orange `--world-toybox`, story yellow `--world-story`, sound violet `--world-sound`, trail green `--world-trail`, cozy blue `--world-cozy`. A root wears ONE world with `data-world`, which gives it `--w`, `--w-deep` and `--w-light`. Colour is a whole surface, never a wash or a gradient
- Paper `--studio-pearl`, white `--studio-surface`, ink `--studio-graphite`. The primary action is an ink pill; the second choice is white. Chosen or done is ink inside a game, so no world colour can ever read as "wrong". Buttons are flat: no lip, no glow, no hem
- Type: Fredoka (Latin and Hebrew, self-hosted, `src/textFonts.css`). Names are posters: weight 700, `font-stretch: var(--studio-poster)`, set as large as the longest word allows. Everything else is Fredoka 500 to 600
- Art: one matte toy per screen, `public/visuals/studio-v2/colour/` (`docs/design/kids-studio-colour-art.json`), named only through `src/lib/studio3Art.ts` (`STUDIO3_POSTERS`: every game has its own toy). The companions stay the shipped Aya, Chock and Pep cut-outs; a companion never stands on its own colour. No people in shell art and no words in a picture
- Home (`studio3/Studio3Home.tsx`): one sheet per open world, one of them open. The open sheet makes one invitation (line, toy, friend, Play), with at most one white second choice. A tap on the friend brings the next idea; a tap on a sheet grows it into its room. Which sheet is open never depends on data that arrives late
- Games: `PosterTile` in every list; every game and maker opens on `OpeningPoster` (`games/makers/play/PlayActs.tsx`), the whole poster being the start button; the bar, play surround and finish keep the game's world colour (`studioBar.css`, `studioGame.css`). One finish card in `StudioGame.tsx`, never a score
- Makers (the twelve authored activities under `studioV2/games/makers/`): the scene art inside a maker draws from one material palette, `games/makers/makerPalette.css` (`--mk-*`), the only other kid stylesheet with raw colour. A maker never uses `--mk-*` for chrome; its chrome is the shared play kit, `games/makers/play/`. The scenes inside the games are still the v30 art
- Guard: `kidDesign.audit.test.ts` freezes raw colour per kid stylesheet (shrink-only), fails a pre-v30 gold token or night-sky class in the Studio, and fails a `--studio-*` token used but not defined

## Motion

- `motion/react`, app-wide `MotionConfig reducedMotion="user"`
- Tab crossfade 0.16s handled by Shell (never add an outer wrapper transition)
- Card entrance: `initial={{opacity:0, y:10}} animate={{opacity:1, y:0}}`; list stagger via `arbor-fade-up` on main children
- Hover lift `motion-safe:hover:-translate-y-0.5`; press `active:scale-[0.98]`; 150–250ms state transitions
- Confetti (`canvas-confetti` + BRAND_CONFETTI) reserved for completion moments, reduced-motion gated

## RTL

`html[lang="he"]` swaps the display face (the body stack is shared), mirrors the shell and sets no `text-transform` anywhere in the app (Hebrew has no case; an upper-case kicker would only shout a Latin name; one rule in `index.css`); card roots set `dir`, content text `dir="auto"`; use logical properties (ms-/ps-/text-start); directional icons `rtl:-scale-x-100`. The icon class `.msr` sets `direction: ltr`: a glyph positioned with `inset-inline-*` (the shelf-page bleed glyph) needs `direction: inherit`.
