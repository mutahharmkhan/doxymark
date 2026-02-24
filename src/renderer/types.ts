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
  MemberGroup,
} from "../parser/types.js";

export interface DirectoryEntry {
  fileName: string;
  title: string;
  kind: string;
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
  includesList?(includes: IncludeRef[], includedby: IncludeRef[]): string;
  memberGroupHeading?(group: MemberGroup): string;
  directoryMeta?(dirPath: string, entries: DirectoryEntry[]): RenderedFile | null;
}

export interface RenderContext {
  file: DoxygenFile;
  index: SymbolIndex;
}

export interface RenderedFile {
  path: string;
  content: string;
}

export interface RenderedOutput {
  files: RenderedFile[];
}
