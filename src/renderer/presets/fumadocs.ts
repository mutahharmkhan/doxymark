import type {
  DoxygenFile,
  DoxygenClassCompound,
  DoxygenNamespaceCompound,
  DoxygenGroupCompound,
  DoxygenPageCompound,
  SymbolRef,
} from "../../parser/types.js";
import type { TemplateSet, RenderContext } from "../types.js";
import { markdownTemplates, renderAdditionalSections, renderDescription } from "../templates/markdown.js";

/**
 * Fumadocs preset — overrides only what's needed for MDX output.
 * Everything else falls through to the default markdown templates.
 */
export const fumadocsPreset: TemplateSet = {
  ...markdownTemplates,

  extension: ".mdx",

  page(file: DoxygenFile, renderedSections: string): string {
    const parts: string[] = [];
    parts.push("---");
    parts.push(`title: ${file.name}`);
    parts.push(`description: API reference for ${file.name}`);
    parts.push("---");
    parts.push("");

    const brief = file.brief;
    const description = file.description;
    if (brief) {
      parts.push(brief);
      parts.push("");
    }
    if (description && description !== brief) {
      parts.push(description);
      parts.push("");
    }

    parts.push(renderedSections);

    return parts.join("\n");
  },

  classPage(cls: DoxygenClassCompound, renderedSections: string, ctx: RenderContext): string {
    const parts: string[] = [];
    parts.push("---");
    parts.push(`title: ${cls.name}`);
    parts.push(`description: API reference for class ${cls.name}`);
    parts.push("---");
    parts.push("");

    // Template params
    if (cls.templateParams && cls.templateParams.length > 0) {
      const tpStr = cls.templateParams
        .map((tp) => `${tp.type.text} ${tp.name}`.trim())
        .join(", ");
      parts.push("```cpp");
      parts.push(`template <${tpStr}>`);
      parts.push(`class ${cls.name}`);
      parts.push("```");
      parts.push("");
    }

    const desc = renderDescription(cls.brief, cls.description);
    if (desc) {
      parts.push(desc);
      parts.push("");
    }

    if (cls.baseClasses.length > 0) {
      const bases = cls.baseClasses.map((bc) => {
        const virt = bc.virtual ? "virtual " : "";
        const entry = bc.name ? ctx.index[bc.name] : undefined;
        const nameStr = entry
          ? `[${bc.name}](${entry.path}#${entry.anchor})`
          : bc.name;
        return `${virt}${bc.protection} ${nameStr}`;
      });
      parts.push(`**Inherits from:** ${bases.join(", ")}`);
      parts.push("");
    }

    if (cls.derivedClasses.length > 0) {
      const derived = cls.derivedClasses.map((dc) => {
        const entry = dc.name ? ctx.index[dc.name] : undefined;
        return entry
          ? `[${dc.name}](${entry.path}#${entry.anchor})`
          : dc.name;
      });
      parts.push(`**Derived classes:** ${derived.join(", ")}`);
      parts.push("");
    }

    renderAdditionalSections(cls.additionalSections, parts);

    parts.push(renderedSections);

    return parts.join("\n");
  },

  namespacePage(ns: DoxygenNamespaceCompound, renderedSections: string, ctx: RenderContext): string {
    const parts: string[] = [];
    parts.push("---");
    parts.push(`title: ${ns.name}`);
    parts.push(`description: API reference for namespace ${ns.name}`);
    parts.push("---");
    parts.push("");

    const desc = renderDescription(ns.brief, ns.description);
    if (desc) {
      parts.push(desc);
      parts.push("");
    }

    if (ns.namespaces.length > 0) {
      parts.push("**Nested namespaces:** " + ns.namespaces.join(", "));
      parts.push("");
    }

    renderAdditionalSections(ns.additionalSections, parts);

    parts.push(renderedSections);

    return parts.join("\n");
  },

  groupPage(group: DoxygenGroupCompound, renderedSections: string, ctx: RenderContext): string {
    const parts: string[] = [];
    parts.push("---");
    parts.push(`title: ${group.title}`);
    parts.push(`description: API reference for group ${group.title}`);
    parts.push("---");
    parts.push("");

    const desc = renderDescription(group.brief, group.description);
    if (desc) {
      parts.push(desc);
      parts.push("");
    }

    if (group.innerGroups.length > 0) {
      parts.push("**Subgroups:** " + group.innerGroups.join(", "));
      parts.push("");
    }

    renderAdditionalSections(group.additionalSections, parts);

    parts.push(renderedSections);

    return parts.join("\n");
  },

  docsPage(page: DoxygenPageCompound): string {
    const parts: string[] = [];
    parts.push("---");
    parts.push(`title: ${page.title}`);
    parts.push(`description: ${page.brief || page.title}`);
    parts.push("---");
    parts.push("");

    const desc = renderDescription(page.brief, page.description);
    if (desc) {
      parts.push(desc);
      parts.push("");
    }

    return parts.join("\n");
  },

  symbolRef(ref: SymbolRef, displayText?: string): string {
    return `<ApiLink name="${ref.name}" />`;
  },

  anchor(id: string): string {
    return `{#${id}}`;
  },
};
