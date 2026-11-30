import { describe, expect, it } from "vitest";
import {
  formatNumber,
  gridColumns,
  layoutDotPlot,
  layoutStackedBar,
  layoutUnitGrid,
  type Mark,
  type TextMetrics,
} from "./layout";
import {
  parseDotPlot,
  parseStackedBar,
  parseUnitGrid,
} from "./table-contracts";

const metrics: TextMetrics = {
  size: { label: 14, sublabel: 14, heading: 14, tick: 12 },
  measure: (text, role) => text.length * (role === "tick" ? 12 : 14) * 0.55,
};

const texts = (marks: Mark[]) =>
  marks.flatMap((m) => (m.kind === "text" ? [m.text] : []));
const rects = (marks: Mark[], className: string) =>
  marks.filter(
    (m): m is Extract<Mark, { kind: "rect" }> =>
      m.kind === "rect" && m.className === className
  );

const STACKED = parseStackedBar([
  [
    "Reader",
    "Stage",
    "Version",
    "3 quoted",
    "2 inferred",
    "1 doesn't say",
    "0 wrong",
  ],
  ["GLM-5.3-Flash", "Compiled HTML", "Markup", "96", "132", "0", "1"],
  ["GLM-5.3-Flash", "Chunk", "Markup", "161", "46", "20", "2"],
  ["GLM-5.3-Flash", "Chunk", "Prose", "177", "26", "22", "4"],
  ["Claude Sonnet 5.5", "Compiled HTML", "Markup", "190", "38", "0", "0"],
  ["Claude Sonnet 5.5", "Chunk", "Markup", "170", "34", "21", "3"],
  ["Claude Sonnet 5.5", "Chunk", "Prose", "175", "30", "22", "2"],
]);

describe("layoutStackedBar", () => {
  it("puts the panels side by side when wide and stacks them when narrow", () => {
    const wide = layoutStackedBar(STACKED, 576, metrics);
    const narrow = layoutStackedBar(STACKED, 343, metrics);
    expect(narrow.height).toBeGreaterThan(wide.height * 1.8);
    const headingX = (marks: Mark[]) =>
      marks.flatMap((m) =>
        m.kind === "text" && m.role === "heading" ? [m.x] : []
      );
    expect(headingX(wide.marks)).toEqual([0, 300]);
    expect(headingX(narrow.marks)).toEqual([0, 0]);
  });

  it("labels the annotated group's score-0 answers from the data", () => {
    const scene = layoutStackedBar(STACKED, 576, metrics, {
      annotate: "Chunk",
      annotateLabel: "wrong",
    });
    expect(texts(scene.marks)).toContain("wrong: 6 of 458");
    expect(texts(scene.marks)).toContain("wrong: 5 of 457");
  });

  it("draws score 0 in the accent at its true width, never inflated", () => {
    const scene = layoutStackedBar(STACKED, 343, metrics);
    // Bars only: the annotation swatch is also fill-accent, but there is no annotation here.
    const accents = rects(scene.marks, "fill-accent");
    // 1 + 2 + 4 (GLM) + 3 + 2 (Claude): five bars with a score-0 answer; Claude's HTML bar has none.
    expect(accents).toHaveLength(5);
    const rampRects = rects(scene.marks, "fill-ramp-3");
    const start = rampRects[0].x;
    const end = accents[0].x + accents[0].width;
    expect(accents[0].width).toBeCloseTo(((end - start) * 1) / 229);
  });

  it("puts the segments in column order from the left baseline", () => {
    const scene = layoutStackedBar(STACKED, 576, metrics);
    const firstBar = scene.marks.filter(
      (m): m is Extract<Mark, { kind: "rect" }> =>
        m.kind === "rect" &&
        m.y === scene.marks.find((n) => n.kind === "rect")!.y
    );
    const classes = firstBar.filter((m) => m.x < 300).map((m) => m.className);
    expect(classes).toEqual(["fill-ramp-3", "fill-ramp-2", "fill-accent"]);
  });

  it("builds the legend from the score columns, in order", () => {
    const { legend } = layoutStackedBar(STACKED, 576, metrics);
    expect(legend.map((l) => [l.label, l.swatch])).toEqual([
      ["3 quoted", "fill-ramp-3"],
      ["2 inferred", "fill-ramp-2"],
      ["1 doesn't say", "fill-ramp-1"],
      ["0 wrong", "fill-accent"],
    ]);
  });
});

const DOT = parseDotPlot([
  ["Stage", "Reader", "Gap", "Low", "High"],
  ["Compiled HTML", "GLM-5.3-Flash", "-0.149", "-0.190", "-0.104"],
  ["Compiled HTML", "Claude Sonnet 5.5", "-0.053", "-0.144", "0.022"],
  ["Chunk", "GLM-5.3-Flash", "-0.044", "-0.153", "0.068"],
  ["Chunk", "Claude Sonnet 5.5", "-0.022", "-0.115", "0.074"],
]);

describe("layoutDotPlot", () => {
  it("draws a zero rule inside the plot, with every point to its left", () => {
    const scene = layoutDotPlot(DOT, 343, metrics);
    const zero = scene.marks.find(
      (m) => m.kind === "line" && m.className === "zero-rule"
    );
    expect(zero?.kind).toBe("line");
    const zeroX = zero!.kind === "line" ? zero!.x1 : NaN;
    const dots = scene.marks.filter((m) => m.kind === "circle");
    expect(dots).toHaveLength(4);
    for (const dot of dots)
      if (dot.kind === "circle") expect(dot.cx).toBeLessThan(zeroX);
  });

  it("draws intervals that cross zero across it", () => {
    const scene = layoutDotPlot(DOT, 576, metrics);
    const zero = scene.marks.find(
      (m) => m.kind === "line" && m.className === "zero-rule"
    );
    const zeroX = zero?.kind === "line" ? zero.x1 : NaN;
    const crossing = scene.marks.filter(
      (m) =>
        m.kind === "line" &&
        m.className.startsWith("interval") &&
        m.x1 < zeroX &&
        m.x2 > zeroX
    );
    expect(crossing).toHaveLength(3);
  });

  it("keeps every mark inside the width", () => {
    for (const width of [320, 343, 576]) {
      const scene = layoutDotPlot(DOT, width, metrics, {
        negativeLabel: "prose higher",
        positiveLabel: "markup higher",
      });
      for (const m of scene.marks) {
        if (m.kind === "circle")
          expect(m.cx + m.r + 2).toBeLessThanOrEqual(width);
        if (m.kind === "line")
          expect(Math.max(m.x1, m.x2)).toBeLessThanOrEqual(width);
      }
    }
  });

  it("moves category labels above the rows on a narrow width", () => {
    const labelXs = (width: number) =>
      layoutDotPlot(DOT, width, metrics).marks.flatMap((m) =>
        m.kind === "text" && m.role === "label" ? [m.x] : []
      );
    const narrow = layoutDotPlot(DOT, 339, metrics);
    const wide = layoutDotPlot(DOT, 576, metrics);
    const firstDot = (scene: typeof wide) =>
      scene.marks.find((m) => m.kind === "circle");
    expect(labelXs(339)).toEqual([0, 0]);
    // Above the rows, the plot starts at the left edge instead of after the labels.
    const minX = (scene: typeof wide) =>
      Math.min(
        ...scene.marks.flatMap((m) =>
          m.kind === "line" && m.className.startsWith("interval") ? [m.x1] : []
        )
      );
    expect(minX(narrow)).toBeLessThan(minX(wide));
    expect(firstDot(narrow)).toBeDefined();
  });

  it("never prints more ticks than fit", () => {
    for (const width of [300, 339, 576, 900]) {
      const scene = layoutDotPlot(DOT, width, metrics);
      const tickXs = scene.marks.flatMap((m) =>
        m.kind === "text" && m.role === "tick" ? [m.x] : []
      );
      for (let i = 1; i < tickXs.length; i++)
        expect(tickXs[i] - tickXs[i - 1]).toBeGreaterThanOrEqual(40);
    }
  });

  it("prints ticks with a typographic minus", () => {
    const scene = layoutDotPlot(DOT, 576, metrics);
    expect(texts(scene.marks)).toContain("−0.10");
    expect(formatNumber(-0.0001, 2)).toBe("0.00");
  });

  it("colors series by first appearance", () => {
    const { legend } = layoutDotPlot(DOT, 576, metrics);
    expect(legend.map((l) => [l.label, l.swatch])).toEqual([
      ["GLM-5.3-Flash", "dot series-1"],
      ["Claude Sonnet 5.5", "dot series-2"],
    ]);
  });
});

describe("layoutUnitGrid", () => {
  const ids = Array.from(
    { length: 229 },
    (_, i) => `R${String(i).padStart(3, "0")}`
  );
  const data = parseUnitGrid([
    ["Relation", "GLM-5.3-Flash", "Claude Sonnet 5.5"],
    ...ids.map((id, i) => [
      id,
      i < 192 ? "yes" : "no",
      i % 229 < 199 ? "yes" : "no",
    ]),
  ]);

  it("uses a fixed column count and 10px cells, shrinking only when they don't fit", () => {
    expect(gridColumns(276)).toEqual({ columns: 20, cell: 10 });
    expect(gridColumns(248)).toEqual({ columns: 20, cell: 10 });
    const narrow = gridColumns(200);
    expect(narrow.columns * narrow.cell + (narrow.columns - 1) * 2).toBeCloseTo(
      200
    );
  });

  it("has one height per side-by-side regime, whatever the width", () => {
    const heights = (widths: number[]) =>
      new Set(widths.map((w) => layoutUnitGrid(data, w, metrics).height));
    expect(heights([300, 339, 400, 519]).size).toBe(1);
    expect(heights([520, 576, 700]).size).toBe(1);
  });

  it("draws one cell per unit, filled when known and outlined when not", () => {
    const scene = layoutUnitGrid(data, 576, metrics);
    expect(rects(scene.marks, "cell-known")).toHaveLength(192 + 199);
    expect(rects(scene.marks, "cell-unknown")).toHaveLength(37 + 30);
    expect(texts(scene.marks)).toContain("192 known, 37 not known");
    expect(texts(scene.marks)).toContain("199 known, 30 not known");
  });

  it("puts each unit in the same cell of every grid", () => {
    for (const width of [343, 576]) {
      const scene = layoutUnitGrid(data, width, metrics);
      // Cell origins: an outlined cell is inset by half its stroke.
      const origins = scene.marks.flatMap((m) =>
        m.kind === "rect"
          ? [
              [
                m.x - (m.className === "cell-unknown" ? 0.75 : 0),
                m.y - (m.className === "cell-unknown" ? 0.75 : 0),
              ],
            ]
          : []
      );
      const relative = (grid: number[][]) =>
        grid.map(([x, y]) => [
          Math.round(x - grid[0][0]),
          Math.round(y - grid[0][1]),
        ]);
      expect(relative(origins.slice(229))).toEqual(
        relative(origins.slice(0, 229))
      );
    }
  });
});
