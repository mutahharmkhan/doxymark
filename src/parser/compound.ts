import { readFileSync } from "node:fs";
import { join } from "node:path";
import { XMLParser } from "fast-xml-parser";
import type {
  DoxygenFile,
  DoxygenStruct,
  DoxygenClassCompound,
  DoxygenNamespaceCompound,
  DoxygenGroupCompound,
  DoxygenPageCompound,
  StructMember,
  AccessSection,
  BaseClassRef,
  DerivedClassRef,
  DoxygenFriend,
  TemplateParam,
} from "./types.js";
import { extractMembers, extractTemplateParams } from "./members.js";
import { parseBriefDescription, parseDescription } from "./description.js";
import { parseTypeRef } from "./type-ref.js";
import type { IndexEntry } from "./index.js";
import type { WarningCollector } from "./warnings.js";
import { createNullCollector } from "./warnings.js";

const xmlParser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@_",
  isArray: (name) =>
    name === "sectiondef" ||
    name === "memberdef" ||
    name === "param" ||
    name === "enumvalue" ||
    name === "innerclass" ||
    name === "innernamespace" ||
    name === "basecompoundref" ||
    name === "derivedcompoundref" ||
    name === "row" ||
    name === "entry" ||
    name === "codeline" ||
    name === "highlight" ||
    name === "parameteritem" ||
    name === "listitem" ||
    name === "sect1" ||
    name === "sect2" ||
    name === "sect3" ||
    name === "sect4" ||
    name === "sect5" ||
    name === "sect6" ||
    name === "xrefsect" ||
    name === "innergroup",
  trimValues: false,
  textNodeName: "#text",
});

export function parseCompound(
  inputDir: string,
  refid: string,
  structEntries: Map<string, IndexEntry>,
  collector?: WarningCollector,
): DoxygenFile {
  const col = collector ?? createNullCollector();
  const xmlPath = join(inputDir, `${refid}.xml`);
  const xml = readFileSync(xmlPath, "utf-8");
  const doc = xmlParser.parse(xml);

  const compoundDef = doc.doxygen?.compounddef;
  if (!compoundDef) {
    throw new Error(`No compounddef found in ${xmlPath}`);
  }

  const name = String(compoundDef["compoundname"] ?? "");
  const id = String(compoundDef["@_id"] ?? refid);

  const location = compoundDef["location"] as Record<string, unknown> | undefined;
  const filePath = deriveFilePath(name, location);

  const brief = parseBriefDescription(compoundDef["briefdescription"], col);
  const desc = parseDescription(compoundDef["detaileddescription"], col);

  const sectionDefs = compoundDef["sectiondef"] ?? [];
  const sectionArray = Array.isArray(sectionDefs) ? sectionDefs : [sectionDefs];
  const members = extractMembers(sectionArray, col);

  const structs = parseInnerClasses(inputDir, compoundDef, structEntries, col);

  return {
    kind: "file",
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

export function parseClassCompound(
  inputDir: string,
  refid: string,
  collector: WarningCollector,
): DoxygenClassCompound {
  const xmlPath = join(inputDir, `${refid}.xml`);
  const xml = readFileSync(xmlPath, "utf-8");
  const doc = xmlParser.parse(xml);

  const compoundDef = doc.doxygen?.compounddef;
  if (!compoundDef) {
    throw new Error(`No compounddef found in ${xmlPath}`);
  }

  const name = String(compoundDef["compoundname"] ?? "");
  const id = String(compoundDef["@_id"] ?? refid);
  const isAbstract = compoundDef["@_abstract"] === "yes" ? true : undefined;

  const brief = parseBriefDescription(compoundDef["briefdescription"], collector);
  const desc = parseDescription(compoundDef["detaileddescription"], collector);

  // Template params
  const templateParams = extractTemplateParams(
    compoundDef["templateparamlist"],
    desc,
    collector,
  );

  // Base classes
  const baseClasses = extractBaseClasses(compoundDef);

  // Derived classes
  const derivedClasses = extractDerivedClasses(compoundDef);

  // Extract access sections
  const accessSections = extractAccessSections(compoundDef, collector);

  // Extract friends from friend sections
  const friends = extractFriendsFromSections(compoundDef, collector);

  // Path derivation
  const location = compoundDef["location"] as Record<string, unknown> | undefined;
  const filePath = deriveClassPath(name, location);

  return {
    kind: "class",
    name,
    compoundId: id,
    path: filePath,
    brief,
    description: desc.markdown,
    templateParams,
    baseClasses,
    derivedClasses,
    accessSections,
    friends,
    isAbstract,
    additionalSections: desc.additionalSections,
  };
}

export function parseNamespaceCompound(
  inputDir: string,
  refid: string,
  structEntries: Map<string, IndexEntry>,
  collector: WarningCollector,
): DoxygenNamespaceCompound {
  const xmlPath = join(inputDir, `${refid}.xml`);
  const xml = readFileSync(xmlPath, "utf-8");
  const doc = xmlParser.parse(xml);

  const compoundDef = doc.doxygen?.compounddef;
  if (!compoundDef) {
    throw new Error(`No compounddef found in ${xmlPath}`);
  }

  const name = String(compoundDef["compoundname"] ?? "");
  const id = String(compoundDef["@_id"] ?? refid);

  const brief = parseBriefDescription(compoundDef["briefdescription"], collector);
  const desc = parseDescription(compoundDef["detaileddescription"], collector);

  // Extract members from sectiondefs
  const sectionDefs = compoundDef["sectiondef"] ?? [];
  const sectionArray = Array.isArray(sectionDefs) ? sectionDefs : [sectionDefs];
  const members = extractMembers(sectionArray, collector);

  // Inner structs
  const structs = parseInnerClasses(inputDir, compoundDef, structEntries, collector);

  // Inner namespaces
  const namespaces: string[] = [];
  const innerNs = compoundDef["innernamespace"];
  if (innerNs) {
    const nsArray = Array.isArray(innerNs) ? innerNs : [innerNs];
    for (const ns of nsArray) {
      if (typeof ns === "string") {
        namespaces.push(ns);
      } else if (typeof ns === "object" && ns !== null) {
        namespaces.push(String((ns as Record<string, unknown>)["#text"] ?? ""));
      }
    }
  }

  // Path derivation: namespace name with :: → /
  const filePath = name.replace(/::/g, "/");

  return {
    kind: "namespace",
    name,
    compoundId: id,
    path: filePath,
    brief,
    description: desc.markdown,
    functions: members.functions,
    enums: members.enums,
    structs,
    typedefs: members.typedefs,
    variables: members.variables,
    namespaces,
    additionalSections: desc.additionalSections,
  };
}

export function parseGroupCompound(
  inputDir: string,
  refid: string,
  structEntries: Map<string, IndexEntry>,
  collector: WarningCollector,
): DoxygenGroupCompound {
  const xmlPath = join(inputDir, `${refid}.xml`);
  const xml = readFileSync(xmlPath, "utf-8");
  const doc = xmlParser.parse(xml);

  const compoundDef = doc.doxygen?.compounddef;
  if (!compoundDef) {
    throw new Error(`No compounddef found in ${xmlPath}`);
  }

  const name = String(compoundDef["compoundname"] ?? "");
  const id = String(compoundDef["@_id"] ?? refid);
  const title = compoundDef["title"] ? String(compoundDef["title"]) : name;

  const brief = parseBriefDescription(compoundDef["briefdescription"], collector);
  const desc = parseDescription(compoundDef["detaileddescription"], collector);

  // Extract members
  const sectionDefs = compoundDef["sectiondef"] ?? [];
  const sectionArray = Array.isArray(sectionDefs) ? sectionDefs : [sectionDefs];
  const members = extractMembers(sectionArray, collector);

  // Inner structs
  const structs = parseInnerClasses(inputDir, compoundDef, structEntries, collector);

  // Inner groups
  const innerGroups: string[] = [];
  const innerGroupRefs = compoundDef["innergroup"];
  if (innerGroupRefs) {
    const groupArray = Array.isArray(innerGroupRefs) ? innerGroupRefs : [innerGroupRefs];
    for (const g of groupArray) {
      if (typeof g === "string") {
        innerGroups.push(g);
      } else if (typeof g === "object" && g !== null) {
        innerGroups.push(String((g as Record<string, unknown>)["#text"] ?? ""));
      }
    }
  }

  // Path: sanitized group name
  const filePath = name.replace(/[^a-zA-Z0-9_/-]/g, "_");

  return {
    kind: "group",
    name,
    compoundId: id,
    path: filePath,
    title,
    brief,
    description: desc.markdown,
    functions: members.functions,
    enums: members.enums,
    structs,
    typedefs: members.typedefs,
    macros: members.macros,
    variables: members.variables,
    innerGroups,
    additionalSections: desc.additionalSections,
  };
}

export function parsePageCompound(
  inputDir: string,
  refid: string,
  collector: WarningCollector,
): DoxygenPageCompound {
  const xmlPath = join(inputDir, `${refid}.xml`);
  const xml = readFileSync(xmlPath, "utf-8");
  const doc = xmlParser.parse(xml);

  const compoundDef = doc.doxygen?.compounddef;
  if (!compoundDef) {
    throw new Error(`No compounddef found in ${xmlPath}`);
  }

  const name = String(compoundDef["compoundname"] ?? "");
  const id = String(compoundDef["@_id"] ?? refid);
  const title = compoundDef["title"] ? String(compoundDef["title"]) : name;

  const brief = parseBriefDescription(compoundDef["briefdescription"], collector);
  const desc = parseDescription(compoundDef["detaileddescription"], collector);

  // Path: sanitized page name
  const filePath = name.replace(/[^a-zA-Z0-9_/-]/g, "_");

  return {
    kind: "page",
    name,
    compoundId: id,
    path: filePath,
    title,
    brief,
    description: desc.markdown,
  };
}

// ── Internal helpers ──

function extractBaseClasses(compoundDef: Record<string, unknown>): BaseClassRef[] {
  const baseRefs = compoundDef["basecompoundref"];
  if (!baseRefs) return [];

  const refs = Array.isArray(baseRefs) ? baseRefs : [baseRefs];
  return refs.map((ref) => {
    if (typeof ref === "string") {
      return { name: ref, protection: "public" as const, virtual: false };
    }
    const obj = ref as Record<string, unknown>;
    const name = String(obj["#text"] ?? "");
    const refid = obj["@_refid"] ? String(obj["@_refid"]) : undefined;
    const prot = String(obj["@_prot"] ?? "public");
    const virt = String(obj["@_virt"] ?? "non-virtual");
    return {
      name,
      refid,
      protection: (prot === "protected" || prot === "private" ? prot : "public") as
        "public" | "protected" | "private",
      virtual: virt === "virtual",
    };
  });
}

function extractDerivedClasses(compoundDef: Record<string, unknown>): DerivedClassRef[] {
  const derivedRefs = compoundDef["derivedcompoundref"];
  if (!derivedRefs) return [];

  const refs = Array.isArray(derivedRefs) ? derivedRefs : [derivedRefs];
  return refs.map((ref) => {
    if (typeof ref === "string") {
      return { name: ref };
    }
    const obj = ref as Record<string, unknown>;
    return {
      name: String(obj["#text"] ?? ""),
      refid: obj["@_refid"] ? String(obj["@_refid"]) : undefined,
    };
  });
}

/** Known non-access sectiondef kinds that don't need a warning */
const KNOWN_NON_ACCESS_KINDS = new Set([
  "friend", "related", "user-defined",
  "func", "enum", "typedef", "define", "var",
  "signal", "dcop-func", "property", "event",
]);

/** Map sectiondef @_kind to access level */
function sectionKindToAccess(kind: string): "public" | "protected" | "private" | null {
  if (kind.startsWith("public")) return "public";
  if (kind.startsWith("protected")) return "protected";
  if (kind.startsWith("private")) return "private";
  if (kind.startsWith("package-")) return "public"; // Java package-private → public in C++ context
  return null;
}

function extractAccessSections(
  compoundDef: Record<string, unknown>,
  collector: WarningCollector,
): AccessSection[] {
  const sectionDefs = compoundDef["sectiondef"] ?? [];
  const sectionArray = Array.isArray(sectionDefs) ? sectionDefs : [sectionDefs];

  const accessMap = new Map<string, AccessSection>();

  for (const section of sectionArray) {
    const sectionObj = section as Record<string, unknown>;
    const kind = String(sectionObj["@_kind"] ?? "");

    // Skip friend sections (handled separately)
    if (kind === "friend") continue;

    const access = sectionKindToAccess(kind);
    if (!access) {
      if (!KNOWN_NON_ACCESS_KINDS.has(kind) && kind) {
        collector.warn(`Unknown sectiondef kind: "${kind}"`);
      }
      continue;
    }

    if (!accessMap.has(access)) {
      accessMap.set(access, {
        access,
        functions: [],
        variables: [],
        typedefs: [],
        enums: [],
      });
    }

    const section_ = accessMap.get(access)!;
    const members = extractMembers([sectionObj], collector);
    section_.functions.push(...members.functions);
    section_.variables.push(...members.variables);
    section_.typedefs.push(...members.typedefs);
    section_.enums.push(...members.enums);
  }

  // Return in stable order: public, protected, private
  const result: AccessSection[] = [];
  for (const access of ["public", "protected", "private"] as const) {
    const section = accessMap.get(access);
    if (section) result.push(section);
  }
  return result;
}

function extractFriendsFromSections(
  compoundDef: Record<string, unknown>,
  collector: WarningCollector,
): DoxygenFriend[] {
  const sectionDefs = compoundDef["sectiondef"] ?? [];
  const sectionArray = Array.isArray(sectionDefs) ? sectionDefs : [sectionDefs];

  const friends: DoxygenFriend[] = [];
  for (const section of sectionArray) {
    const sectionObj = section as Record<string, unknown>;
    const kind = String(sectionObj["@_kind"] ?? "");
    if (kind !== "friend") continue;

    const members = extractMembers([sectionObj], collector);
    friends.push(...members.friends);
  }
  return friends;
}

function parseInnerClasses(
  inputDir: string,
  compoundDef: Record<string, unknown>,
  structEntries: Map<string, IndexEntry>,
  collector: WarningCollector,
): DoxygenStruct[] {
  const innerClasses = compoundDef["innerclass"];
  if (!innerClasses) return [];

  const classArray = Array.isArray(innerClasses) ? innerClasses : [innerClasses];
  const structs: DoxygenStruct[] = [];

  for (const ic of classArray) {
    let refid: string;
    let structName: string;

    if (typeof ic === "string") {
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
      const struct = parseStructCompound(inputDir, refid, structName, collector);
      if (struct) {
        structs.push(struct);
      }
    } catch (e) {
      collector.warn(`Failed to parse struct ${structName}: ${e instanceof Error ? e.message : String(e)}`);
    }
  }

  return structs;
}

function parseStructCompound(
  inputDir: string,
  refid: string,
  fallbackName: string,
  collector: WarningCollector,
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
  const brief = parseBriefDescription(compoundDef["briefdescription"], collector);
  const desc = parseDescription(compoundDef["detaileddescription"], collector);

  const members: StructMember[] = [];
  const sectionDefs = compoundDef["sectiondef"];
  let extractedFunctions: import("./types.js").DoxygenFunction[] = [];
  if (sectionDefs) {
    const sections = Array.isArray(sectionDefs) ? sectionDefs : [sectionDefs];

    // Extract function members via extractMembers
    const extracted = extractMembers(sections, collector);
    extractedFunctions = extracted.functions;

    for (const section of sections) {
      const sectionObj = section as Record<string, unknown>;
      const memberDefs = sectionObj["memberdef"];
      if (!memberDefs) continue;

      const mArray = Array.isArray(memberDefs) ? memberDefs : [memberDefs];
      for (const m of mArray) {
        const mObj = m as Record<string, unknown>;
        const kind = String(mObj["@_kind"] ?? "");
        if (kind !== "variable") continue;

        const memberBrief = parseBriefDescription(mObj["briefdescription"], collector);
        const memberDesc = parseDescription(mObj["detaileddescription"], collector);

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
    functions: extractedFunctions,
    additionalSections: desc.additionalSections,
  };
}

function deriveFilePath(
  compoundName: string,
  location: Record<string, unknown> | undefined,
): string {
  if (location) {
    const file = String(location["@_file"] ?? "");
    const srcMatch = file.match(/\/src\/(.+)$/);
    if (srcMatch) {
      return srcMatch[1];
    }
  }
  return compoundName;
}

function deriveClassPath(
  className: string,
  location: Record<string, unknown> | undefined,
): string {
  if (location) {
    const file = String(location["@_file"] ?? "");
    const srcMatch = file.match(/\/src\/(.+)$/);
    if (srcMatch) {
      return srcMatch[1];
    }
  }
  // Fallback: derive from class name (replace :: with /)
  return className.replace(/::/g, "/");
}

function extractFileName(compoundName: string): string {
  const parts = compoundName.split("/");
  return parts[parts.length - 1];
}
