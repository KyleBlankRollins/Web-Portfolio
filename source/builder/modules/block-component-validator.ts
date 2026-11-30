/**
 * Block Component Validator
 * Checks the rendered HTML of each <kbr-chart> and <kbr-diagram> against its
 * type's contract at build time, so a typo fails the build instead of
 * shipping a figure that only warns in the browser console.
 *
 * The contracts are the components' own DOM-free parsers. This module reads
 * the rendered HTML with parse5 the way each component reads its light DOM,
 * so the build and the browser agree on what the content is.
 */

import { parseFragment, type DefaultTreeAdapterTypes } from "parse5";
import {
  CHART_TYPES,
  ChartTableError,
  isChartType,
  parseDotPlot,
  parseStackedBar,
  parseUnitGrid,
  type TableCells,
} from "../../site/components/chart/table-contracts.js";
import { parseDiagram } from "../../site/components/diagram/diagram-content.js";

type Node = DefaultTreeAdapterTypes.Node;
type Element = DefaultTreeAdapterTypes.Element;

/**
 * Throw if a rendered `<kbr-chart>` or `<kbr-diagram>` doesn't match its
 * type's contract. `html` is the whole element, opening tag included.
 */
export function validateBlockComponent(html: string): void {
  const host = parseFragment(html).childNodes.find(isElement);
  if (!host) {
    throw new Error("The component rendered no element.");
  }

  const type = attribute(host, "type");

  if (host.tagName === "kbr-chart") {
    validateChart(host, type);
  } else if (host.tagName === "kbr-diagram") {
    validateDiagram(host, type);
  } else {
    throw new Error(`<${host.tagName}> is not a block component.`);
  }
}

/** The element's attribute value, decoded, as `getAttribute()` returns it. */
export function attribute(element: Element, name: string): string | null {
  return element.attrs.find((attr) => attr.name === name)?.value ?? null;
}

function validateChart(host: Element, type: string | null): void {
  if (!isChartType(type)) {
    throw new Error(
      `Unknown chart type "${type ?? ""}"; expected one of ${CHART_TYPES.join(", ")}.`
    );
  }

  // chart.ts: this.querySelector("table"), then readTable().
  const table = findFirst(host, "table");
  if (!table) {
    throw new Error("No table inside the element.");
  }

  const cells = readTable(table);
  try {
    switch (type) {
      case "stacked-bar":
        parseStackedBar(cells);
        break;
      case "dot-plot":
        parseDotPlot(cells);
        break;
      case "unit-grid":
        parseUnitGrid(cells);
        break;
    }
  } catch (error) {
    if (error instanceof ChartTableError) {
      throw new Error(
        `The ${type} table doesn't match its contract: ${error.message}`
      );
    }
    throw error;
  }
}

function validateDiagram(host: Element, type: string | null): void {
  // diagram.ts readContent(): stray text fails, element children are parsed.
  const strayText = host.childNodes.some(
    (node) => node.nodeName === "#text" && textContent(node).trim() !== ""
  );
  if (strayText) {
    throw new Error("The diagram has text outside a block element.");
  }

  const result = parseDiagram(
    type,
    host.childNodes.filter(isElement).map((element) => ({
      tagName: element.tagName,
      text: textContent(element),
    }))
  );
  if (!result.ok) {
    throw new Error(
      `The diagram content doesn't match its contract: ${result.error}.`
    );
  }
}

/**
 * The table's cell text, header row first, as `HTMLTableElement.rows` orders
 * it: `<thead>` rows, then body rows in tree order, then `<tfoot>` rows.
 */
function readTable(table: Element): TableCells {
  const head: Element[] = [];
  const body: Element[] = [];
  const foot: Element[] = [];

  for (const child of table.childNodes.filter(isElement)) {
    if (child.tagName === "tr") {
      body.push(child);
    } else if (child.tagName === "thead") {
      head.push(...rowsOf(child));
    } else if (child.tagName === "tbody") {
      body.push(...rowsOf(child));
    } else if (child.tagName === "tfoot") {
      foot.push(...rowsOf(child));
    }
  }

  return [...head, ...body, ...foot].map((row) =>
    row.childNodes
      .filter(isElement)
      .filter((cell) => cell.tagName === "td" || cell.tagName === "th")
      .map((cell) => textContent(cell).trim())
  );
}

function rowsOf(section: Element): Element[] {
  return section.childNodes
    .filter(isElement)
    .filter((child) => child.tagName === "tr");
}

/** First descendant with the tag name, in document order. */
function findFirst(parent: Element, tagName: string): Element | undefined {
  for (const child of parent.childNodes.filter(isElement)) {
    if (child.tagName === tagName) return child;
    const nested = findFirst(child, tagName);
    if (nested) return nested;
  }
  return undefined;
}

function textContent(node: Node): string {
  if (node.nodeName === "#text" && "value" in node) {
    return node.value;
  }
  if ("childNodes" in node) {
    return node.childNodes.map(textContent).join("");
  }
  return "";
}

function isElement(node: Node): node is Element {
  return "tagName" in node;
}
