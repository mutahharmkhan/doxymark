export { parse } from "./parser/index.js";
export type {
  ParseResult,
  SymbolIndex,
  SymbolIndexEntry,
  DoxygenFile,
  DoxygenFunction,
  DoxygenEnum,
  DoxygenStruct,
  DoxygenTypedef,
  DoxygenMacro,
  DoxygenVariable,
  Param,
  TypeRef,
  SymbolRef,
  EnumValue,
  StructMember,
} from "./parser/types.js";
export type {
  TemplateSet,
  RenderContext,
  RenderConfig,
  RenderedOutput,
  RenderedFile,
} from "./renderer/types.js";
export { render } from "./renderer/renderer.js";
export { markdownTemplates } from "./renderer/templates/markdown.js";
export { fumadocsPreset } from "./renderer/presets/fumadocs.js";
