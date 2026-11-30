/**
 * Table contracts: what the Markdown table inside each <kbr-chart type>
 * must look like, and parsers that turn its cells into chart data.
 *
 * The parsers take the table as text, `string[][]` with the header row
 * first, so they run without a DOM. A table that doesn't match its type's
 * contract throws a ChartTableError naming the row, column and cell, and
 * the element leaves the table on the page instead of drawing a wrong
 * chart. The contracts are documented in README.md next to this file.
 */

export class ChartTableError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ChartTableError";
  }
}

export type TableCells = readonly (readonly string[])[];

export const CHART_TYPES = ["stacked-bar", "dot-plot", "unit-grid"] as const;
export type ChartType = (typeof CHART_TYPES)[number];

export function isChartType(value: string | null): value is ChartType {
  return (CHART_TYPES as readonly string[]).includes(value ?? "");
}

// ---------------------------------------------------------------------------
// Shared checks
// ---------------------------------------------------------------------------

interface Body {
  header: readonly string[];
  rows: readonly (readonly string[])[];
}

/** Header present, at least one body row, every row as wide as the header. */
function splitTable(
  cells: TableCells,
  minColumns: number,
  shape: string
): Body {
  if (cells.length === 0) {
    throw new ChartTableError(
      `The table is empty. Expected columns: ${shape}.`
    );
  }
  const [header, ...rows] = cells;
  if (header.length < minColumns) {
    throw new ChartTableError(
      `The header has ${header.length} column${header.length === 1 ? "" : "s"}; ` +
        `expected at least ${minColumns}: ${shape}.`
    );
  }
  if (rows.length === 0) {
    throw new ChartTableError("The table has a header but no data rows.");
  }
  rows.forEach((row, i) => {
    if (row.length !== header.length) {
      throw new ChartTableError(
        `Row ${i + 1} has ${row.length} cells; the header has ${header.length}.`
      );
    }
  });
  return { header, rows };
}

function where(
  rowIndex: number,
  header: readonly string[],
  column: number
): string {
  return `row ${rowIndex + 1}, column "${header[column] || column + 1}"`;
}

const PLAIN_NUMBER = /^[-+]?(?:\d+\.?\d*|\.\d+)$/;

/** A plain number: digits, one optional sign and decimal point. No units, commas or percent signs. */
export function parseNumber(cell: string, location: string): number {
  const text = cell.trim().replace(/−/g, "-"); // typographic minus
  if (!PLAIN_NUMBER.test(text)) {
    throw new ChartTableError(
      `"${cell}" at ${location} is not a plain number.`
    );
  }
  return Number(text);
}

function requireLabel(cell: string, location: string): string {
  const text = cell.trim();
  if (text === "")
    throw new ChartTableError(`The cell at ${location} is empty.`);
  return text;
}

function uniqueInOrder(values: readonly string[]): string[] {
  return [...new Set(values)];
}

// ---------------------------------------------------------------------------
// stacked-bar
// ---------------------------------------------------------------------------

const STACKED_SHAPE =
  'panel | group | bar | one column per score 0-3, e.g. "3 quoted", "0 wrong"';

const STACKED_LABEL_COLUMNS = 3;

export interface StackedSeries {
  /** Score 0-3; picks the fill (0 is the accent, 1-3 the ramp). */
  score: number;
  /** Legend text: the header cell. */
  label: string;
}

export interface StackedBar {
  name: string;
  values: number[];
  total: number;
}

export interface StackedGroup {
  name: string;
  bars: StackedBar[];
}

export interface StackedPanel {
  name: string;
  groups: StackedGroup[];
}

export interface StackedBarData {
  series: StackedSeries[];
  panels: StackedPanel[];
}

const SCORE_HEADER = /^(?:score\s*)?([0-3])(?![\d.])\s*[:·–—-]?\s*(.*)$/i;

/**
 * Columns: panel, group, bar, then one column per score. A score column's
 * header starts with the score (0-3), optionally followed by a label.
 * Cells are counts or shares; each bar is drawn as shares of its row
 * total. Every panel lists the same groups and bars in the same order.
 */
export function parseStackedBar(cells: TableCells): StackedBarData {
  const { header, rows } = splitTable(cells, 4, STACKED_SHAPE);

  // Find the score columns by their headers, so a missing or extra label
  // column fails here instead of shifting every column by one.
  const firstScore = header.findIndex((cell) => SCORE_HEADER.test(cell.trim()));
  if (firstScore !== STACKED_LABEL_COLUMNS) {
    throw new ChartTableError(
      firstScore === -1
        ? `No score column: a score column's header starts with a score from 0 to 3, e.g. "3 quoted". Expected columns: ${STACKED_SHAPE}.`
        : `Expected ${STACKED_LABEL_COLUMNS} label columns (panel | group | bar) before the first score column; ` +
            `found ${firstScore} (${
              header
                .slice(0, firstScore)
                .map((h) => `"${h}"`)
                .join(", ") || "none"
            }).`
    );
  }

  const series = header
    .slice(STACKED_LABEL_COLUMNS)
    .map((cell, i): StackedSeries => {
      const match = SCORE_HEADER.exec(cell.trim());
      if (!match) {
        throw new ChartTableError(
          `Column ${i + 4} header "${cell}" must start with a score from 0 to 3, e.g. "3 quoted".`
        );
      }
      return { score: Number(match[1]), label: cell.trim() };
    });
  const scores = series.map((s) => s.score);
  if (new Set(scores).size !== scores.length) {
    throw new ChartTableError(
      `Each score may have only one column; got ${scores.join(", ")}.`
    );
  }

  const panels: StackedPanel[] = [];
  const seen = new Set<string>();
  rows.forEach((row, r) => {
    const panelName = requireLabel(row[0], where(r, header, 0));
    const groupName = requireLabel(row[1], where(r, header, 1));
    const barName = requireLabel(row[2], where(r, header, 2));
    const key = JSON.stringify([panelName, groupName, barName]);
    if (seen.has(key)) {
      throw new ChartTableError(
        `Row ${r + 1} repeats ${panelName} / ${groupName} / ${barName}.`
      );
    }
    seen.add(key);

    const values = row.slice(3).map((cell, c) => {
      const value = parseNumber(cell, where(r, header, c + 3));
      if (value < 0) {
        throw new ChartTableError(
          `"${cell}" at ${where(r, header, c + 3)} is negative.`
        );
      }
      return value;
    });
    const total = values.reduce((a, b) => a + b, 0);
    if (total <= 0) throw new ChartTableError(`Row ${r + 1} adds up to zero.`);

    let panel = panels.find((p) => p.name === panelName);
    if (!panel) panels.push((panel = { name: panelName, groups: [] }));
    let group = panel.groups.find((g) => g.name === groupName);
    if (!group) panel.groups.push((group = { name: groupName, bars: [] }));
    group.bars.push({ name: barName, values, total });
  });

  const shapeOf = (panel: StackedPanel) =>
    JSON.stringify(
      panel.groups.map((g) => [g.name, g.bars.map((b) => b.name)])
    );
  const expected = shapeOf(panels[0]);
  for (const panel of panels.slice(1)) {
    if (shapeOf(panel) !== expected) {
      throw new ChartTableError(
        `Panel "${panel.name}" doesn't list the same groups and bars, in the same order, as "${panels[0].name}".`
      );
    }
  }

  return { series, panels };
}

/**
 * The direct label on a group's score-0 segments: the score-0 count and
 * the total across that group's bars, per panel. Returns undefined when
 * the table has no score-0 column.
 */
export function accentTotals(
  data: StackedBarData,
  panel: StackedPanel,
  groupName: string
): { count: number; total: number } | undefined {
  const accent = data.series.findIndex((s) => s.score === 0);
  if (accent === -1) return undefined;
  const group = panel.groups.find((g) => g.name === groupName);
  if (!group) return undefined;
  return group.bars.reduce(
    (sum, bar) => ({
      count: sum.count + bar.values[accent],
      total: sum.total + bar.total,
    }),
    { count: 0, total: 0 }
  );
}

// ---------------------------------------------------------------------------
// dot-plot
// ---------------------------------------------------------------------------

const DOT_SHAPE = "category | series | point | low | high";

/** Two series colors exist (--chart-series-1 and -2). */
export const MAX_DOT_SERIES = 2;

export interface DotEstimate {
  category: string;
  series: string;
  point: number;
  low: number;
  high: number;
}

export interface DotPlotData {
  /** Row order of first appearance. */
  categories: string[];
  /** Order of first appearance; the first is --chart-series-1. */
  series: string[];
  estimates: DotEstimate[];
}

/**
 * Columns, exactly: category, series, point, low, high. One row per
 * category and series; low <= point <= high. At most two series.
 */
export function parseDotPlot(cells: TableCells): DotPlotData {
  const { header, rows } = splitTable(cells, 5, DOT_SHAPE);
  if (header.length !== 5) {
    throw new ChartTableError(
      `Expected exactly 5 columns (${DOT_SHAPE}); got ${header.length}.`
    );
  }

  const seen = new Set<string>();
  const estimates = rows.map((row, r): DotEstimate => {
    const category = requireLabel(row[0], where(r, header, 0));
    const series = requireLabel(row[1], where(r, header, 1));
    // A number here means a label column is missing and the values shifted left.
    for (const c of [0, 1]) {
      if (PLAIN_NUMBER.test(row[c].trim().replace(/\u2212/g, "-"))) {
        throw new ChartTableError(
          `"${row[c]}" at ${where(r, header, c)} is a number, but column ${c + 1} is the ${c === 0 ? "category" : "series"}. Expected columns: ${DOT_SHAPE}.`
        );
      }
    }
    const key = JSON.stringify([category, series]);
    if (seen.has(key)) {
      throw new ChartTableError(
        `Row ${r + 1} repeats ${category} / ${series}.`
      );
    }
    seen.add(key);
    const [point, low, high] = [2, 3, 4].map((c) =>
      parseNumber(row[c], where(r, header, c))
    );
    if (!(low <= point && point <= high)) {
      throw new ChartTableError(
        `Row ${r + 1} (${category} / ${series}): expected low <= point <= high; got ${low}, ${point}, ${high}.`
      );
    }
    return { category, series, point, low, high };
  });

  const series = uniqueInOrder(estimates.map((e) => e.series));
  if (series.length > MAX_DOT_SERIES) {
    throw new ChartTableError(
      `A dot plot takes at most ${MAX_DOT_SERIES} series; got ${series.length} (${series.join(", ")}).`
    );
  }
  return {
    categories: uniqueInOrder(estimates.map((e) => e.category)),
    series,
    estimates,
  };
}

// ---------------------------------------------------------------------------
// unit-grid
// ---------------------------------------------------------------------------

const UNIT_SHAPE = "unit id | one yes/no column per grid";

const TRUE_CELLS = new Set(["yes", "true", "1", "known", "y"]);
const FALSE_CELLS = new Set(["no", "false", "0", "unknown", "n"]);

function isFlag(cell: string): boolean {
  const text = cell.trim().toLowerCase();
  return TRUE_CELLS.has(text) || FALSE_CELLS.has(text);
}

export interface UnitGrid {
  /** The column header. */
  name: string;
  /** One flag per unit, in table row order. */
  flags: boolean[];
  known: number;
}

export interface UnitGridData {
  ids: string[];
  grids: UnitGrid[];
}

/**
 * Columns: a unit id, then one column per grid with a yes/no cell for
 * each unit (yes, no, true, false, 1, 0, known, unknown). Ids are unique;
 * row order is cell order, the same in every grid.
 */
export function parseUnitGrid(cells: TableCells): UnitGridData {
  const { header, rows } = splitTable(cells, 2, UNIT_SHAPE);
  const seen = new Set<string>();
  const ids = rows.map((row, r) => {
    const id = requireLabel(row[0], where(r, header, 0));
    if (seen.has(id))
      throw new ChartTableError(`Row ${r + 1} repeats the id "${id}".`);
    seen.add(id);
    return id;
  });

  if (ids.every((id) => isFlag(id))) {
    throw new ChartTableError(
      `Column 1 ("${header[0]}") holds yes/no values; the first column must be the unit id. Expected columns: ${UNIT_SHAPE}.`
    );
  }

  const grids = header.slice(1).map((name, i): UnitGrid => {
    const column = i + 1;
    const gridName = requireLabel(name, `the header, column ${column + 1}`);
    const flags = rows.map((row, r) => {
      const cell = row[column].trim().toLowerCase();
      if (TRUE_CELLS.has(cell)) return true;
      if (FALSE_CELLS.has(cell)) return false;
      throw new ChartTableError(
        `"${row[column]}" at ${where(r, header, column)} is not yes or no.`
      );
    });
    return { name: gridName, flags, known: flags.filter(Boolean).length };
  });
  return { ids, grids };
}
