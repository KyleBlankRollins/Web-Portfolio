import { css } from "lit";

/**
 * Every color is a token, set here by class. Marks never carry a resolved
 * color, so switching theme or color scheme repaints the chart in place.
 * Text uses the text tokens only; a swatch beside it carries identity.
 */
export const chartStyles = css`
  :host {
    display: block;
    margin: var(--space-lg) 0;
    /* The post body hyphenates (blog-post.css) and hyphens inherits into
       the shadow root; chart titles, labels and legends shouldn't break. */
    hyphens: manual;
    -webkit-hyphens: manual;
    /* Fixed, not inherited: some dark schemes raise the body line height,
       and the chart's height has to be the same in every scheme so the
       page can reserve it before the chart draws. */
    line-height: 1.4;
  }

  /* The page's <figure> around the chart carries its number and title (the
     builder adds it), so the chart itself starts at the legend. */
  .fallback-title {
    margin: 0 0 var(--space-sm);
    color: var(--color-text);
    font-weight: var(--font-weight-medium);
    line-height: var(--line-height-tight, 1.3);
  }

  /* --- Legend: an HTML list, so it wraps on a phone. --- */
  .legend {
    display: flex;
    flex-wrap: wrap;
    gap: var(--space-2xs, 0.25rem) var(--space-md);
    margin: 0 0 var(--space-sm);
    padding: 0;
    list-style: none;
    color: var(--color-text-secondary);
    font-size: var(--font-size-sm);
    line-height: 1.4;
  }

  .legend li {
    display: inline-flex;
    align-items: center;
    gap: 0.4em;
    margin: 0;
  }

  .swatch {
    flex: none;
    width: 0.75rem;
    height: 0.75rem;
  }

  .swatch.dot {
    border-radius: 50%;
  }

  .swatch.cell-unknown {
    box-sizing: border-box;
    border: 1.5px solid var(--chart-unknown);
    background: none;
  }

  /* --- Plot --- */
  .plot {
    position: relative;
  }

  svg {
    display: block;
    overflow: visible;
    font-family: inherit;
  }

  text {
    fill: var(--color-text);
  }

  .t-label {
    font-size: var(--font-size-sm);
  }

  .t-sublabel {
    fill: var(--color-text-secondary);
    font-size: var(--font-size-sm);
  }

  /* 1rem, not --font-size-base: dark schemes raise that token, and the
     chart's height has to be the same in every scheme so the page can
     reserve it before the chart draws. */
  .t-heading {
    font-size: 1rem;
    font-weight: var(--font-weight-medium);
  }

  .t-tick {
    fill: var(--color-text-secondary);
    font-size: var(--font-size-xs);
    font-variant-numeric: tabular-nums;
  }

  .grid {
    stroke: var(--chart-grid);
    stroke-width: 1;
  }

  .zero-rule {
    stroke: var(--chart-zero-rule);
    stroke-width: 1;
  }

  /* Fills, shared by SVG marks and legend swatches. */
  .fill-ramp-1 {
    fill: var(--chart-ramp-1);
    background: var(--chart-ramp-1);
  }
  .fill-ramp-2 {
    fill: var(--chart-ramp-2);
    background: var(--chart-ramp-2);
  }
  .fill-ramp-3 {
    fill: var(--chart-ramp-3);
    background: var(--chart-ramp-3);
  }
  .fill-accent {
    fill: var(--chart-accent);
    background: var(--chart-accent);
  }

  .series-1 {
    --series: var(--chart-series-1);
  }
  .series-2 {
    --series: var(--chart-series-2);
  }

  .interval {
    stroke: var(--series);
    stroke-width: 2;
    stroke-linecap: round;
  }

  /* The 2px ring in the page color keeps a dot legible where it crosses
     the other reader's interval. */
  .dot {
    fill: var(--series);
    background: var(--series);
    stroke: var(--color-background);
    stroke-width: 2;
  }

  .cell-known {
    fill: var(--chart-known);
    background: var(--chart-known);
  }

  .cell-unknown {
    fill: none;
    stroke: var(--chart-unknown);
    stroke-width: 1.5;
  }

  .note {
    margin: var(--space-sm) 0 0;
    color: var(--color-text-secondary);
    font-size: var(--font-size-sm);
    line-height: 1.4;
  }

  /* --- The data, as the author wrote it --- */
  details {
    margin-top: var(--space-sm);
    font-size: var(--font-size-sm);
  }

  summary {
    cursor: pointer;
    color: var(--color-text-secondary);
    width: fit-content;
  }

  summary:hover {
    color: var(--color-text);
  }

  summary:focus-visible {
    outline: 2px solid var(--color-primary);
    outline-offset: 2px;
    border-radius: var(--radius-sm);
  }

  /* Scroll shadows: when the table is wider than the column, a soft shadow
     at the edge that has more to see. The two "cover" gradients scroll with
     the content (local) and hide the shadow once that edge is reached. */
  .table-scroll {
    overflow-x: auto;
    margin-top: var(--space-sm);
    background:
      linear-gradient(to right, var(--color-background) 30%, transparent) left /
        2rem 100% no-repeat local,
      linear-gradient(to left, var(--color-background) 30%, transparent) right /
        2rem 100% no-repeat local,
      radial-gradient(
          farthest-side at 0 50%,
          var(--color-shadow-strong),
          transparent
        )
        left / 0.75rem 100% no-repeat scroll,
      radial-gradient(
          farthest-side at 100% 50%,
          var(--color-shadow-strong),
          transparent
        )
        right / 0.75rem 100% no-repeat scroll;
  }

  /* The table's cells are styled from the page (blog-post.css,
     "kbr-chart table"): ::slotted reaches the table element, not its cells. */
  ::slotted(table) {
    margin: 0;
  }
`;
