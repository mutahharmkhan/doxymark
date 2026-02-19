import type {
  DoxygenFunction,
  DoxygenEnum,
  DoxygenTypedef,
  DoxygenMacro,
  DoxygenVariable,
  DoxygenFriend,
  EnumValue,
  Param,
  TemplateParam,
} from "./types.js";
import { parseTypeRef } from "./type-ref.js";
import { parseDescription, parseBriefDescription } from "./description.js";
import type { WarningCollector } from "./warnings.js";
import { createNullCollector } from "./warnings.js";

type MemberDef = Record<string, unknown>;

export interface ExtractedMembers {
  functions: DoxygenFunction[];
  enums: DoxygenEnum[];
  typedefs: DoxygenTypedef[];
  macros: DoxygenMacro[];
  variables: DoxygenVariable[];
  friends: DoxygenFriend[];
}

export function extractMembers(
  sectionDefs: unknown[],
  collector?: WarningCollector,
): ExtractedMembers {
  const col = collector ?? createNullCollector();
  const result: ExtractedMembers = {
    functions: [],
    enums: [],
    typedefs: [],
    macros: [],
    variables: [],
    friends: [],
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
          result.functions.push(extractFunction(m, col));
          break;
        case "enum":
          result.enums.push(extractEnum(m, col));
          break;
        case "typedef":
          result.typedefs.push(extractTypedef(m, col));
          break;
        case "define":
          result.macros.push(extractMacro(m, col));
          break;
        case "variable":
          result.variables.push(extractVariable(m, col));
          break;
        case "friend":
          result.friends.push(extractFriend(m, col));
          break;
        case "signal":
        case "slot":
        case "property":
        case "event":
        case "dcop":
        case "prototype":
        case "interface":
        case "service":
          col.warn(`Skipping unsupported member kind "${kind}": ${String(m["name"] ?? "")}`);
          break;
        default:
          col.warn(`Unknown member kind: ${kind}`);
          break;
      }
    }
  }

  return result;
}

function extractFunction(
  m: MemberDef,
  collector: WarningCollector,
): DoxygenFunction {
  const name = String(m["name"] ?? "");
  const id = String(m["@_id"] ?? "");
  const isStatic = m["@_static"] === "yes";
  const returnType = parseTypeRef(m["type"]);

  // Parse params
  const params = extractParams(m["param"]);

  // Parse descriptions
  const brief = parseBriefDescription(m["briefdescription"], collector);
  const desc = parseDescription(m["detaileddescription"], collector);

  // Cross-reference param descriptions from <parameterlist>
  for (const param of params) {
    const paramDesc = desc.paramDescriptions.get(param.name);
    if (paramDesc) {
      param.description = paramDesc;
    }
    const direction = desc.paramDirections.get(param.name);
    if (direction) {
      param.direction = direction;
    }
  }

  // C++ attributes
  const isConst = m["@_const"] === "yes" ? true : undefined;
  const isConstexpr = m["@_constexpr"] === "yes" ? true : undefined;
  const isNoexcept = m["@_noexcept"] === "yes" ? true : undefined;
  const isVolatile = m["@_volatile"] === "yes" ? true : undefined;
  const isInline = m["@_inline"] === "yes" ? true : undefined;
  const isExplicit = m["@_explicit"] === "yes" ? true : undefined;
  const isFinal = m["@_final"] === "yes" ? true : undefined;
  const isNodiscard = m["@_nodiscard"] === "yes" ? true : undefined;

  const virtStr = String(m["@_virt"] ?? "non-virtual");
  const virtualKind =
    virtStr === "virtual" || virtStr === "pure-virtual"
      ? (virtStr as "virtual" | "pure-virtual")
      : undefined;

  const protStr = String(m["@_prot"] ?? "");
  const protection =
    protStr === "public" || protStr === "protected" || protStr === "private"
      ? protStr
      : undefined;

  const argsstring = m["argsstring"]
    ? String(m["argsstring"])
    : undefined;
  const definition = m["definition"]
    ? String(m["definition"])
    : undefined;

  // Template params
  const templateParams = extractTemplateParams(m["templateparamlist"], desc, collector);

  // Inbody description
  const inbodyDesc = m["inbodydescription"]
    ? parseDescription(m["inbodydescription"], collector)
    : undefined;

  return {
    name,
    id,
    returnType,
    params,
    brief,
    description: desc.markdown,
    returnDescription: desc.returnDescription,
    inbodyDescription: inbodyDesc?.markdown || undefined,
    retvalDescriptions: desc.retvalDescriptions,
    exceptions: desc.exceptionDescriptions,
    notes: desc.notes,
    warnings: desc.warnings,
    since: desc.since,
    deprecated: desc.deprecated,
    seeAlso: desc.seeAlso,
    isStatic,
    additionalSections: desc.additionalSections,
    isConst,
    isConstexpr,
    isNoexcept,
    isVolatile,
    isInline,
    isExplicit,
    virtualKind,
    isFinal,
    isNodiscard,
    protection,
    argsstring,
    definition,
    templateParams,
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

function extractTemplateParams(
  templateParamList: unknown,
  desc: { templateParamDescriptions: Map<string, string> },
  collector: WarningCollector,
): TemplateParam[] | undefined {
  if (!templateParamList || typeof templateParamList !== "object") return undefined;

  const obj = templateParamList as Record<string, unknown>;
  const params = obj["param"];
  if (!params) return undefined;

  const paramArray = Array.isArray(params) ? params : [params];
  const result: TemplateParam[] = [];

  for (const p of paramArray) {
    const pObj = p as Record<string, unknown>;
    const type = parseTypeRef(pObj["type"]);
    const name = String(pObj["declname"] ?? pObj["defname"] ?? "");
    const defaultValue = pObj["defval"]
      ? String(pObj["defval"])
      : undefined;
    const description = desc.templateParamDescriptions.get(name) ?? "";

    result.push({ type, name, defaultValue, description });
  }

  return result.length > 0 ? result : undefined;
}

function extractEnum(
  m: MemberDef,
  collector: WarningCollector,
): DoxygenEnum {
  const name = String(m["name"] ?? "");
  const id = String(m["@_id"] ?? "");
  const brief = parseBriefDescription(m["briefdescription"], collector);
  const desc = parseDescription(m["detaileddescription"], collector);

  const values: EnumValue[] = [];
  const enumValues = m["enumvalue"];
  if (enumValues) {
    const valArray = Array.isArray(enumValues) ? enumValues : [enumValues];
    for (const v of valArray) {
      const vObj = v as Record<string, unknown>;
      const valBrief = parseBriefDescription(vObj["briefdescription"], collector);
      const valDesc = parseDescription(vObj["detaileddescription"], collector);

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
    additionalSections: desc.additionalSections,
  };
}

function extractTypedef(
  m: MemberDef,
  collector: WarningCollector,
): DoxygenTypedef {
  const name = String(m["name"] ?? "");
  const id = String(m["@_id"] ?? "");
  const type = parseTypeRef(m["type"]);
  const brief = parseBriefDescription(m["briefdescription"], collector);
  const desc = parseDescription(m["detaileddescription"], collector);

  return {
    name,
    id,
    type,
    brief,
    description: desc.markdown,
    additionalSections: desc.additionalSections,
  };
}

function extractMacro(
  m: MemberDef,
  collector: WarningCollector,
): DoxygenMacro {
  const name = String(m["name"] ?? "");
  const id = String(m["@_id"] ?? "");
  const brief = parseBriefDescription(m["briefdescription"], collector);
  const desc = parseDescription(m["detaileddescription"], collector);

  let params: string[] | undefined;
  const paramNode = m["param"];
  if (paramNode) {
    const paramArray = Array.isArray(paramNode) ? paramNode : [paramNode];
    params = paramArray.map((p) => {
      const pObj = p as Record<string, unknown>;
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
    additionalSections: desc.additionalSections,
  };
}

function extractVariable(
  m: MemberDef,
  collector: WarningCollector,
): DoxygenVariable {
  const name = String(m["name"] ?? "");
  const id = String(m["@_id"] ?? "");
  const type = parseTypeRef(m["type"]);
  const brief = parseBriefDescription(m["briefdescription"], collector);
  const desc = parseDescription(m["detaileddescription"], collector);

  return {
    name,
    id,
    type,
    brief,
    description: desc.markdown,
    additionalSections: desc.additionalSections,
  };
}

function extractFriend(
  m: MemberDef,
  collector: WarningCollector,
): DoxygenFriend {
  const name = String(m["name"] ?? "");
  const id = String(m["@_id"] ?? "");
  const type = parseTypeRef(m["type"]);
  const brief = parseBriefDescription(m["briefdescription"], collector);
  const desc = parseDescription(m["detaileddescription"], collector);

  return { name, id, type, brief, description: desc.markdown };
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

export { extractTemplateParams };
