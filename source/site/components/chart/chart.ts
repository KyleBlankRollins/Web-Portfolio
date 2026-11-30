import { LitElement, html, nothing, svg, type PropertyValues } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { typographyStyles } from "../../styles/shared-styles.js";
import { chartStyles } from "./chart.style.js";
import {
  layoutDotPlot,
  layoutStackedBar,
  layoutUnitGrid,
  type Mark,
  type Scene,
  type TextMetrics,
  type TextRole,
} from "./layout.js";
import {
  CHART_TYPES,
  ChartTableError,
  isChartType,
  parseDotPlot,
  parseStackedBar,
  parseUnitGrid,
  type ChartType,
  type DotPlotData,
  type StackedBarData,
  type TableCells,
  type UnitGridData,
} from "./table-contracts.js";

type Parsed =
  | { type: "stacked-bar"; data: StackedBarData }
  | { type: "dot-plot"; data: DotPlotData }
  | { type: "unit-grid"; data: UnitGridData };

/** Width used to lay out before the element can be measured. */
const FALLBACK_WIDTH = 576;

let instanceCount = 0;

/** The table's text, header row first, for the DOM-free parsers. */
function readTable(table: HTMLTableElement): string[][] {
  return Array.from(table.rows, (row) =>
    Array.from(row.cells, (cell) => (cell.textContent ?? "").trim())
  );
}

function parse(type: ChartType, cells: TableCells): Parsed {
  switch (type) {
    case "stacked-bar":
      return { type, data: parseStackedBar(cells) };
    case "dot-plot":
      return { type, data: parseDotPlot(cells) };
    case "unit-grid":
      return { type, data: parseUnitGrid(cells) };
  }
}

/** px for a CSS length token such as "0.875rem". */
function tokenPx(host: Element, token: string, fallback: number): number {
  const value = getComputedStyle(host).getPropertyValue(token).trim();
  const amount = parseFloat(value);
  if (!Number.isFinite(amount)) return fallback;
  if (value.endsWith("rem")) {
    return (
      amount * parseFloat(getComputedStyle(document.documentElement).fontSize)
    );
  }
  if (value.endsWith("px")) return amount;
  return fallback;
}

function renderMark(mark: Mark) {
  switch (mark.kind) {
    case "rect":
      return svg`<rect class=${mark.className} x=${mark.x} y=${mark.y} width=${mark.width} height=${mark.height}></rect>`;
    case "line":
      return svg`<line class=${mark.className} x1=${mark.x1} y1=${mark.y1} x2=${mark.x2} y2=${mark.y2}></line>`;
    case "circle":
      return svg`<circle class=${mark.className} cx=${mark.cx} cy=${mark.cy} r=${mark.r}></circle>`;
    case "text":
      return svg`<text class=${`t-${mark.role}`} x=${mark.x} y=${mark.y} text-anchor=${mark.anchor}>${mark.text}</text>`;
  }
}

/**
 * Chart Component
 *
 * Draws a static SVG chart from the Markdown table written inside it. The
 * table is the chart's only data source: it is what readers without
 * JavaScript see, and once the chart draws it moves into a "Show the data"
 * disclosure for anyone who wants the numbers. The table's shape is fixed
 * per `type`; see README.md. A table that doesn't match logs an error and
 * stays on the page as written, with no chart.
 *
 * @example
 * ```html
 * <kbr-chart type="dot-plot" title="Gap per stage" description="Prose scored higher at every stage.">
 *   <table>…</table>
 * </kbr-chart>
 * ```
 */
@customElement("kbr-chart")
export class KbrChart extends LitElement {
  static styles = [typographyStyles, chartStyles];

  /** Chart type: stacked-bar, dot-plot or unit-grid. */
  @property({ type: String })
  declare type: string;

  /** The takeaway, for the SVG's <desc>. */
  @property({ type: String })
  declare description: string;

  /** Optional small print under the chart, such as what the intervals are. */
  @property({ type: String })
  declare note: string;

  /** stacked-bar: the group whose score-0 segments get a direct label. */
  @property({ type: String })
  declare annotate: string;

  /** stacked-bar: the word before that label's count, e.g. "wrong". */
  @property({ type: String, attribute: "annotate-label" })
  declare annotateLabel: string;

  /** dot-plot: axis title. */
  @property({ type: String, attribute: "x-label" })
  declare xLabel: string;

  /** dot-plot: what left of zero means. */
  @property({ type: String, attribute: "negative-label" })
  declare negativeLabel: string;

  /** dot-plot: what right of zero means. */
  @property({ type: String, attribute: "positive-label" })
  declare positiveLabel: string;

  /** unit-grid: word for a filled cell. */
  @property({ type: String, attribute: "known-label" })
  declare knownLabel: string;

  /** unit-grid: word for an outlined cell. */
  @property({ type: String, attribute: "unknown-label" })
  declare unknownLabel: string;

  /**
   * The `title` attribute, read once on connect and then removed from the
   * host so the browser doesn't show it as a tooltip over the whole chart.
   */
  @state()
  declare private chartTitle: string;

  @state()
  declare private parsed: Parsed | undefined;

  @state()
  declare private failed: boolean;

  @state()
  declare private width: number;

  private readonly idBase = `kbr-chart-${++instanceCount}`;
  private resizeObserver?: ResizeObserver;
  private themeObserver?: MutationObserver;
  private measureContext?: CanvasRenderingContext2D | null;
  private measureCache = new Map<string, number>();
  private table: HTMLTableElement | null = null;

  constructor() {
    super();
    this.chartTitle = "";
    this.failed = false;
    this.width = 0;
  }

  connectedCallback() {
    super.connectedCallback();
    const title = this.getAttribute("title");
    if (title !== null) {
      this.chartTitle = title;
      this.removeAttribute("title");
    }

    this.resizeObserver = new ResizeObserver((entries) => {
      const width = Math.floor(entries[entries.length - 1].contentRect.width);
      if (width > 0 && Math.abs(width - this.width) >= 1) this.width = width;
    });
    this.resizeObserver.observe(this);

    // A theme can change the font, and with it every label's width.
    this.themeObserver = new MutationObserver(() => this.remeasure());
    this.themeObserver.observe(document.documentElement, {
      attributes: true,
      attributeFilter: ["data-theme", "data-color-scheme"],
    });
    void document.fonts?.ready.then(() => this.remeasure());
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.resizeObserver?.disconnect();
    this.themeObserver?.disconnect();
  }

  protected willUpdate(changed: PropertyValues<this>) {
    if (this.parsed === undefined && !this.failed) this.readData();
    else if (changed.has("type")) this.readData();

    // Lay out from the real width on the first render, so the chart takes
    // its final height at once instead of after the observer fires.
    if (this.width === 0 && this.isConnected) {
      this.width = Math.floor(this.getBoundingClientRect().width);
    }
  }

  private readData() {
    this.parsed = undefined;
    this.failed = false;
    try {
      if (!isChartType(this.type)) {
        throw new ChartTableError(
          `Unknown type "${this.type ?? ""}". Expected one of: ${CHART_TYPES.join(", ")}.`
        );
      }
      const table = (this.table = this.querySelector("table"));
      if (!table) throw new ChartTableError("No table inside the element.");
      this.parsed = parse(this.type, readTable(table));
    } catch (error) {
      if (!(error instanceof ChartTableError)) throw error;
      this.failed = true;
      console.error(
        `<kbr-chart type="${this.type ?? ""}" title="${this.chartTitle}">: ${error.message} ` +
          "The table is shown as written, without a chart.",
        this
      );
    }
  }

  protected updated() {
    // Lets the page hide the table's caption once the chart's own title is
    // showing (blog-post.css), and keep it when the table is all there is.
    this.toggleAttribute("data-drawn", this.parsed !== undefined);
  }

  /** Re-reads only when the authored table itself is replaced. */
  private onSlotChange() {
    if (this.querySelector("table") === this.table) return;
    this.readData();
    this.requestUpdate();
  }

  private remeasure() {
    this.measureContext = undefined;
    this.measureCache.clear();
    this.requestUpdate();
  }

  private metrics(): TextMetrics {
    const size: Record<TextRole, number> = {
      label: tokenPx(this, "--font-size-sm", 14),
      sublabel: tokenPx(this, "--font-size-sm", 14),
      heading:
        parseFloat(getComputedStyle(document.documentElement).fontSize) || 16,
      tick: tokenPx(this, "--font-size-xs", 12),
    };
    const style = getComputedStyle(this);
    const weights: Record<TextRole, string> = {
      label: style.getPropertyValue("--font-weight-normal").trim() || "400",
      sublabel: style.getPropertyValue("--font-weight-normal").trim() || "400",
      heading: style.getPropertyValue("--font-weight-medium").trim() || "500",
      tick: style.getPropertyValue("--font-weight-normal").trim() || "400",
    };
    if (this.measureContext === undefined) {
      this.measureContext = document.createElement("canvas").getContext("2d");
    }
    const context = this.measureContext;
    const family = style.fontFamily;
    return {
      size,
      measure: (text, role) => {
        const key = `${role}\u0000${text}`;
        const cached = this.measureCache.get(key);
        if (cached !== undefined) return cached;
        let width = text.length * size[role] * 0.55; // no canvas: estimate
        if (context) {
          context.font = `${weights[role]} ${size[role]}px ${family}`;
          width = context.measureText(text).width;
        }
        this.measureCache.set(key, width);
        return width;
      },
    };
  }

  private layout(parsed: Parsed, width: number): Scene {
    const metrics = this.metrics();
    switch (parsed.type) {
      case "stacked-bar":
        return layoutStackedBar(parsed.data, width, metrics, {
          annotate: this.annotate || undefined,
          annotateLabel: this.annotateLabel || undefined,
        });
      case "dot-plot":
        return layoutDotPlot(parsed.data, width, metrics, {
          xLabel: this.xLabel || undefined,
          negativeLabel: this.negativeLabel || undefined,
          positiveLabel: this.positiveLabel || undefined,
        });
      case "unit-grid":
        return layoutUnitGrid(parsed.data, width, metrics, {
          knownLabel: this.knownLabel || undefined,
          unknownLabel: this.unknownLabel || undefined,
        });
    }
  }

  render() {
    if (!this.parsed) {
      // No chart: the table stays where the author put it, with the title
      // (unless the table's own <caption> already gives it) and the note.
      const hasCaption = Boolean(this.table?.caption);
      return html`
        ${this.chartTitle && !hasCaption ? html`<p class="fallback-title">${this.chartTitle}</p>` : nothing}
        <div class="table-scroll">
          <slot @slotchange=${this.onSlotChange}></slot>
        </div>
        ${this.note ? html`<p class="note">${this.note}</p>` : nothing}
      `;
    }

    const scene = this.layout(this.parsed, this.width || FALLBACK_WIDTH);
    const titleId = `${this.idBase}-title`;
    const descId = `${this.idBase}-desc`;

    return html`
      <figure>
        ${this.chartTitle ? html`<figcaption>${this.chartTitle}</figcaption>` : nothing}
        ${
          scene.legend.length > 0
            ? html`<ul class="legend">
                ${scene.legend.map(
                  (item) =>
                    html`<li>
                      <span
                        class="swatch ${item.shape} ${item.swatch}"
                        aria-hidden="true"
                      ></span
                      >${item.label}
                    </li>`
                )}
              </ul>`
            : nothing
        }
        <div class="plot" style="height: ${scene.height}px">
          <svg
            role="img"
            aria-labelledby=${titleId}
            aria-describedby=${descId}
            width=${scene.width}
            height=${scene.height}
            viewBox="0 0 ${scene.width} ${scene.height}"
          >
            <title id=${titleId}>${this.chartTitle}</title>
            <desc id=${descId}>${this.description ?? ""}</desc>
            ${scene.marks.map(renderMark)}
          </svg>
        </div>
        ${this.note ? html`<p class="note">${this.note}</p>` : nothing}
        <details>
          <summary>Show the data</summary>
          <div class="table-scroll">
            <slot @slotchange=${this.onSlotChange}></slot>
          </div>
        </details>
      </figure>
    `;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "kbr-chart": KbrChart;
  }
}
