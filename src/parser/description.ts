import type { SymbolRef } from "./types.js";
import type { WarningCollector } from "./warnings.js";
import { createNullCollector } from "./warnings.js";
import { ENTITY_MAP } from "./entities.js";
import { ensureArray } from "./utils.js";

/**
 * Result of parsing a description XML node.
 * Contains the markdown text plus extracted metadata fields.
 */
export interface DescriptionResult {
  markdown: string;
  returnDescription: string;
  paramDescriptions: Map<string, string>;
  retvalDescriptions: Map<string, string>;
  exceptionDescriptions: Map<string, string>;
  templateParamDescriptions: Map<string, string>;
  paramDirections: Map<string, "in" | "out" | "inout">;
  notes: string[];
  warnings: string[];
  since?: string;
  deprecated?: string;
  seeAlso: string[];
  refs: SymbolRef[];
  additionalSections: Record<string, string[]>;
}

function emptyResult(): DescriptionResult {
  return {
    markdown: "",
    returnDescription: "",
    paramDescriptions: new Map(),
    retvalDescriptions: new Map(),
    exceptionDescriptions: new Map(),
    templateParamDescriptions: new Map(),
    paramDirections: new Map(),
    notes: [],
    warnings: [],
    seeAlso: [],
    refs: [],
    additionalSections: {},
  };
}

/**
 * Parse a <detaileddescription> or <briefdescription> node into markdown
 * plus extracted structured fields.
 */
export function parseDescription(
  node: unknown,
  collector?: WarningCollector,
): DescriptionResult {
  const result = emptyResult();
  const col = collector ?? createNullCollector();

  if (!node || typeof node !== "object") {
    if (typeof node === "string") {
      result.markdown = node.trim();
    }
    return result;
  }

  const parts: string[] = [];
  walkNode(node, parts, result, col);
  result.markdown = cleanMarkdown(parts.join(""));

  return result;
}

/**
 * Parse a brief description, returning just the text.
 */
export function parseBriefDescription(
  node: unknown,
  collector?: WarningCollector,
): string {
  if (!node || typeof node !== "object") {
    if (typeof node === "string") return node.trim();
    return "";
  }

  const result = emptyResult();
  const col = collector ?? createNullCollector();

  const parts: string[] = [];
  walkNode(node, parts, result, col);
  return cleanMarkdown(parts.join(""));
}

/** Set of element names explicitly handled in walkNode. */
const HANDLED_KEYS = new Set([
  "para",
  "ref",
  "#text",
  "emphasis",
  "bold",
  "computeroutput",
  "programlisting",
  "orderedlist",
  "itemizedlist",
  "simplesect",
  "parameterlist",
  "ulink",
  "table",
  "linebreak",
  "formula",
  "heading",
  // Phase 1: block-level
  "blockquote",
  "variablelist",
  "verbatim",
  "image",
  "anchor",
  "preformatted",
  "hruler",
  "details",
  "parblock",
  // Phase 1: sectN
  "sect1",
  "sect2",
  "sect3",
  "sect4",
  "sect5",
  "sect6",
  // Phase 1: xrefsect
  "xrefsect",
  // Phase 1: inline markup
  "s",
  "strike",
  "del",
  "underline",
  "subscript",
  "superscript",
  "nonbreakablespace",
  "emoji",
  // Elements that are part of compound structures (not standalone)
  "title",
  "listitem",
  "parameteritem",
  "parameternamelist",
  "parametername",
  "parameterdescription",
  "row",
  "entry",
  "codeline",
  "highlight",
  "sp",
  "varlistentry",
  "term",
  "xreftitle",
  "xrefdescription",
  "summary",
  // Diagram elements
  "dot",
  "msc",
  "plantuml",
  // Explicit skips (no warning needed)
  "toclist",
  "htmlonly",
  "latexonly",
  "rtfonly",
  "docbookonly",
  "manonly",
  "xmlonly",
  "internal",
  "copydoc",
  "language",
  "indexentry",
  "javadocliteral",
  "javadoccode",
]);

function walkNode(
  node: unknown,
  parts: string[],
  result: DescriptionResult,
  collector: WarningCollector,
): void {
  if (node === null || node === undefined) return;

  if (typeof node === "string") {
    parts.push(node);
    return;
  }

  if (typeof node === "number") {
    parts.push(String(node));
    return;
  }

  if (Array.isArray(node)) {
    for (const child of node) {
      walkNode(child, parts, result, collector);
    }
    return;
  }

  if (typeof node !== "object") return;

  const obj = node as Record<string, unknown>;

  // Handle each known element type
  if ("para" in obj) {
    handlePara(obj["para"], parts, result, collector);
  }

  if ("ref" in obj) {
    handleRef(obj, parts, result);
  }

  if ("#text" in obj && !("ref" in obj) && !("para" in obj)) {
    parts.push(String(obj["#text"]));
  }

  if ("emphasis" in obj) {
    parts.push("*");
    walkNode(obj["emphasis"], parts, result, collector);
    parts.push("*");
  }

  if ("bold" in obj) {
    parts.push("**");
    walkNode(obj["bold"], parts, result, collector);
    parts.push("**");
  }

  if ("computeroutput" in obj) {
    parts.push("`");
    walkNode(obj["computeroutput"], parts, result, collector);
    parts.push("`");
  }

  if ("programlisting" in obj) {
    handleProgramListing(obj, parts);
  }

  if ("orderedlist" in obj) {
    handleOrderedList(obj["orderedlist"], parts, result, collector);
  }

  if ("itemizedlist" in obj) {
    handleItemizedList(obj["itemizedlist"], parts, result, collector);
  }

  if ("simplesect" in obj) {
    handleSimpleSect(obj, parts, result, collector);
  }

  if ("parameterlist" in obj) {
    handleParameterList(obj, result, collector);
  }

  if ("ulink" in obj) {
    handleUlink(obj, parts);
  }

  if ("table" in obj) {
    handleTable(obj["table"], parts, result, collector);
  }

  if ("linebreak" in obj) {
    parts.push("<br/>");
  }

  if ("formula" in obj) {
    handleFormula(obj["formula"], parts);
  }

  if ("heading" in obj) {
    const level = Number(obj["@_level"] ?? 3);
    parts.push("\n" + "#".repeat(level) + " ");
    walkNode(obj["heading"], parts, result, collector);
    parts.push("\n\n");
  }

  // Phase 1: sect1-sect6
  for (let i = 1; i <= 6; i++) {
    const key = `sect${i}`;
    if (key in obj) {
      handleSect(obj[key], i, parts, result, collector);
    }
  }

  // Phase 1: xrefsect
  if ("xrefsect" in obj) {
    handleXrefSect(obj["xrefsect"], parts, result, collector);
  }

  // Phase 1: block-level elements
  if ("blockquote" in obj) {
    handleBlockquote(obj["blockquote"], parts, result, collector);
  }

  if ("variablelist" in obj) {
    handleVariableList(obj["variablelist"], parts, result, collector);
  }

  if ("verbatim" in obj) {
    handleCodeBlock(obj["verbatim"], parts, result, collector);
  }

  if ("image" in obj) {
    handleImage(obj, parts);
  }

  if ("anchor" in obj) {
    const anchorId = String(
      typeof obj["anchor"] === "object" && obj["anchor"] !== null
        ? (obj["anchor"] as Record<string, unknown>)["@_id"] ?? ""
        : obj["@_id"] ?? "",
    );
    if (anchorId) {
      parts.push(`<a id="${anchorId}"></a>`);
    }
  }

  if ("preformatted" in obj) {
    handleCodeBlock(obj["preformatted"], parts, result, collector);
  }

  if ("hruler" in obj) {
    parts.push("\n---\n\n");
  }

  if ("details" in obj) {
    handleDetails(obj["details"], parts, result, collector);
  }

  if ("parblock" in obj) {
    walkNode(obj["parblock"], parts, result, collector);
  }

  // Diagram elements
  for (const lang of ["dot", "msc", "plantuml"] as const) {
    if (lang in obj) {
      handleDiagram(obj[lang], lang, parts);
    }
  }

  // Phase 1: inline markup — strikethrough variants
  for (const tag of ["s", "strike", "del"] as const) {
    if (tag in obj) {
      parts.push("~~");
      walkNode(obj[tag], parts, result, collector);
      parts.push("~~");
    }
  }

  if ("underline" in obj) {
    parts.push("<u>");
    walkNode(obj["underline"], parts, result, collector);
    parts.push("</u>");
  }

  if ("subscript" in obj) {
    parts.push("<sub>");
    walkNode(obj["subscript"], parts, result, collector);
    parts.push("</sub>");
  }

  if ("superscript" in obj) {
    parts.push("<sup>");
    walkNode(obj["superscript"], parts, result, collector);
    parts.push("</sup>");
  }

  if ("nonbreakablespace" in obj) {
    parts.push("\u00A0");
  }

  if ("emoji" in obj) {
    handleEmoji(obj, parts);
  }

  // Entity + unknown element catch-all
  for (const key of Object.keys(obj)) {
    if (key.startsWith("@_")) continue;
    if (key === "#text") continue;
    if (HANDLED_KEYS.has(key)) continue;

    const entityChar = ENTITY_MAP[key];
    if (entityChar !== undefined) {
      parts.push(entityChar);
    } else {
      collector.warn(`Unknown description element: <${key}>`);
    }
  }
}

function handlePara(
  paraNode: unknown,
  parts: string[],
  result: DescriptionResult,
  collector: WarningCollector,
): void {
  if (Array.isArray(paraNode)) {
    for (const p of paraNode) {
      walkNode(p, parts, result, collector);
      parts.push("\n\n");
    }
  } else {
    walkNode(paraNode, parts, result, collector);
    parts.push("\n\n");
  }
}

function handleRef(
  obj: Record<string, unknown>,
  parts: string[],
  result: DescriptionResult,
): void {
  const refNode = obj["ref"];
  let name: string;
  let refid: string;

  if (typeof refNode === "string") {
    name = refNode;
    refid = String(obj["@_refid"] ?? "");
  } else if (typeof refNode === "object" && refNode !== null) {
    const r = refNode as Record<string, unknown>;
    name = String(r["#text"] ?? "");
    refid = String(r["@_refid"] ?? "");
  } else {
    return;
  }

  if (name) {
    const ref: SymbolRef = { name, refid };
    result.refs.push(ref);
    parts.push(`[${name}]({{dxref:${refid}}})`);
  }
}

function handleProgramListing(
  obj: Record<string, unknown>,
  parts: string[],
): void {
  const listing = obj["programlisting"] as Record<string, unknown>;
  if (!listing) return;

  const filename = String(obj["@_filename"] ?? listing["@_filename"] ?? "");
  let lang = "c";
  if (filename) {
    if (filename.endsWith(".py")) lang = "python";
    else if (filename.endsWith(".js")) lang = "javascript";
    else if (filename.endsWith(".ts")) lang = "typescript";
    else if (filename.endsWith(".cpp") || filename.endsWith(".cxx"))
      lang = "cpp";
    else if (filename.endsWith(".h") || filename.endsWith(".c")) lang = "c";
    else if (filename.endsWith(".java")) lang = "java";
    else if (filename.endsWith(".rs")) lang = "rust";
    else if (filename !== ".") lang = "";
  }

  parts.push("\n```" + lang + "\n");

  const codelines = listing["codeline"];
  if (codelines) {
    const lines = ensureArray(codelines);
    for (const line of lines) {
      const lineObj = line as Record<string, unknown>;
      const highlight = lineObj["highlight"];
      if (highlight) {
        const highlights = ensureArray(highlight);
        for (const h of highlights) {
          if (typeof h === "string") {
            parts.push(h);
          } else if (typeof h === "object" && h !== null) {
            const hObj = h as Record<string, unknown>;
            // Iterate keys in order to best-effort preserve XML element ordering
            for (const key of Object.keys(hObj)) {
              if (key.startsWith("@_")) continue;
              if (key === "#text") {
                parts.push(String(hObj["#text"]));
              } else if (key === "sp") {
                const spVal = hObj["sp"];
                if (Array.isArray(spVal)) {
                  for (const _ of spVal) parts.push(" ");
                } else {
                  parts.push(" ");
                }
              } else if (key === "ref") {
                const ref = hObj["ref"];
                if (typeof ref === "string") parts.push(ref);
                else if (Array.isArray(ref)) {
                  for (const r of ref) {
                    if (typeof r === "string") parts.push(r);
                    else if (typeof r === "object" && r !== null) {
                      parts.push(String((r as Record<string, unknown>)["#text"] ?? ""));
                    }
                  }
                } else if (typeof ref === "object" && ref !== null) {
                  parts.push(
                    String((ref as Record<string, unknown>)["#text"] ?? ""),
                  );
                }
              }
            }
          }
        }
      }
      parts.push("\n");
    }
  }

  parts.push("```\n\n");
}

function handleOrderedList(
  list: unknown,
  parts: string[],
  result: DescriptionResult,
  collector: WarningCollector,
): void {
  const items = getListItems(list);
  let i = 1;
  parts.push("\n");
  for (const item of items) {
    parts.push(`${i}. `);
    const itemParts: string[] = [];
    walkNode(item, itemParts, result, collector);
    parts.push(cleanMarkdown(itemParts.join("")).replace(/\n\n$/, ""));
    parts.push("\n");
    i++;
  }
  parts.push("\n");
}

function handleItemizedList(
  list: unknown,
  parts: string[],
  result: DescriptionResult,
  collector: WarningCollector,
): void {
  const items = getListItems(list);
  parts.push("\n");
  for (const item of items) {
    parts.push("- ");
    const itemParts: string[] = [];
    walkNode(item, itemParts, result, collector);
    parts.push(cleanMarkdown(itemParts.join("")).replace(/\n\n$/, ""));
    parts.push("\n");
  }
  parts.push("\n");
}

function getListItems(list: unknown): unknown[] {
  if (!list || typeof list !== "object") return [];
  const obj = list as Record<string, unknown>;
  return ensureArray(obj["listitem"]);
}

function handleSimpleSect(
  obj: Record<string, unknown>,
  parts: string[],
  result: DescriptionResult,
  collector: WarningCollector,
): void {
  const sect = obj["simplesect"] as Record<string, unknown>;
  if (!sect) return;

  const kind = String(obj["@_kind"] ?? sect["@_kind"] ?? "");
  // Use isolated result to prevent double-counting nested content
  const sectResult = emptyResult();
  const contentParts: string[] = [];
  walkNode(sect, contentParts, sectResult, collector);
  const content = cleanMarkdown(contentParts.join(""));
  // Merge only refs back into the parent result
  result.refs.push(...sectResult.refs);

  switch (kind) {
    case "return":
      result.returnDescription = content;
      break;
    case "note":
      result.notes.push(content);
      break;
    case "warning":
      result.warnings.push(content);
      break;
    case "since":
      result.since = content;
      break;
    case "deprecated":
      result.deprecated = content;
      break;
    case "see":
      result.seeAlso.push(content);
      break;
    case "par": {
      // <par> has a <title> child that becomes the section heading
      const title = sect["title"]
        ? cleanMarkdown(String(sect["title"]))
        : "Note";
      const parParts: string[] = [];
      if (sect["para"]) {
        handlePara(sect["para"], parParts, result, collector);
      }
      const parContent = cleanMarkdown(parParts.join(""));
      if (!result.additionalSections[title]) {
        result.additionalSections[title] = [];
      }
      result.additionalSections[title].push(parContent || content);
      break;
    }
    case "author":
    case "authors":
    case "version":
    case "remark":
    case "todo":
    case "attention":
    case "pre":
    case "post":
    case "invariant":
    case "important":
    case "date":
    case "copyright":
    case "rcs": {
      const sectionKey =
        kind === "authors" ? "author" : kind;
      if (!result.additionalSections[sectionKey]) {
        result.additionalSections[sectionKey] = [];
      }
      result.additionalSections[sectionKey].push(content);
      break;
    }
    default:
      if (kind) {
        collector.warn(`Unknown simplesect kind: ${kind}`);
      }
      // Include in main markdown as fallback
      parts.push(content);
      break;
  }
}

function handleParameterList(
  obj: Record<string, unknown>,
  result: DescriptionResult,
  collector: WarningCollector,
): void {
  const paramList = obj["parameterlist"] as Record<string, unknown>;
  if (!paramList) return;

  const kind = String(obj["@_kind"] ?? paramList["@_kind"] ?? "param");

  const itemArray = ensureArray(paramList["parameteritem"]);
  if (itemArray.length === 0) return;

  // Choose target map based on kind
  let targetMap: Map<string, string>;
  switch (kind) {
    case "param":
      targetMap = result.paramDescriptions;
      break;
    case "retval":
      targetMap = result.retvalDescriptions;
      break;
    case "exception":
      targetMap = result.exceptionDescriptions;
      break;
    case "templateparam":
      targetMap = result.templateParamDescriptions;
      break;
    default:
      collector.warn(`Unknown parameterlist kind: ${kind}`);
      targetMap = result.paramDescriptions;
      break;
  }

  for (const item of itemArray) {
    const itemObj = item as Record<string, unknown>;
    const nameList = itemObj["parameternamelist"] as Record<string, unknown>;
    if (!nameList) continue;

    const paramName = nameList["parametername"];
    let name: string;
    let direction: string | undefined;

    if (typeof paramName === "string") {
      name = paramName;
    } else if (typeof paramName === "object" && paramName !== null) {
      const pn = paramName as Record<string, unknown>;
      name = String(pn["#text"] ?? "");
      direction = pn["@_direction"] as string | undefined;
    } else {
      continue;
    }

    // Store direction for param kind
    if (direction && kind === "param") {
      if (
        direction === "in" ||
        direction === "out" ||
        direction === "inout"
      ) {
        result.paramDirections.set(name, direction);
      }
    }

    const descNode = itemObj["parameterdescription"];
    if (descNode) {
      const descParts: string[] = [];
      const descResult = emptyResult();
      walkNode(descNode, descParts, descResult, collector);
      targetMap.set(name, cleanMarkdown(descParts.join("")));
      // Merge refs
      result.refs.push(...descResult.refs);
    }
  }
}

function handleSect(
  sectNode: unknown,
  level: number,
  parts: string[],
  result: DescriptionResult,
  collector: WarningCollector,
): void {
  if (!sectNode || typeof sectNode !== "object") return;

  const sectArray = ensureArray(sectNode);

  for (const sect of sectArray) {
    const sectObj = sect as Record<string, unknown>;

    // Title
    if (sectObj["title"]) {
      // sect1 -> ##, sect2 -> ###, etc. (offset by 1 since page heading is #)
      const headingLevel = level + 1;
      parts.push("\n" + "#".repeat(headingLevel) + " ");
      walkNode(sectObj["title"], parts, result, collector);
      parts.push("\n\n");
    }

    // Para children
    if (sectObj["para"]) {
      handlePara(sectObj["para"], parts, result, collector);
    }

    // Nested sect(N+1)
    const nextKey = `sect${level + 1}`;
    if (nextKey in sectObj) {
      handleSect(sectObj[nextKey], level + 1, parts, result, collector);
    }
  }
}

function handleXrefSect(
  xrefNode: unknown,
  parts: string[],
  result: DescriptionResult,
  collector: WarningCollector,
): void {
  if (!xrefNode || typeof xrefNode !== "object") return;

  const xrefArray = ensureArray(xrefNode);

  for (const xref of xrefArray) {
    const xrefObj = xref as Record<string, unknown>;
    const title = xrefObj["xreftitle"]
      ? String(xrefObj["xreftitle"])
      : "Reference";
    const descParts: string[] = [];
    if (xrefObj["xrefdescription"]) {
      walkNode(xrefObj["xrefdescription"], descParts, result, collector);
    }
    const desc = cleanMarkdown(descParts.join(""));
    parts.push(`\n> **${title}:** ${desc}\n\n`);
  }
}

function handleBlockquote(
  node: unknown,
  parts: string[],
  result: DescriptionResult,
  collector: WarningCollector,
): void {
  const innerParts: string[] = [];
  walkNode(node, innerParts, result, collector);
  const content = cleanMarkdown(innerParts.join(""));
  const quoted = content
    .split("\n")
    .map((line) => `> ${line}`)
    .join("\n");
  parts.push("\n" + quoted + "\n\n");
}

function handleVariableList(
  node: unknown,
  parts: string[],
  result: DescriptionResult,
  collector: WarningCollector,
): void {
  if (!node || typeof node !== "object") return;
  const obj = node as Record<string, unknown>;

  const varEntries = obj["varlistentry"];
  const listItems = obj["listitem"];
  if (!varEntries) return;

  const entries = ensureArray(varEntries);
  const items = listItems
    ? Array.isArray(listItems)
      ? listItems
      : [listItems]
    : [];

  parts.push("\n");
  for (let i = 0; i < entries.length; i++) {
    const entry = entries[i] as Record<string, unknown>;
    const termParts: string[] = [];
    if (entry["term"]) {
      walkNode(entry["term"], termParts, result, collector);
    }
    parts.push(`**${cleanMarkdown(termParts.join(""))}**\n`);

    if (i < items.length) {
      const defParts: string[] = [];
      walkNode(items[i], defParts, result, collector);
      parts.push(`: ${cleanMarkdown(defParts.join(""))}\n\n`);
    }
  }
}

function handleImage(
  obj: Record<string, unknown>,
  parts: string[],
): void {
  const imageNode = obj["image"];
  const imageType = String(
    obj["@_type"] ??
      (typeof imageNode === "object" && imageNode !== null
        ? (imageNode as Record<string, unknown>)["@_type"]
        : "") ??
      "",
  );

  // Only render HTML images (skip latex/rtf)
  if (imageType && imageType !== "html") return;

  const name = String(
    obj["@_name"] ??
      (typeof imageNode === "object" && imageNode !== null
        ? (imageNode as Record<string, unknown>)["@_name"]
        : "") ??
      "",
  );
  const alt =
    typeof imageNode === "string"
      ? imageNode
      : typeof imageNode === "object" && imageNode !== null
        ? String((imageNode as Record<string, unknown>)["#text"] ?? name)
        : name;

  parts.push(`![${alt}](${name})`);
}

function handleDetails(
  node: unknown,
  parts: string[],
  result: DescriptionResult,
  collector: WarningCollector,
): void {
  if (!node || typeof node !== "object") {
    parts.push("<details>\n");
    if (typeof node === "string") parts.push(node);
    parts.push("\n</details>\n\n");
    return;
  }

  const obj = node as Record<string, unknown>;
  parts.push("<details>");

  if (obj["summary"]) {
    parts.push("<summary>");
    walkNode(obj["summary"], parts, result, collector);
    parts.push("</summary>");
  }

  parts.push("\n");
  // Walk remaining content
  const contentKeys = Object.keys(obj).filter(
    (k) => k !== "summary" && !k.startsWith("@_"),
  );
  for (const key of contentKeys) {
    if (key === "para") {
      handlePara(obj["para"], parts, result, collector);
    } else {
      walkNode(obj[key], parts, result, collector);
    }
  }
  parts.push("</details>\n\n");
}

function handleCodeBlock(
  node: unknown,
  parts: string[],
  result: DescriptionResult,
  collector: WarningCollector,
  lang?: string,
): void {
  const langSuffix = lang ? lang : "";
  parts.push(`\n\`\`\`${langSuffix}\n`);
  if (typeof node === "string") {
    parts.push(node);
  } else {
    walkNode(node, parts, result, collector);
  }
  parts.push("\n```\n\n");
}

function handleDiagram(
  node: unknown,
  lang: string,
  parts: string[],
): void {
  const content = typeof node === "string" ? node
    : String((node as Record<string, unknown>)?.["#text"] ?? "");
  parts.push(`\n\`\`\`${lang}\n${content}\n\`\`\`\n\n`);
}

function handleEmoji(
  obj: Record<string, unknown>,
  parts: string[],
): void {
  const emojiNode = obj["emoji"];
  if (typeof emojiNode === "object" && emojiNode !== null) {
    const emojiObj = emojiNode as Record<string, unknown>;
    const unicode = emojiObj["@_unicode"] as string | undefined;
    const name = emojiObj["@_name"] as string | undefined;
    if (unicode) {
      // Convert hex code point to character
      const codePoint = parseInt(unicode, 16);
      if (!isNaN(codePoint)) {
        parts.push(String.fromCodePoint(codePoint));
      } else {
        parts.push(unicode);
      }
    } else if (name) {
      parts.push(`:${name}:`);
    }
  } else if (typeof emojiNode === "string") {
    parts.push(emojiNode);
  }
  // Also check attributes directly on parent
  const unicode = obj["@_unicode"] as string | undefined;
  const name = obj["@_name"] as string | undefined;
  if (
    unicode &&
    !(typeof obj["emoji"] === "object" && obj["emoji"] !== null)
  ) {
    const codePoint = parseInt(unicode, 16);
    if (!isNaN(codePoint)) {
      parts.push(String.fromCodePoint(codePoint));
    }
  } else if (
    name &&
    !(typeof obj["emoji"] === "object" && obj["emoji"] !== null)
  ) {
    parts.push(`:${name}:`);
  }
}

function handleUlink(obj: Record<string, unknown>, parts: string[]): void {
  const url = String(obj["@_url"] ?? "");
  const ulink = obj["ulink"];
  let text: string;
  if (typeof ulink === "string") {
    text = ulink;
  } else if (typeof ulink === "object" && ulink !== null) {
    text = String((ulink as Record<string, unknown>)["#text"] ?? url);
  } else {
    text = url;
  }
  parts.push(`[${text}](${url})`);
}

function handleTable(
  table: unknown,
  parts: string[],
  result: DescriptionResult,
  collector: WarningCollector,
): void {
  if (!table || typeof table !== "object") return;
  const tableObj = table as Record<string, unknown>;
  const rows = tableObj["row"];
  if (!rows) return;

  const rowArray = ensureArray(rows);
  parts.push("\n");

  for (let i = 0; i < rowArray.length; i++) {
    const row = rowArray[i] as Record<string, unknown>;
    const entries = row["entry"];
    if (!entries) continue;

    const entryArray = ensureArray(entries);
    const cells: string[] = [];

    for (const entry of entryArray) {
      const cellParts: string[] = [];
      walkNode(entry, cellParts, result, collector);
      cells.push(cleanMarkdown(cellParts.join("")).replace(/\n/g, " "));
    }

    parts.push("| " + cells.join(" | ") + " |\n");

    if (i === 0) {
      parts.push("|" + cells.map(() => "---").join("|") + "|\n");
    }
  }

  parts.push("\n");
}

function handleFormula(formula: unknown, parts: string[]): void {
  if (typeof formula !== "string") return;
  if (formula.startsWith("\\[") && formula.endsWith("\\]")) {
    parts.push("\n$$\n" + formula.slice(2, -2).trim() + "\n$$\n");
  } else if (formula.startsWith("$") && formula.endsWith("$")) {
    parts.push(formula);
  } else {
    parts.push("$" + formula + "$");
  }
}

function cleanMarkdown(text: string): string {
  return text
    .replace(/\n{3,}/g, "\n\n")
    .replace(/^\n+/, "")
    .replace(/\n+$/, "")
    .trim();
}
