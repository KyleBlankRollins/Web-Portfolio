import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";
import { afterEach, describe, expect, it } from "vitest";
import { MarkdownProcessor } from "./markdown-processor.js";
import type { ContentDocument } from "./modules/content-discovery.js";

const temporaryDirectories: string[] = [];

afterEach(() => {
  for (const directory of temporaryDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

function createPost(markdown: string): ContentDocument {
  const root = mkdtempSync(join(tmpdir(), "kbr-markdown-processor-"));
  temporaryDirectories.push(root);
  const sourcePath = join(root, "post.md");
  mkdirSync(root, { recursive: true });
  writeFileSync(sourcePath, markdown);
  return {
    sourcePath,
    outputPath: "post.html",
    publicUrl: "/post.html",
    kind: "standalone-post",
    metadata: { isBlogPost: true },
  };
}

describe("MarkdownProcessor title ownership", () => {
  it("keeps a post without a Markdown H1 as body-only HTML", () => {
    const processor = new MarkdownProcessor();
    processor.processContentDocument(
      createPost(
        '+++\ntitle = "Template title"\ndescription = "Description"\ndate = "2025-01-01"\ntags = []\n+++\nBody text.\n'
      )
    );

    expect(processor.getGeneratedFiles().get("post.html")?.content).toBe(
      "<p>Body text.</p>\n"
    );
  });

  it("rejects a post whose Markdown begins with an H1", () => {
    const processor = new MarkdownProcessor();
    const post = createPost(
      '+++\ntitle = "Template title"\ndescription = "Description"\ndate = "2025-01-01"\ntags = []\n+++\n# Duplicate title\n'
    );

    expect(() => processor.processContentDocument(post)).toThrow(
      "Markdown blog posts must not begin with an H1; the title is template-owned"
    );
    expect(() => processor.processContentDocument(post)).toThrow(
      post.sourcePath
    );
  });
});

describe("MarkdownProcessor block components", () => {
  it("renders a post with a chart and a diagram", async () => {
    const sourcePath = join(
      dirname(fileURLToPath(import.meta.url)),
      "test-support/fixtures/chart-and-diagram.md"
    );
    const processor = new MarkdownProcessor();
    processor.processContentDocument({
      sourcePath,
      outputPath: "chart-and-diagram.html",
      publicUrl: "/chart-and-diagram.html",
      kind: "standalone-post",
      metadata: { isBlogPost: true },
    });

    await expect(
      processor.getGeneratedFiles().get("chart-and-diagram.html")?.content
    ).toMatchFileSnapshot(
      "./__snapshots__/fixtures/chart-and-diagram.html.snap"
    );
  });

  const frontmatter =
    '+++\ntitle = "Invalid"\ndescription = "Description"\ndate = "2025-01-01"\ntags = []\n+++\n\nIntro.\n\n';

  it.each([
    [
      "a stacked-bar table without a panel column",
      '<kbr-chart type="stacked-bar" title="Answers by score">\n\n| Stage | Version | 3 | 2 | 1 | 0 |\n| --- | --- | --- | --- | --- | --- |\n| A1 | Markup | 96 | 132 | 0 | 1 |\n\n</kbr-chart>',
      '<kbr-chart type="stacked-bar" title="Answers by score">: The stacked-bar table doesn\'t match its contract',
    ],
    [
      "a 3-column dot-plot table",
      '<kbr-chart type="dot-plot" title="Scores">\n| Stage | Version | Score |\n| --- | --- | --- |\n| C1 | Markup | 2.4 |\n</kbr-chart>',
      '<kbr-chart type="dot-plot" title="Scores">: The dot-plot table doesn\'t match its contract: ',
    ],
    [
      "a diagram without a type",
      '<kbr-diagram name="chunk-boundary" caption="Where it splits">\n\nBefore.\n\n---\n\nAfter.\n\n</kbr-diagram>',
      '<kbr-diagram caption="Where it splits">: The diagram content doesn\'t match its contract: unknown type ""',
    ],
  ])(
    "fails the build on %s, naming the file and line",
    (_, component, message) => {
      const post = createPost(`${frontmatter}${component}\n`);
      // The opening tag is on line 10: 6 lines of frontmatter, a blank line,
      // the intro and another blank line.
      expect(() =>
        new MarkdownProcessor().processContentDocument(post)
      ).toThrow(`${post.sourcePath}:10: ${message}`);
    }
  );
});
