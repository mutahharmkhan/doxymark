import type {
  DoxygenFile,
  DoxygenFunction,
  DoxygenEnum,
  DoxygenStruct,
  DoxygenMacro,
  DoxygenTypedef,
  DoxygenVariable,
  SymbolRef,
  TypeRef,
} from "../../parser/types.js";
import type { TemplateSet, RenderContext } from "../types.js";

function formatTypeRef(typeRef: TypeRef, ctx: RenderContext): string {
  if (typeRef.refs.length === 0) return typeRef.text;

  let result = typeRef.text;
  for (const ref of typeRef.refs) {
    const linked = markdownTemplates.symbolRef(ref);
    result = result.replace(ref.name, linked);
  }
  return result;
}

function formatSignature(fn: DoxygenFunction): string {
  const params = fn.params
    .map((p) => `${p.type.text} ${p.name}`.trim())
    .join(", ");
  return `${fn.returnType.text} ${fn.name}(${params})`;
}

function renderDescription(brief: string, description: string): string {
  const parts: string[] = [];
  if (brief) parts.push(brief);
  if (description && description !== brief) parts.push(description);
  return parts.join("\n\n");
}

export const markdownTemplates: TemplateSet = {
  extension: ".md",

  page(file: DoxygenFile, renderedSections: string): string {
    const parts: string[] = [];
    parts.push(`# ${file.name}`);
    parts.push("");

    const desc = renderDescription(file.brief, file.description);
    if (desc) {
      parts.push(desc);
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
    parts.push("```c");
    parts.push(formatSignature(fn));
    parts.push("```");
    parts.push("");

    const desc = renderDescription(fn.brief, fn.description);
    if (desc) {
      parts.push(desc);
      parts.push("");
    }

    if (fn.params.length > 0) {
      parts.push("**Parameters:**");
      parts.push("");
      parts.push("| Name | Type | Description |");
      parts.push("|------|------|-------------|");
      for (const param of fn.params) {
        const typeText = `\`${param.type.text}\``;
        parts.push(
          `| \`${param.name}\` | ${typeText} | ${param.description || ""} |`,
        );
      }
      parts.push("");
    }

    if (fn.returnDescription) {
      parts.push(
        `**Returns:** \`${fn.returnType.text}\` — ${fn.returnDescription}`,
      );
      parts.push("");
    }

    if (fn.notes.length > 0) {
      for (const note of fn.notes) {
        parts.push(`> **Note:** ${note}`);
        parts.push("");
      }
    }

    if (fn.warnings.length > 0) {
      for (const warning of fn.warnings) {
        parts.push(`> **Warning:** ${warning}`);
        parts.push("");
      }
    }

    if (fn.since) {
      parts.push(`**Since:** ${fn.since}`);
      parts.push("");
    }

    if (fn.deprecated) {
      parts.push(`> **Deprecated:** ${fn.deprecated}`);
      parts.push("");
    }

    if (fn.seeAlso.length > 0) {
      parts.push("**See also:** " + fn.seeAlso.join(", "));
      parts.push("");
    }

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
        parts.push(
          `| \`${member.name}\` | \`${member.type.text}\` | ${memberDesc} |`,
        );
      }
      parts.push("");
    }

    parts.push("---");
    parts.push("");

    return parts.join("\n");
  },

  macro(mac: DoxygenMacro, ctx: RenderContext): string {
    const parts: string[] = [];

    parts.push(this.anchor(mac.name));
    parts.push(`### ${mac.name}`);
    parts.push("");

    if (mac.params) {
      const paramStr = mac.params.join(", ");
      parts.push("```c");
      parts.push(`#define ${mac.name}(${paramStr})`);
      if (mac.initializer) {
        parts.push(`// ${mac.initializer}`);
      }
      parts.push("```");
    } else if (mac.initializer) {
      parts.push("```c");
      parts.push(`#define ${mac.name} ${mac.initializer}`);
      parts.push("```");
    } else {
      parts.push("```c");
      parts.push(`#define ${mac.name}`);
      parts.push("```");
    }
    parts.push("");

    const desc = renderDescription(mac.brief, mac.description);
    if (desc) {
      parts.push(desc);
      parts.push("");
    }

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
    parts.push(`typedef ${td.type.text} ${td.name}`);
    parts.push("```");
    parts.push("");

    const desc = renderDescription(td.brief, td.description);
    if (desc) {
      parts.push(desc);
      parts.push("");
    }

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

    parts.push("---");
    parts.push("");

    return parts.join("\n");
  },

  symbolRef(ref: SymbolRef, displayText?: string): string {
    const text = displayText || ref.name;
    if (ref.path) {
      return `[${text}](${ref.path})`;
    }
    return `\`${text}\``;
  },

  sectionHeading(title: string, level: number): string {
    return "#".repeat(level) + " " + title;
  },

  anchor(id: string): string {
    return `<a id="${id}"></a>`;
  },
};
