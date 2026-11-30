/**
 * Preview drafts in the dev server.
 *
 * Usage:
 *   npm run preview:draft                 # every draft, under /drafts/
 *   npm run preview:draft -- <name>       # also opens that draft in the browser
 *
 * <name> is a draft's file name without .md, or its folder name for a
 * directory draft. Drafts render with the blog post layout, reload on save,
 * and stay out of the blog index. `npm run build` never renders drafts.
 */
import { createServer } from "vite";
import {
  DRAFT_PREVIEW_ENV,
  DRAFT_PREVIEW_PREFIX,
  draftSlug,
  previewableDrafts,
} from "../source/builder/draft-preview.js";

process.env[DRAFT_PREVIEW_ENV] = "1";

const slugs = previewableDrafts().map(draftSlug);

const requested = process.argv[2]?.replace(/\.md$/, "");
if (requested && !slugs.includes(requested)) {
  console.error(`No draft named "${requested}". Drafts: ${slugs.join(", ")}`);
  process.exit(1);
}

const server = await createServer({
  configFile: "vite.config.ts",
  server: requested
    ? { open: `/${DRAFT_PREVIEW_PREFIX}/${requested}.html` }
    : {},
});
await server.listen();
server.printUrls();

const base = server.resolvedUrls?.local[0] ?? "http://localhost:3000/";
console.log("\n  Drafts:");
for (const slug of slugs) {
  console.log(`  ${new URL(`${DRAFT_PREVIEW_PREFIX}/${slug}.html`, base)}`);
}
