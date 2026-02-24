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
  SymbolRef,
  IncludeRef,
  MemberGroup,
} from "../../parser/types.js";
import type { TemplateSet, RenderContext, DirectoryEntry, RenderedFile } from "../types.js";
import {
  markdownTemplates,
  renderDescription,
  formatTypeRef,
  formatSignature,
  hasCppAttributes,
  renderMacroDefinition,
  cleanAnonymousTypes,
} from "../templates/markdown.js";

/** Quote a YAML value if it contains special characters. */
function yamlQuote(value: string): string {
  if (/[:#<>&*!|>{}'"\[\],@`]/.test(value) || value.startsWith("-") || value.startsWith("?")) {
    return `"${value.replace(/\\/g, "\\\\").replace(/"/g, '\\"')}"`;
  }
  return value;
}

/** Write YAML frontmatter block. */
function writeFrontmatter(parts: string[], title: string, description: string): void {
  parts.push("---");
  parts.push(`title: ${yamlQuote(title)}`);
  parts.push(`description: ${yamlQuote(description)}`);
  parts.push("---");
  parts.push("");
}

/** Capitalize first letter of a string. */
function capitalize(s: string): string {
  return s.charAt(0).toUpperCase() + s.slice(1);
}

/** Map Doxygen additional section kinds to Callout types. */
function calloutType(sectionKind: string): "info" | "warn" | "error" {
  switch (sectionKind) {
    case "attention":
    case "important":
      return "warn";
    default:
      return "info";
  }
}

/** Render a Callout component. */
function renderCallout(type: "info" | "warn" | "error", content: string): string {
  return `<Callout type="${type}">\n${content}\n</Callout>`;
}

/** Render additionalSections as Callout components. */
function renderCalloutSections(
  sections: Record<string, string[]>,
  parts: string[],
): void {
  for (const [key, values] of Object.entries(sections)) {
    const type = calloutType(key);
    for (const value of values) {
      parts.push(renderCallout(type, `**${capitalize(key)}:** ${value}`));
      parts.push("");
    }
  }
}

/**
 * Fumadocs preset — overrides page and member methods for MDX output
 * with Callout components and unsanitized table cells.
 */
export const fumadocsPreset: TemplateSet = {
  ...markdownTemplates,

  extension: ".mdx",

  page(file: DoxygenFile, renderedSections: string): string {
    const parts: string[] = [];
    writeFrontmatter(parts, file.name, `API reference for ${file.name}`);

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

  function(fn: DoxygenFunction, ctx: RenderContext): string {
    const parts: string[] = [];

    parts.push(this.anchor(fn.name));
    parts.push(`### ${fn.name}`);
    parts.push("");
    parts.push(hasCppAttributes(fn) ? "```cpp" : "```c");
    parts.push(formatSignature(fn));
    parts.push("```");
    parts.push("");

    const desc = renderDescription(fn.brief, fn.description);
    if (desc) {
      parts.push(desc);
      parts.push("");
    }

    if (fn.inbodyDescription) {
      parts.push(fn.inbodyDescription);
      parts.push("");
    }

    if (fn.params.length > 0) {
      parts.push("**Parameters:**");
      parts.push("");
      parts.push("| Name | Type | Description |");
      parts.push("|------|------|-------------|");
      for (const param of fn.params) {
        const isVariadic = param.name === "..." || (param.type.text === "..." && !param.name);
        if (isVariadic) {
          const desc = param.description || "";
          parts.push(`| \`...\` | | ${desc} |`);
          continue;
        }
        const dirPrefix = param.direction ? `[${param.direction}] ` : "";
        const typeText = formatTypeRef(param.type, this.symbolRef);
        const desc = param.description || "";
        parts.push(
          `| \`${dirPrefix}${param.name}\` | ${typeText} | ${desc} |`,
        );
      }
      parts.push("");
    }

    if (fn.templateParams && fn.templateParams.length > 0) {
      parts.push("**Template Parameters:**");
      parts.push("");
      parts.push("| Name | Type | Description |");
      parts.push("|------|------|-------------|");
      for (const tp of fn.templateParams) {
        parts.push(`| \`${tp.name}\` | \`${tp.type.text}\` | ${tp.description || ""} |`);
      }
      parts.push("");
    }

    if (fn.returnDescription && fn.returnType.text !== "void") {
      parts.push(
        `**Returns:** ${formatTypeRef(fn.returnType, this.symbolRef)} — ${fn.returnDescription}`,
      );
      parts.push("");
    }

    if (fn.retvalDescriptions.size > 0) {
      parts.push("**Return values:**");
      parts.push("");
      parts.push("| Value | Description |");
      parts.push("|-------|-------------|");
      for (const [val, desc] of fn.retvalDescriptions) {
        parts.push(`| \`${val}\` | ${desc} |`);
      }
      parts.push("");
    }

    if (fn.exceptions.size > 0) {
      parts.push("**Exceptions:**");
      parts.push("");
      parts.push("| Exception | Description |");
      parts.push("|-----------|-------------|");
      for (const [exc, desc] of fn.exceptions) {
        parts.push(`| \`${exc}\` | ${desc} |`);
      }
      parts.push("");
    }

    if (fn.notes.length > 0) {
      for (const note of fn.notes) {
        parts.push(renderCallout("info", note));
        parts.push("");
      }
    }

    if (fn.warnings.length > 0) {
      for (const warning of fn.warnings) {
        parts.push(renderCallout("warn", warning));
        parts.push("");
      }
    }

    if (fn.since) {
      parts.push(`**Since:** ${fn.since}`);
      parts.push("");
    }

    if (fn.deprecated) {
      parts.push(renderCallout("error", `**Deprecated:** ${fn.deprecated}`));
      parts.push("");
    }

    if (fn.seeAlso.length > 0) {
      parts.push("**See also:** " + fn.seeAlso.join(", "));
      parts.push("");
    }

    renderCalloutSections(fn.additionalSections, parts);

    parts.push("---");
    parts.push("");

    return parts.join("\n");
  },

  enum(en: DoxygenEnum, ctx: RenderContext): string {
    const parts: string[] = [];

    parts.push(this.anchor(en.name));
    parts.push(`### ${en.name}`);
    parts.push("");

    const desc = renderDescription(en.brief, en.description);
    if (desc) {
      parts.push(desc);
      parts.push("");
    }

    if (en.values.length > 0) {
      parts.push("| Value | Description |");
      parts.push("|-------|-------------|");
      for (const val of en.values) {
        const valDesc = val.brief || val.description || "";
        const initializer = val.initializer ? ` ${val.initializer}` : "";
        parts.push(`| \`${val.name}\`${initializer} | ${valDesc} |`);
      }
      parts.push("");
    }

    renderCalloutSections(en.additionalSections, parts);

    parts.push("---");
    parts.push("");

    return parts.join("\n");
  },

  struct(st: DoxygenStruct, ctx: RenderContext): string {
    const parts: string[] = [];

    parts.push(this.anchor(st.name));
    parts.push(`### ${st.name}`);
    parts.push("");

    const desc = renderDescription(st.brief, st.description);
    if (desc) {
      parts.push(desc);
      parts.push("");
    }

    if (st.members.length > 0) {
      parts.push("| Member | Type | Description |");
      parts.push("|--------|------|-------------|");
      for (const member of st.members) {
        const memberDesc = member.brief || member.description || "";
        const typeDisplay = member.argsstring
          ? `\`${cleanAnonymousTypes(member.type.text)}${member.argsstring}\``
          : formatTypeRef(member.type, this.symbolRef);
        parts.push(
          `| \`${member.name}\` | ${typeDisplay} | ${memberDesc} |`,
        );
      }
      parts.push("");
    }

    if (st.functions && st.functions.length > 0) {
      parts.push("**Methods:**");
      parts.push("");
      for (const fn of st.functions) {
        parts.push(this.function(fn, ctx));
      }
    }

    renderCalloutSections(st.additionalSections, parts);

    parts.push("---");
    parts.push("");

    return parts.join("\n");
  },

  macro(mac: DoxygenMacro, ctx: RenderContext): string {
    const parts: string[] = [];

    parts.push(this.anchor(mac.name));
    parts.push(`### ${mac.name}`);
    parts.push("");

    renderMacroDefinition(mac, parts);
    parts.push("");

    const desc = renderDescription(mac.brief, mac.description);
    if (desc) {
      parts.push(desc);
      parts.push("");
    }

    if (mac.params && mac.params.length > 0 && mac.paramDescriptions && mac.paramDescriptions.size > 0) {
      parts.push("**Parameters:**");
      parts.push("");
      parts.push("| Name | Description |");
      parts.push("|------|-------------|");
      for (const param of mac.params) {
        const paramDesc = mac.paramDescriptions.get(param);
        parts.push(`| \`${param}\` | ${paramDesc || ""} |`);
      }
      parts.push("");
    }

    if (mac.returnDescription) {
      parts.push(`**Returns:** ${mac.returnDescription}`);
      parts.push("");
    }

    if (mac.retvalDescriptions && mac.retvalDescriptions.size > 0) {
      parts.push("**Return values:**");
      parts.push("");
      parts.push("| Value | Description |");
      parts.push("|-------|-------------|");
      for (const [val, retvalDesc] of mac.retvalDescriptions) {
        parts.push(`| \`${val}\` | ${retvalDesc} |`);
      }
      parts.push("");
    }

    if (mac.notes && mac.notes.length > 0) {
      for (const note of mac.notes) {
        parts.push(renderCallout("info", note));
        parts.push("");
      }
    }

    if (mac.warnings && mac.warnings.length > 0) {
      for (const warning of mac.warnings) {
        parts.push(renderCallout("warn", warning));
        parts.push("");
      }
    }

    if (mac.since) {
      parts.push(`**Since:** ${mac.since}`);
      parts.push("");
    }

    if (mac.deprecated) {
      parts.push(renderCallout("error", `**Deprecated:** ${mac.deprecated}`));
      parts.push("");
    }

    if (mac.seeAlso && mac.seeAlso.length > 0) {
      parts.push("**See also:** " + mac.seeAlso.join(", "));
      parts.push("");
    }

    renderCalloutSections(mac.additionalSections, parts);

    parts.push("---");
    parts.push("");

    return parts.join("\n");
  },

  typedef(td: DoxygenTypedef, ctx: RenderContext): string {
    const parts: string[] = [];

    parts.push(this.anchor(td.name));
    parts.push(`### ${td.name}`);
    parts.push("");
    parts.push("```c");
    if (td.definition) {
      parts.push(td.definition);
    } else {
      parts.push(`typedef ${td.type.text} ${td.name}`);
    }
    parts.push("```");
    parts.push("");

    const desc = renderDescription(td.brief, td.description);
    if (desc) {
      parts.push(desc);
      parts.push("");
    }

    renderCalloutSections(td.additionalSections, parts);

    parts.push("---");
    parts.push("");

    return parts.join("\n");
  },

  variable(v: DoxygenVariable, ctx: RenderContext): string {
    const parts: string[] = [];

    parts.push(this.anchor(v.name));
    parts.push(`### ${v.name}`);
    parts.push("");
    parts.push("```c");
    parts.push(`${v.type.text} ${v.name}`);
    parts.push("```");
    parts.push("");

    const desc = renderDescription(v.brief, v.description);
    if (desc) {
      parts.push(desc);
      parts.push("");
    }

    renderCalloutSections(v.additionalSections, parts);

    parts.push("---");
    parts.push("");

    return parts.join("\n");
  },

  classPage(cls: DoxygenClassCompound, renderedSections: string, ctx: RenderContext): string {
    const parts: string[] = [];
    writeFrontmatter(parts, cls.name, `API reference for class ${cls.name}`);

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

    renderCalloutSections(cls.additionalSections, parts);

    parts.push(renderedSections);

    return parts.join("\n");
  },

  namespacePage(ns: DoxygenNamespaceCompound, renderedSections: string, ctx: RenderContext): string {
    const parts: string[] = [];
    writeFrontmatter(parts, ns.name, `API reference for namespace ${ns.name}`);

    const desc = renderDescription(ns.brief, ns.description);
    if (desc) {
      parts.push(desc);
      parts.push("");
    }

    if (ns.namespaces.length > 0) {
      parts.push("**Nested namespaces:** " + ns.namespaces.join(", "));
      parts.push("");
    }

    renderCalloutSections(ns.additionalSections, parts);

    parts.push(renderedSections);

    return parts.join("\n");
  },

  groupPage(group: DoxygenGroupCompound, renderedSections: string, ctx: RenderContext): string {
    const parts: string[] = [];
    writeFrontmatter(parts, group.title, `API reference for group ${group.title}`);

    const desc = renderDescription(group.brief, group.description);
    if (desc) {
      parts.push(desc);
      parts.push("");
    }

    if (group.innerGroups.length > 0) {
      parts.push("**Subgroups:** " + group.innerGroups.join(", "));
      parts.push("");
    }

    renderCalloutSections(group.additionalSections, parts);

    parts.push(renderedSections);

    return parts.join("\n");
  },

  docsPage(page: DoxygenPageCompound): string {
    const parts: string[] = [];
    writeFrontmatter(parts, page.title, page.brief || page.title);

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

  includesList(includes: IncludeRef[], includedby: IncludeRef[]): string {
    if (includes.length === 0 && includedby.length === 0) return "";
    const parts: string[] = [];

    if (includes.length > 0) {
      parts.push("## Includes");
      parts.push("");
      for (const inc of includes) {
        const bracket = inc.local ? `"${inc.name}"` : `<${inc.name}>`;
        if (inc.path) {
          parts.push(`- <ApiLink name="${inc.name}">${bracket}</ApiLink>`);
        } else {
          parts.push(`- ${bracket}`);
        }
      }
      parts.push("");
    }

    if (includedby.length > 0) {
      parts.push("## Included by");
      parts.push("");
      for (const inc of includedby) {
        if (inc.path) {
          parts.push(`- <ApiLink name="${inc.name}" />`);
        } else {
          parts.push(`- ${inc.name}`);
        }
      }
      parts.push("");
    }

    return parts.join("\n");
  },

  memberGroupHeading(group: MemberGroup): string {
    const parts = [`## ${group.header}`];
    if (group.description) {
      parts.push("");
      parts.push(group.description);
    }
    return parts.join("\n");
  },

  directoryMeta(dirPath: string, entries: DirectoryEntry[]): RenderedFile | null {
    const sorted = [...entries].sort((a, b) => a.fileName.localeCompare(b.fileName));
    const pages = sorted.map((e) => ({ slug: e.fileName, title: e.title }));

    const meta: Record<string, unknown> = {};
    if (dirPath !== ".") {
      const dirName = dirPath.split("/").pop() || dirPath;
      meta.title = capitalize(dirName);
    }
    meta.pages = pages;

    const metaPath = dirPath === "." ? "meta.json" : `${dirPath}/meta.json`;
    return { path: metaPath, content: JSON.stringify(meta, null, 2) };
  },
};
