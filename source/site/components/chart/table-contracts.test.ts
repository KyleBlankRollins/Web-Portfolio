import { describe, expect, it } from "vitest";
import {
  ChartTableError,
  accentTotals,
  isChartType,
  parseDotPlot,
  parseNumber,
  parseStackedBar,
  parseUnitGrid,
} from "./table-contracts";

const STACKED_HEADER = [
  "Reader",
  "Stage",
  "Version",
  "3 quoted",
  "2 inferred",
  "1 doesn't say",
  "0 wrong",
];
const STACKED = [
  STACKED_HEADER,
  ["GLM-5.3-Flash", "Compiled HTML", "Markup", "96", "132", "0", "1"],
  ["GLM-5.3-Flash", "Compiled HTML", "Prose", "129", "98", "0", "1"],
  ["GLM-5.3-Flash", "Chunk", "Markup", "161", "46", "20", "2"],
  ["GLM-5.3-Flash", "Chunk", "Prose", "177", "26", "22", "4"],
  ["Claude Sonnet 5.5", "Compiled HTML", "Markup", "190", "38", "0", "0"],
  ["Claude Sonnet 5.5", "Compiled HTML", "Prose", "203", "23", "0", "1"],
  ["Claude Sonnet 5.5", "Chunk", "Markup", "170", "34", "21", "3"],
  ["Claude Sonnet 5.5", "Chunk", "Prose", "175", "30", "22", "2"],
];

const DOT = [
  ["Stage", "Reader", "Gap", "95% low", "95% high"],
  ["Compiled HTML", "GLM-5.3-Flash", "-0.149", "-0.190", "-0.104"],
  ["Compiled HTML", "Claude Sonnet 5.5", "-0.053", "-0.144", "0.022"],
  ["Chunk", "GLM-5.3-Flash", "−0.044", "−0.153", "0.068"],
  ["Chunk", "Claude Sonnet 5.5", "-0.022", "-0.115", "0.074"],
];

const UNIT = [
  ["Relation", "GLM-5.3-Flash", "Claude Sonnet 5.5"],
  ["S01-O1-at-005129", "yes", "no"],
  ["S01-O1-at-008267", "yes", "yes"],
  ["S02-T1-at-000100", "no", "No"],
];

function replaceCell(
  table: string[][],
  row: number,
  column: number,
  value: string
) {
  return table.map((r, i) =>
    i === row ? r.map((c, j) => (j === column ? value : c)) : r
  );
}

describe("isChartType", () => {
  it("accepts the three types and nothing else", () => {
    expect(["stacked-bar", "dot-plot", "unit-grid"].every(isChartType)).toBe(
      true
    );
    expect(isChartType("dot")).toBe(false);
    expect(isChartType(null)).toBe(false);
  });
});

describe("parseNumber", () => {
  it("reads plain numbers, including a typographic minus", () => {
    expect(parseNumber("42", "")).toBe(42);
    expect(parseNumber(" -0.5 ", "")).toBe(-0.5);
    expect(parseNumber("−0.044", "")).toBe(-0.044);
    expect(parseNumber(".5", "")).toBe(0.5);
  });

  it.each(["", "12%", "1,024", "n/a", "1e3", "3 points"])(
    "rejects %j",
    (cell) => {
      expect(() => parseNumber(cell, "row 1")).toThrow(ChartTableError);
    }
  );
});

describe("parseStackedBar", () => {
  it("groups rows into panels, groups and bars in table order", () => {
    const data = parseStackedBar(STACKED);
    expect(data.series.map((s) => s.score)).toEqual([3, 2, 1, 0]);
    expect(data.series[0].label).toBe("3 quoted");
    expect(data.panels.map((p) => p.name)).toEqual([
      "GLM-5.3-Flash",
      "Claude Sonnet 5.5",
    ]);
    expect(data.panels[0].groups.map((g) => g.name)).toEqual([
      "Compiled HTML",
      "Chunk",
    ]);
    expect(data.panels[0].groups[0].bars[0]).toEqual({
      name: "Markup",
      values: [96, 132, 0, 1],
      total: 229,
    });
  });

  it("accepts score headers with or without a label", () => {
    const table = [
      ["P", "G", "B", "Score 3", "2", "1: doesn't say", "0 – wrong"],
      ["a", "b", "c", "1", "1", "1", "1"],
    ];
    expect(parseStackedBar(table).series.map((s) => s.score)).toEqual([
      3, 2, 1, 0,
    ]);
  });

  it("totals the score-0 answers across a group's bars for the direct label", () => {
    const data = parseStackedBar(STACKED);
    expect(accentTotals(data, data.panels[0], "Chunk")).toEqual({
      count: 6,
      total: 458,
    });
    expect(accentTotals(data, data.panels[1], "Chunk")).toEqual({
      count: 5,
      total: 457,
    });
    expect(accentTotals(data, data.panels[0], "Nope")).toBeUndefined();
  });

  it("rejects a series header that isn't a score", () => {
    const table = replaceCell(STACKED, 0, 4, "inferred");
    expect(() => parseStackedBar(table)).toThrow(
      /Column 5 header "inferred" must start with a score/
    );
  });

  it("rejects a score outside 0-3 and a repeated score", () => {
    expect(() =>
      parseStackedBar(replaceCell(STACKED, 0, 3, "4 quoted"))
    ).toThrow(ChartTableError);
    expect(() =>
      parseStackedBar(replaceCell(STACKED, 0, 4, "3 again"))
    ).toThrow(/only one column/);
  });

  it("rejects a cell that isn't a plain number, naming where it is", () => {
    const table = replaceCell(STACKED, 2, 3, "129*");
    expect(() => parseStackedBar(table)).toThrow(
      '"129*" at row 2, column "3 quoted" is not a plain number.'
    );
  });

  it("rejects a negative count and a row that adds up to zero", () => {
    expect(() => parseStackedBar(replaceCell(STACKED, 1, 3, "-1"))).toThrow(
      /negative/
    );
    const zero = [STACKED_HEADER, ["a", "b", "c", "0", "0", "0", "0"]];
    expect(() => parseStackedBar(zero)).toThrow(/adds up to zero/);
  });

  it("rejects a table missing a label column instead of shifting the columns", () => {
    const missing = [
      ["Stage", "Version", "3", "2", "1", "0"],
      ["A1", "Markup", "96", "132", "0", "1"],
    ];
    expect(() => parseStackedBar(missing)).toThrow(
      'Expected 3 label columns (panel | group | bar) before the first score column; found 2 ("Stage", "Version").'
    );
  });

  it("rejects an extra label column and a table with no score columns", () => {
    const extra = [
      ["Reader", "Stage", "Version", "Note", "3", "0"],
      ["a", "b", "c", "d", "1", "1"],
    ];
    expect(() => parseStackedBar(extra)).toThrow(/found 4/);
    const none = [
      ["Reader", "Stage", "Version", "Count"],
      ["a", "b", "c", "1"],
    ];
    expect(() => parseStackedBar(none)).toThrow(/No score column/);
  });

  it("rejects a repeated bar", () => {
    const table = [...STACKED, STACKED[1]];
    expect(() => parseStackedBar(table)).toThrow(
      /Row 9 repeats GLM-5.3-Flash \/ Compiled HTML \/ Markup/
    );
  });

  it("rejects panels with different groups or bars", () => {
    const table = replaceCell(STACKED, 8, 1, "Plain text");
    expect(() => parseStackedBar(table)).toThrow(
      /Panel "Claude Sonnet 5.5" doesn't list the same groups/
    );
  });

  it("rejects a row of the wrong width, an empty label, and a table with no rows", () => {
    expect(() =>
      parseStackedBar([STACKED_HEADER, ["a", "b", "c", "1"]])
    ).toThrow(/Row 1 has 4 cells/);
    expect(() => parseStackedBar(replaceCell(STACKED, 1, 0, " "))).toThrow(
      /is empty/
    );
    expect(() => parseStackedBar([STACKED_HEADER])).toThrow(/no data rows/);
    expect(() => parseStackedBar([])).toThrow(/empty/);
    expect(() =>
      parseStackedBar([
        ["Stage", "3"],
        ["A1", "1"],
      ])
    ).toThrow(/expected at least 4/);
  });
});

describe("parseDotPlot", () => {
  it("reads one estimate per row with categories and series in order", () => {
    const data = parseDotPlot(DOT);
    expect(data.categories).toEqual(["Compiled HTML", "Chunk"]);
    expect(data.series).toEqual(["GLM-5.3-Flash", "Claude Sonnet 5.5"]);
    expect(data.estimates[2]).toEqual({
      category: "Chunk",
      series: "GLM-5.3-Flash",
      point: -0.044,
      low: -0.153,
      high: 0.068,
    });
  });

  it("rejects a point outside its interval", () => {
    const table = replaceCell(DOT, 1, 2, "-0.3");
    expect(() => parseDotPlot(table)).toThrow(/expected low <= point <= high/);
  });

  it("rejects the wrong number of columns", () => {
    const table = DOT.map((row) => row.slice(0, 4));
    expect(() => parseDotPlot(table)).toThrow(/expected at least 5/);
    const wide = DOT.map((row) => [...row, "x"]);
    expect(() => parseDotPlot(wide)).toThrow(/exactly 5 columns/);
  });

  it("rejects a table missing a label column", () => {
    // Four columns: caught by the count.
    expect(() => parseDotPlot(DOT.map((row) => row.slice(1)))).toThrow(
      /expected at least 5/
    );
    // Five columns, but the series column is missing and a number took its place.
    const shifted = [
      ["Stage", "Gap", "Low", "High", "n"],
      ["Compiled HTML", "-0.149", "-0.190", "-0.104", "228"],
    ];
    expect(() => parseDotPlot(shifted)).toThrow(
      '"-0.149" at row 1, column "Gap" is a number, but column 2 is the series.'
    );
  });

  it("rejects more series than there are series colors", () => {
    const table = [...DOT, ["Chunk", "Third reader", "0", "-1", "1"]];
    expect(() => parseDotPlot(table)).toThrow(/at most 2 series; got 3/);
  });

  it("rejects a repeated category and series", () => {
    const table = [...DOT, DOT[1]];
    expect(() => parseDotPlot(table)).toThrow(
      /Row 5 repeats Compiled HTML \/ GLM-5.3-Flash/
    );
  });

  it("rejects a non-numeric bound", () => {
    expect(() => parseDotPlot(replaceCell(DOT, 3, 4, "0.068)"))).toThrow(
      '"0.068)" at row 3, column "95% high" is not a plain number.'
    );
  });
});

describe("parseUnitGrid", () => {
  it("reads one flag per unit per grid, in row order", () => {
    const data = parseUnitGrid(UNIT);
    expect(data.ids).toEqual([
      "S01-O1-at-005129",
      "S01-O1-at-008267",
      "S02-T1-at-000100",
    ]);
    expect(data.grids.map((g) => g.name)).toEqual([
      "GLM-5.3-Flash",
      "Claude Sonnet 5.5",
    ]);
    expect(data.grids[0]).toMatchObject({
      flags: [true, true, false],
      known: 2,
    });
    expect(data.grids[1]).toMatchObject({
      flags: [false, true, false],
      known: 1,
    });
  });

  it("accepts true/false, 1/0 and known/unknown", () => {
    const table = [
      ["Id", "A"],
      ["a", "true"],
      ["b", "0"],
      ["c", "Known"],
      ["d", "unknown"],
    ];
    expect(parseUnitGrid(table).grids[0].flags).toEqual([
      true,
      false,
      true,
      false,
    ]);
  });

  it("rejects a cell that isn't yes or no", () => {
    expect(() => parseUnitGrid(replaceCell(UNIT, 2, 2, "maybe"))).toThrow(
      '"maybe" at row 2, column "Claude Sonnet 5.5" is not yes or no.'
    );
  });

  it("rejects a table missing its id column", () => {
    const noIds = [
      ["GLM-5.3-Flash", "Claude Sonnet 5.5"],
      ["yes", "no"],
      ["no", "no"],
    ];
    expect(() => parseUnitGrid(noIds)).toThrow(
      /first column must be the unit id/
    );
  });

  it("rejects a repeated id and a missing grid column", () => {
    expect(() => parseUnitGrid([...UNIT, UNIT[1]])).toThrow(
      /repeats the id "S01-O1-at-005129"/
    );
    expect(() => parseUnitGrid(UNIT.map((row) => row.slice(0, 1)))).toThrow(
      /expected at least 2/
    );
  });
});
