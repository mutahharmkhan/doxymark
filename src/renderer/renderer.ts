import type {
  ParseResult,
  DoxygenFile,
  DoxygenCompound,
  DoxygenFunction,
  DoxygenEnum,
  DoxygenStruct,
  DoxygenTypedef,
  DoxygenMacro,
  DoxygenVariable,
  DoxygenClassCompound,
  DoxygenNamespaceCompound,
  DoxygenGroupCompound,
  DoxygenPageCompound,
} from "../parser/types.js";
import { filePathToPagePath } from "../parser/utils.js";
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
    default: {
      const _exhaustive: never = compound;
      return null;
    }
  }
}

// ── Shared section rendering ──

interface SectionSpec<T> {
  title: string;
  items: T[];
  render: (item: T, ctx: RenderContext) => string;
}

function renderMemberSections(
  templates: TemplateSet,
  ctx: RenderContext,
  members: {
    functions: DoxygenFunction[];
    enums: DoxygenEnum[];
    structs: DoxygenStruct[];
    typedefs: DoxygenTypedef[];
    macros?: DoxygenMacro[];
    variables: DoxygenVariable[];
  },
  titlePrefix?: string,
): string[] {
  const p = titlePrefix ? `${titlePrefix} ` : "";
  const specs: SectionSpec<unknown>[] = [
    { title: `${p}Functions`, items: members.functions, render: (fn, c) => templates.function(fn as DoxygenFunction, c) },
    { title: `${p}Enums`, items: members.enums, render: (en, c) => templates.enum(en as DoxygenEnum, c) },
    { title: `${p}Structs`, items: members.structs, render: (st, c) => templates.struct(st as DoxygenStruct, c) },
    { title: `${p}Typedefs`, items: members.typedefs, render: (td, c) => templates.typedef(td as DoxygenTypedef, c) },
  ];

  if (members.macros) {
    specs.push({ title: `${p}Macros`, items: members.macros, render: (mac, c) => templates.macro(mac as DoxygenMacro, c) });
  }

  specs.push({ title: `${p}${titlePrefix ? "Members" : "Variables"}`, items: members.variables, render: (v, c) => templates.variable(v as DoxygenVariable, c) });

  const sections: string[] = [];
  for (const spec of specs) {
    if (spec.items.length > 0) {
      sections.push(templates.sectionHeading(spec.title, 2));
      sections.push("");
      for (const item of spec.items) {
        sections.push(spec.render(item, ctx));
      }
    }
  }
  return sections;
}

// ── Individual compound renderers ──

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

  const sections = renderMemberSections(templates, ctx, file);

  if (sections.length === 0) return null;

  const renderedSections = sections.join("\n");
  const content = templates.page(file, renderedSections);
  const pagePath = filePathToPagePath(file.path);
  const path = pagePath + templates.extension;

  return { path, content };
}

function makeCtx(
  compound: { name: string; compoundId: string; path: string; brief: string; description: string },
  parseResult: ParseResult,
  config: RenderConfig,
): RenderContext {
  return {
    file: {
      kind: "file",
      name: compound.name,
      compoundId: compound.compoundId,
      path: compound.path,
      brief: compound.brief,
      description: compound.description,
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
}

function renderClass(
  cls: DoxygenClassCompound,
  templates: TemplateSet,
  parseResult: ParseResult,
  config: RenderConfig,
): RenderedFile | null {
  const ctx = makeCtx(cls, parseResult, config);

  const sections: string[] = [];

  for (const section of cls.accessSections) {
    const accessLabel =
      section.access.charAt(0).toUpperCase() + section.access.slice(1);

    const memberSections = renderMemberSections(
      templates,
      ctx,
      { functions: section.functions, enums: section.enums, structs: [], typedefs: section.typedefs, variables: section.variables },
      accessLabel,
    );
    sections.push(...memberSections);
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
  const pagePath = filePathToPagePath(cls.path);
  const path = pagePath + templates.extension;

  return { path, content };
}

function renderNamespace(
  ns: DoxygenNamespaceCompound,
  templates: TemplateSet,
  parseResult: ParseResult,
  config: RenderConfig,
): RenderedFile | null {
  const ctx = makeCtx(ns, parseResult, config);

  const sections = renderMemberSections(templates, ctx, ns);

  if (sections.length === 0) return null;

  const renderedSections = sections.join("\n");
  const content = templates.namespacePage(ns, renderedSections, ctx);
  const pagePath = filePathToPagePath(ns.path);
  const path = pagePath + templates.extension;

  return { path, content };
}

function renderGroup(
  group: DoxygenGroupCompound,
  templates: TemplateSet,
  parseResult: ParseResult,
  config: RenderConfig,
): RenderedFile | null {
  const ctx = makeCtx(group, parseResult, config);

  const sections = renderMemberSections(templates, ctx, group);

  // Groups can have empty sections (only subgroups) — still render
  const renderedSections = sections.join("\n");
  const content = templates.groupPage(group, renderedSections, ctx);
  const pagePath = filePathToPagePath(group.path);
  const path = pagePath + templates.extension;

  return { path, content };
}

function renderPage(
  page: DoxygenPageCompound,
  templates: TemplateSet,
): RenderedFile {
  const content = templates.docsPage(page);
  const pagePath = filePathToPagePath(page.path);
  const path = pagePath + templates.extension;
  return { path, content };
}
