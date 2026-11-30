/**
 * Builder Modules Barrel Export
 * Convenience exports for all builder modules
 */

// HTML utilities
export * from "./html-utils.js";

// Citation processing
export {
  CitationProcessor,
  type Citation,
  type CitationUsage,
  type CitationProcessingResult,
  type CitationLink,
  type CitationBackReference,
  type CitationDisplay,
} from "./citation-processor.js";

// Frontmatter parsing
export {
  FrontmatterParser,
  type SeriesInfo,
  type FrontmatterData,
  type FrontmatterParseResult,
  type CareerFrontmatter,
} from "./frontmatter-parser.js";

// Markdown rendering
export {
  MarkdownRenderer,
  type MarkdownRendererOptions,
  type MarkdownRenderContext,
} from "./markdown-renderer.js";

// Content preprocessing
export {
  ContentPreprocessor,
  BlockComponentError,
} from "./content-preprocessor.js";

// Content discovery
export {
  ContentDiscovery,
  type ContentDocument,
  type ContentDocumentKind,
  type ContentDiscoveryResult,
  type MediaAsset,
} from "./content-discovery.js";

// Typed content graph
export {
  buildContentGraph,
  type ContentGraph,
  type ContentGraphPost,
} from "./content-graph.js";

// Local document link resolver
export {
  createLocalDocumentLinkIndex,
  resolveLocalDocumentLink,
  resolveLocalMediaSource,
  type LocalDocumentLinkIndex,
  type LocalDocumentLinkIndexEntry,
  type ResolveLocalDocumentLinkInput,
  type ResolveLocalDocumentLinkResult,
  type ResolveLocalMediaSourceInput,
} from "./local-document-link-resolver.js";

// Blog manifest
export {
  BlogManifestBuilder,
  type BlogPostManifestEntry,
  type SupplementManifestEntry,
  type TagWithCount,
  type BlogManifest,
} from "./blog-manifest.js";

// AST template renderer
export {
  HtmlAstRenderer,
  type HtmlAstNode,
  type HtmlAstOrigin,
  type HtmlAstPageRenderOptions,
  type HtmlAstRenderOptions,
  type HtmlAstRenderResult,
  type HtmlAstSource,
} from "./html-ast-renderer.js";
