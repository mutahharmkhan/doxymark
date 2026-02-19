import type {
  DoxygenFunction,
  DoxygenEnum,
  DoxygenTypedef,
  DoxygenMacro,
  DoxygenVariable,
  EnumValue,
  Param,
} from "./types.js";
import { parseTypeRef } from "./type-ref.js";
import { parseDescription, parseBriefDescription } from "./description.js";

type MemberDef = Record<string, unknown>;

export interface ExtractedMembers {
  functions: DoxygenFunction[];
  enums: DoxygenEnum[];
  typedefs: DoxygenTypedef[];
  macros: DoxygenMacro[];
  variables: DoxygenVariable[];
}

export function extractMembers(sectionDefs: unknown[]): ExtractedMembers {
  const result: ExtractedMembers = {
    functions: [],
    enums: [],
    typedefs: [],
    macros: [],
    variables: [],
  };

  for (const section of sectionDefs) {
    const sectionObj = section as Record<string, unknown>;
    const memberDefs = sectionObj["memberdef"];
    if (!memberDefs) continue;

    const members = Array.isArray(memberDefs) ? memberDefs : [memberDefs];

    for (const member of members) {
      const m = member as MemberDef;
      const kind = String(m["@_kind"] ?? "");

      switch (kind) {
        case "function":
          result.functions.push(extractFunction(m));
          break;
        case "enum":
          result.enums.push(extractEnum(m));
          break;
        case "typedef":
          result.typedefs.push(extractTypedef(m));
          break;
        case "define":
          result.macros.push(extractMacro(m));
          break;
        case "variable":
          result.variables.push(extractVariable(m));
          break;
      }
    }
  }

  return result;
}

function extractFunction(m: MemberDef): DoxygenFunction {
  const name = String(m["name"] ?? "");
  const id = String(m["@_id"] ?? "");
  const isStatic = m["@_static"] === "yes";
  const returnType = parseTypeRef(m["type"]);

  // Parse params
  const params = extractParams(m["param"]);

  // Parse descriptions
  const brief = parseBriefDescription(m["briefdescription"]);
  const desc = parseDescription(m["detaileddescription"]);

  // Cross-reference param descriptions from <parameterlist>
  for (const param of params) {
    const paramDesc = desc.paramDescriptions.get(param.name);
    if (paramDesc) {
      param.description = paramDesc;
    }
  }

  return {
    name,
    id,
    returnType,
    params,
    brief,
    description: desc.markdown,
    returnDescription: desc.returnDescription,
    notes: desc.notes,
    warnings: desc.warnings,
    since: desc.since,
    deprecated: desc.deprecated,
    seeAlso: desc.seeAlso,
    isStatic,
    additionalSections: desc.additionalSections,
  };
}

function extractParams(paramNode: unknown): Param[] {
  if (!paramNode) return [];
  const paramArray = Array.isArray(paramNode) ? paramNode : [paramNode];
  const params: Param[] = [];

  for (const p of paramArray) {
    const pObj = p as Record<string, unknown>;
    const name = String(pObj["declname"] ?? pObj["defname"] ?? "");
    const type = parseTypeRef(pObj["type"]);
    const defaultValue = pObj["defval"]
      ? String(pObj["defval"])
      : undefined;

    params.push({
      name,
      type,
      description: "",
      defaultValue,
    });
  }

  return params;
}

function extractEnum(m: MemberDef): DoxygenEnum {
  const name = String(m["name"] ?? "");
  const id = String(m["@_id"] ?? "");
  const brief = parseBriefDescription(m["briefdescription"]);
  const desc = parseDescription(m["detaileddescription"]);

  const values: EnumValue[] = [];
  const enumValues = m["enumvalue"];
  if (enumValues) {
    const valArray = Array.isArray(enumValues) ? enumValues : [enumValues];
    for (const v of valArray) {
      const vObj = v as Record<string, unknown>;
      const valBrief = parseBriefDescription(vObj["briefdescription"]);
      const valDesc = parseDescription(vObj["detaileddescription"]);

      values.push({
        name: String(vObj["name"] ?? ""),
        id: String(vObj["@_id"] ?? ""),
        brief: valBrief,
        description: valDesc.markdown,
        initializer: vObj["initializer"]
          ? String(vObj["initializer"])
          : undefined,
      });
    }
  }

  return {
    name,
    id,
    brief,
    description: desc.markdown,
    values,
  };
}

function extractTypedef(m: MemberDef): DoxygenTypedef {
  const name = String(m["name"] ?? "");
  const id = String(m["@_id"] ?? "");
  const type = parseTypeRef(m["type"]);
  const brief = parseBriefDescription(m["briefdescription"]);
  const desc = parseDescription(m["detaileddescription"]);

  return {
    name,
    id,
    type,
    brief,
    description: desc.markdown,
  };
}

function extractMacro(m: MemberDef): DoxygenMacro {
  const name = String(m["name"] ?? "");
  const id = String(m["@_id"] ?? "");
  const brief = parseBriefDescription(m["briefdescription"]);
  const desc = parseDescription(m["detaileddescription"]);

  // Function-like macros have params
  let params: string[] | undefined;
  const paramNode = m["param"];
  if (paramNode) {
    const paramArray = Array.isArray(paramNode) ? paramNode : [paramNode];
    params = paramArray.map((p) => {
      const pObj = p as Record<string, unknown>;
      // Macro params may only have defname
      return String(pObj["defname"] ?? pObj["declname"] ?? "");
    });
  }

  const initializer = m["initializer"]
    ? extractTextContent(m["initializer"])
    : undefined;

  return {
    name,
    id,
    params,
    initializer,
    brief,
    description: desc.markdown,
  };
}

function extractVariable(m: MemberDef): DoxygenVariable {
  const name = String(m["name"] ?? "");
  const id = String(m["@_id"] ?? "");
  const type = parseTypeRef(m["type"]);
  const brief = parseBriefDescription(m["briefdescription"]);
  const desc = parseDescription(m["detaileddescription"]);

  return {
    name,
    id,
    type,
    brief,
    description: desc.markdown,
  };
}

function extractTextContent(node: unknown): string {
  if (typeof node === "string") return node;
  if (typeof node === "number") return String(node);
  if (typeof node !== "object" || node === null) return "";

  const obj = node as Record<string, unknown>;
  const parts: string[] = [];

  if (obj["#text"] !== undefined) parts.push(String(obj["#text"]));

  const ref = obj["ref"];
  if (ref) {
    const refs = Array.isArray(ref) ? ref : [ref];
    for (const r of refs) {
      if (typeof r === "string") parts.push(r);
      else if (typeof r === "object" && r !== null) {
        parts.push(String((r as Record<string, unknown>)["#text"] ?? ""));
      }
    }
  }

  return parts.join("").trim();
}
