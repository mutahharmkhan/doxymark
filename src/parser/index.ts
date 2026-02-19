import { readFileSync, existsSync } from "node:fs";
import { join } from "node:path";
import { XMLParser } from "fast-xml-parser";
import type {
  ParseResult,
  DoxygenFile,
  DoxygenCompound,
} from "./types.js";
import {
  parseCompound,
  parseClassCompound,
  parseNamespaceCompound,
  parseGroupCompound,
  parsePageCompound,
} from "./compound.js";
import { buildSymbolIndex, resolveRefs, resolveDescriptionRefs } from "./symbol-index.js";
import { createWarningCollector } from "./warnings.js";

export interface IndexEntry {
  refid: string;
  name: string;
  kind: string;
}

const RELEVANT_KINDS = new Set(["file", "struct", "union", "class", "namespace", "group", "page", "example"]);

/** Compound kinds that are known-unsupported but should warn */
const WARN_COMPOUND_KINDS = new Set([
  "interface",
  "protocol",
  "category",
  "service",
  "singleton",
  "exception",
  "type",
  "concept",
  "module",
  "requirement",
]);

/** Compound kinds that are structural and silently skipped */
const SILENT_SKIP_KINDS = new Set(["dir"]);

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
  const collector = createWarningCollector();

  // Read all index entries including non-relevant kinds for warnings
  const xmlPath = join(inputDir, "index.xml");
  const xml = readFileSync(xmlPath, "utf-8");
  const parser = new XMLParser({
    ignoreAttributes: false,
    attributeNamePrefix: "@_",
    isArray: (name) => name === "compound" || name === "member",
  });
  const doc = parser.parse(xml);
  const allCompounds: unknown[] = doc.doxygenindex?.compound ?? [];

  // Emit warnings for known-unsupported compound kinds
  for (const c of allCompounds) {
    const compound = c as Record<string, unknown>;
    const kind = compound["@_kind"] as string;
    const name = compound["name"] as string;
    if (WARN_COMPOUND_KINDS.has(kind)) {
      collector.warn(`Skipping unsupported compound kind "${kind}": ${name}`);
    }
    // SILENT_SKIP_KINDS and RELEVANT_KINDS are intentionally not warned about
  }

  const indexEntries = parseIndex(inputDir);

  // Separate entries by kind
  const fileEntries = indexEntries.filter((e) => e.kind === "file");
  const classEntries = indexEntries.filter((e) => e.kind === "class");
  const namespaceEntries = indexEntries.filter((e) => e.kind === "namespace");
  const groupEntries = indexEntries.filter((e) => e.kind === "group");
  const pageEntries = indexEntries.filter((e) => e.kind === "page" || e.kind === "example");

  const structEntries = new Map(
    indexEntries
      .filter((e) => e.kind === "struct" || e.kind === "union")
      .map((e) => [e.refid, e]),
  );

  const compounds: DoxygenCompound[] = [];

  // Parse file compounds
  for (const entry of fileEntries) {
    const entryPath = join(inputDir, `${entry.refid}.xml`);
    if (!existsSync(entryPath)) continue;
    try {
      compounds.push(parseCompound(inputDir, entry.refid, structEntries, collector));
    } catch (e) {
      collector.warn(
        `Failed to parse file ${entry.name}: ${e instanceof Error ? e.message : String(e)}`,
      );
    }
  }

  // Parse class compounds
  for (const entry of classEntries) {
    const entryPath = join(inputDir, `${entry.refid}.xml`);
    if (!existsSync(entryPath)) continue;
    try {
      compounds.push(parseClassCompound(inputDir, entry.refid, collector));
    } catch (e) {
      collector.warn(
        `Failed to parse class ${entry.name}: ${e instanceof Error ? e.message : String(e)}`,
      );
    }
  }

  // Parse namespace compounds
  for (const entry of namespaceEntries) {
    const entryPath = join(inputDir, `${entry.refid}.xml`);
    if (!existsSync(entryPath)) continue;
    try {
      compounds.push(parseNamespaceCompound(inputDir, entry.refid, structEntries, collector));
    } catch (e) {
      collector.warn(
        `Failed to parse namespace ${entry.name}: ${e instanceof Error ? e.message : String(e)}`,
      );
    }
  }

  // Parse group compounds
  for (const entry of groupEntries) {
    const entryPath = join(inputDir, `${entry.refid}.xml`);
    if (!existsSync(entryPath)) continue;
    try {
      compounds.push(parseGroupCompound(inputDir, entry.refid, structEntries, collector));
    } catch (e) {
      collector.warn(
        `Failed to parse group ${entry.name}: ${e instanceof Error ? e.message : String(e)}`,
      );
    }
  }

  // Parse page/example compounds
  for (const entry of pageEntries) {
    const entryPath = join(inputDir, `${entry.refid}.xml`);
    if (!existsSync(entryPath)) continue;
    try {
      compounds.push(parsePageCompound(inputDir, entry.refid, collector));
    } catch (e) {
      collector.warn(
        `Failed to parse page ${entry.name}: ${e instanceof Error ? e.message : String(e)}`,
      );
    }
  }

  // Filtered view for backwards compat
  const files = compounds.filter((c): c is DoxygenFile => c.kind === "file");

  const { index, refidMap } = buildSymbolIndex(compounds, collector);
  resolveRefs(compounds, index);
  resolveDescriptionRefs(compounds, refidMap);

  return { compounds, files, index, warnings: collector.getWarnings() };
}
