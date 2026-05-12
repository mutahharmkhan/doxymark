import type {
  DoxygenFile,
  DoxygenFunction,
  DoxygenEnum,
  DoxygenStruct,
  DoxygenMacro,
  DoxygenTypedef,
  DoxygenVariable,
  DoxygenClassCompound,
  DoxygenNamespaceCompound,
  DoxygenGroupCompound,
  DoxygenPageCompound,
  DoxygenFriend,
  SymbolIndex,
  SymbolRef,
  IncludeRef,
  SourceLocation,
  MemberGroup,
} from "../parser/types.js";
import type { AnalysisResult, TypeUsageEntry } from "../analyzer/types.js";

export interface DirectoryEntry {
  fileName: string;
  title: string;
  kind: string;
  /** True if this entry represents a subdirectory rather than a leaf file */
  isDirectory?: boolean;
}

export interface ApiCounts {
  functions: number;
  enums: number;
  structs: number;
  typedefs: number;
  macros: number;
  variables: number;
}

export interface DirectoryIndexEntry {
  fileName: string;
  title: string;
  kind: string;
  brief: string;
  counts: ApiCounts;
  /** True if this entry represents a subdirectory rather than a leaf file */
  isDirectory?: boolean;
}

export interface TemplateSet {
  extension: ".md" | ".mdx";
  page(file: DoxygenFile, renderedSections: string): string;
  classPage(cls: DoxygenClassCompound, renderedSections: string, ctx: RenderContext): string;
  namespacePage(ns: DoxygenNamespaceCompound, renderedSections: string, ctx: RenderContext): string;
  function(this: TemplateSet, fn: DoxygenFunction, ctx: RenderContext): string;
  enum(this: TemplateSet, en: DoxygenEnum, ctx: RenderContext): string;
  struct(this: TemplateSet, st: DoxygenStruct, ctx: RenderContext): string;
  macro(this: TemplateSet, mac: DoxygenMacro, ctx: RenderContext): string;
  typedef(this: TemplateSet, td: DoxygenTypedef, ctx: RenderContext): string;
  variable(this: TemplateSet, v: DoxygenVariable, ctx: RenderContext): string;
  friend(this: TemplateSet, f: DoxygenFriend, ctx: RenderContext): string;
  groupPage(group: DoxygenGroupCompound, renderedSections: string, ctx: RenderContext): string;
  docsPage(page: DoxygenPageCompound): string;
  symbolRef(ref: SymbolRef, displayText?: string): string;
  sectionHeading(title: string, level: number): string;
  anchor(id: string): string;
  includesList?(includes: IncludeRef[], includedby: IncludeRef[], transitiveIncludes?: Set<string>): string;
  memberGroupHeading?(group: MemberGroup): string;
  memberGroupStart?(group: MemberGroup): string;
  memberGroupEnd?(): string;
  memberWrapper?(kind: string, name: string, content: string, sourceInfo?: { file: string; line: number; url: string }): string;
  functionGroupTabs?(groups: FunctionGroup[], ctx: RenderContext): string;
  directoryMeta?(dirPath: string, entries: DirectoryEntry[], context?: DirectoryMetaContext): RenderedFile | null;
  apiSummary?(counts: ApiCounts): string;
  typeUsedBy?(typeName: string, entries: TypeUsageEntry[]): string;
  callbackSignature?(name: string, signature: string): string;
  relatedHeaders?(currentName: string, pairedPath: string, currentIsPrivate: boolean): string;
  sourceLink?(location: SourceLocation, baseUrl: string): string;
  /** Render a cross-reference link in description text. display is the visible text, path is the resolved page path with optional #anchor. */
  descriptionLink(display: string, path: string): string;
  directoryIndex?(dirPath: string, entries: DirectoryIndexEntry[], context?: DirectoryIndexContext): RenderedFile | null;
}

export interface RenderContext {
  file: DoxygenFile;
  index: SymbolIndex;
  analysis?: AnalysisResult;
}

export interface DirectoryIndexContext {
  introContent?: string;
  totalCounts?: ApiCounts;
}

export interface DirectoryMetaContext {
  /**
   * Display title to use for this directory when it matches a configured root.
   * Lets multi-root setups override the default capitalize(dirName) so that
   * top-level routes like "api" and "api-private" render as "API" and
   * "API Private" in navigation.
   */
  title?: string;
}

export interface RenderOptions {
  autoGroupFunctions?: boolean;
  sourceUrlBase?: string;
  /**
   * Per-root source URL bases keyed by the root's `name` (the same name passed
   * via `--root NAME=PATH`). When a member's location.file begins with a known
   * root prefix (e.g. "api/widgets/..."), the renderer strips that prefix and
   * uses the configured URL instead of `sourceUrlBase`. Lets multi-root setups
   * point publics and privates at different upstream paths in version control.
   */
  sourceUrlByRoot?: Record<string, string>;
  /**
   * When true, suppress the top-level `index.mdx` and `meta.json` that would
   * otherwise be written at the output root. Used when the caller manages
   * their own root navigation (e.g. multi-root setups that drop docs into a
   * pre-existing content tree with hand-written index/meta).
   */
  skipRootIndex?: boolean;
  /**
   * Per-root display title for the top-level `meta.json`, keyed by the root's
   * `name`. When `dirPath` exactly matches a key here, this title overrides
   * the default capitalize(dirName). Lets multi-root setups label routes as
   * "API" / "API Private" instead of "Api" / "Api-private".
   */
  titleByRoot?: Record<string, string>;
  rootIntroContent?: string;
}

export interface FunctionGroup {
  label: string;
  rendered: string[];
}

export interface RenderedFile {
  path: string;
  content: string;
}

export interface RenderedOutput {
  files: RenderedFile[];
}
