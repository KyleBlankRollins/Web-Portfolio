/**
 * Draft Preview
 *
 * Turns drafts under `source/site/content/__drafts/` into render documents so
 * the dev server can show them as blog posts at `/drafts/<slug>.html`. Only
 * the dev server uses this, and only when `npm run preview:draft` sets
 * KBR_PREVIEW_DRAFTS. The production build never renders drafts.
 */

import { readFileSync } from "node:fs";
import { basename, dirname } from "node:path";
import {
  DraftContentDiscovery,
  type DraftDocument,
} from "./modules/draft-content-discovery.js";
import { FrontmatterParser } from "./modules/frontmatter-parser.js";
import type { ContentDocument } from "./modules/content-discovery.js";

/** Environment flag that turns draft rendering on in the dev server. */
export const DRAFT_PREVIEW_ENV = "KBR_PREVIEW_DRAFTS";

/** URL prefix every previewed draft is served under. */
export const DRAFT_PREVIEW_PREFIX = "drafts";

export function isDraftPreviewEnabled(
  env: NodeJS.ProcessEnv = process.env
): boolean {
  return env[DRAFT_PREVIEW_ENV] === "1";
}

/**
 * The URL slug for a draft: its file name for a standalone draft, its folder
 * name for a directory draft.
 */
export function draftSlug(draft: DraftDocument): string {
  return draft.kind === "directory-draft"
    ? basename(dirname(draft.sourcePath))
    : basename(draft.sourcePath, ".md");
}

/**
 * The drafts worth previewing: standalone and directory drafts. Supporting
 * drafts (supplements inside a draft folder) and the draft root's README
 * aren't posts.
 */
export function previewableDrafts(
  discovery: DraftContentDiscovery = new DraftContentDiscovery()
): DraftDocument[] {
  return discovery
    .discover()
    .documents.filter(
      (draft) =>
        draft.kind !== "supporting-draft" &&
        !(
          draft.kind === "standalone-draft" &&
          basename(draft.sourcePath).toLowerCase() === "readme.md"
        )
    );
}

/** Render documents for every previewable draft. */
export function discoverDraftPreviewDocuments(
  discovery: DraftContentDiscovery = new DraftContentDiscovery()
): ContentDocument[] {
  const parser = new FrontmatterParser("draft");

  return previewableDrafts(discovery).map((draft) => {
    const { metadata } = parser.parse(
      readFileSync(draft.sourcePath, "utf-8"),
      draft.sourcePath
    );
    const outputPath = `${DRAFT_PREVIEW_PREFIX}/${draftSlug(draft)}.html`;

    return {
      sourcePath: draft.sourcePath,
      outputPath,
      publicUrl: `/${outputPath}`,
      kind: "standalone-post",
      metadata: {
        ...metadata,
        title: metadata.title || `Draft: ${draftSlug(draft)}`,
        isBlogPost: true,
      },
    };
  });
}
