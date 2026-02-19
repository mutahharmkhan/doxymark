import type { ParseResult, DoxygenFile } from "../parser/types.js";
import type {
  TemplateSet,
  RenderContext,
  RenderConfig,
  RenderedOutput,
  RenderedFile,
} from "./types.js";

export function render(
  parseResult: ParseResult,
  templates: TemplateSet,
  config: RenderConfig,
): RenderedOutput {
  const files: RenderedFile[] = [];

  for (const file of parseResult.files) {
    const rendered = renderFile(file, templates, parseResult, config);
    if (rendered) {
      files.push(rendered);
    }
  }

  return { files };
}

function renderFile(
  file: DoxygenFile,
  templates: TemplateSet,
  parseResult: ParseResult,
  config: RenderConfig,
): RenderedFile | null {
  const ctx: RenderContext = {
    file,
    index: parseResult.index,
    urlPrefix: config.urlPrefix,
  };

  const sections: string[] = [];

  // Functions
  if (file.functions.length > 0) {
    sections.push(templates.sectionHeading("Functions", 2));
    sections.push("");
    for (const fn of file.functions) {
      sections.push(templates.function(fn, ctx));
    }
  }

  // Enums
  if (file.enums.length > 0) {
    sections.push(templates.sectionHeading("Enums", 2));
    sections.push("");
    for (const en of file.enums) {
      sections.push(templates.enum(en, ctx));
    }
  }

  // Structs
  if (file.structs.length > 0) {
    sections.push(templates.sectionHeading("Structs", 2));
    sections.push("");
    for (const st of file.structs) {
      sections.push(templates.struct(st, ctx));
    }
  }

  // Typedefs
  if (file.typedefs.length > 0) {
    sections.push(templates.sectionHeading("Typedefs", 2));
    sections.push("");
    for (const td of file.typedefs) {
      sections.push(templates.typedef(td, ctx));
    }
  }

  // Macros
  if (file.macros.length > 0) {
    sections.push(templates.sectionHeading("Macros", 2));
    sections.push("");
    for (const mac of file.macros) {
      sections.push(templates.macro(mac, ctx));
    }
  }

  // Variables
  if (file.variables.length > 0) {
    sections.push(templates.sectionHeading("Variables", 2));
    sections.push("");
    for (const v of file.variables) {
      sections.push(templates.variable(v, ctx));
    }
  }

  // Skip empty files
  if (sections.length === 0) return null;

  const renderedSections = sections.join("\n");
  const content = templates.page(file, renderedSections);

  // Derive output path from file path
  const pagePath = filePathToPagePath(file.path);
  const path = pagePath + templates.extension;

  return { path, content };
}

function filePathToPagePath(filePath: string): string {
  return filePath.replace(/\./g, "_").replace(/\//g, "/");
}
