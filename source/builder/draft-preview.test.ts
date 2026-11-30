import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { afterEach, describe, expect, it } from "vitest";
import {
  discoverDraftPreviewDocuments,
  isDraftPreviewEnabled,
  previewableDrafts,
  draftSlug,
} from "./draft-preview.js";
import { DraftContentDiscovery } from "./modules/draft-content-discovery.js";

const tempDirectories: string[] = [];

function draftRoot(files: Record<string, string>): DraftContentDiscovery {
  const root = mkdtempSync(join(tmpdir(), "kbr-draft-preview-"));
  tempDirectories.push(root);
  for (const [relativePath, body] of Object.entries(files)) {
    const filePath = join(root, relativePath);
    mkdirSync(join(filePath, ".."), { recursive: true });
    writeFileSync(filePath, body);
  }
  return new DraftContentDiscovery(root);
}

afterEach(() => {
  for (const directory of tempDirectories.splice(0)) {
    rmSync(directory, { recursive: true, force: true });
  }
});

describe("draft preview", () => {
  it("is off unless the preview flag is exactly 1", () => {
    expect(isDraftPreviewEnabled({})).toBe(false);
    expect(isDraftPreviewEnabled({ KBR_PREVIEW_DRAFTS: "true" })).toBe(false);
    expect(isDraftPreviewEnabled({ KBR_PREVIEW_DRAFTS: "1" })).toBe(true);
  });

  it("previews standalone and directory drafts, not the README", () => {
    const discovery = draftRoot({
      "README.md": "# Drafts\n",
      "standalone.md": "Body\n",
      "folder-post/folder-post.md": "Body\n",
    });

    expect(previewableDrafts(discovery).map(draftSlug).sort()).toEqual([
      "folder-post",
      "standalone",
    ]);
  });

  it("renders drafts as blog posts under /drafts/, with a fallback title", () => {
    const discovery = draftRoot({
      "titled.md": '+++\ntitle = "A Title"\ndate = ""\n+++\n\nBody\n',
      "untitled.md": "Body\n",
    });

    const documents = discoverDraftPreviewDocuments(discovery).sort((a, b) =>
      a.publicUrl.localeCompare(b.publicUrl)
    );

    expect(
      documents.map(({ outputPath, publicUrl, metadata }) => ({
        outputPath,
        publicUrl,
        title: metadata.title,
        isBlogPost: metadata.isBlogPost,
      }))
    ).toEqual([
      {
        outputPath: "drafts/titled.html",
        publicUrl: "/drafts/titled.html",
        title: "A Title",
        isBlogPost: true,
      },
      {
        outputPath: "drafts/untitled.html",
        publicUrl: "/drafts/untitled.html",
        title: "Draft: untitled",
        isBlogPost: true,
      },
    ]);
  });
});
