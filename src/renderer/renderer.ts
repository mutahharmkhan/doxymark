import type {
  ParseResult,
  DoxygenFile,
  DoxygenCompound,
  DoxygenClassCompound,
  DoxygenNamespaceCompound,
  DoxygenGroupCompound,
  DoxygenPageCompound,
} from "../parser/types.js";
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

  const compounds = parseResult.compounds ?? parseResult.files;

  for (const compound of compounds) {
    const rendered = renderCompound(compound, templates, parseResult, config);
    if (rendered) {
      files.push(rendered);
    }
  }

  return { files };
}

function renderCompound(
  compound: DoxygenCompound,
  templates: TemplateSet,
  parseResult: ParseResult,
  config: RenderConfig,
): RenderedFile | null {
  switch (compound.kind) {
    case "file":
      return renderFile(compound, templates, parseResult, config);
    case "class":
      return renderClass(compound, templates, parseResult, config);
    case "namespace":
      return renderNamespace(compound, templates, parseResult, config);
    case "group":
      return renderGroup(compound, templates, parseResult, config);
    case "page":
      return renderPage(compound, templates);
  }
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

  if (file.functions.length > 0) {
    sections.push(templates.sectionHeading("Functions", 2));
    sections.push("");
    for (const fn of file.functions) {
      sections.push(templates.function(fn, ctx));
    }
  }

  if (file.enums.length > 0) {
    sections.push(templates.sectionHeading("Enums", 2));
    sections.push("");
    for (const en of file.enums) {
      sections.push(templates.enum(en, ctx));
    }
  }

  if (file.structs.length > 0) {
    sections.push(templates.sectionHeading("Structs", 2));
    sections.push("");
    for (const st of file.structs) {
      sections.push(templates.struct(st, ctx));
    }
  }

  if (file.typedefs.length > 0) {
    sections.push(templates.sectionHeading("Typedefs", 2));
    sections.push("");
    for (const td of file.typedefs) {
      sections.push(templates.typedef(td, ctx));
    }
  }

  if (file.macros.length > 0) {
    sections.push(templates.sectionHeading("Macros", 2));
    sections.push("");
    for (const mac of file.macros) {
      sections.push(templates.macro(mac, ctx));
    }
  }

  if (file.variables.length > 0) {
    sections.push(templates.sectionHeading("Variables", 2));
    sections.push("");
    for (const v of file.variables) {
      sections.push(templates.variable(v, ctx));
    }
  }

  if (sections.length === 0) return null;

  const renderedSections = sections.join("\n");
  const content = templates.page(file, renderedSections);
  const pagePath = pathToPagePath(file.path);
  const path = pagePath + templates.extension;

  return { path, content };
}

function renderClass(
  cls: DoxygenClassCompound,
  templates: TemplateSet,
  parseResult: ParseResult,
  config: RenderConfig,
): RenderedFile | null {
  // Create a synthetic file-like context for the render context
  const ctx: RenderContext = {
    file: {
      kind: "file",
      name: cls.name,
      compoundId: cls.compoundId,
      path: cls.path,
      brief: cls.brief,
      description: cls.description,
      functions: [],
      enums: [],
      structs: [],
      typedefs: [],
      macros: [],
      variables: [],
    },
    index: parseResult.index,
    urlPrefix: config.urlPrefix,
  };

  const sections: string[] = [];

  for (const section of cls.accessSections) {
    const accessLabel =
      section.access.charAt(0).toUpperCase() + section.access.slice(1);

    if (section.functions.length > 0) {
      sections.push(
        templates.sectionHeading(`${accessLabel} Methods`, 2),
      );
      sections.push("");
      for (const fn of section.functions) {
        sections.push(templates.function(fn, ctx));
      }
    }

    if (section.enums.length > 0) {
      sections.push(
        templates.sectionHeading(`${accessLabel} Enums`, 2),
      );
      sections.push("");
      for (const en of section.enums) {
        sections.push(templates.enum(en, ctx));
      }
    }

    if (section.typedefs.length > 0) {
      sections.push(
        templates.sectionHeading(`${accessLabel} Typedefs`, 2),
      );
      sections.push("");
      for (const td of section.typedefs) {
        sections.push(templates.typedef(td, ctx));
      }
    }

    if (section.variables.length > 0) {
      sections.push(
        templates.sectionHeading(`${accessLabel} Members`, 2),
      );
      sections.push("");
      for (const v of section.variables) {
        sections.push(templates.variable(v, ctx));
      }
    }
  }

  if (cls.friends.length > 0) {
    sections.push(templates.sectionHeading("Friends", 2));
    sections.push("");
    for (const f of cls.friends) {
      sections.push(templates.friend(f, ctx));
    }
  }

  if (sections.length === 0) return null;

  const renderedSections = sections.join("\n");
  const content = templates.classPage(cls, renderedSections, ctx);
  const pagePath = pathToPagePath(cls.path);
  const path = pagePath + templates.extension;

  return { path, content };
}

function renderNamespace(
  ns: DoxygenNamespaceCompound,
  templates: TemplateSet,
  parseResult: ParseResult,
  config: RenderConfig,
): RenderedFile | null {
  const ctx: RenderContext = {
    file: {
      kind: "file",
      name: ns.name,
      compoundId: ns.compoundId,
      path: ns.path,
      brief: ns.brief,
      description: ns.description,
      functions: ns.functions,
      enums: ns.enums,
      structs: ns.structs,
      typedefs: ns.typedefs,
      macros: [],
      variables: ns.variables,
    },
    index: parseResult.index,
    urlPrefix: config.urlPrefix,
  };

  const sections: string[] = [];

  if (ns.functions.length > 0) {
    sections.push(templates.sectionHeading("Functions", 2));
    sections.push("");
    for (const fn of ns.functions) {
      sections.push(templates.function(fn, ctx));
    }
  }

  if (ns.enums.length > 0) {
    sections.push(templates.sectionHeading("Enums", 2));
    sections.push("");
    for (const en of ns.enums) {
      sections.push(templates.enum(en, ctx));
    }
  }

  if (ns.structs.length > 0) {
    sections.push(templates.sectionHeading("Structs", 2));
    sections.push("");
    for (const st of ns.structs) {
      sections.push(templates.struct(st, ctx));
    }
  }

  if (ns.typedefs.length > 0) {
    sections.push(templates.sectionHeading("Typedefs", 2));
    sections.push("");
    for (const td of ns.typedefs) {
      sections.push(templates.typedef(td, ctx));
    }
  }

  if (ns.variables.length > 0) {
    sections.push(templates.sectionHeading("Variables", 2));
    sections.push("");
    for (const v of ns.variables) {
      sections.push(templates.variable(v, ctx));
    }
  }

  if (sections.length === 0) return null;

  const renderedSections = sections.join("\n");
  const content = templates.namespacePage(ns, renderedSections, ctx);
  const pagePath = pathToPagePath(ns.path);
  const path = pagePath + templates.extension;

  return { path, content };
}

function renderGroup(
  group: DoxygenGroupCompound,
  templates: TemplateSet,
  parseResult: ParseResult,
  config: RenderConfig,
): RenderedFile | null {
  const ctx: RenderContext = {
    file: {
      kind: "file",
      name: group.name,
      compoundId: group.compoundId,
      path: group.path,
      brief: group.brief,
      description: group.description,
      functions: group.functions,
      enums: group.enums,
      structs: group.structs,
      typedefs: group.typedefs,
      macros: group.macros,
      variables: group.variables,
    },
    index: parseResult.index,
    urlPrefix: config.urlPrefix,
  };

  const sections: string[] = [];

  if (group.functions.length > 0) {
    sections.push(templates.sectionHeading("Functions", 2));
    sections.push("");
    for (const fn of group.functions) {
      sections.push(templates.function(fn, ctx));
    }
  }

  if (group.enums.length > 0) {
    sections.push(templates.sectionHeading("Enums", 2));
    sections.push("");
    for (const en of group.enums) {
      sections.push(templates.enum(en, ctx));
    }
  }

  if (group.structs.length > 0) {
    sections.push(templates.sectionHeading("Structs", 2));
    sections.push("");
    for (const st of group.structs) {
      sections.push(templates.struct(st, ctx));
    }
  }

  if (group.typedefs.length > 0) {
    sections.push(templates.sectionHeading("Typedefs", 2));
    sections.push("");
    for (const td of group.typedefs) {
      sections.push(templates.typedef(td, ctx));
    }
  }

  if (group.macros.length > 0) {
    sections.push(templates.sectionHeading("Macros", 2));
    sections.push("");
    for (const mac of group.macros) {
      sections.push(templates.macro(mac, ctx));
    }
  }

  if (group.variables.length > 0) {
    sections.push(templates.sectionHeading("Variables", 2));
    sections.push("");
    for (const v of group.variables) {
      sections.push(templates.variable(v, ctx));
    }
  }

  // Groups can have empty sections (only subgroups) — still render
  const renderedSections = sections.join("\n");
  const content = templates.groupPage(group, renderedSections, ctx);
  const pagePath = pathToPagePath(group.path);
  const path = pagePath + templates.extension;

  return { path, content };
}

function renderPage(
  page: DoxygenPageCompound,
  templates: TemplateSet,
): RenderedFile {
  const content = templates.docsPage(page);
  const pagePath = pathToPagePath(page.path);
  const path = pagePath + templates.extension;
  return { path, content };
}

function pathToPagePath(filePath: string): string {
  return filePath.replace(/\./g, "_").replace(/\//g, "/");
}
