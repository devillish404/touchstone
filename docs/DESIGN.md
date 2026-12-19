# Design: the examiner's desk

Every screen in `apps/web` follows this guide. The landing page (`apps/web/src/app/page.tsx`) is the reference: when in doubt, match it. Tokens and utilities live in `packages/ui/src/styles/globals.css`; never hard-code a colour or font that has a token.

## The idea

Touchstone is about evaluating college answer books, so the interface looks like the desk where that happens.

- **Light theme = the answer sheet.** Cream paper, feint blue ruled lines, a red margin, the student's blue ballpoint, the instructor's red pen.
- **Dark theme = the touchstone.** Black basalt with a gold streak (a touchstone tests gold by the streak it leaves).
- **Gold is proof.** It marks evidence: highlighted quotes, the streak under a key heading, the primary action in dark mode.

Both themes must work on every page. Check both before showing a page.

## Colour: who wrote it decides the colour

| Token (Tailwind) | Means | Use it for |
| --- | --- | --- |
| `ink` | the **student** / what the AI read | handwriting, quotes, AI-proposed things ("AI suggests") |
| `redpen` | the **instructor** | ticks, marks given, instructor notes, overrides, flags that need the instructor, errors |
| `gold`, `gold-deep` | **evidence / proof** | highlighted quotes (`bg-highlight`), the `streak`, numbered steps, focus ring |
| `foreground` | **code / the rules** | "Code decides", totals, plain facts |
| `paper`, `paper-deep`, `card` | surfaces | page, stacked sheets, panels |
| `basalt` | the stone | primary button in light mode, dark sections |

Keep it dominant-plus-accent: mostly paper (or stone) and ink-black text, with red and gold used sparingly and with meaning. No other hues. No purple, no gradients except the gold `streak`.

## Type

| Class | Font | For |
| --- | --- | --- |
| `font-display` | Gloock | page titles and section headings only (`text-balance`) |
| `font-sans` (default) | Mukta | body text and UI |
| `font-hand` | Kalam | anything handwritten: student answers (`text-ink`), instructor notes and marks (`text-redpen font-bold`) |
| `font-mono` | Martian Mono | small uppercase labels ("eyebrows"), ids like "Copy 07", status chips, codes like join codes |

- Eyebrow label: `font-mono text-[0.68rem] tracking-[0.18em] uppercase text-muted-foreground`.
- Marks and numbers: `tabular-nums`. Half marks are written `½` in handwriting, `0.5` in data tables.

## Shapes and surfaces

- **Square corners.** `--radius` is 2px. No pills, no big rounded cards. Chips are thin bordered rectangles.
- **Borders and hairlines over shadows.** Use `border-border` and dashed rules for rows. Only "paper" objects (a sheet, a copy) get a soft shadow and may be stacked or tilted a degree.
- `.ruled`: an answer-sheet surface (ruled lines + red margin). Tune with `--line` and `--margin`. Use it for anything that *is* a sheet: copies, rubric pages, notes.
- `.margin-rule`: only the red margin line. Use it for paper panels that hold UI (cards, forms), where ruled lines would run through the text.
- `.grain`: paper or stone grain. Put it on the page wrapper.
- `.streak`: the gold streak. One per screen at most, under the most important thing.
- A section can switch to the stone with `className="dark"` (see "Three layers per mark" on the landing page).

## Motion

- One orchestrated entrance per page, not scattered effects: `animate-rise` with staggered `animationDelay`, `animate-fade`.
- "Marking" motions mean something: `animate-write` (handwriting appears), `animate-draw` (a red tick or circle is drawn; set `--len`), `animate-sweep` (highlighter), `animate-pop` (a stamp).
- Animate only `transform`, `opacity`, `clip-path`. Never `transition-all`.
- Reduced motion is handled globally in CSS and by `MotionProvider` for framer-motion. Don't loop animations; the one exception is the stone loader (`components/loader.tsx`), shown while a page loads.

## Components

- Basic controls come from `@touchstone/ui` (shadcn on Base UI): `Button`, `Input`, `Card`, etc. Restyle with tokens, don't fork.
- VengeanceUI only for showy moments (hero, a reveal, a counter). Already in `packages/ui`: `stagger-text`, `animated-number`, `faq-accordion`. When you add one, restyle it with our tokens, add a credit comment at the top of the file, and credit it in the README.
- Icons: lucide, small (`size-4`), `aria-hidden` when decorative.
- Shared pieces: `Wordmark` and `LogoMark` (`components/logo.tsx`), `Loader` and `StoneLoader` (`components/loader.tsx`), `ModeToggle`.

## Words

- Plain, short, second person, sentence case. Talk like a colleague in the department: "course", "quiz", "mid-sem", "end-sem", "copy", "marks", "rubric", "release results".
- Say who did what: "AI suggests", "Code decides", "Instructor". The API role is `teacher`, but the screen always says **Instructor**.
- Never claim what isn't built. Mock data says "(demo)" or "synthetic".
- Copies are only ever "Copy 07". Never show a real name, roll number, student ID or college.
- No person names on screen for accounts. Until Cognito is in, there is one shared instructor login and one shared student login: say "Instructor" or "Student", never a mock name or email.

## Checklist before showing a page

1. Light and dark both checked, desktop (1440) and mobile (390), no sideways scroll.
2. Only tokens from `globals.css`; fonts used for their roles above.
3. Colour follows "who wrote it": ink = student/AI, red = instructor, gold = evidence.
4. Square corners, hairlines, one entrance animation, reduced motion respected.
5. Accessible: labels on controls, visible focus, headings in order, skip link on full pages.
6. `npm run check-types` and `npm run build` pass. Run the `web-design-guidelines` skill on the new files.
7. Show screenshots to the human and wait for approval before committing.
