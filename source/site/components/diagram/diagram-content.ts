/**
 * Reads the authored content of a `<kbr-diagram>` into the pieces its
 * timeline needs.
 *
 * The authored light DOM is the diagram's end state, so it has to make sense
 * on its own: it is what readers see without JavaScript. Each diagram type
 * fixes the shape that content takes, and these parsers check it. They work
 * on a plain description of the element children rather than on DOM nodes,
 * so they run in Vitest without a browser.
 */

export const DIAGRAM_TYPES = ["tabs-flatten", "chunk-boundary"] as const;

export type DiagramType = (typeof DIAGRAM_TYPES)[number];

/** One element child of the diagram, as the parser sees it. */
export interface ContentNode {
  /** Lowercase tag name, e.g. `p`, `pre`, `hr`. */
  tagName: string;
  /** The element's text content. */
  text: string;
}

export type ParseResult<T> =
  { ok: true; value: T } | { ok: false; error: string };

/** A tab: the label paragraph and the code block it stood for. */
export interface Tab {
  label: string;
  /** Index of the label paragraph among the element children. */
  labelIndex: number;
  /** Index of the code block among the element children. */
  panelIndex: number;
}

export interface TabsFlattenContent {
  type: "tabs-flatten";
  tabs: Tab[];
}

export interface ChunkBoundaryContent {
  type: "chunk-boundary";
  /** Indices of the children before the cut. */
  before: number[];
  /** Index of the `<hr>` that marks the cut. */
  cut: number;
  /** Indices of the children after the cut. */
  after: number[];
}

export type DiagramContent = TabsFlattenContent | ChunkBoundaryContent;

export const MIN_TABS = 2;
export const MAX_TABS = 4;

/** Longer than this and the "label" is a sentence, not a tab name. */
export const MAX_TAB_LABEL_LENGTH = 24;

export function isDiagramType(type: string): type is DiagramType {
  return (DIAGRAM_TYPES as readonly string[]).includes(type);
}

/**
 * `tabs-flatten`: alternating label paragraphs and code blocks, which is the
 * flattened end state, with each label left as stray text above its command.
 * The tab group of the start state is built from these pairs.
 */
export function parseTabsFlatten(
  nodes: readonly ContentNode[]
): ParseResult<TabsFlattenContent> {
  if (nodes.length % 2 !== 0) {
    return fail(
      `expected label and code block pairs, found ${nodes.length} elements`
    );
  }

  const count = nodes.length / 2;
  if (count < MIN_TABS || count > MAX_TABS) {
    return fail(`expected ${MIN_TABS} to ${MAX_TABS} tabs, found ${count}`);
  }

  const tabs: Tab[] = [];
  for (let index = 0; index < count; index += 1) {
    const labelIndex = index * 2;
    const panelIndex = labelIndex + 1;
    const labelNode = nodes[labelIndex];
    const panelNode = nodes[panelIndex];

    if (labelNode.tagName !== "p") {
      return fail(
        `tab ${index + 1} should start with a label paragraph, found <${labelNode.tagName}>`
      );
    }

    const label = labelNode.text.trim();
    if (!label) {
      return fail(`tab ${index + 1} has an empty label`);
    }
    if (label.length > MAX_TAB_LABEL_LENGTH || /\s{2,}|\n/.test(label)) {
      return fail(`tab ${index + 1} label "${label}" is not a short tab name`);
    }

    if (panelNode.tagName !== "pre") {
      return fail(
        `tab ${index + 1} ("${label}") should be followed by a code block, found <${panelNode.tagName}>`
      );
    }

    tabs.push({ label, labelIndex, panelIndex });
  }

  return { ok: true, value: { type: "tabs-flatten", tabs } };
}

/**
 * `chunk-boundary`: a passage with one thematic break (`---`, an `<hr>`)
 * where the chunk boundary falls. The end state shows the two halves apart.
 */
export function parseChunkBoundary(
  nodes: readonly ContentNode[]
): ParseResult<ChunkBoundaryContent> {
  const cuts = nodes.flatMap((node, index) =>
    node.tagName === "hr" ? [index] : []
  );

  if (cuts.length !== 1) {
    return fail(
      `expected exactly one thematic break (---) marking the cut, found ${cuts.length}`
    );
  }

  const [cut] = cuts;
  const before = range(0, cut);
  const after = range(cut + 1, nodes.length);

  if (before.length === 0 || after.length === 0) {
    return fail("the cut needs content on both sides");
  }

  return { ok: true, value: { type: "chunk-boundary", before, cut, after } };
}

export function parseDiagram(
  type: string | null | undefined,
  nodes: readonly ContentNode[]
): ParseResult<DiagramContent> {
  switch (type) {
    case "tabs-flatten":
      return parseTabsFlatten(nodes);
    case "chunk-boundary":
      return parseChunkBoundary(nodes);
    default:
      return fail(
        `unknown type "${type ?? ""}"; expected one of ${DIAGRAM_TYPES.join(", ")}`
      );
  }
}

/**
 * How far each half of the chunk diagram starts from its resting place. The
 * halves meet with an ordinary paragraph gap between them, so the passage
 * reads as one piece before the cut opens it up to the full cut height.
 */
export function chunkPullDistance(cutHeight: number, paragraphGap: number) {
  return Math.max(0, (cutHeight - paragraphGap) / 2);
}

function range(start: number, end: number): number[] {
  return Array.from({ length: Math.max(0, end - start) }, (_, i) => start + i);
}

function fail(error: string): { ok: false; error: string } {
  return { ok: false, error };
}
