import { LitElement, html, nothing } from "lit";
import { customElement, property, state } from "lit/decorators.js";
import { gsap } from "gsap";
import { Flip } from "gsap/Flip";
import { DrawSVGPlugin } from "gsap/DrawSVGPlugin";
import {
  typographyStyles,
  reducedMotionStyles,
} from "../../styles/shared-styles.js";
import { diagramStyles } from "./diagram.style.js";
import {
  chunkPullDistance,
  parseDiagram,
  type ChunkBoundaryContent,
  type DiagramContent,
  type TabsFlattenContent,
} from "./diagram-content.js";

gsap.registerPlugin(Flip, DrawSVGPlugin);

/** One of the two always matches, so the motion context always exists. */
const MOTION_QUERIES = {
  reduce: "(prefers-reduced-motion: reduce)",
  full: "(prefers-reduced-motion: no-preference)",
};

/** Seconds. Shared by both diagrams so they pace alike. */
const TIMING = {
  fadeOut: 0.2,
  fadeIn: 0.25,
  hold: 0.7,
  step: 0.3,
  flatten: 0.9,
  draw: 0.8,
  pull: 0.6,
  /** Reduced motion: the fade through from start to end state. */
  crossOut: 0.3,
  crossIn: 0.4,
};

/**
 * Diagram Component
 *
 * An animated explanatory figure. The authored light-DOM content is the
 * diagram's end state, so without JavaScript, or before GSAP loads, the
 * reader sees the result, and the caption says what changed. Once the
 * timeline is ready a Play button appears; it plays the change from the start
 * state to that end state, once, and the button then reads "Replay".
 *
 * Motion is transforms and opacity only; every color stays a CSS token. With
 * `prefers-reduced-motion: reduce`, the same timeline fades through from the
 * start state to the end state instead of moving anything.
 *
 * Types and their authoring contracts are in README.md.
 *
 * @example
 * ```html
 * <kbr-diagram type="chunk-boundary" caption="..." cut-label="chunk ends here">
 *   <p>Before the cut.</p>
 *   <hr>
 *   <p>After the cut.</p>
 * </kbr-diagram>
 * ```
 */
@customElement("kbr-diagram")
export class KbrDiagram extends LitElement {
  static styles = [typographyStyles, diagramStyles, reducedMotionStyles];

  /**
   * Manual slot assignment: the component puts each authored element in its
   * own slot without adding `slot` attributes to the author's markup.
   */
  static shadowRootOptions: ShadowRootInit = {
    ...LitElement.shadowRootOptions,
    slotAssignment: "manual",
  };

  /** Diagram type: `tabs-flatten` or `chunk-boundary`. */
  @property({ type: String })
  declare type: string;

  /** Says what changed between the start and end state. */
  @property({ type: String })
  declare caption?: string;

  /** `chunk-boundary` only: the label on the boundary line. */
  @property({ type: String, attribute: "cut-label" })
  cutLabel = "chunk boundary";

  @state() private content: DiagramContent | null = null;
  @state() private ready = false;
  @state() private played = false;
  @state() private cutWidth = 0;

  /** The authored element children, in order. */
  private items: Element[] = [];
  private motion?: gsap.MatchMedia;
  private playInContext?: () => void;
  private timeline?: gsap.core.Timeline;
  private reset?: gsap.core.Tween;
  private resizeObserver?: ResizeObserver;
  private stageWidth = 0;

  connectedCallback() {
    super.connectedCallback();
    this.readContent();
    this.setUpMotion();
    if (this.hasUpdated) {
      this.observeWidth();
    }
  }

  disconnectedCallback() {
    super.disconnectedCallback();
    this.tearDown();
  }

  protected firstUpdated() {
    this.observeWidth();
  }

  protected updated() {
    this.assignSlots();
  }

  render() {
    const content = this.content;

    return html`
      <div class="figure">
        <div class="stage">${this.renderStage(content)}</div>
        ${content ? this.renderPlay() : nothing}
        ${this.caption ? html`<p class="caption">${this.caption}</p>` : nothing}
      </div>
    `;
  }

  private renderStage(content: DiagramContent | null) {
    switch (content?.type) {
      case "tabs-flatten":
        return this.renderTabs(content);
      case "chunk-boundary":
        return this.renderChunk(content);
      default:
        return html`<slot data-all></slot>`;
    }
  }

  private renderPlay() {
    return html`
      <button
        class="play"
        type="button"
        ?data-pending=${!this.ready}
        @click=${this.handlePlay}
      >
        <svg aria-hidden="true" focusable="false" viewBox="0 0 10 10">
          <path d="M2 1v8l7-4z"></path>
        </svg>
        <span class="play-label">
          <span ?hidden=${this.played}>Play</span>
          <span ?hidden=${!this.played}>Replay</span>
        </span>
        <span class="visually-hidden">animation</span>
      </button>
    `;
  }

  private renderTabs(content: TabsFlattenContent) {
    return html`
      <div
        class="tabs"
        data-layout="flat"
        style="--tab-count: ${content.tabs.length}"
      >
        <span class="tab-rule" aria-hidden="true"></span>
        ${content.tabs.map(
          (tab, index) => html`
            <div class="tab-label" data-column=${index + 1}>
              <slot data-item=${tab.labelIndex}></slot>
              <span class="tab-indicator" aria-hidden="true"></span>
            </div>
            <div class="tab-panel">
              <slot data-item=${tab.panelIndex}></slot>
            </div>
          `
        )}
      </div>
    `;
  }

  private renderChunk(content: ChunkBoundaryContent) {
    const width = this.cutWidth;

    return html`
      <div class="chunk">
        <div class="half half-before">
          ${content.before.map((index) => html`<slot data-item=${index}></slot>`)}
        </div>
        <div class="cut">
          <svg
            class="cut-line"
            aria-hidden="true"
            focusable="false"
            width=${width}
            height="2"
            viewBox="0 0 ${width} 2"
          >
            <line x1="0" y1="1" x2=${width} y2="1"></line>
          </svg>
          <span class="cut-label">${this.cutLabel}</span>
        </div>
        <div class="half half-after">
          ${content.after.map((index) => html`<slot data-item=${index}></slot>`)}
        </div>
      </div>
    `;
  }

  // --- Content -------------------------------------------------------------

  private readContent() {
    this.items = Array.from(this.children);

    const strayText = Array.from(this.childNodes).some(
      (node) => node.nodeType === Node.TEXT_NODE && node.textContent?.trim()
    );
    const result = strayText
      ? { ok: false as const, error: "found text outside a block element" }
      : parseDiagram(
          this.getAttribute("type"),
          this.items.map((element) => ({
            tagName: element.localName,
            text: element.textContent ?? "",
          }))
        );

    if (result.ok) {
      this.content = result.value;
    } else {
      this.content = null;
      console.warn(
        `<kbr-diagram type="${this.getAttribute("type") ?? ""}">: ${result.error}. Showing the authored content without animation.`
      );
    }
  }

  private assignSlots() {
    for (const slot of this.renderRoot.querySelectorAll<HTMLSlotElement>(
      "slot[data-item]"
    )) {
      const element = this.items[Number(slot.dataset.item)];
      if (element && slot.assignedNodes()[0] !== element) {
        slot.assign(element);
      }
    }

    const all =
      this.renderRoot.querySelector<HTMLSlotElement>("slot[data-all]");
    if (all) {
      all.assign(
        ...Array.from(this.childNodes).filter(
          (node): node is Element | Text =>
            node instanceof Element || node instanceof Text
        )
      );
    }
  }

  // --- Motion --------------------------------------------------------------

  private get stage() {
    return this.renderRoot.querySelector<HTMLElement>(".stage")!;
  }

  private observeWidth() {
    if (!this.content || this.resizeObserver) {
      return;
    }

    // A width change makes recorded positions stale, so a running timeline
    // jumps to its end state. The chunk diagram also redraws its line at the
    // new width.
    this.resizeObserver = new ResizeObserver(([entry]) => {
      const width = Math.round(entry.contentRect.width);
      if (width === this.stageWidth) {
        return;
      }
      this.stageWidth = width;
      this.clearTimeline();
      this.cutWidth = width;
    });
    this.resizeObserver.observe(this.stage);
  }

  /**
   * Needs no DOM: the timelines are built from the shadow DOM at play time.
   * Set up before the first render, so the Play button can render ready.
   */
  private setUpMotion() {
    if (!this.content || this.motion) {
      return;
    }

    // matchMedia reverts everything created in the context when the
    // preference changes, which returns the diagram to its end state, then
    // runs the context again with the new preference.
    this.motion = gsap.matchMedia();
    this.motion.add(MOTION_QUERIES, (context) => {
      const reduced = Boolean(context.conditions?.reduce);
      context.add("play", () => this.play(context, reduced));
      this.playInContext = () => context.play();

      return () => {
        this.clearInlineStyles();
        this.timeline = undefined;
        this.reset = undefined;
        this.playInContext = undefined;
      };
    });

    this.ready = true;
  }

  private tearDown() {
    this.resizeObserver?.disconnect();
    this.resizeObserver = undefined;
    this.motion?.revert();
    this.motion = undefined;
    this.stageWidth = 0;
    this.ready = false;
  }

  private handlePlay = () => {
    this.playInContext?.();
  };

  /**
   * Fade the current state out, then build a fresh timeline from the current
   * layout and play it. Building at play time keeps Flip's recorded
   * positions true to the column width the reader has now.
   */
  private play(context: gsap.Context, reduced: boolean) {
    if (this.reset?.isActive()) {
      return;
    }

    this.played = true;
    this.timeline?.pause();
    this.reset = gsap.to(this.stage, {
      opacity: 0,
      duration: TIMING.fadeOut,
      ease: "power1.in",
      // Callbacks run outside the context, so add the new animations to it
      // explicitly; matchMedia can then revert them.
      onComplete: () => context.add(() => this.start(reduced)),
    });
  }

  private start(reduced: boolean) {
    this.clearTimeline();

    const timeline =
      this.content?.type === "tabs-flatten"
        ? this.buildTabsTimeline(reduced)
        : this.buildChunkTimeline(reduced);

    this.timeline = timeline;
    timeline.play();
  }

  /**
   * Revert every animation, which removes the inline styles GSAP wrote and
   * leaves the authored end state exactly as the CSS lays it out.
   */
  private clearTimeline() {
    this.reset?.revert();
    this.reset = undefined;
    this.timeline?.revert();
    this.timeline = undefined;
    this.clearInlineStyles();
  }

  /**
   * Reverting a Flip animation restores the state it started from, which is
   * the tab layout written inline as transforms and sizes. Clear those (and
   * GSAP's cached transforms) so the authored end state is what remains.
   */
  private clearInlineStyles() {
    const flipped = this.renderRoot.querySelectorAll(".tab-label, .tab-panel");
    if (flipped.length > 0) {
      gsap.set(flipped, { clearProps: "all" });
    }
    this.stage?.style.removeProperty("opacity");
  }

  private newTimeline() {
    return gsap.timeline({
      paused: true,
      onComplete: () => this.clearTimeline(),
    });
  }

  /**
   * Start: a tab group, one command showing. The timeline steps through the
   * tabs (alternatives, one at a time), then Flip moves the labels and
   * commands into the flattened sequence while the tab chrome fades away.
   */
  private buildTabsTimeline(reduced: boolean) {
    const root = this.renderRoot;
    const stage = this.stage;
    const tabs = root.querySelector<HTMLElement>(".tabs")!;
    const rule = root.querySelector<HTMLElement>(".tab-rule")!;
    const labels = [...root.querySelectorAll<HTMLElement>(".tab-label")];
    const panels = [...root.querySelectorAll<HTMLElement>(".tab-panel")];
    const indicators = [
      ...root.querySelectorAll<HTMLElement>(".tab-indicator"),
    ];
    const last = labels.length - 1;

    // Record the tab layout, then return to the flat one. Both happen before
    // the browser paints, so only Flip's transforms ever show the tabs, and
    // the page keeps the flat layout's height throughout.
    tabs.dataset.layout = "tabs";
    const state = Flip.getState([...labels, ...panels]);
    tabs.dataset.layout = "flat";

    const flip = Flip.from(state, {
      // Reduced: the jump happens while the stage is faded out.
      duration: reduced ? 0.001 : TIMING.flatten,
      ease: "power2.inOut",
      simple: true,
      // Each label and command is the same size in both layouts, so Flip
      // only has to move them. Scale (a transform) instead of width/height
      // keeps it from writing sizes that nudge the layout by a fraction of
      // a pixel.
      scale: true,
    });

    const timeline = this.newTimeline();
    const start = { immediateRender: true };
    timeline
      .fromTo(stage, { opacity: 0 }, { opacity: 1, duration: TIMING.fadeIn }, 0)
      .set(rule, { opacity: 1, ...start }, 0)
      .set(indicators[0], { opacity: 1, ...start }, 0)
      .set(labels.slice(1), { opacity: 0.5, ...start }, 0)
      .set(panels.slice(1), { opacity: 0, ...start }, 0);

    let at = TIMING.fadeIn + TIMING.hold;
    for (let index = 1; index <= last; index += 1) {
      const step = { duration: TIMING.step, ease: "power1.inOut" };
      timeline
        .to(indicators[index - 1], { opacity: 0, ...step }, at)
        .to(indicators[index], { opacity: 1, ...step }, at)
        .to(labels[index - 1], { opacity: 0.5, ...step }, at)
        .to(labels[index], { opacity: 1, ...step }, at)
        .to(panels[index - 1], { opacity: 0, ...step }, at)
        .to(panels[index], { opacity: 1, ...step }, at);
      at += TIMING.step + TIMING.hold;
    }

    timeline.addLabel("flatten", at);
    if (reduced) {
      const jump = `flatten+=${TIMING.crossOut}`;
      timeline
        .to(stage, { opacity: 0, duration: TIMING.crossOut }, "flatten")
        .add(flip, jump)
        .set([rule, ...indicators], { opacity: 0 }, jump)
        .set([...labels, ...panels], { opacity: 1 }, jump)
        .to(stage, { opacity: 1, duration: TIMING.crossIn }, jump);
    } else {
      timeline
        .add(flip, "flatten")
        .to([rule, indicators[last]], { opacity: 0, duration: 0.3 }, "flatten")
        .to(
          [...labels, ...panels],
          { opacity: 1, duration: 0.5 },
          "flatten+=0.15"
        );
    }

    return timeline;
  }

  /**
   * Start: one passage. DrawSVG draws the boundary through it, then the two
   * halves pull apart a little and the label fades in.
   */
  private buildChunkTimeline(reduced: boolean) {
    const root = this.renderRoot;
    const stage = this.stage;
    const before = root.querySelector<HTMLElement>(".half-before")!;
    const after = root.querySelector<HTMLElement>(".half-after")!;
    const cut = root.querySelector<HTMLElement>(".cut")!;
    const line = root.querySelector<SVGLineElement>(".cut-line line")!;
    const label = root.querySelector<HTMLElement>(".cut-label")!;

    const pull = chunkPullDistance(
      cut.getBoundingClientRect().height,
      parseFloat(getComputedStyle(before).rowGap) || 0
    );

    const timeline = this.newTimeline();
    const start = { immediateRender: true };
    timeline
      .fromTo(stage, { opacity: 0 }, { opacity: 1, duration: TIMING.fadeIn }, 0)
      .set(before, { y: pull, ...start }, 0)
      .set(after, { y: -pull, ...start }, 0)
      .set(label, { opacity: 0, ...start }, 0)
      // DrawSVG's docs: Firefox can stop short of the end, so draw to 102%.
      .set(line, { drawSVG: "0%", ...start }, 0);

    const at = TIMING.fadeIn + TIMING.hold;
    if (reduced) {
      const jump = at + TIMING.hold + TIMING.crossOut;
      timeline
        .to(stage, { opacity: 0, duration: TIMING.crossOut }, at + TIMING.hold)
        .set(line, { drawSVG: "102%" }, jump)
        .set([before, after], { y: 0 }, jump)
        .set(label, { opacity: 1 }, jump)
        .to(stage, { opacity: 1, duration: TIMING.crossIn }, jump);
    } else {
      const apart = at + TIMING.draw + 0.15;
      timeline
        .to(
          line,
          { drawSVG: "102%", duration: TIMING.draw, ease: "power1.inOut" },
          at
        )
        .to(
          [before, after],
          { y: 0, duration: TIMING.pull, ease: "power2.out" },
          apart
        )
        .to(label, { opacity: 1, duration: 0.35 }, apart + 0.2);
    }

    return timeline;
  }
}

declare global {
  interface HTMLElementTagNameMap {
    "kbr-diagram": KbrDiagram;
  }
}
