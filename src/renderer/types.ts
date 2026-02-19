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
} from "../parser/types.js";

export interface TemplateSet {
  extension: ".md" | ".mdx";
  page(file: DoxygenFile, renderedSections: string): string;
  classPage(cls: DoxygenClassCompound, renderedSections: string, ctx: RenderContext): string;
  namespacePage(ns: DoxygenNamespaceCompound, renderedSections: string, ctx: RenderContext): string;
  function(fn: DoxygenFunction, ctx: RenderContext): string;
  enum(en: DoxygenEnum, ctx: RenderContext): string;
  struct(st: DoxygenStruct, ctx: RenderContext): string;
  macro(mac: DoxygenMacro, ctx: RenderContext): string;
  typedef(td: DoxygenTypedef, ctx: RenderContext): string;
  variable(v: DoxygenVariable, ctx: RenderContext): string;
  friend(f: DoxygenFriend, ctx: RenderContext): string;
  groupPage(group: DoxygenGroupCompound, renderedSections: string, ctx: RenderContext): string;
  docsPage(page: DoxygenPageCompound): string;
  symbolRef(ref: SymbolRef, displayText?: string): string;
  sectionHeading(title: string, level: number): string;
  anchor(id: string): string;
}

export interface RenderContext {
  file: DoxygenFile;
  index: SymbolIndex;
  urlPrefix: string;
}

export interface RenderConfig {
  urlPrefix: string;
  preset?: string;
}

export interface RenderedFile {
  path: string;
  content: string;
}

export interface RenderedOutput {
  files: RenderedFile[];
}
