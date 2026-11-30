import { describe, expect, it } from "vitest";
import { Marked } from "marked";
import {
  BlockComponentError,
  ContentPreprocessor,
} from "./content-preprocessor.js";

describe("ContentPreprocessor", () => {
  const preprocessor = new ContentPreprocessor();

  it("strips line comments outside fenced code", () => {
    expect(preprocessor.stripComments("Before\n// remove this\nAfter")).toBe(
      "Before\n\nAfter"
    );
  });

  it("preserves comments inside fenced code blocks", () => {
    const content = "```js\n// keep this\nconst value = 1;\n```";
    expect(preprocessor.stripComments(content)).toBe(content);
  });

  it("round-trips dollar replacement sequences and literal placeholders", () => {
    const content = '```sh\necho "$&" && sed \'s/x/$1/\' && printf "$`"\n```';
    const markdown = `Before __CODE_BLOCK_0__\n\n${content}`;

    expect(preprocessor.stripComments(markdown)).toBe(markdown);
  });

  it("renders inline markdown inside admonitions", () => {
    const result = preprocessor.preprocessAdmonitions(
      '<kbr-admonition type="note">Use **bold** text.</kbr-admonition>'
    );
    expect(result).toContain(
      '<kbr-admonition type="note">Use <strong>bold</strong> text.</kbr-admonition>'
    );
  });

  it("strips standalone block comments", () => {
    expect(preprocessor.stripComments("Before\n/* remove this */\nAfter")).toBe(
      "Before\n\nAfter"
    );
  });

  it("preserves comments inside tilde and longer fences", () => {
    const tilde = "~~~js\n// keep this\n~~~";
    const longer = "````md\n```\n// keep this\n```\n````";
    expect(preprocessor.stripComments(tilde)).toBe(tilde);
    expect(preprocessor.stripComments(longer)).toBe(longer);
  });

  it("doesn't close a fence on a different or shorter marker", () => {
    const content =
      "````js\n// keep one\n~~~~\n```\n// keep two\n````\n// strip";
    expect(preprocessor.stripComments(content)).toBe(
      "````js\n// keep one\n~~~~\n```\n// keep two\n````\n"
    );
  });

  it("protects an unclosed fence to the end of the document", () => {
    const content = "Before\n```js\n// keep this";
    expect(preprocessor.stripComments(content)).toBe(content);
  });

  it("leaves admonitions inside fenced code blocks alone", () => {
    const content =
      '```html\n<kbr-admonition type="note">Use **bold**.</kbr-admonition>\n```';
    expect(preprocessor.preprocessAdmonitions(content)).toBe(content);
  });
});

describe("ContentPreprocessor block components", () => {
  const preprocessor = new ContentPreprocessor();
  const marked = new Marked();
  const render = (content: string) => {
    const { markdown, restore } = preprocessor.preprocessComponents(content);
    return restore(marked.parse(markdown, { async: false }));
  };

  const table = [
    "| Reader | Stage | Version | 3 | 2 | 1 | 0 |",
    "| --- | --- | --- | --- | --- | --- | --- |",
    "| GLM | A1 | Markup | 96 | 132 | 0 | 1 |",
  ].join("\n");
  const tableRows = [
    "<thead>",
    "<tr>",
    "<th>Reader</th>",
    "<th>Stage</th>",
    "<th>Version</th>",
    "<th>3</th>",
    "<th>2</th>",
    "<th>1</th>",
    "<th>0</th>",
    "</tr>",
    "</thead>",
    "<tbody><tr>",
    "<td>GLM</td>",
    "<td>A1</td>",
    "<td>Markup</td>",
    "<td>96</td>",
    "<td>132</td>",
    "<td>0</td>",
    "<td>1</td>",
    "</tr>",
    "</tbody></table>",
    "",
  ].join("\n");
  const tableHtml = (caption?: string) =>
    `<table>\n${caption ? `<caption>${caption}</caption>\n` : ""}${tableRows}`;
  const chartOpen =
    '<kbr-chart type="stacked-bar" title="Answers by score" description="Share of answers, score > 2 first">';
  /** The numbered figure the builder wraps around each chart and diagram. */
  const figure = (n: number, title: string | undefined, component: string) =>
    [
      `<figure class="post-figure" id="figure-${n}">`,
      `<figcaption><span class="post-figure-number">Figure ${n}</span>${
        title ? `<span class="post-figure-title">${title}</span>` : ""
      }</figcaption>`,
      component.trimEnd(),
      "</figure>",
      "",
    ].join("\n");
  const chartHtml = figure(
    1,
    "Answers by score",
    `${chartOpen}\n${tableHtml("Answers by score")}</kbr-chart>\n`
  );
  const chart = (title: string, rows = table) =>
    `<kbr-chart type="stacked-bar" title="${title}">\n${rows}\n</kbr-chart>`;

  it("block-parses a table inside a chart into a <table> with a caption", () => {
    expect(render(`${chartOpen}\n\n${table}\n\n</kbr-chart>`)).toBe(chartHtml);
  });

  it("parses the table the same without blank lines around it", () => {
    expect(render(`${chartOpen}\n${table}\n</kbr-chart>`)).toBe(chartHtml);
  });

  it("preserves attributes unchanged and escapes the caption", () => {
    const opening =
      "<kbr-chart\n  type=\"stacked-bar\"\n  title='Score > 2 &amp; <b>up</b>'\n  data-unit=percent\n  hidden>";
    const escaped = "Score &gt; 2 &amp; &lt;b&gt;up&lt;/b&gt;";
    expect(render(`${opening}\n${table}\n</kbr-chart>`)).toBe(
      figure(1, escaped, `${opening}\n${tableHtml(escaped)}</kbr-chart>\n`)
    );
  });

  it("adds no caption to a chart without a title", () => {
    expect(
      render(`<kbr-chart type="stacked-bar">\n${table}\n</kbr-chart>`)
    ).toBe(
      figure(
        1,
        undefined,
        `<kbr-chart type="stacked-bar">\n${tableHtml()}</kbr-chart>\n`
      )
    );
  });

  it("renders paragraphs and code blocks inside a diagram as blocks", () => {
    const diagram = [
      '<kbr-diagram type="chunk-boundary" caption="Where the chunk splits">',
      "The **end state**, in plain HTML.",
      "",
      "```js",
      "const first = 1;",
      "",
      "const second = 2;",
      "```",
      "",
      "---",
      "",
      "A second paragraph.",
      "</kbr-diagram>",
    ].join("\n");

    expect(render(`Before.\n\n${diagram}\n\nAfter.`)).toBe(
      [
        "<p>Before.</p>",
        '<figure class="post-figure" id="figure-1">',
        '<figcaption><span class="post-figure-number">Figure 1</span></figcaption>',
        '<kbr-diagram type="chunk-boundary" caption="Where the chunk splits">',
        "<p>The <strong>end state</strong>, in plain HTML.</p>",
        '<pre><code class="language-js">const first = 1;',
        "",
        "const second = 2;",
        "</code></pre>",
        "<hr>",
        "<p>A second paragraph.</p>",
        "</kbr-diagram>",
        "</figure>",
        "<p>After.</p>",
        "",
      ].join("\n")
    );
  });

  it("numbers figures in order and moves a diagram's title to its caption", () => {
    const diagram = [
      '<kbr-diagram type="chunk-boundary" title="The cut &amp; after" caption="C">',
      "Before the cut.",
      "",
      "---",
      "",
      "After the cut.",
      "</kbr-diagram>",
    ].join("\n");
    const html = render([chart("One"), "", diagram].join("\n"));

    expect(html).toContain(
      '<figure class="post-figure" id="figure-1">\n<figcaption><span class="post-figure-number">Figure 1</span><span class="post-figure-title">One</span></figcaption>\n<kbr-chart type="stacked-bar" title="One">'
    );
    expect(html).toContain(
      '<figure class="post-figure" id="figure-2">\n<figcaption><span class="post-figure-number">Figure 2</span><span class="post-figure-title">The cut &amp; after</span></figcaption>\n<kbr-diagram type="chunk-boundary" caption="C">'
    );
  });

  it("keeps two charts in one post separate", () => {
    const html = render(
      [
        chart("First"),
        "",
        "Between the charts.",
        "",
        chart("Second", table.replace("A1", "B1")),
      ].join("\n")
    );

    expect(html.match(/<kbr-chart /g)).toHaveLength(2);
    expect(html.match(/<\/kbr-chart>/g)).toHaveLength(2);
    expect(html.match(/<table>/g)).toHaveLength(2);
    expect(html).toMatch(
      /<figure class="post-figure" id="figure-1">\n<figcaption>[\s\S]*?First<\/span><\/figcaption>\n<kbr-chart type="stacked-bar" title="First">\n<table>\n<caption>First[\s\S]*A1[\s\S]*<\/table>\n<\/kbr-chart>\n<\/figure>\n<p>Between the charts.<\/p>\n<figure class="post-figure" id="figure-2">\n<figcaption>[\s\S]*?Second<\/span><\/figcaption>\n<kbr-chart type="stacked-bar" title="Second">\n<table>\n<caption>Second[\s\S]*B1[\s\S]*<\/table>\n<\/kbr-chart>\n<\/figure>\n$/
    );
  });

  it("renders an admonition inside a chart once, as at the top level", () => {
    const admonition =
      '<kbr-admonition type="note">\nRead the **table** below.\n</kbr-admonition>';
    const admonitionHtml =
      '<p><kbr-admonition type="note">Read the <strong>table</strong> below.</kbr-admonition></p>\n';

    expect(render(admonition)).toBe(admonitionHtml);
    expect(
      render(
        `<kbr-chart type="stacked-bar" title="T">\n${admonition}\n\n${table}\n</kbr-chart>`
      )
    ).toBe(
      figure(
        1,
        "T",
        `<kbr-chart type="stacked-bar" title="T">\n${admonitionHtml}${tableHtml("T")}</kbr-chart>\n`
      )
    );
  });

  it("keeps an admonition next to a chart outside the chart", () => {
    const html = render(
      [
        '<kbr-admonition type="note">Before the chart.</kbr-admonition>',
        "",
        chart("T"),
        '<kbr-admonition type="warning">After the chart.</kbr-admonition>',
      ].join("\n")
    );

    expect(html).toBe(
      [
        '<p><kbr-admonition type="note">Before the chart.</kbr-admonition></p>',
        '<figure class="post-figure" id="figure-1">',
        '<figcaption><span class="post-figure-number">Figure 1</span><span class="post-figure-title">T</span></figcaption>',
        '<kbr-chart type="stacked-bar" title="T">',
        `${tableHtml("T")}</kbr-chart>`,
        "</figure>",
        '<p><kbr-admonition type="warning">After the chart.</kbr-admonition></p>',
        "",
      ].join("\n")
    );
  });

  it.each([
    ["a backtick fence", "```html", "```"],
    ["a tilde fence", "~~~html", "~~~"],
    ["a longer fence holding a shorter one", "````md\n```", "```\n````"],
  ])("leaves chart markup inside %s alone", (_, open, close) => {
    const fence = [
      open,
      '<kbr-chart type="no-such-type">',
      "",
      "| Stage | 3 |",
      "| --- | --- |",
      "| A1 | 1 |",
      "",
      "</kbr-chart>",
      close,
    ].join("\n");
    const content = `${fence}\n\n${chart("Real")}`;
    const { markdown } = preprocessor.preprocessComponents(content);

    expect(markdown.startsWith(`${fence}\n\n`)).toBe(true);
    const html = render(content);
    expect(html).toContain("&lt;kbr-chart type=&quot;no-such-type&quot;&gt;");
    expect(html.match(/<table>/g)).toHaveLength(1);
    expect(html).toContain(
      `<kbr-chart type="stacked-bar" title="Real">\n${tableHtml("Real")}</kbr-chart>`
    );
  });

  it("leaves a chart tag mentioned in prose alone", () => {
    const content =
      "Wrap the table in `<kbr-chart>` and close it with `</kbr-chart>`.";
    expect(preprocessor.preprocessComponents(content).markdown).toBe(content);
  });

  it("fails on an unclosed or nested chart", () => {
    expect(() =>
      preprocessor.preprocessComponents(chart("T").replace("</kbr-chart>", ""))
    ).toThrow("<kbr-chart> has no closing tag");
    expect(() =>
      preprocessor.preprocessComponents(
        '<kbr-chart type="stacked-bar" title="Outer">\n<kbr-diagram>\nx\n</kbr-diagram>\n</kbr-chart>'
      )
    ).toThrow(
      '<kbr-chart type="stacked-bar" title="Outer">: cannot contain another chart or diagram'
    );
  });

  describe("contracts", () => {
    const failure = (content: string) => {
      try {
        preprocessor.preprocessComponents(content);
      } catch (error) {
        expect(error).toBeInstanceOf(BlockComponentError);
        return error as BlockComponentError;
      }
      throw new Error("expected the content to fail");
    };

    it("fails a stacked-bar table without a panel column", () => {
      const error = failure(
        chart(
          "No panel",
          [
            "| Stage | Version | 3 | 2 | 1 | 0 |",
            "| --- | --- | --- | --- | --- | --- |",
            "| A1 | Markup | 96 | 132 | 0 | 1 |",
          ].join("\n")
        )
      );
      expect(error.message).toMatch(
        /^<kbr-chart type="stacked-bar" title="No panel">: The stacked-bar table doesn't match its contract: /
      );
      expect(error.openingTag).toBe(
        '<kbr-chart type="stacked-bar" title="No panel">'
      );
    });

    it("fails a dot-plot table with 3 columns", () => {
      const error = failure(
        [
          '<kbr-chart type="dot-plot" title="Scores">',
          "| Stage | Version | Score |",
          "| --- | --- | --- |",
          "| C1 | Markup | 2.4 |",
          "</kbr-chart>",
        ].join("\n")
      );
      expect(error.message).toContain(
        '<kbr-chart type="dot-plot" title="Scores">: The dot-plot table doesn\'t match its contract: '
      );
    });

    it("fails a unit-grid cell that isn't yes or no", () => {
      expect(
        failure(
          '<kbr-chart type="unit-grid">\n| Id | GLM |\n| --- | --- |\n| r1 | maybe |\n</kbr-chart>'
        ).message
      ).toContain('"maybe" at row 1, column "GLM" is not yes or no.');
    });

    it("fails a chart with a missing or unknown type, or no table", () => {
      expect(
        failure(`<kbr-chart title="T">\n${table}\n</kbr-chart>`).message
      ).toBe(
        '<kbr-chart title="T">: Unknown chart type ""; expected one of stacked-bar, dot-plot, unit-grid.'
      );
      expect(
        failure(`<kbr-chart type="pie">\n${table}\n</kbr-chart>`).message
      ).toContain('Unknown chart type "pie"');
      expect(
        failure('<kbr-chart type="stacked-bar">\nJust prose.\n</kbr-chart>')
          .message
      ).toContain("No table inside the element.");
    });

    it("fails a diagram with no type", () => {
      const error = failure(
        '<kbr-diagram name="chunk-boundary" caption="Cut">\nBefore.\n\n---\n\nAfter.\n</kbr-diagram>'
      );
      expect(error.message).toBe(
        '<kbr-diagram caption="Cut">: The diagram content doesn\'t match its contract: unknown type ""; expected one of tabs-flatten, chunk-boundary.'
      );
    });

    it("fails a diagram whose content doesn't match its type", () => {
      expect(
        failure(
          '<kbr-diagram type="chunk-boundary">\nNo cut here.\n</kbr-diagram>'
        ).message
      ).toContain("expected exactly one thematic break");
      expect(
        failure(
          '<kbr-diagram type="tabs-flatten">\nnpm\n\n```sh\nnpm i\n```\n</kbr-diagram>'
        ).message
      ).toContain("expected 2 to 4 tabs, found 1");
    });

    it("accepts a valid tabs-flatten diagram", () => {
      expect(() =>
        preprocessor.preprocessComponents(
          '<kbr-diagram type="tabs-flatten">\nnpm\n\n```sh\nnpm i\n```\n\npnpm\n\n```sh\npnpm i\n```\n</kbr-diagram>'
        )
      ).not.toThrow();
    });
  });
});
