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
  MemberGroup,
} from "../parser/types.js";
import { filePathToPagePath } from "../parser/utils.js";
import type {
  TemplateSet,
  RenderContext,
  RenderedOutput,
  RenderedFile,
  DirectoryEntry,
} from "./types.js";

function resolveAnchors(content: string, templates: TemplateSet): string {
  return content.replace(/\{\{dxanchor:([^}]+)\}\}/g, (_, id) => templates.anchor(id));
}

export function render(
  parseResult: ParseResult,
  templates: TemplateSet,
): RenderedOutput {
  const files: RenderedFile[] = [];
  const compoundFiles: { compound: DoxygenCompound; path: string }[] = [];

  const compounds = parseResult.compounds ?? parseResult.files;

  for (const compound of compounds) {
    const rendered = renderCompound(compound, templates, parseResult);
    if (rendered) {
      rendered.content = resolveAnchors(rendered.content, templates);
      files.push(rendered);
      compoundFiles.push({ compound, path: rendered.path });
    }
  }

  // Post-pass: generate directory metadata if the template supports it
  if (templates.directoryMeta) {
    const dirMap = new Map<string, DirectoryEntry[]>();

    for (const { compound, path } of compoundFiles) {
      const lastSlash = path.lastIndexOf("/");
      const dirPath = lastSlash >= 0 ? path.substring(0, lastSlash) : ".";
      const fileNameWithExt = lastSlash >= 0 ? path.substring(lastSlash + 1) : path;
      const dotIdx = fileNameWithExt.lastIndexOf(".");
      const fileName = dotIdx >= 0 ? fileNameWithExt.substring(0, dotIdx) : fileNameWithExt;

      const title = getCompoundTitle(compound);

      if (!dirMap.has(dirPath)) {
        dirMap.set(dirPath, []);
      }
      dirMap.get(dirPath)!.push({ fileName, title, kind: compound.kind });
    }

    for (const [dirPath, entries] of dirMap) {
      const metaFile = templates.directoryMeta(dirPath, entries);
      if (metaFile) {
        files.push(metaFile);
      }
    }
  }

  return { files };
}

function getCompoundTitle(compound: DoxygenCompound): string {
  switch (compound.kind) {
    case "file":
    case "class":
    case "namespace":
      return compound.name;
    case "group":
    case "page":
      return compound.title;
  }
}

function renderCompound(
  compound: DoxygenCompound,
  templates: TemplateSet,
  parseResult: ParseResult,
): RenderedFile | null {
  switch (compound.kind) {
    case "file":
      return renderFile(compound, templates, parseResult);
    case "class":
      return renderClass(compound, templates, parseResult);
    case "namespace":
      return renderNamespace(compound, templates, parseResult);
    case "group":
      return renderGroup(compound, templates, parseResult);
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

/**
 * Render member sections, with optional member group support.
 * If members have group tags and the template supports memberGroupHeading,
 * renders grouped members under group headings first, then ungrouped members
 * in the standard category sections.
 */
function renderMemberSectionsWithGroups(
  templates: TemplateSet,
  ctx: RenderContext,
  members: {
    functions: DoxygenFunction[];
    enums: DoxygenEnum[];
    structs: DoxygenStruct[];
    typedefs: DoxygenTypedef[];
    macros?: DoxygenMacro[];
    variables: DoxygenVariable[];
    memberGroups?: MemberGroup[];
  },
): string[] {
  const groups = members.memberGroups ?? [];

  // If no groups or template doesn't support group headings, use standard rendering
  if (groups.length === 0 || !templates.memberGroupHeading) {
    return renderMemberSections(templates, ctx, members);
  }

  const sections: string[] = [];

  // Render grouped members first
  for (const group of groups) {
    const groupFns = members.functions.filter(m => m.group === group.header);
    const groupEnums = members.enums.filter(m => m.group === group.header);
    const groupStructs = members.structs.filter(m => m.group === group.header);
    const groupTypedefs = members.typedefs.filter(m => m.group === group.header);
    const groupMacros = members.macros?.filter(m => m.group === group.header);
    const groupVars = members.variables.filter(m => m.group === group.header);

    const hasMembers = groupFns.length > 0 || groupEnums.length > 0 ||
      groupStructs.length > 0 || groupTypedefs.length > 0 ||
      (groupMacros?.length ?? 0) > 0 || groupVars.length > 0;

    if (hasMembers) {
      sections.push(templates.memberGroupHeading(group));
      sections.push("");
      const groupSections = renderMemberSections(templates, ctx, {
        functions: groupFns,
        enums: groupEnums,
        structs: groupStructs,
        typedefs: groupTypedefs,
        macros: groupMacros,
        variables: groupVars,
      });
      sections.push(...groupSections);
    }
  }

  // Render ungrouped members
  const ungroupedFns = members.functions.filter(m => !m.group);
  const ungroupedEnums = members.enums.filter(m => !m.group);
  const ungroupedStructs = members.structs.filter(m => !m.group);
  const ungroupedTypedefs = members.typedefs.filter(m => !m.group);
  const ungroupedMacros = members.macros?.filter(m => !m.group);
  const ungroupedVars = members.variables.filter(m => !m.group);

  const ungroupedSections = renderMemberSections(templates, ctx, {
    functions: ungroupedFns,
    enums: ungroupedEnums,
    structs: ungroupedStructs,
    typedefs: ungroupedTypedefs,
    macros: ungroupedMacros,
    variables: ungroupedVars,
  });
  sections.push(...ungroupedSections);

  return sections;
}

// ── Individual compound renderers ──

function renderFile(
  file: DoxygenFile,
  templates: TemplateSet,
  parseResult: ParseResult,
): RenderedFile | null {
  const ctx: RenderContext = {
    file,
    index: parseResult.index,
  };

  const sections: string[] = [];

  // Include dependency lists
  if (templates.includesList) {
    const includesSection = templates.includesList(file.includes, file.includedby);
    if (includesSection) {
      sections.push(includesSection);
    }
  }

  // Member group headings + grouped members, then ungrouped
  const memberSections = renderMemberSectionsWithGroups(templates, ctx, file);
  sections.push(...memberSections);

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
      includes: [],
      includedby: [],
      memberGroups: [],
    },
    index: parseResult.index,
  };
}

function renderClass(
  cls: DoxygenClassCompound,
  templates: TemplateSet,
  parseResult: ParseResult,
): RenderedFile | null {
  const ctx = makeCtx(cls, parseResult);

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
): RenderedFile | null {
  const ctx = makeCtx(ns, parseResult);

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
): RenderedFile | null {
  const ctx = makeCtx(group, parseResult);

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
