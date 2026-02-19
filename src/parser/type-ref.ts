import type { TypeRef, SymbolRef } from "./types.js";
import { ensureArray } from "./utils.js";

/**
 * Parse a type element that may contain mixed text and <ref> children.
 *
 * fast-xml-parser without preserveOrder merges all text nodes into #text:
 *
 *   XML: `<type><ref refid="x">lv_obj_t</ref> *</type>`
 *   Parsed: { "#text": " *", ref: { "#text": "lv_obj_t", "@_refid": "x" } }
 *
 *   XML: `<type>const <ref refid="x">lv_obj_t</ref> *</type>`
 *   Parsed: { "#text": "const  *", ref: { "#text": "lv_obj_t", "@_refid": "x" } }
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

  // Collect refs
  const refNodes = node["ref"];
  if (refNodes === undefined) {
    const text =
      node["#text"] !== undefined ? String(node["#text"]).trim() : "";
    return { text, refs: [] };
  }

  const refArray = ensureArray(refNodes);
  const refNames: string[] = [];

  for (const r of refArray) {
    if (typeof r === "string") {
      refNames.push(r);
      continue;
    }
    const refObj = r as Record<string, unknown>;
    const name = String(refObj["#text"] ?? "");
    const refid = String(refObj["@_refid"] ?? "");
    if (name) {
      refs.push({ name, refid });
      refNames.push(name);
    }
  }

  const text = rebuildTypeText(node, refNames);
  return { text: text.trim(), refs };
}

/**
 * Rebuild the full type text by inserting ref names into their gaps.
 *
 * fast-xml-parser concatenates all non-element text into #text:
 * - "const <ref>T</ref> *" → #text="const  *" (double space where ref was)
 * - "<ref>T</ref> *" → #text=" *" (leading space where ref was at start)
 * - "<ref>T</ref>" → #text="" or undefined (no surrounding text)
 *
 * Strategy: find each double-space gap and insert a ref name.
 * Handle the edge case of a leading ref (text starts with space).
 */
function rebuildTypeText(
  node: Record<string, unknown>,
  refNames: string[],
): string {
  const rawText = node["#text"] !== undefined ? String(node["#text"]) : "";

  if (refNames.length === 0) return rawText;
  if (!rawText) return refNames.join(" ");

  let result = rawText;
  let refIdx = 0;

  // Handle leading ref: if text starts with a space, a ref belongs at position 0
  if (result.startsWith(" ") && refIdx < refNames.length) {
    result = refNames[refIdx++] + result;
  }

  // Handle middle refs: replace double-space gaps with ref names
  while (refIdx < refNames.length) {
    const gapIdx = result.indexOf("  ");
    if (gapIdx === -1) break;
    // Replace "  " (double space) with " refName " preserving spacing
    result =
      result.substring(0, gapIdx + 1) +
      refNames[refIdx++] +
      result.substring(gapIdx + 1);
  }

  // Handle trailing refs: if any refs remain, append them
  while (refIdx < refNames.length) {
    result = result + " " + refNames[refIdx++];
  }

  return result;
}
