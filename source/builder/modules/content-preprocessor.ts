/**
 * Content Preprocessor Module
 * Transforms content before markdown rendering
 */

import { Marked } from "marked";
import { parseFragment } from "parse5";
import {
  attribute,
  validateBlockComponent,
} from "./block-component-validator.js";
import { escapeHtml } from "./html-utils.js";

/**
 * Custom elements whose content is block Markdown (tables, paragraphs, code).
 */
const BLOCK_COMPONENT_TAGS = ["kbr-chart", "kbr-diagram"] as const;

const BLOCK_TAG_NAMES = BLOCK_COMPONENT_TAGS.join("|");

/**
 * Attribute text of an opening tag. Quoted values may contain `>`, so a
 * description such as "score > 2" doesn't end the tag early.
 */
const ATTRIBUTES = `(?:\\s+[^\\s"'>/=]+(?:\\s*=\\s*(?:"[^"]*"|'[^']*'|[^\\s"'=<>\`]+))?)*`;

/**
 * A block component starts a line (indented at most 3 spaces, as CommonMark
 * allows for HTML blocks), so a mention in prose or an indented code block is
 * never caught. The match ends at the first closing tag of the same name.
 */
const BLOCK_COMPONENT_PATTERN = new RegExp(
  `^ {0,3}<(${BLOCK_TAG_NAMES})(${ATTRIBUTES})\\s*>([\\s\\S]*?)</\\1\\s*>`,
  "gm"
);

const BLOCK_COMPONENT_OPEN = new RegExp(
  `^ {0,3}<(${BLOCK_TAG_NAMES})(?=[\\s>/])`,
  "m"
);

const BLOCK_COMPONENT_CLOSE = new RegExp(
  `^ {0,3}</(${BLOCK_TAG_NAMES})\\s*>`,
  "m"
);

/**
 * A fence opening: three or more backticks or tildes at the start of a line,
 * after any indentation or blockquote markers. A backtick fence's info string
 * can't contain a backtick, as in CommonMark.
 */
const FENCE_OPEN = /^[ \t]*(?:>[ \t]*)*(?:(`{3,})[^`\n]*|(~{3,})[^\n]*)$/;
const CODE_BLOCK_PLACEHOLDER = "KBR_CODE_BLOCK_";
const COMPONENT_PLACEHOLDER = "KBR_BLOCK_COMPONENT_";
const PLACEHOLDER_END = "";

/**
 * Markdown ready for the renderer, plus the step that puts the block
 * components back into the rendered HTML.
 */
export interface PreprocessedComponents {
  markdown: string;
  restore(html: string): string;
}

/**
 * Renders block Markdown to HTML. The builder passes its own renderer so local
 * links inside a component resolve as they do in the rest of the post.
 */
export type BlockMarkdownRenderer = (markdown: string) => string;

/**
 * A chart or diagram that can't be built. `openingTag` is the tag as written,
 * so the caller can find the line in the source file.
 */
export class BlockComponentError extends Error {
  readonly openingTag: string;

  constructor(message: string, openingTag: string) {
    super(message);
    this.name = "BlockComponentError";
    this.openingTag = openingTag;
  }
}

/**
 * Content preprocessor class
 */
export class ContentPreprocessor {
  private marked: Marked;

  constructor(markedInstance: Marked = new Marked()) {
    this.marked = markedInstance;
  }

  /**
   * Remove JavaScript/CSS comments from markdown content before processing
   * Only removes comments outside of code blocks - preserves comments within fenced code blocks
   */
  public stripComments(content: string): string {
    const { text, restore } = this.protectCodeBlocks(content);
    let processed = text;

    // Remove standalone line comments (// at start of line)
    processed = processed.replace(/^\s*\/\/.*$/gm, "");

    // Remove CSS/JS block comments (/* ... */) on their own lines
    processed = processed.replace(/^\s*\/\*[\s\S]*?\*\/\s*$/gm, "");

    processed = restore(processed);

    // Clean up multiple consecutive newlines
    processed = processed.replace(/\n\s*\n\s*\n/g, "\n\n");

    return processed;
  }

  /**
   * Preprocess admonitions to handle markdown content within HTML tags
   * Extracts content inside kbr-admonition tags, processes it with marked.parseInline(),
   * and preserves the component's HTML attributes unchanged. Admonitions inside
   * fenced code blocks are left alone.
   */
  public preprocessAdmonitions(content: string): string {
    const { text, restore } = this.protectCodeBlocks(content);
    return restore(this.renderAdmonitions(text));
  }

  /**
   * Prepare every custom element in a post for the renderer.
   *
   * `<kbr-chart>` and `<kbr-diagram>` are handled first, because they are the
   * outer containers: each one's content is taken out whole, its admonitions
   * are rendered, and the result is block-parsed, so a Markdown table becomes
   * a `<table>`. The rendered component is swapped for a placeholder paragraph
   * until `restore()` puts it back after the final render. A placeholder is
   * needed because block HTML can hold blank lines (inside `<pre>`), and a
   * blank line ends a raw HTML block, so the final render would parse the rest
   * of the component as Markdown.
   *
   * The admonitions left at the top level are then rendered inline. Because
   * component content is already out of the text, the admonition pass never
   * sees it, and an admonition inside a chart is rendered exactly once.
   *
   * Fenced code blocks are protected throughout, as `stripComments()` does.
   */
  public preprocessComponents(
    content: string,
    renderBlock: BlockMarkdownRenderer = (markdown) =>
      this.marked.parse(markdown, { async: false })
  ): PreprocessedComponents {
    const code = this.protectCodeBlocks(content);
    const components: string[] = [];

    let processed = code.text.replace(
      BLOCK_COMPONENT_PATTERN,
      (
        match: string,
        tagName: string,
        attributes: string,
        innerContent: string
      ) => {
        const closingLength = /<\/[\w-]+\s*>$/.exec(match)?.[0].length ?? 0;
        const openingTag = match
          .slice(0, match.length - innerContent.length - closingLength)
          .trim();
        const fail = (message: string): never => {
          throw new BlockComponentError(
            `${describeTag(openingTag)}: ${message}`,
            openingTag
          );
        };

        if (BLOCK_COMPONENT_OPEN.test(innerContent)) {
          fail("cannot contain another chart or diagram");
        }

        const innerMarkdown = this.preprocessAdmonitions(
          code.restore(innerContent).trim()
        );
        let innerHtml = innerMarkdown ? renderBlock(innerMarkdown) : "";
        if (tagName === "kbr-chart") {
          innerHtml = withTableCaption(innerHtml, openingTag);
        }

        const componentHtml = `<${tagName}${attributes}>\n${innerHtml}</${tagName}>\n`;
        try {
          validateBlockComponent(componentHtml);
        } catch (error) {
          fail(error instanceof Error ? error.message : String(error));
        }

        const placeholder = `${COMPONENT_PLACEHOLDER}${components.length}${PLACEHOLDER_END}`;
        components.push(
          inFigure(
            tagName === "kbr-diagram"
              ? `<${tagName}${withoutTitle(attributes)}>\n${innerHtml}</${tagName}>\n`
              : componentHtml,
            openingTag,
            components.length + 1
          )
        );

        return `\n\n${placeholder}\n\n`;
      }
    );

    const unclosed = processed.match(BLOCK_COMPONENT_OPEN);
    if (unclosed) {
      const line = lineAt(processed, unclosed.index ?? 0);
      throw new BlockComponentError(
        `<${unclosed[1]}> has no closing tag`,
        line
      );
    }

    const unopened = processed.match(BLOCK_COMPONENT_CLOSE);
    if (unopened) {
      throw new BlockComponentError(
        `</${unopened[1]}> has no opening tag`,
        unopened[0].trim()
      );
    }

    processed = code.restore(this.renderAdmonitions(processed));

    return {
      markdown: processed,
      restore: (html) =>
        components.reduce((restored, componentHtml, index) => {
          const placeholder = `${COMPONENT_PLACEHOLDER}${index}${PLACEHOLDER_END}`;
          const paragraph = `<p>${placeholder}</p>\n`;
          const target = restored.includes(paragraph) ? paragraph : placeholder;

          if (!restored.includes(target)) {
            throw new Error(
              `Rendered HTML lost the placeholder for block component ${index}`
            );
          }

          return restored.replace(target, () => componentHtml);
        }, html),
    };
  }

  private renderAdmonitions(content: string): string {
    const admonitionPattern =
      /<kbr-admonition([^>]*)>([\s\S]*?)<\/kbr-admonition>/g;

    return content.replace(admonitionPattern, (_, attributes, innerContent) => {
      // Trim whitespace from inner content
      const trimmedContent = innerContent.trim();

      // Process markdown content with parseInline to avoid wrapping in <p> tags
      const processedContent = this.marked.parseInline(trimmedContent);

      // Return admonition with processed content, preserving original attributes
      return `\n\n<kbr-admonition${attributes}>${processedContent}</kbr-admonition>\n\n`;
    });
  }

  /**
   * Swap fenced code blocks for placeholders so preprocessing can't touch
   * them. `restore()` puts them back.
   */
  private protectCodeBlocks(content: string): {
    text: string;
    restore(text: string): string;
  } {
    const codeBlocks: string[] = [];
    const text = findFences(content)
      .reverse()
      .reduce((protectedText, [start, end]) => {
        const placeholder = `${CODE_BLOCK_PLACEHOLDER}${codeBlocks.length}${PLACEHOLDER_END}`;
        codeBlocks.push(content.slice(start, end));
        return (
          protectedText.slice(0, start) + placeholder + protectedText.slice(end)
        );
      }, content);

    return {
      text,
      restore: (processed) =>
        codeBlocks.reduce(
          (restored, codeBlock, index) =>
            restored.replace(
              `${CODE_BLOCK_PLACEHOLDER}${index}${PLACEHOLDER_END}`,
              () => codeBlock
            ),
          processed
        ),
    };
  }
}

/**
 * The `[start, end)` offsets of each fenced code block, as CommonMark reads
 * them: the closing fence uses the opening's character, is at least as long,
 * and has nothing after it but whitespace. An unclosed fence runs to the end.
 */
function findFences(content: string): [number, number][] {
  const fences: [number, number][] = [];
  const lines = content.split("\n");
  let offset = 0;
  let open: { start: number; char: string; length: number } | undefined;

  for (const line of lines) {
    const lineEnd = offset + line.length;

    if (open) {
      const close = new RegExp(
        `^[ \\t]*(?:>[ \\t]*)*${open.char === "`" ? "`" : "~"}{${open.length},}[ \\t]*$`
      );
      if (close.test(line)) {
        fences.push([open.start, lineEnd]);
        open = undefined;
      }
    } else {
      const match = FENCE_OPEN.exec(line);
      if (match) {
        const marker = match[1] ?? match[2];
        open = { start: offset, char: marker[0], length: marker.length };
      }
    }

    offset = lineEnd + 1;
  }

  if (open) {
    fences.push([open.start, content.length]);
  }

  return fences;
}

/**
 * Give the chart's table a `<caption>` from the chart's `title`, so the table
 * has an accessible name and readers without JavaScript see the title.
 */
/**
 * Wrap a rendered chart or diagram in a numbered figure. The number and the
 * title are plain HTML in the page, not part of the component, so they look
 * the same before and after the component's script loads, with JavaScript
 * off, and if the script fails. The figure's caption also names it for
 * screen readers.
 */
function inFigure(
  componentHtml: string,
  openingTag: string,
  figureNumber: number
): string {
  const title = openingAttribute(openingTag, "title")?.trim();
  const titleHtml = title
    ? `<span class="post-figure-title">${escapeHtml(title)}</span>`
    : "";

  return [
    `<figure class="post-figure" id="figure-${figureNumber}">`,
    `<figcaption><span class="post-figure-number">Figure ${figureNumber}</span>${titleHtml}</figcaption>`,
    componentHtml.trimEnd(),
    `</figure>\n`,
  ].join("\n");
}

/**
 * A diagram's title moves to its figure caption. Left on the element, the
 * browser would show it as a tooltip over the whole diagram.
 */
function withoutTitle(attributes: string): string {
  return attributes.replace(/\s+title\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/, "");
}

function withTableCaption(innerHtml: string, openingTag: string): string {
  const title = openingAttribute(openingTag, "title")?.trim();
  if (!title) return innerHtml;

  return innerHtml.replace(
    /<table\b[^>]*>/,
    (tableTag) => `${tableTag}\n<caption>${escapeHtml(title)}</caption>`
  );
}

/** An attribute of a written opening tag, decoded as the browser reads it. */
function openingAttribute(openingTag: string, name: string): string | null {
  const [element] = parseFragment(`${openingTag}</x>`).childNodes;
  return element && "tagName" in element ? attribute(element, name) : null;
}

/** A short name for an error message: the tag, its type, and its title. */
function describeTag(openingTag: string): string {
  const tagName = /^<([\w-]+)/.exec(openingTag)?.[1] ?? "component";
  const type = openingAttribute(openingTag, "type");
  const labelName = tagName === "kbr-diagram" ? "caption" : "title";
  const label = openingAttribute(openingTag, labelName);
  const shortLabel =
    label && label.length > 60 ? `${label.slice(0, 57)}...` : label;

  return `<${tagName}${type === null ? "" : ` type="${type}"`}${
    shortLabel ? ` ${labelName}="${shortLabel}"` : ""
  }>`;
}

function lineAt(content: string, index: number): string {
  const end = content.indexOf("\n", index);
  return content.slice(index, end === -1 ? undefined : end).trim();
}
