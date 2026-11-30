# Chart Component

`<kbr-chart>` draws a static SVG chart from a Markdown table written inside it. The table is the chart's only data source:

- Without JavaScript the element never upgrades, so the reader sees the table as written.
- With JavaScript the chart draws, and the same table moves into a "Show the data" disclosure under it (slotted, not copied).
- A table that doesn't match its type's contract draws no chart. The element logs a `console.error` naming the row, column and cell, and shows the table with the title (unless the table has a `<caption>`, which the builder adds from `title`) and the note.
- Once the chart draws, the element carries a `data-drawn` attribute.
- The builder wraps the chart in a numbered `<figure>` (`.post-figure`) whose `<figcaption>` holds "Figure N" and the title, so the chart itself doesn't draw a title. `blog-post.css` hides the table's caption visually inside the figure, keeping it for screen readers who reach the table on its own.

`main.ts` imports this module only when a page has a `kbr-chart`, so other pages don't load it. The charts don't animate and have no tooltips. Every value is in the table.

## Usage

The builder block-parses the Markdown inside the element, so the table becomes a real `<table>`. Leave a blank line after the opening tag and before the closing one.

<!-- prettier-ignore -->
```md
<kbr-chart type="dot-plot" title="Gap per stage" description="Prose scored higher at every stage." x-label="Markup minus prose" negative-label="prose higher" positive-label="markup higher">

| Stage | Reader | Gap | 95% low | 95% high |
| --- | --- | --- | --- | --- |
| Compiled HTML | GLM-5.3-Flash | -0.149 | -0.190 | -0.104 |
| Compiled HTML | Claude Sonnet 5.5 | -0.053 | -0.144 | 0.022 |

</kbr-chart>
```

## Attributes

| Attribute                          | Types       | Description                                                                                                                                                                                                 |
| ---------------------------------- | ----------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `type`                             | all         | `stacked-bar`, `dot-plot` or `unit-grid` (required)                                                                                                                                                         |
| `title`                            | all         | The title in the figure caption the builder adds, the table's `<caption>`, and the SVG's `<title>`. It is removed from the host once read, so the browser doesn't show it as a tooltip over the whole chart |
| `description`                      | all         | The takeaway, for the SVG's `<desc>`. State the finding, not the numbers: the table has those                                                                                                               |
| `note`                             | all         | Optional small print under the chart, such as what the intervals are                                                                                                                                        |
| `annotate`                         | stacked-bar | A group (second column) whose score-0 segments get a direct label: "_label_: _count_ of _total_", summed over that group's bars in each panel                                                               |
| `annotate-label`                   | stacked-bar | The word before the count, such as `wrong` (default `score 0`)                                                                                                                                              |
| `x-label`                          | dot-plot    | Axis title under the ticks                                                                                                                                                                                  |
| `negative-label`, `positive-label` | dot-plot    | What left and right of zero mean, printed at the ends of the axis with arrows                                                                                                                               |
| `known-label`, `unknown-label`     | unit-grid   | Words for filled and outlined cells (defaults `known`, `not known`), used in the counts and the legend                                                                                                      |
| `style`                            | all         | Optional reserved heights, `--chart-reserve-narrow` and `--chart-reserve-wide`. See "Reserved height"                                                                                                       |

## Table contracts

Every type needs a header row and at least one data row, and every row as many cells as the header. Numbers are plain: digits, an optional sign (`-` or `−`) and decimal point. Units, commas and percent signs are rejected. Labels can't be empty.

### `stacked-bar`

100% stacked horizontal bars, one panel per value of the first column.

| Column   | Contents                                                                                                                                              |
| -------- | ----------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1        | Panel, such as the reader                                                                                                                             |
| 2        | Group, such as the stage. A group's label sits above its bars                                                                                         |
| 3        | Bar, such as the version. Its label sits beside the bar                                                                                               |
| 4 onward | One column per score. The header starts with the score, 0 to 3, and may add a label: `3 quoted`, `Score 2`, `0: wrong`. The header is the legend text |

- The score columns are found by their headers, and exactly 3 label columns must come before the first one. A missing or extra label column is an error, not a shifted chart.

- Cells are counts (or shares). Each bar is drawn as shares of its row total, so a total can't be zero, and a count can't be negative.
- Segments run in column order from the left baseline. Put score 3 first and score 0 last.
- Scores 1 to 3 fill with `--chart-ramp-1` to `-3`. Score 0 fills with `--chart-accent` at its true width, even when that's one pixel; use `annotate` to label it.
- Each score appears in one column only. A panel, group and bar combination appears once.
- Every panel lists the same groups and bars in the same order.
- Panels sit side by side from 520px wide, and stack below that.

### `dot-plot`

A point and interval per series in each category row, with a zero rule.

| Column | Contents                                                                                                    |
| ------ | ----------------------------------------------------------------------------------------------------------- |
| 1      | Category, such as the stage. One row of the chart each, in table order                                      |
| 2      | Series, such as the reader. The first series to appear is `--chart-series-1`, the second `--chart-series-2` |
| 3      | Point estimate                                                                                              |
| 4      | Interval low                                                                                                |
| 5      | Interval high                                                                                               |

- Exactly 5 columns. `low <= point <= high`. A number in the category or series column is an error (a label column is missing and the values shifted left).
- At most 2 series, because there are 2 series colors. A category and series pair appears once.
- The axis always includes zero.
- Category labels sit in a column to the left of the plot from 520px wide, and above each row below that (or when the column would take more than 30% of the width).

### `unit-grid`

One cell per unit, one grid per column after the first. Known cells are filled (`--chart-known`), the rest outlined (`--chart-unknown`).

| Column   | Contents                                                                                                                       |
| -------- | ------------------------------------------------------------------------------------------------------------------------------ |
| 1        | Unit id, unique. A first column of only yes/no values is an error (the id column is missing)                                   |
| 2 onward | One column per grid, headed with its name. Cells are `yes` or `no` (also `true`/`false`, `1`/`0`, `known`/`unknown`, any case) |

- Row order is cell order, left to right and top to bottom, in every grid, so the same unit is in the same cell of each grid. Sort the rows before writing the table.
- Each grid's header shows its counts, such as "192 known, 37 not known".
- Two grids sit side by side from 520px wide. Every grid has 20 columns of 10px cells (cells shrink only below a 238px grid), so a grid's height doesn't change with width.

## Files

| File                 | Contents                                                               |
| -------------------- | ---------------------------------------------------------------------- |
| `chart.ts`           | The element: reads the table, measures text and width, draws the scene |
| `chart.style.ts`     | Styles. Maps mark classes to the `--chart-*` tokens                    |
| `table-contracts.ts` | The parsers, DOM-free (`string[][]` in)                                |
| `scales.ts`          | Linear and band scales, round ticks, stacked segments with 2px gaps    |
| `layout.ts`          | Data and width in, a list of SVG primitives out, DOM-free              |

The parsers, scales and layouts have unit tests beside them that run in Vitest's node environment.

## Layout and theming

- The chart lays out from the element's measured width on first render, so it takes its final height at once. A `ResizeObserver` re-lays it out when the width changes. The SVG is drawn at its real size, never scaled from a fixed `viewBox`, so label text stays the size of the surrounding small text.
- Label widths are measured with a canvas in the current font, and re-measured when the theme changes (`data-theme`, `data-color-scheme` on `<html>`) or the web fonts finish loading.
- Marks carry classes, never colors. Switching theme or color scheme repaints them through the tokens without a re-render.
- Text uses `--color-text` and `--color-text-secondary` only. Legends are HTML lists with swatches.

## Reserved height

Before the module loads, the element is the plain table. So the page doesn't move when the chart draws, `blog-post.css` gives the not-yet-upgraded element the chart's height, for readers with scripts on only (`@media (scripting: enabled)`). The table scrolls inside that box meanwhile, and stays readable if the module never loads. With scripts off, the table keeps its 28rem scroll box.

Each chart has exactly two heights: one for a column of 520px or more (panels side by side) and one below that. The layouts are built so that the SVG's height doesn't change within either range. Give both heights in a `style` attribute:

```html
<kbr-chart
  type="unit-grid"
  style="--chart-reserve-narrow: 632px; --chart-reserve-wide: 374px"
  ...
></kbr-chart>
```

The column is the viewport less 2 x 18px, so the switch is at a 556px viewport. To get the numbers, build the site, open the page at 375px and at 720px wide, and read each upgraded chart's `getBoundingClientRect().height`. The chart's heights are the same in every theme and color scheme: the chart fixes its own line height and heading size so a scheme's larger body text doesn't change them.

The title is outside the chart (in the figure caption), so it isn't part of these heights. What still differs: below 520px, the legend and note wrap differently at different widths. The heights above are exact from 360px to 430px (phones). At 320px the charts are up to 26px taller than reserved, and near 540px up to 47px shorter. Leave out the attribute and the element keeps the 28rem scroll box.
