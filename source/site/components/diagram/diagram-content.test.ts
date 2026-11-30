import { describe, expect, it } from "vitest";
import {
  chunkPullDistance,
  isDiagramType,
  parseChunkBoundary,
  parseDiagram,
  parseTabsFlatten,
  type ContentNode,
} from "./diagram-content";

const p = (text: string): ContentNode => ({ tagName: "p", text });
const pre = (text: string): ContentNode => ({ tagName: "pre", text });
const hr: ContentNode = { tagName: "hr", text: "" };

const packageManagers = [
  p("npm"),
  pre("npx astro add react"),
  p("pnpm"),
  pre("pnpm astro add react"),
  p("Yarn"),
  pre("yarn astro add react"),
];

describe("parseTabsFlatten", () => {
  it("pairs each label with the code block after it", () => {
    const result = parseTabsFlatten(packageManagers);

    expect(result).toEqual({
      ok: true,
      value: {
        type: "tabs-flatten",
        tabs: [
          { label: "npm", labelIndex: 0, panelIndex: 1 },
          { label: "pnpm", labelIndex: 2, panelIndex: 3 },
          { label: "Yarn", labelIndex: 4, panelIndex: 5 },
        ],
      },
    });
  });

  it("trims label whitespace", () => {
    const result = parseTabsFlatten([
      p("  npm\n"),
      pre("a"),
      p("pnpm"),
      pre("b"),
    ]);

    expect(result.ok && result.value.tabs[0].label).toBe("npm");
  });

  it("rejects an odd number of elements", () => {
    const result = parseTabsFlatten(packageManagers.slice(0, 5));

    expect(result).toEqual({
      ok: false,
      error: "expected label and code block pairs, found 5 elements",
    });
  });

  it("rejects a single tab and more than four", () => {
    expect(parseTabsFlatten([p("npm"), pre("a")]).ok).toBe(false);
    expect(
      parseTabsFlatten([
        ...packageManagers,
        p("bun"),
        pre("d"),
        p("deno"),
        pre("e"),
      ]).ok
    ).toBe(false);
  });

  it("rejects a label that isn't a paragraph", () => {
    const result = parseTabsFlatten([pre("a"), p("npm"), p("pnpm"), pre("b")]);

    expect(result.ok).toBe(false);
    expect(!result.ok && result.error).toMatch(/label paragraph, found <pre>/);
  });

  it("rejects a label without a code block after it", () => {
    const result = parseTabsFlatten([
      p("npm"),
      p("run this"),
      p("pnpm"),
      pre("b"),
    ]);

    expect(!result.ok && result.error).toMatch(
      /\("npm"\) should be followed by a code block/
    );
  });

  it("rejects empty and sentence-length labels", () => {
    expect(parseTabsFlatten([p(" "), pre("a"), p("pnpm"), pre("b")]).ok).toBe(
      false
    );
    expect(
      parseTabsFlatten([
        p("Run this command if you use npm as your package manager"),
        pre("a"),
        p("pnpm"),
        pre("b"),
      ]).ok
    ).toBe(false);
  });
});

describe("parseChunkBoundary", () => {
  it("splits the children at the thematic break", () => {
    const result = parseChunkBoundary([p("one"), p("two"), hr, p("three")]);

    expect(result).toEqual({
      ok: true,
      value: { type: "chunk-boundary", before: [0, 1], cut: 2, after: [3] },
    });
  });

  it("rejects a passage with no cut or two cuts", () => {
    expect(parseChunkBoundary([p("one"), p("two")])).toEqual({
      ok: false,
      error:
        "expected exactly one thematic break (---) marking the cut, found 0",
    });
    expect(
      parseChunkBoundary([p("one"), hr, p("two"), hr, p("three")]).ok
    ).toBe(false);
  });

  it("rejects a cut at either end", () => {
    expect(parseChunkBoundary([hr, p("one")]).ok).toBe(false);
    expect(parseChunkBoundary([p("one"), hr]).ok).toBe(false);
  });
});

describe("parseDiagram", () => {
  it("dispatches on type", () => {
    expect(parseDiagram("tabs-flatten", packageManagers).ok).toBe(true);
    expect(parseDiagram("chunk-boundary", [p("a"), hr, p("b")]).ok).toBe(true);
  });

  it("rejects a missing or unknown type", () => {
    expect(parseDiagram(null, packageManagers)).toEqual({
      ok: false,
      error: 'unknown type ""; expected one of tabs-flatten, chunk-boundary',
    });
    expect(parseDiagram("tabs", packageManagers).ok).toBe(false);
  });

  it("knows its types", () => {
    expect(isDiagramType("chunk-boundary")).toBe(true);
    expect(isDiagramType("chunk")).toBe(false);
  });
});

describe("chunkPullDistance", () => {
  it("brings the halves to a paragraph gap apart", () => {
    // A 56px cut closes to a 24px gap: each half moves 16px.
    expect(chunkPullDistance(56, 24)).toBe(16);
  });

  it("never pushes the halves apart", () => {
    expect(chunkPullDistance(10, 24)).toBe(0);
  });
});
