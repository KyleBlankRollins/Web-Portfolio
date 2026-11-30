# GSAP charts for the blog: research spike

2026-11-29

## Summary

Three static data charts carry the post's argument: a stacked bar of score shares, a dot plot of the gap per stage with its uncertainty, and a unit grid of what the readers already knew. Two animated diagrams explain the mechanisms: tabs flattening into a sequence, and a chunk boundary cutting a passage in half.

Motion goes only to the diagrams, where the motion is the explanation. The charts don't animate. So GSAP core, Flip and DrawSVG load only on pages with a diagram, and ScrollTrigger isn't needed.

Recommended shape: a `<kbr-chart>` component that reads its data from a Markdown table written inside it. That table doubles as the no-JS version and the screen-reader version, so each chart's data lives in one place. Diagrams get a separate `<kbr-diagram>` element, because they have no data table.

GSAP, including its formerly paid plugins, has been free for commercial use since April 30, 2025 under Webflow's standard license. The license's one restriction targets visual animation builders that compete with Webflow, not websites.

## Best practices that apply here

The rules that matter for one post in a narrow reading column fall into four groups. Choose the chart before the color, use motion only where it explains something, and give every chart a text equivalent.

**Form**

- Choose the chart by what the reader has to do: compare sizes, split a whole, read a sign. Sometimes the answer is a sentence, not a chart. Two or three numbers stay in prose.
- Use one y-axis per chart, never two. If two measures don't share a scale, give them two charts.
- For an ordered scale (score 0 to 3), use a one-hue ramp from light to dark, not unrelated colors.
- Emphasis beats a rainbow: highlight the series that matters and gray the rest.
- Show uncertainty when the chart's claim depends on a sign or a difference. A point estimate alone reads as more certain than the data is.

**Marks and color**

- Use thin marks, solid hairline gridlines one shade off the background, and no borders around marks. Separate adjacent fills with a 2px gap.
- Label directly, but only where it counts, such as an endpoint or an extreme. Any chart with two or more series also gets a legend.
- Text uses the site's text colors, never a series color.
- Check palettes for color-vision deficiency with a script, not by eye, for both light and dark backgrounds. Each color scheme gets its own chosen colors, not an automatic inversion.
- Never make a mark bigger than its value to make it visible. Label it instead.

**Motion**

- Animated transitions measurably helped people track objects and estimate values in Heer and Robertson's experiments ([paper page](https://idl.uw.edu/papers/animated-transitions)). Their example stages a change: dots move into a dot plot, then become bars.
- GSAP's guidance sorts motion into decorative and functional: remove decorative motion and simplify functional motion when the reader asks for less ([GSAP accessibility](https://gsap.com/resources/a11y/)). By that test, bars growing in from the baseline are decorative, so the charts here don't animate.
- Play functional motion when the reader asks for it, with a play or replay button, not on scroll. End on the readable state, and never loop.
- Flashing and large x/y sweeps can trigger symptoms. Small areas of change and opacity changes are usually fine (same source).
- Respect `prefers-reduced-motion` with `gsap.matchMedia()`. It reverts the animations created inside it when the query stops matching ([docs](<https://gsap.com/docs/v3/GSAP/gsap.matchMedia()>)).

**Accessibility**

- Inline SVG gets `role="img"`, a `<title>` and a `<desc>` with unique ids, and `aria-labelledby` pointing at both ([data.europa.eu](https://data.europa.eu/apps/data-visualisation-guide/accessible-svg-and-aria)). The `<desc>` states the takeaway, not the numbers, because the table carries those.
- Screen-reader support for SVG is still uneven (same source), so each chart also gets a real HTML data table.
- A tooltip can add to a chart but never be the only way to read a value. Keyboard focus shows what hover shows.

## What the post needs

Three claims in the draft rest on enough numbers to earn a chart, and two passages need an explanatory diagram. Everything else is better left as prose or the existing list and table. The data comes from the study repo's `analysis/` folder. Locations are by section, because the draft's line numbers keep moving.

| Priority | Where in the draft                                                 | Claim it supports                                                                      | Data                                                                                                                                                                                                                       | Chart                                                                                                                                                                                                                                                                                                                                                                                                        |
| -------- | ------------------------------------------------------------------ | -------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| Build    | Result 1, after the first paragraph                                | Prose scored as well or better at every stage, and the gap didn't widen                | Explicit-minus-prose score gap with its 95% interval: 4 stages × 2 readers = 8 rows (`analysis/exploratory/plan-2026-11/*/e2_gaps.csv`, `score` rows). Points match the draft's 0.02–0.15. 6 of the 8 intervals cross zero | **Dot plot with intervals about zero.** One row per stage, one dot and interval line per reader, a zero rule. The reader sees every point left of zero, most intervals reaching past it, and a gap that doesn't widen. GLM's gap narrows toward zero, so don't describe it as flat. Caption says the intervals are exploratory                                                                               |
| Build    | Result 1, after the quotability paragraph, before "That's flaw #1" | The gap is about quotes (score 3 vs 2), and losses appear at the chunk stage (score 1) | Answer counts by score 0–3: 4 stages × 2 versions × 2 readers (`analysis/m1_ai_a7*/h1_pooled.csv`). Counts per row run 227–229, so plot shares, not counts                                                                 | **100% stacked horizontal bars.** A pair per stage (markup, prose). Score 3 starts at the left baseline and score 0 sits at the right end, so the quote share and the losses each have a shared edge to compare against. Scores 1–3 on a one-hue ramp, score 0 in an accent color. One panel per reader, side by side or stacked on narrow screens. Result 3 points back to this chart instead of adding one |
| Build    | Result 2, before "The real test is"                                | The readers already knew most answers, which left a small testable set                 | One row per relation per reader with its `known` flag (`analysis/closed_book_covariate/*/known_instances.csv`): 192 known and 37 unknown (GLM), 199 and 30 (Claude)                                                        | **Unit grid.** 229 squares per reader, known ones filled and unknown ones outlined. Both grids use the same cell order by `instance_id`, so the 17 relations neither model knew line up. The 37 and 30 are then visibly small                                                                                                                                                                                |
| Build    | "Meaning is remade", the package-manager example                   | Tabs flattened to text read as a sequence                                              | None; it's an illustration                                                                                                                                                                                                 | **Animated diagram.** Three package-manager tabs collapse into three stacked commands with stray labels left above each one                                                                                                                                                                                                                                                                                  |
| Build    | Result 3, first paragraph                                          | A 1,500-character chunk boundary cuts a passage in half                                | None; it's an illustration                                                                                                                                                                                                 | **Animated diagram.** A passage of text with a chunk boundary drawn through the middle, then the two halves pulling apart                                                                                                                                                                                                                                                                                    |
| Skip     | Result 3, second paragraph                                         | Lost relations became visible gaps more than wrong answers (42 to 6, 43 to 5)          | 4 numbers                                                                                                                                                                                                                  | The sentence already carries 4 numbers, and the score 0 and score 1 segments of the stacked bar show the same thing at the chunk stage                                                                                                                                                                                                                                                                       |
| Skip     | How the experiment worked                                          | The four-stage pipeline and the scoring scale                                          | A sequence and a 4-row table                                                                                                                                                                                               | The numbered list and the score table are already the right forms                                                                                                                                                                                                                                                                                                                                            |

Post edit that goes with this: delete the `TODO: consider a small figure` comment in Result 3 once the stacked bar is placed in Result 1.

## Primitives and the GSAP behind them

GSAP draws nothing itself: the SVG and HTML primitives below do the drawing, and GSAP animates their attributes on a timeline. The charts use no GSAP at all. The diagrams use GSAP core, Flip for the tabs diagram and DrawSVG for the chunk diagram.

**Chart primitives** (static)

| Primitive                  | Markup                                                                             | Used by                |
| -------------------------- | ---------------------------------------------------------------------------------- | ---------------------- |
| Scales (linear, band)      | None; small TypeScript functions from value to pixels                              | All charts             |
| Axis, gridlines, zero rule | `<line>`, `<text>`                                                                 | Dot plot, stacked bar  |
| Bar and segment            | `<path>` with a rounded data end; `<rect>` is fine for flat ends                   | Stacked bar            |
| Dot and interval           | `<circle>` at least 8px across, on a `<line>` from the interval's low to high end  | Dot plot               |
| Unit cell                  | 229 `<rect>`s per reader, in `instance_id` order                                   | Unit grid              |
| Label                      | SVG `<text>`, or HTML for long text. Includes the direct label on score-0 segments | All charts             |
| Legend                     | HTML list with color swatches                                                      | Stacked bar, unit grid |
| Table twin                 | The author's HTML `<table>`, slotted into a `<details>`                            | All charts             |
| Tooltip (optional)         | An HTML element positioned over the plot; hit areas of at least 24px               | All charts             |

**Diagram primitives** (animated)

| Primitive         | Markup                                    | GSAP                                                                             | Used by       |
| ----------------- | ----------------------------------------- | -------------------------------------------------------------------------------- | ------------- |
| Play control      | A `<button>` labeled "Play" then "Replay" | Restarts the timeline                                                            | Both diagrams |
| Timeline          | `gsap.timeline({ paused: true })`         | Holds the staged steps; starts only from the play control                        | Both diagrams |
| Layout morph      | The HTML tabs and command blocks          | `Flip.from()` animates between the tabbed and flattened layouts                  | Tabs diagram  |
| Boundary line     | `<line>` or `<path>` across the passage   | DrawSVG draws it in; the halves then move apart with a small `y` tween           | Chunk diagram |
| Motion preference | `gsap.matchMedia()`                       | The reduced branch crossfades from start to end state instead of moving anything | Both diagrams |

DrawSVG works only on strokes, so the stroke must be set before the tween runs. Its docs flag two browser issues: Firefox can stop short of 100% (use 102%), and iOS Safari draws `<rect>` strokes wrong (use `<line>` or `<path>`) ([DrawSVG docs](https://gsap.com/docs/v3/Plugins/DrawSVGPlugin/)).

Animate position, scale and opacity only. Tweening `fill` or `stroke` writes resolved color values inline, which stay frozen when the reader switches theme or color scheme. Keep every color as `var(--chart-*)` in CSS, and change state with a class.

## How it fits the site

Charts can follow the `<kbr-admonition>` pattern: a Lit custom element in the Markdown, with the builder preparing what sits inside it. GSAP is a runtime animation library, not a site generator or template engine, so it stays within the no-framework rule.

- **Authoring.** A post writes `<kbr-chart type="stacked-bar" ...>` around a normal Markdown table. `preprocessAdmonitions()` in `source/builder/modules/content-preprocessor.ts` runs `marked.parseInline()`. Charts need a block parse (`marked.parse()`) so the table renders as a real `<table>`.
- **One data source.** The component reads its rows from that table in its light DOM and slots the table into the `<details>` in its shadow DOM, as `admonition.ts` slots its content. Without the slot, the table disappears for every reader once the shadow root attaches. Readers without JavaScript get the table directly, because the element never upgrades.
- **Table contract.** Each chart type fixes its columns: the first column is the category (stage, version), the header row names the series, and cells are plain numbers. Units and the value range go in attributes. The parser rejects a table that doesn't match, so a typo fails the build instead of drawing a wrong chart.
- **Rendering.** SVG lives in the shadow DOM. CSS custom properties pass through the shadow boundary, so theme tokens reach the marks as they do for the other components.
- **Theme tokens.** Add `--chart-*` tokens to `properties.css`: a 3-step ramp for scores 1–3, an accent for score 0, 2 reader colors, gridlines and the zero rule. Each needs a value for both themes (`base`, `canney-valley`) in both `data-color-scheme` modes.
- **Loading.** `source/site/main.ts` imports every component on every page. Load the chart module with a dynamic `import()` only when a `kbr-chart` is on the page. Load the diagram module and GSAP the same way, only when a `kbr-diagram` is on the page. Vite splits each into its own chunk, and other pages skip both.
- **Layout.** Reserve each chart's height before render so the page doesn't jump. In a narrow column, re-lay out from the measured width (`ResizeObserver`) rather than scaling a fixed `viewBox`, which would shrink label text.
- **Diagram fallback.** A `kbr-diagram` renders its end state in plain HTML, with a caption saying what changed. Without JavaScript, or before GSAP loads, the reader sees the result, and the play control appears only once the timeline is ready.
- **Reduced motion.** The site already honors `prefers-reduced-motion` in CSS (`properties.css`, `blog-post.css`). `gsap.matchMedia()` gives the diagram timelines the same behavior. Because nothing plays without a click, no site-wide motion toggle is needed.
- **Tests.** Vitest unit tests for the scales and the table-to-rows parser, including rejected tables, and a builder snapshot for a post with a chart, like the existing `__snapshots__`.

## Potential work

The work runs in two tracks after the shared groundwork: static charts, then the animated diagrams. Items 1 and 2 can start in parallel. The chart track (3–5) and the diagram track (6–8) don't depend on each other. Item 9 is optional.

| #   | Work                                                                                                                                                                                                                                | Depends on | Risk                                                                                                                                                                                                 |
| --- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | **Chart tokens.** Add `--chart-*` tokens for both themes in light and dark, including the score-0 accent. Run the colors through a color-vision-deficiency validator against each background.                                       | None       | `canney-valley` may have no 3-step ramp plus accent that passes in both modes, which would mean adding new colors                                                                                    |
| 2   | **Builder support.** Block-parse the Markdown inside `<kbr-chart>` and add a snapshot test.                                                                                                                                         | None       | The admonition regex is non-greedy and doesn't nest. The chart version must not catch an admonition inside a chart                                                                                   |
| 3   | **Chart shell.** A Lit `<kbr-chart>` that parses the light-DOM table against its type's contract and slots the table into `<details>`. It renders a `<figure>` with title and description, and is loaded only on pages that use it. | 2          | The table must stay visible when JavaScript fails and after the shadow root attaches                                                                                                                 |
| 4   | **Static primitives.** Scales, axis and grid, bar, dot and interval, unit cell, label, legend.                                                                                                                                      | 1, 3       | Low                                                                                                                                                                                                  |
| 5   | **The three charts.** Stacked bar, dot plot, unit grid, with values from the study repo's CSVs.                                                                                                                                     | 4          | 16 bars across 2 panels is tight in the reading column on a phone; the panels may have to stack. Score-0 segments are 0.4–1.8% of a bar, a few pixels at most, so the direct label has to carry them |
| 6   | **Diagram shell.** A `<kbr-diagram>` with an HTML end state, a caption, and a play control that appears once GSAP has loaded. A reduced-motion branch through `gsap.matchMedia()`.                                                  | 1          | Layout shift if the start state is taller than the end state                                                                                                                                         |
| 7   | **Tabs diagram** with Flip.                                                                                                                                                                                                         | 6          | Flip between a tabbed and a stacked layout in a narrow column; the stacked state may need to scroll                                                                                                  |
| 8   | **Chunk-boundary diagram** with DrawSVG.                                                                                                                                                                                            | 6          | DrawSVG browser issues (Firefox, iOS Safari `<rect>`)                                                                                                                                                |
| 9   | _Optional:_ **tooltips** that keyboard focus also triggers.                                                                                                                                                                         | 5          | Adds little when every value is already in the table                                                                                                                                                 |
| 10  | **Review pass.** Both themes in both modes, theme switching with a chart on screen, phone width, reduced motion on, JavaScript off, and one screen reader.                                                                          | All        | None                                                                                                                                                                                                 |

## Decisions

- [x] **Is entrance motion worth it?** No, not on the data charts. By GSAP's own test, bars growing in are decorative, and a GLM/Claude toggle that morphs one bar would hide the side-by-side comparison. Motion goes to the two diagrams instead, where it shows the mechanism. That also removes ScrollTrigger and its stale-position risk when the contents panel collapses.
- [x] **Where does the score-share chart go?** In Result 1, after the quotability paragraph and before "That's flaw #1". Result 3 refers back to its score-1 segments at the chunk stage. The TODO comment in Result 3 gets deleted.
- [x] **Should score 0 stand out?** Yes, with an accent color outside the ramp, at its true width. A direct label at the chunk-stage bars ("wrong: 6 of 458" for GLM, "5 of 457" for Claude) makes the rarity read as a finding rather than a missing color.
- [x] **Add a reduced-motion toggle?** No site-wide toggle. The charts don't move, and the diagrams play only when the reader presses play, so OS settings that don't reach the browser can't force motion on anyone. The reduced branch still simplifies the motion for readers who have the setting.
- [x] **Render the final SVG at build time?** No. It would duplicate the drawing code in the builder or bring in Lit SSR, which pushes against the no-framework rule. The slotted table is a good enough fallback without JavaScript.

## Sources

- [GSAP standard "no charge" license](https://gsap.com/community/standard-license/)
- [gsap.matchMedia() docs](<https://gsap.com/docs/v3/GSAP/gsap.matchMedia()>)
- [GSAP accessibility guidance](https://gsap.com/resources/a11y/)
- [DrawSVGPlugin docs](https://gsap.com/docs/v3/Plugins/DrawSVGPlugin/)
- [Heer and Robertson, Animated Transitions in Statistical Data Graphics (2007), abstract page](https://idl.uw.edu/papers/animated-transitions)
- [data.europa.eu, Accessible SVG and ARIA](https://data.europa.eu/apps/data-visualisation-guide/accessible-svg-and-aria)
- Study data, all in `docs-transduction-study/`:
  - `README.md` ("Where things stand")
  - `analysis/m1_ai_a7*/h1_pooled.csv`: score counts per stage, version and reader
  - `analysis/exploratory/plan-2026-11/*/e2_gaps.csv`: score gaps with 95% intervals
  - `analysis/closed_book_covariate/*/known_instances.csv`: known flag per relation and reader
