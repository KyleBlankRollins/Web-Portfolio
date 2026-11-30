# Diagram Component

`<kbr-diagram>` is an animated explanatory figure for a blog post. The animation shows a mechanism, such as tabs flattening into a sequence or a chunk boundary cutting a passage, so the motion is the explanation. Data charts are a separate component (`<kbr-chart>`) and don't animate.

The authored content inside the element is the **end state**. Without JavaScript, or before the module loads, the reader sees the result, with the caption saying what changed. Once the timeline is ready a **Play** button appears. It plays the change from the start state to the end state once, and then reads **Replay**. Nothing autoplays or loops, and every run ends on the authored end state.

## Usage

Write the element in post Markdown with blank lines around its content. The builder block-parses what's inside (paragraphs, code blocks with highlighting, links) and keeps the attributes verbatim.

<!-- prettier-ignore -->
````md
<kbr-diagram type="tabs-flatten" caption="What changed, in a sentence or two.">

npm

```sh
npx astro add react
```

pnpm

```sh
pnpm astro add react
```

</kbr-diagram>
````

`main.ts` loads `diagram.ts` (and GSAP with it) with a dynamic `import()` only when the page has a `kbr-diagram`, so other pages download neither.

## Attributes

| Attribute   | Type                                 | Default            | Description                                                                                                                                         |
| ----------- | ------------------------------------ | ------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`      | `'tabs-flatten' \| 'chunk-boundary'` | none               | Which diagram. Required                                                                                                                             |
| `title`     | `string`                             | none               | The diagram's title. The builder moves it into the numbered figure caption it wraps around the diagram (and off the element, so it isn't a tooltip) |
| `caption`   | `string`                             | none               | Says what changed between start and end state, shown under the diagram. Readers without JavaScript see it too                                       |
| `cut-label` | `string`                             | `"chunk boundary"` | `chunk-boundary` only: the label on the boundary line                                                                                               |

Write the caption as before and after, because readers without JavaScript only ever see the after.

## Authoring contracts

Each type fixes the shape of its content. If the content doesn't match, the component logs a warning to the console, shows the content as written, and offers no Play button.

### `tabs-flatten`

Alternating **label paragraph** and **code block** pairs, 2 to 4 of them. This is the flattened end state: each label is left as stray text above its command, as plain-text extraction leaves it.

- A label is a short paragraph (24 characters at most, one line), such as `npm`.
- Each label must be followed directly by a fenced code block.
- Nothing else goes inside the element.

The start state is built from the same elements: the labels become a tab strip with the first tab open, and the commands share one panel. The timeline steps through the tabs, then Flip moves the labels and commands into the flat sequence while the tab chrome fades out.

### `chunk-boundary`

A passage with exactly one thematic break (`---`) where the chunk boundary falls, with at least one block before and after it. Leave a blank line before the `---` so Markdown doesn't read it as a heading underline.

<!-- prettier-ignore -->
```md
<kbr-diagram type="chunk-boundary" cut-label="chunk ends at 1,500 characters" caption="...">

First paragraph.

---

Paragraph after the cut.

</kbr-diagram>
```

The end state shows the two halves apart with the boundary line and its label between them. Without JavaScript the `---` shows as a plain rule. The timeline starts with the halves together, draws the line across with DrawSVG, then pulls the halves apart with a small `y` tween and fades the label in.

## Motion

- **GSAP** core, with **Flip** (tabs) and **DrawSVG** (boundary line). Since GSAP 3.13 both plugins ship in the public `gsap` package under Webflow's standard no-charge license.
- **Built at play time.** Each Play fades the stage out, builds a fresh `gsap.timeline({ paused: true })` from the current layout, and plays it. This keeps Flip's recorded positions true to the column width the reader has now. A width change mid-play jumps the diagram to its end state.
- **Transforms and opacity only.** GSAP never tweens a color: it would write the resolved value inline, and that value would stay frozen through a theme switch. Every color is a CSS token (`--chart-accent` for the boundary line, site tokens elsewhere). When a run finishes, every inline style GSAP wrote is removed.
- **No layout shift while playing.** The page always lays out the end state. The tabs' start state exists only as Flip transforms over the flat layout (with `scale: true`, so Flip writes no sizes), and the chunk halves start offset by a transform, so the figure's height never changes while it plays.
- **Reduced motion.** `gsap.matchMedia()` builds the timelines. With `prefers-reduced-motion: reduce` the tab steps (opacity only) still play, but the move to the end state is a fade out and back in instead of motion. If the preference changes mid-play, matchMedia reverts the animation and the diagram shows its end state.

## Accessibility

- The builder wraps the diagram in a numbered `<figure>` (`.post-figure`) whose `<figcaption>` holds "Figure N" and the title, and names the figure. Inside, the shadow DOM lays out the stage, the Play button and the caption paragraph.
- The button's accessible name is "Play animation", then "Replay animation". It sits on its own row between the content and the caption, at a fixed 2rem height. It is `visibility: hidden` (and so not focusable) until the timeline is ready, and it keeps the width of the longer word when the label changes.
- The content in the accessibility tree is the authored end state throughout. The animation only moves and fades it, so there is nothing to announce and no live region.

## Implementation notes

- **Manual slot assignment** (`slotAssignment: "manual"`). The component assigns each authored element to its own slot inside a wrapper it owns, without adding `slot` attributes to the author's markup. GSAP animates the wrappers, never the author's elements.
- The page's styles for paragraphs and code blocks still apply to the slotted content. The page's normal declarations beat `::slotted()` ones, so the margin overrides are `!important`.
- Reverting a Flip animation restores the state it started from (the tab layout, as inline transforms), so the component clears the Flip targets' inline styles after every revert.
- **No shift on upgrade.** `blog-post.css` styles `kbr-diagram:not(:defined)` to the same lengths as the upgraded figure, so the figure is the same height before and after the module loads:
  - It shows the `caption` attribute with `::after`, at the full width and type the upgraded caption has.
  - It gives the content the upgraded spacing: tab labels just above their commands, pairs `--space-lg` apart, chunk paragraphs a paragraph gap apart, and the chunk's `<hr>` drawn as the boundary line in the middle of a 4rem cut.
  - When scripts will run (`@media (scripting: enabled)`), it reserves the Play button row (`2rem` plus a `--space-md` gap). Readers without JavaScript never get the button, so their figure has no empty row. Browsers without the `scripting` media feature (before Chrome 120, Safari 17, Firefox 113) don't reserve the row and shift by it on upgrade.

  The lengths are repeated in both files, with a comment in each. Change one, change the other.

## Files

- `diagram.ts`: the element, rendering, and the two timelines
- `diagram.style.ts`: shadow DOM styles
- `diagram-content.ts`: parses the authored content for each type (pure, no DOM)
- `diagram-content.test.ts`: Vitest tests for the parsers
