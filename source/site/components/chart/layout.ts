/**
 * Layouts: chart data plus a measured width in, a scene of SVG primitives
 * out. The element draws the scene; nothing here touches the DOM, so the
 * geometry is testable in node.
 *
 * Every mark carries a class, never a color. chart.style.ts maps classes
 * to the --chart-* tokens, so a theme or color-scheme switch repaints the
 * chart without a re-render.
 */

import {
  bandScale,
  linearScale,
  niceDomain,
  stackSegments,
  stepDecimals,
  ticks,
  tickStep,
} from "./scales.js";
import {
  accentTotals,
  type DotPlotData,
  type StackedBarData,
  type UnitGridData,
} from "./table-contracts.js";

// ---------------------------------------------------------------------------
// Scene primitives
// ---------------------------------------------------------------------------

export type TextRole = "label" | "sublabel" | "heading" | "tick";
export type Anchor = "start" | "middle" | "end";

export type Mark =
  | {
      kind: "rect";
      x: number;
      y: number;
      width: number;
      height: number;
      className: string;
    }
  | {
      kind: "line";
      x1: number;
      y1: number;
      x2: number;
      y2: number;
      className: string;
    }
  | { kind: "circle"; cx: number; cy: number; r: number; className: string }
  | {
      kind: "text";
      x: number;
      /** Baseline. */
      y: number;
      text: string;
      role: TextRole;
      anchor: Anchor;
    };

export interface LegendItem {
  label: string;
  /** Class on the swatch; chart.style.ts gives it its fill or outline. */
  swatch: string;
  shape: "square" | "dot";
}

export interface Scene {
  width: number;
  height: number;
  marks: Mark[];
  legend: LegendItem[];
}

/** Text metrics the layouts need: font sizes in px and a width measurer. */
export interface TextMetrics {
  size: Record<TextRole, number>;
  measure(text: string, role: TextRole): number;
}

/** Container width at which two panels or grids sit side by side. */
export const SIDE_BY_SIDE_MIN = 520;
const PANEL_GAP = 24;

/** Cap height is about 0.7 of the font size; used to center text on a row. */
function middleBaseline(centerY: number, size: number): number {
  return centerY + size * 0.35;
}

function text(
  x: number,
  y: number,
  value: string,
  role: TextRole,
  anchor: Anchor = "start"
): Mark {
  return { kind: "text", x, y, text: value, role, anchor };
}

/** Typographic minus for negative numbers. */
export function formatNumber(value: number, decimals: number): string {
  const fixed = Math.abs(value).toFixed(decimals);
  return value < 0 && Number(fixed) !== 0 ? `−${fixed}` : fixed;
}

// ---------------------------------------------------------------------------
// Stacked bar
// ---------------------------------------------------------------------------

export interface StackedBarOptions {
  /** Group whose score-0 segments get a direct label. */
  annotate?: string;
  /** Word before the count in that label, e.g. "wrong". */
  annotateLabel?: string;
}

const BAR_HEIGHT = 14;
const BAR_GAP = 2; // between the bars of a group, and between segments
const GROUP_GAP = 14;
const ANNOTATION_SWATCH = 8;

export function scoreClass(score: number): string {
  return score === 0 ? "fill-accent" : `fill-ramp-${score}`;
}

export function annotationText(
  label: string,
  count: number,
  total: number
): string {
  return `${label}: ${count} of ${total}`;
}

/**
 * 100% stacked horizontal bars, one panel per value of the first column.
 * Segments run in column order from the left baseline.
 */
export function layoutStackedBar(
  data: StackedBarData,
  width: number,
  metrics: TextMetrics,
  options: StackedBarOptions = {}
): Scene {
  const sideBySide = data.panels.length > 1 && width >= SIDE_BY_SIDE_MIN;
  const columns = sideBySide ? data.panels.length : 1;
  const panelWidth = (width - PANEL_GAP * (columns - 1)) / columns;
  const { size } = metrics;

  const barNames = data.panels[0].groups.flatMap((g) =>
    g.bars.map((b) => b.name)
  );
  const barLabelWidth =
    Math.ceil(
      Math.max(...barNames.map((n) => metrics.measure(n, "sublabel")))
    ) + 8;

  const titleHeight = size.heading + 12;
  const groupLabelHeight = size.label + 6;
  const axisHeight = 6 + size.tick + 2;

  const marks: Mark[] = [];
  let panelHeight = 0;

  data.panels.forEach((panel, p) => {
    const column = sideBySide ? p : 0;
    const x0 = column * (panelWidth + PANEL_GAP);
    const top = sideBySide ? 0 : p * (panelHeight + PANEL_GAP);
    const barStart = x0 + barLabelWidth;
    const barEnd = x0 + panelWidth;
    const share = linearScale([0, 1], [barStart, barEnd]);

    marks.push(text(x0, top + size.heading, panel.name, "heading"));

    // Gridlines first, so the bars cover them and they show only between groups.
    const plotTop = top + titleHeight;
    const groupsHeight =
      panel.groups.reduce(
        (sum, g) =>
          sum +
          groupLabelHeight +
          g.bars.length * BAR_HEIGHT +
          (g.bars.length - 1) * BAR_GAP,
        0
      ) +
      GROUP_GAP * (panel.groups.length - 1);
    const plotBottom = plotTop + groupsHeight;
    const tickValues =
      barEnd - barStart >= 200 ? [0, 0.25, 0.5, 0.75, 1] : [0, 0.5, 1];
    for (const t of tickValues) {
      const x = share(t);
      marks.push({
        kind: "line",
        x1: x,
        y1: plotTop,
        x2: x,
        y2: plotBottom,
        className: "grid",
      });
      const anchor: Anchor = t === 0 ? "start" : t === 1 ? "end" : "middle";
      marks.push(
        text(
          x,
          plotBottom + 6 + size.tick,
          `${Math.round(t * 100)}%`,
          "tick",
          anchor
        )
      );
    }

    let y = plotTop;
    for (const group of panel.groups) {
      marks.push(text(x0, y + size.label, group.name, "label"));

      if (options.annotate === group.name) {
        const totals = accentTotals(data, panel, group.name);
        if (totals) {
          const label = annotationText(
            options.annotateLabel ?? "score 0",
            totals.count,
            totals.total
          );
          marks.push(text(barEnd, y + size.label, label, "label", "end"));
          const labelWidth = metrics.measure(label, "label");
          marks.push({
            kind: "rect",
            x: barEnd - labelWidth - 6 - ANNOTATION_SWATCH,
            y: y + size.label - ANNOTATION_SWATCH - size.label * 0.05,
            width: ANNOTATION_SWATCH,
            height: ANNOTATION_SWATCH,
            className: "fill-accent",
          });
        }
      }
      y += groupLabelHeight;

      group.bars.forEach((bar, b) => {
        marks.push(
          text(
            barStart - 8,
            middleBaseline(y + BAR_HEIGHT / 2, size.label),
            bar.name,
            "sublabel",
            "end"
          )
        );
        for (const segment of stackSegments(
          bar.values,
          barStart,
          barEnd,
          BAR_GAP
        )) {
          marks.push({
            kind: "rect",
            x: segment.x,
            y,
            width: segment.width,
            height: BAR_HEIGHT,
            className: scoreClass(data.series[segment.index].score),
          });
        }
        y += BAR_HEIGHT + (b < group.bars.length - 1 ? BAR_GAP : 0);
      });
      y += GROUP_GAP;
    }

    panelHeight = plotBottom + axisHeight - top;
  });

  const rows = sideBySide ? 1 : data.panels.length;
  return {
    width,
    height: rows * panelHeight + (rows - 1) * PANEL_GAP,
    marks,
    legend: data.series.map((s) => ({
      label: s.label,
      swatch: scoreClass(s.score),
      shape: "square",
    })),
  };
}

// ---------------------------------------------------------------------------
// Dot plot
// ---------------------------------------------------------------------------

export interface DotPlotOptions {
  /** Axis title under the ticks. */
  xLabel?: string;
  /** Says what left of zero means, e.g. "prose higher". Printed at the left end with an arrow. */
  negativeLabel?: string;
  /** Says what right of zero means. Printed at the right end with an arrow. */
  positiveLabel?: string;
}

const ROW_HEIGHT = 40;
const DOT_RADIUS = 5;
const DOT_DODGE = 7; // vertical offset between series within a row
const MIN_TICK_SPACING = 60;

/** Category labels move above their rows when a label column would take more than this share of the width. */
const LABEL_COLUMN_MAX_SHARE = 0.3;

export function layoutDotPlot(
  data: DotPlotData,
  width: number,
  metrics: TextMetrics,
  options: DotPlotOptions = {}
): Scene {
  const { size } = metrics;
  const labelWidth =
    Math.ceil(
      Math.max(...data.categories.map((c) => metrics.measure(c, "label")))
    ) + 12;
  // On a phone a label column would squeeze the plot; the labels go above each row instead.
  // Same breakpoint as the panels elsewhere, so each chart has two heights, not a range.
  const labelsAbove =
    width < SIDE_BY_SIDE_MIN || labelWidth > width * LABEL_COLUMN_MAX_SHARE;
  // Room for the ring of a dot at either end of the domain.
  const plotStart = (labelsAbove ? 0 : labelWidth) + DOT_RADIUS + 2;
  const plotEnd = width - DOT_RADIUS - 2;

  const low = Math.min(0, ...data.estimates.map((e) => e.low));
  const high = Math.max(0, ...data.estimates.map((e) => e.high));
  const tickCount = Math.max(
    2,
    Math.floor((plotEnd - plotStart) / MIN_TICK_SPACING)
  );
  const { domain } = niceDomain(low, high, tickCount);
  // The rounded step can still give more ticks than fit. Coarsen the ticks,
  // not the domain, so the data keeps the width.
  let step = tickStep(domain[0], domain[1], tickCount);
  for (
    let n = tickCount;
    n > 1 && ticks(domain[0], domain[1], step).length - 1 > tickCount;
    n--
  ) {
    step = Math.max(step, tickStep(domain[0], domain[1], n - 1));
  }
  const x = linearScale(domain, [plotStart, plotEnd]);

  const plotTop = 4;
  const labelBand = labelsAbove ? size.label + 4 : 0;
  const rowHeight = ROW_HEIGHT + labelBand - (labelsAbove ? 8 : 0);
  const rows = bandScale(data.categories, [
    plotTop,
    plotTop + rowHeight * data.categories.length,
  ]);
  const plotBottom = plotTop + rows.step * data.categories.length;

  const marks: Mark[] = [];
  const decimals = stepDecimals(step);
  const tickValues = ticks(domain[0], domain[1], step);
  for (const t of tickValues) {
    if (t === 0) continue; // the zero rule is drawn on top
    if (labelsAbove) {
      // Grid segments beside the dots only, so no gridline runs through a label.
      for (const category of data.categories) {
        const top = rows(category) + labelBand;
        marks.push({
          kind: "line",
          x1: x(t),
          y1: top,
          x2: x(t),
          y2: rows(category) + rows.step,
          className: "grid",
        });
      }
    } else {
      marks.push({
        kind: "line",
        x1: x(t),
        y1: plotTop,
        x2: x(t),
        y2: plotBottom,
        className: "grid",
      });
    }
  }
  const zero = x(0);
  marks.push({
    kind: "line",
    x1: zero,
    y1: plotTop,
    x2: zero,
    y2: plotBottom,
    className: "zero-rule",
  });

  let y = plotBottom + 6 + size.tick;
  for (const t of tickValues) {
    const label = formatNumber(t, decimals);
    // Keep the end labels inside the chart rather than clipped at its edge.
    const half = metrics.measure(label, "tick") / 2;
    marks.push(
      text(
        Math.max(half, Math.min(x(t), width - half)),
        y,
        label,
        "tick",
        "middle"
      )
    );
  }

  const left = options.negativeLabel ? `\u2190 ${options.negativeLabel}` : "";
  const right = options.positiveLabel ? `${options.positiveLabel} \u2192` : "";
  if (left || right) {
    y += 6 + size.tick;
    const fitsOneLine =
      metrics.measure(left, "tick") + metrics.measure(right, "tick") + 16 <=
      plotEnd - plotStart;
    if (left) marks.push(text(plotStart, y, left, "tick", "start"));
    if (right && !fitsOneLine && left) y += 4 + size.tick;
    if (right) marks.push(text(plotEnd, y, right, "tick", "end"));
  }
  if (options.xLabel) {
    y += 8 + size.label;
    // Centered on the plot, or on the whole width when that's what it takes to fit.
    const half = metrics.measure(options.xLabel, "label") / 2;
    const center = Math.max(
      half,
      Math.min((plotStart + plotEnd) / 2, width - half)
    );
    marks.push(text(center, y, options.xLabel, "label", "middle"));
  }

  const offsets = data.series.map(
    (_, i) => (i - (data.series.length - 1) / 2) * DOT_DODGE * 2
  );
  for (const category of data.categories) {
    const center = rows(category) + labelBand + (rows.step - labelBand) / 2;
    marks.push(
      labelsAbove
        ? text(0, rows(category) + size.label, category, "label")
        : text(0, middleBaseline(center, size.label), category, "label")
    );
    // Intervals under dots, so a dot's ring cuts the other series' line.
    const estimates = data.estimates.filter((e) => e.category === category);
    for (const e of estimates) {
      const s = data.series.indexOf(e.series);
      const cy = center + offsets[s];
      marks.push({
        kind: "line",
        x1: x(e.low),
        y1: cy,
        x2: x(e.high),
        y2: cy,
        className: `interval series-${s + 1}`,
      });
    }
    for (const e of estimates) {
      const s = data.series.indexOf(e.series);
      marks.push({
        kind: "circle",
        cx: x(e.point),
        cy: center + offsets[s],
        r: DOT_RADIUS,
        className: `dot series-${s + 1}`,
      });
    }
  }

  return {
    width,
    height: Math.ceil(y + 4),
    marks,
    legend: data.series.map((name, i) => ({
      label: name,
      swatch: `dot series-${i + 1}`,
      shape: "dot",
    })),
  };
}

// ---------------------------------------------------------------------------
// Unit grid
// ---------------------------------------------------------------------------

export interface UnitGridOptions {
  knownLabel?: string;
  unknownLabel?: string;
}

const CELL = 10;
const CELL_GAP = 2;
const OUTLINE = 1.5;
/**
 * A fixed column count: the most 10px cells that fit one of two grids side
 * by side at the narrowest side-by-side width (520px). Fixed, rather than
 * filled to the width, so a grid has the same height at every width and
 * the page can reserve that height before the chart draws.
 */
export const GRID_COLUMNS = 20;

/** The fixed column count at 10px cells, with cells shrunk only when the width can't hold them. */
export function gridColumns(width: number): { columns: number; cell: number } {
  const columns = GRID_COLUMNS;
  return {
    columns,
    cell: Math.min(CELL, (width + CELL_GAP) / columns - CELL_GAP),
  };
}

export function unitCountText(
  known: number,
  total: number,
  options: UnitGridOptions = {}
): string {
  return `${known} ${options.knownLabel ?? "known"}, ${total - known} ${options.unknownLabel ?? "not known"}`;
}

export function layoutUnitGrid(
  data: UnitGridData,
  width: number,
  metrics: TextMetrics,
  options: UnitGridOptions = {}
): Scene {
  const { size } = metrics;
  const sideBySide = data.grids.length > 1 && width >= SIDE_BY_SIDE_MIN;
  const perRow = sideBySide ? data.grids.length : 1;
  const gridWidth = (width - PANEL_GAP * (perRow - 1)) / perRow;
  const { columns, cell } = gridColumns(gridWidth);
  const rowsPerGrid = Math.ceil(data.ids.length / columns);
  const headerHeight = size.heading + 6 + size.tick + 8;
  const blockHeight = headerHeight + rowsPerGrid * (cell + CELL_GAP) - CELL_GAP;

  const marks: Mark[] = [];
  data.grids.forEach((grid, g) => {
    const x0 = sideBySide ? g * (gridWidth + PANEL_GAP) : 0;
    const y0 = sideBySide ? 0 : g * (blockHeight + PANEL_GAP);
    marks.push(text(x0, y0 + size.heading, grid.name, "heading"));
    marks.push(
      text(
        x0,
        y0 + size.heading + 6 + size.tick,
        unitCountText(grid.known, grid.flags.length, options),
        "tick"
      )
    );
    grid.flags.forEach((known, i) => {
      const cx = x0 + (i % columns) * (cell + CELL_GAP);
      const cy =
        y0 + headerHeight + Math.floor(i / columns) * (cell + CELL_GAP);
      // An outline is drawn inside the cell, so both kinds take the same footprint.
      marks.push(
        known
          ? {
              kind: "rect",
              x: cx,
              y: cy,
              width: cell,
              height: cell,
              className: "cell-known",
            }
          : {
              kind: "rect",
              x: cx + OUTLINE / 2,
              y: cy + OUTLINE / 2,
              width: cell - OUTLINE,
              height: cell - OUTLINE,
              className: "cell-unknown",
            }
      );
    });
  });

  const rows = sideBySide ? 1 : data.grids.length;
  const capitalize = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
  return {
    width,
    height: Math.ceil(rows * blockHeight + (rows - 1) * PANEL_GAP),
    marks,
    legend: [
      {
        label: capitalize(options.knownLabel ?? "known"),
        swatch: "cell-known",
        shape: "square",
      },
      {
        label: capitalize(options.unknownLabel ?? "not known"),
        swatch: "cell-unknown",
        shape: "square",
      },
    ],
  };
}
