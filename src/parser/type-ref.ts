import type { TypeRef, SymbolRef } from "./types.js";

/**
 * Parse a type element that may contain mixed text and <ref> children.
 *
 * fast-xml-parser with preserveOrder gives us arrays like:
 *   [{ "#text": "const " }, { ref: [{ "#text": "lv_obj_t" }], ":@_": { "@_refid": "..." } }, { "#text": " *" }]
 *
 * Without preserveOrder (our default config), mixed content comes as:
 *   { "#text": "const  *", ref: { "#text": "lv_obj_t", "@_refid": "..." } }
 *   or for multiple refs, ref is an array.
 *
 * We handle both the simple string case and the object case.
 */
export function parseTypeRef(typeNode: unknown): TypeRef {
  if (typeNode === undefined || typeNode === null) {
    return { text: "", refs: [] };
  }

  if (typeof typeNode === "string") {
    return { text: typeNode.trim(), refs: [] };
  }

  if (typeof typeNode === "number") {
    return { text: String(typeNode), refs: [] };
  }

  if (typeof typeNode !== "object") {
    return { text: String(typeNode), refs: [] };
  }

  const node = typeNode as Record<string, unknown>;
  const refs: SymbolRef[] = [];
  const textParts: string[] = [];

  // Collect text content
  if (node["#text"] !== undefined) {
    textParts.push(String(node["#text"]));
  }

  // Collect refs
  const refNodes = node["ref"];
  if (refNodes !== undefined) {
    const refArray = Array.isArray(refNodes) ? refNodes : [refNodes];
    for (const r of refArray) {
      if (typeof r === "string") {
        textParts.push(r);
        continue;
      }
      const refObj = r as Record<string, unknown>;
      const name = String(refObj["#text"] ?? "");
      const refid = String(refObj["@_refid"] ?? "");
      if (name) {
        refs.push({ name, refid });
        // The ref text is part of the full type text
        textParts.push(name);
      }
    }
  }

  // Reconstruct the full text in order.
  // fast-xml-parser with our config merges text nodes, so we need to reconstruct.
  // The #text field contains all non-element text concatenated.
  // We use it as-is since refs are already embedded by name.
  const text = rebuildTypeText(node);

  return { text: text.trim(), refs };
}

/**
 * Rebuild the full type text from a mixed-content node.
 * fast-xml-parser concatenates all text nodes into #text, losing the position
 * of inline refs. We reconstruct by using #text (which contains surrounding text)
 * and inserting ref names in their logical positions.
 */
function rebuildTypeText(node: Record<string, unknown>): string {
  const rawText = node["#text"] !== undefined ? String(node["#text"]) : "";
  const refNodes = node["ref"];

  if (refNodes === undefined) {
    return rawText;
  }

  const refArray = Array.isArray(refNodes) ? refNodes : [refNodes];
  const refNames = refArray.map((r) => {
    if (typeof r === "string") return r;
    return String((r as Record<string, unknown>)["#text"] ?? "");
  });

  // fast-xml-parser joins text fragments. The refs appear as gaps in the text.
  // For a type like "const lv_obj_t *", #text="const  *" and ref text="lv_obj_t"
  // We split on double-spaces or use the fact that refs fill gaps between text fragments.

  // Simple approach: if there's only raw text, return it.
  if (refNames.length === 0) return rawText;

  // If there's no surrounding text, just join ref names
  if (!rawText) return refNames.join(" ");

  // For mixed content, fast-xml-parser with our config gives #text with all
  // non-ref text merged. We need to interleave.
  // A common pattern: "const  *" with ref "lv_obj_t" → "const lv_obj_t *"
  // We look for runs of multiple spaces as insertion points.
  let result = rawText;
  for (const name of refNames) {
    // Replace the first occurrence of double-space with the ref name
    const doubleSpaceIdx = result.indexOf("  ");
    if (doubleSpaceIdx !== -1) {
      result =
        result.substring(0, doubleSpaceIdx + 1) +
        name +
        result.substring(doubleSpaceIdx + 1);
    } else {
      // No double-space found — append
      result = result + " " + name;
    }
  }

  return result;
}
