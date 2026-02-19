import type { SymbolRef } from "./types.js";

/**
 * Result of parsing a description XML node.
 * Contains the markdown text plus extracted metadata fields.
 */
export interface DescriptionResult {
  markdown: string;
  returnDescription: string;
  paramDescriptions: Map<string, string>;
  notes: string[];
  warnings: string[];
  since?: string;
  deprecated?: string;
  seeAlso: string[];
  refs: SymbolRef[];
  additionalSections: Record<string, string[]>;
}

/**
 * Parse a <detaileddescription> or <briefdescription> node into markdown
 * plus extracted structured fields.
 */
export function parseDescription(node: unknown): DescriptionResult {
  const result: DescriptionResult = {
    markdown: "",
    returnDescription: "",
    paramDescriptions: new Map(),
    notes: [],
    warnings: [],
    seeAlso: [],
    refs: [],
    additionalSections: {},
  };

  if (!node || typeof node !== "object") {
    if (typeof node === "string") {
      result.markdown = node.trim();
    }
    return result;
  }

  const parts: string[] = [];
  walkNode(node, parts, result);
  result.markdown = cleanMarkdown(parts.join(""));

  return result;
}

/**
 * Parse a brief description, returning just the text.
 */
export function parseBriefDescription(node: unknown): string {
  if (!node || typeof node !== "object") {
    if (typeof node === "string") return node.trim();
    return "";
  }

  const result: DescriptionResult = {
    markdown: "",
    returnDescription: "",
    paramDescriptions: new Map(),
    notes: [],
    warnings: [],
    seeAlso: [],
    refs: [],
    additionalSections: {},
  };

  const parts: string[] = [];
  walkNode(node, parts, result);
  return cleanMarkdown(parts.join(""));
}

function walkNode(
  node: unknown,
  parts: string[],
  result: DescriptionResult,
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
      walkNode(child, parts, result);
    }
    return;
  }

  if (typeof node !== "object") return;

  const obj = node as Record<string, unknown>;

  // Handle each known element type
  if ("para" in obj) {
    handlePara(obj["para"], parts, result);
  }

  if ("ref" in obj) {
    handleRef(obj, parts, result);
  }

  if ("#text" in obj && !("ref" in obj) && !("para" in obj)) {
    parts.push(String(obj["#text"]));
  }

  if ("emphasis" in obj) {
    parts.push("*");
    walkNode(obj["emphasis"], parts, result);
    parts.push("*");
  }

  if ("bold" in obj) {
    parts.push("**");
    walkNode(obj["bold"], parts, result);
    parts.push("**");
  }

  if ("computeroutput" in obj) {
    parts.push("`");
    walkNode(obj["computeroutput"], parts, result);
    parts.push("`");
  }

  if ("programlisting" in obj) {
    handleProgramListing(obj, parts);
  }

  if ("orderedlist" in obj) {
    handleOrderedList(obj["orderedlist"], parts, result);
  }

  if ("itemizedlist" in obj) {
    handleItemizedList(obj["itemizedlist"], parts, result);
  }

  if ("simplesect" in obj) {
    handleSimpleSect(obj, parts, result);
  }

  if ("parameterlist" in obj) {
    handleParameterList(obj, result);
  }

  if ("ulink" in obj) {
    handleUlink(obj, parts);
  }

  if ("table" in obj) {
    handleTable(obj["table"], parts, result);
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
    walkNode(obj["heading"], parts, result);
    parts.push("\n\n");
  }
}

function handlePara(
  paraNode: unknown,
  parts: string[],
  result: DescriptionResult,
): void {
  if (Array.isArray(paraNode)) {
    for (const p of paraNode) {
      walkNode(p, parts, result);
      parts.push("\n\n");
    }
  } else {
    walkNode(paraNode, parts, result);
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
    // In description markdown, refs are output as the symbol name
    // The renderer will decide how to format them
    parts.push(name);
  }

  // Handle any surrounding text
  if (obj["#text"] !== undefined && !("para" in obj)) {
    // Only add text if it's not already handled by para
    // Avoid double-adding
  }
}

function handleProgramListing(
  obj: Record<string, unknown>,
  parts: string[],
): void {
  const listing = obj["programlisting"] as Record<string, unknown>;
  if (!listing) return;

  // Try to detect language from filename attribute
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

  // Extract codelines
  const codelines = listing["codeline"];
  if (codelines) {
    const lines = Array.isArray(codelines) ? codelines : [codelines];
    for (const line of lines) {
      const lineObj = line as Record<string, unknown>;
      const highlight = lineObj["highlight"];
      if (highlight) {
        const highlights = Array.isArray(highlight) ? highlight : [highlight];
        for (const h of highlights) {
          if (typeof h === "string") {
            parts.push(h);
          } else if (typeof h === "object" && h !== null) {
            const hObj = h as Record<string, unknown>;
            if (hObj["#text"] !== undefined) parts.push(String(hObj["#text"]));
            if (hObj["sp"] !== undefined) parts.push(" ");
            if (hObj["ref"] !== undefined) {
              const ref = hObj["ref"];
              if (typeof ref === "string") parts.push(ref);
              else if (typeof ref === "object" && ref !== null) {
                parts.push(String((ref as Record<string, unknown>)["#text"] ?? ""));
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
): void {
  const items = getListItems(list);
  let i = 1;
  parts.push("\n");
  for (const item of items) {
    parts.push(`${i}. `);
    const itemParts: string[] = [];
    walkNode(item, itemParts, result);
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
): void {
  const items = getListItems(list);
  parts.push("\n");
  for (const item of items) {
    parts.push("- ");
    const itemParts: string[] = [];
    walkNode(item, itemParts, result);
    parts.push(cleanMarkdown(itemParts.join("")).replace(/\n\n$/, ""));
    parts.push("\n");
  }
  parts.push("\n");
}

function getListItems(list: unknown): unknown[] {
  if (!list || typeof list !== "object") return [];
  const obj = list as Record<string, unknown>;
  const items = obj["listitem"];
  if (!items) return [];
  return Array.isArray(items) ? items : [items];
}

function handleSimpleSect(
  obj: Record<string, unknown>,
  parts: string[],
  result: DescriptionResult,
): void {
  const sect = obj["simplesect"] as Record<string, unknown>;
  if (!sect) return;

  const kind = String(obj["@_kind"] ?? sect["@_kind"] ?? "");
  const contentParts: string[] = [];
  walkNode(sect, contentParts, result);
  const content = cleanMarkdown(contentParts.join(""));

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
    case "author":
    case "version":
    case "remark":
    case "todo":
    case "attention": {
      if (!result.additionalSections[kind]) {
        result.additionalSections[kind] = [];
      }
      result.additionalSections[kind].push(content);
      break;
    }
    default:
      // Unknown simplesect kind — include in main markdown
      parts.push(content);
      break;
  }
}

function handleParameterList(
  obj: Record<string, unknown>,
  result: DescriptionResult,
): void {
  const paramList = obj["parameterlist"] as Record<string, unknown>;
  if (!paramList) return;

  const items = paramList["parameteritem"];
  if (!items) return;

  const itemArray = Array.isArray(items) ? items : [items];

  for (const item of itemArray) {
    const itemObj = item as Record<string, unknown>;
    const nameList = itemObj["parameternamelist"] as Record<string, unknown>;
    if (!nameList) continue;

    const paramName = nameList["parametername"];
    let name: string;
    if (typeof paramName === "string") {
      name = paramName;
    } else if (typeof paramName === "object" && paramName !== null) {
      name = String((paramName as Record<string, unknown>)["#text"] ?? "");
    } else {
      continue;
    }

    const descNode = itemObj["parameterdescription"];
    if (descNode) {
      const descParts: string[] = [];
      const descResult: DescriptionResult = {
        markdown: "",
        returnDescription: "",
        paramDescriptions: new Map(),
        notes: [],
        warnings: [],
        seeAlso: [],
        refs: [],
        additionalSections: {},
      };
      walkNode(descNode, descParts, descResult);
      result.paramDescriptions.set(name, cleanMarkdown(descParts.join("")));
      // Merge refs
      result.refs.push(...descResult.refs);
    }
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
): void {
  if (!table || typeof table !== "object") return;
  const tableObj = table as Record<string, unknown>;
  const rows = tableObj["row"];
  if (!rows) return;

  const rowArray = Array.isArray(rows) ? rows : [rows];
  parts.push("\n");

  for (let i = 0; i < rowArray.length; i++) {
    const row = rowArray[i] as Record<string, unknown>;
    const entries = row["entry"];
    if (!entries) continue;

    const entryArray = Array.isArray(entries) ? entries : [entries];
    const cells: string[] = [];

    for (const entry of entryArray) {
      const cellParts: string[] = [];
      walkNode(entry, cellParts, result);
      cells.push(cleanMarkdown(cellParts.join("")).replace(/\n/g, " "));
    }

    parts.push("| " + cells.join(" | ") + " |\n");

    // Add separator after first row (header)
    if (i === 0) {
      parts.push("|" + cells.map(() => "---").join("|") + "|\n");
    }
  }

  parts.push("\n");
}

function handleFormula(formula: unknown, parts: string[]): void {
  if (typeof formula !== "string") return;
  // Doxygen uses \[ ... \] for display math and $ ... $ for inline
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
    .replace(/\n{3,}/g, "\n\n") // Collapse multiple newlines
    .replace(/^\n+/, "") // Remove leading newlines
    .replace(/\n+$/, "") // Remove trailing newlines
    .trim();
}
