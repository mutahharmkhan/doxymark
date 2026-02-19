import { readFileSync } from "node:fs";
import { join } from "node:path";
import { XMLParser } from "fast-xml-parser";
import type { DoxygenFile, DoxygenStruct, StructMember } from "./types.js";
import { extractMembers } from "./members.js";
import { parseBriefDescription, parseDescription } from "./description.js";
import { parseTypeRef } from "./type-ref.js";
import type { IndexEntry } from "./index.js";

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  isArray: (name) =>
    name === "sectiondef" ||
    name === "memberdef" ||
    name === "param" ||
    name === "enumvalue" ||
    name === "innerclass" ||
    name === "row" ||
    name === "entry" ||
    name === "codeline" ||
    name === "highlight" ||
    name === "parameteritem" ||
    name === "listitem",
  trimValues: false,
  textNodeName: "#text",
});

export function parseCompound(
  inputDir: string,
  refid: string,
  structEntries: Map<string, IndexEntry>,
): DoxygenFile {
  const xmlPath = join(inputDir, `${refid}.xml`);
  const xml = readFileSync(xmlPath, "utf-8");
  const doc = xmlParser.parse(xml);

  const compoundDef = doc.doxygen?.compounddef;
  if (!compoundDef) {
    throw new Error(`No compounddef found in ${xmlPath}`);
  }

  const name = String(compoundDef["compoundname"] ?? "");
  const id = String(compoundDef["@_id"] ?? refid);

  // Extract file location for path derivation
  const location = compoundDef["location"] as Record<string, unknown> | undefined;
  const filePath = deriveFilePath(name, location);

  // Parse brief and detailed descriptions
  const brief = parseBriefDescription(compoundDef["briefdescription"]);
  const desc = parseDescription(compoundDef["detaileddescription"]);

  // Extract members from sectiondefs
  const sectionDefs = compoundDef["sectiondef"] ?? [];
  const sectionArray = Array.isArray(sectionDefs) ? sectionDefs : [sectionDefs];
  const members = extractMembers(sectionArray);

  // Parse inner class/struct references
  const structs = parseInnerClasses(inputDir, compoundDef, structEntries);

  return {
    name: extractFileName(name),
    compoundId: id,
    path: filePath,
    brief,
    description: desc.markdown,
    functions: members.functions,
    enums: members.enums,
    structs,
    typedefs: members.typedefs,
    macros: members.macros,
    variables: members.variables,
  };
}

function parseInnerClasses(
  inputDir: string,
  compoundDef: Record<string, unknown>,
  structEntries: Map<string, IndexEntry>,
): DoxygenStruct[] {
  const innerClasses = compoundDef["innerclass"];
  if (!innerClasses) return [];

  const classArray = Array.isArray(innerClasses) ? innerClasses : [innerClasses];
  const structs: DoxygenStruct[] = [];

  for (const ic of classArray) {
    let refid: string;
    let structName: string;

    if (typeof ic === "string") {
      // Simple text node — find the refid from structEntries by name
      structName = ic;
      const entry = [...structEntries.values()].find((e) => e.name === ic);
      if (!entry) continue;
      refid = entry.refid;
    } else if (typeof ic === "object" && ic !== null) {
      const icObj = ic as Record<string, unknown>;
      refid = String(icObj["@_refid"] ?? "");
      structName = String(icObj["#text"] ?? "");
    } else {
      continue;
    }

    if (!refid) continue;

    try {
      const struct = parseStructCompound(inputDir, refid, structName);
      if (struct) {
        structs.push(struct);
      }
    } catch {
      // Struct file may not exist — skip silently
    }
  }

  return structs;
}

function parseStructCompound(
  inputDir: string,
  refid: string,
  fallbackName: string,
): DoxygenStruct | null {
  const xmlPath = join(inputDir, `${refid}.xml`);
  let xml: string;
  try {
    xml = readFileSync(xmlPath, "utf-8");
  } catch {
    return null;
  }

  const doc = xmlParser.parse(xml);
  const compoundDef = doc.doxygen?.compounddef;
  if (!compoundDef) return null;

  const name = String(compoundDef["compoundname"] ?? fallbackName);
  const id = String(compoundDef["@_id"] ?? refid);
  const brief = parseBriefDescription(compoundDef["briefdescription"]);
  const desc = parseDescription(compoundDef["detaileddescription"]);

  const members: StructMember[] = [];
  const sectionDefs = compoundDef["sectiondef"];
  if (sectionDefs) {
    const sections = Array.isArray(sectionDefs) ? sectionDefs : [sectionDefs];
    for (const section of sections) {
      const sectionObj = section as Record<string, unknown>;
      const memberDefs = sectionObj["memberdef"];
      if (!memberDefs) continue;

      const mArray = Array.isArray(memberDefs) ? memberDefs : [memberDefs];
      for (const m of mArray) {
        const mObj = m as Record<string, unknown>;
        const kind = String(mObj["@_kind"] ?? "");
        if (kind !== "variable") continue;

        const memberBrief = parseBriefDescription(mObj["briefdescription"]);
        const memberDesc = parseDescription(mObj["detaileddescription"]);

        members.push({
          name: String(mObj["name"] ?? ""),
          type: parseTypeRef(mObj["type"]),
          brief: memberBrief,
          description: memberDesc.markdown,
        });
      }
    }
  }

  return {
    name,
    id,
    brief,
    description: desc.markdown,
    members,
  };
}

function deriveFilePath(compoundName: string, location: Record<string, unknown> | undefined): string {
  // The compound name for a file is the full header path like "lv_obj.h"
  // The location has the actual file system path
  // We want a relative path like "core/lv_obj.h"

  if (location) {
    const file = String(location["@_file"] ?? "");
    // Extract path relative to the source root
    // Look for patterns like /src/core/lv_obj.h and extract core/lv_obj.h
    const srcMatch = file.match(/\/src\/(.+)$/);
    if (srcMatch) {
      return srcMatch[1];
    }
  }

  // Fallback: use compound name as-is
  return compoundName;
}

function extractFileName(compoundName: string): string {
  // Compound name might be a full path like "src/core/lv_obj.h"
  // We want just the filename "lv_obj.h"
  const parts = compoundName.split("/");
  return parts[parts.length - 1];
}
