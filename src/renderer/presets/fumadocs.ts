import type { DoxygenFile, SymbolRef } from "../../parser/types.js";
import type { TemplateSet } from "../types.js";
import { markdownTemplates } from "../templates/markdown.js";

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

  symbolRef(ref: SymbolRef, displayText?: string): string {
    return `<ApiLink name="${ref.name}" />`;
  },

  anchor(id: string): string {
    return `{#${id}}`;
  },
};
