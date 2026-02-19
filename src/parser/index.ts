import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { XMLParser } from "fast-xml-parser";
import type { ParseResult, DoxygenFile } from "./types.js";
import { parseCompound } from "./compound.js";
import { buildSymbolIndex, resolveRefs } from "./symbol-index.js";

export interface IndexEntry {
  refid: string;
  name: string;
  kind: string;
}

const RELEVANT_KINDS = new Set(["file", "struct", "union"]);

export function parseIndex(inputDir: string): IndexEntry[] {
  const xmlPath = join(inputDir, "index.xml");
  const xml = readFileSync(xmlPath, "utf-8");

  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@_",
    isArray: (name) => name === "compound" || name === "member",
  });

  const doc = parser.parse(xml);
  const compounds: unknown[] = doc.doxygenindex?.compound ?? [];

  const entries: IndexEntry[] = [];

  for (const c of compounds) {
    const compound = c as Record<string, unknown>;
    const kind = compound["@_kind"] as string;
    const refid = compound["@_refid"] as string;
    const name = compound["name"] as string;

    if (RELEVANT_KINDS.has(kind)) {
      entries.push({ refid, name, kind });
    }
  }

  return entries;
}

export async function parse(inputDir: string): Promise<ParseResult> {
  const indexEntries = parseIndex(inputDir);

  // Only parse file compounds — structs are inlined via innerclass refs
  const fileEntries = indexEntries.filter((e) => e.kind === "file");

  const structEntries = new Map(
    indexEntries
      .filter((e) => e.kind === "struct" || e.kind === "union")
      .map((e) => [e.refid, e]),
  );

  const files: DoxygenFile[] = [];
  for (const entry of fileEntries) {
    const xmlPath = join(inputDir, `${entry.refid}.xml`);
    if (!existsSync(xmlPath)) continue;
    try {
      files.push(parseCompound(inputDir, entry.refid, structEntries));
    } catch {
      // Skip files that fail to parse
    }
  }

  const index = buildSymbolIndex(files);
  resolveRefs(files, index);

  return { files, index };
}
