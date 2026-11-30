import { css } from "lit";

/**
 * Every color here is a token, and GSAP never touches a color: it animates
 * transforms and opacity only. A tweened fill or stroke would be written
 * inline as a resolved value and stay frozen through a theme switch.
 *
 * The authored content is slotted, so the page's own styles for paragraphs
 * and code blocks (blog-post.css, prism-theme.css) still apply to it. For
 * slotted elements the page's normal declarations beat ::slotted() ones, so
 * the few overrides below that have to win (margins) are !important.
 */
export const diagramStyles = css`
  :host {
    display: block;
    /* The spacing in this file is mirrored by the kbr-diagram:not(:defined)
       rules in blog-post.css, so the figure is the same height before and
       after it upgrades. Change one, change the other. */
    margin: var(--space-xl) 0;
    /* typography.css puts this below every paragraph; used here as a gap so
       the diagram controls its own spacing. */
    --diagram-paragraph-gap: 1.2777778rem;
    /* blog-post.css draws the pre-upgrade <hr> to the same total height. */
    --diagram-cut-height: 4rem;
  }

  /* One column: stage, Play button on its own row, caption at full width.
     The caption wraps the same as the pre-upgrade ::after caption, and the
     button row is a fixed height that blog-post.css reserves when scripts
     run. */
  /* The page's <figure> around the diagram carries its number and title
     (the builder adds it); this is the diagram's own layout inside it. */
  .figure {
    margin: 0;
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    gap: var(--space-md);
    justify-items: start;
  }

  .stage,
  .caption {
    justify-self: stretch;
  }

  .stage {
    position: relative;
  }

  /* --- Controls and caption --------------------------------------------- */

  .caption {
    margin: 0;
    min-width: 0;
    font-size: 0.85em;
    line-height: 1.45;
    color: var(--color-text-secondary);
  }

  .play {
    display: inline-flex;
    align-items: center;
    gap: 0.4em;
    /* Fixed, not a minimum: blog-post.css reserves exactly 2rem for it. */
    box-sizing: border-box;
    height: 2rem;
    padding: 0.25rem 0.7rem;
    border: 1px solid var(--color-border-strong);
    border-radius: var(--radius-sm);
    background: transparent;
    color: var(--color-text);
    font-family: inherit;
    font-size: 0.8rem;
    font-weight: var(--font-weight-medium);
    line-height: 1.2;
    cursor: pointer;
  }

  .play:hover {
    background: var(--color-background-secondary);
  }

  .play:focus-visible {
    outline: var(--focus-ring-width, 2px) var(--focus-ring-style, solid)
      var(--focus-ring-color, var(--color-on-surface));
    outline-offset: var(--focus-ring-offset, 2px);
  }

  /* Held in place, not display: none, so the row is already there when
     the timeline is ready. */
  .play[data-pending] {
    visibility: hidden;
  }

  /* Both words share one cell and the button is as wide as the longer one,
     so it doesn't change width when the label switches to "Replay". */
  .play-label {
    display: inline-grid;
  }

  .play-label > span {
    grid-area: 1 / 1;
  }

  .play-label > [hidden] {
    display: block;
    visibility: hidden;
  }

  .play svg {
    width: 0.7em;
    height: 0.7em;
    fill: currentColor;
  }

  .visually-hidden {
    position: absolute;
    width: 1px;
    height: 1px;
    overflow: hidden;
    clip-path: inset(50%);
    white-space: nowrap;
  }

  /* --- tabs-flatten ------------------------------------------------------
     The end state ("flat") is one column: label, its command, next label.
     The start state ("tabs") is a tab strip over one panel cell that all the
     commands share. The layout attribute only switches for the instant Flip
     records the tab positions; the page always lays out the flat state, so
     its height never changes while the diagram plays. */

  .tabs {
    display: grid;
    grid-template-columns: minmax(0, 1fr);
    align-items: start;
    position: relative;
  }

  .tab-label,
  .tab-panel {
    min-width: 0;
  }

  .tab-label {
    position: relative;
    justify-self: start;
    padding-bottom: var(--space-xs);
  }

  .tab-label ::slotted(*),
  .tab-panel ::slotted(*) {
    margin-block: 0 !important;
  }

  .tabs[data-layout="flat"] .tab-panel:not(:last-child) {
    margin-bottom: var(--space-lg);
  }

  .tabs[data-layout="tabs"] {
    grid-template-columns: repeat(var(--tab-count, 3), max-content) minmax(
        0,
        1fr
      );
    column-gap: var(--space-lg);
  }

  .tabs[data-layout="tabs"] .tab-label {
    grid-row: 1;
  }

  .tabs[data-layout="tabs"] .tab-label[data-column="1"] {
    grid-column: 1;
  }
  .tabs[data-layout="tabs"] .tab-label[data-column="2"] {
    grid-column: 2;
  }
  .tabs[data-layout="tabs"] .tab-label[data-column="3"] {
    grid-column: 3;
  }
  .tabs[data-layout="tabs"] .tab-label[data-column="4"] {
    grid-column: 4;
  }

  .tabs[data-layout="tabs"] .tab-panel {
    grid-row: 2;
    grid-column: 1 / -1;
    margin-top: var(--space-sm);
  }

  /* Tab chrome: a hairline under the strip and a bar under the open tab.
     Hidden in the end state; the timeline fades them in and out. */
  .tab-rule {
    position: absolute;
    /* Both lines explicit: an absolutely positioned grid item's auto end
       line is the container's edge, not the next grid line. */
    grid-row: 1 / 2;
    grid-column: 1 / -1;
    left: 0;
    right: 0;
    bottom: 0;
    height: 1px;
    background: var(--color-border);
    opacity: 0;
    pointer-events: none;
  }

  .tab-indicator {
    position: absolute;
    left: 0;
    right: 0;
    bottom: 0;
    height: 2px;
    background: var(--color-text);
    opacity: 0;
    pointer-events: none;
  }

  /* --- chunk-boundary ----------------------------------------------------
     Two halves with the cut between them. The end state is the separated
     halves; at the start each half is pulled toward the cut by a small y
     offset, so the layout height never changes. */

  .chunk {
    display: flex;
    flex-direction: column;
  }

  .half {
    display: flex;
    flex-direction: column;
    gap: var(--diagram-paragraph-gap);
  }

  .half ::slotted(*) {
    margin-block: 0 !important;
  }

  .cut {
    position: relative;
    height: var(--diagram-cut-height);
  }

  .cut-line {
    position: absolute;
    left: 0;
    top: 50%;
    width: 100%;
    height: 2px;
    margin-top: -1px;
    overflow: visible;
  }

  .cut-line line {
    stroke: var(--chart-accent);
    stroke-width: 2;
    stroke-linecap: butt;
  }

  .cut-label {
    position: absolute;
    right: 0;
    bottom: calc(50% + var(--space-xs));
    font-family: var(--font-family-mono);
    font-size: 0.75rem;
    line-height: 1;
    color: var(--color-text-secondary);
    white-space: nowrap;
  }
`;
