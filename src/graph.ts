import * as rdf from "oxigraph";
import { canonize } from "rdf-canonize";
import { turtle } from "./turtle";
import {
  OWL,
  RDFS,
  XSD,
  RDF,
  SH,
  APP,
  TYPE,
  LABEL,
  DESC,
  DOMAIN,
  RANGE,
  PARENT,
} from "./vocab";
export * from "./vocab";

export const kinds = {
  entity: OWL + "Class",
  attribute: OWL + "DatatypeProperty",
  relation: OWL + "ObjectProperty",
  action: APP + "Action",
};
export const types: Record<string, string> = Object.fromEntries(
  Object.entries({
    string: "Текст",
    decimal: "Число",
    integer: "Целое число",
    date: "Дата",
    dateTime: "Дата и время",
    boolean: "Да или нет",
    anyURI: "Ссылка",
    double: "Число с плавающей точкой",
  }).map(([k, v]) => [XSD + k, v]),
);
export type Kind = keyof typeof kinds;
export type Format = "ttl" | "owl";
export const defaultFormat: Format = "ttl";
export type Row = {
  s: string;
  p: string;
  o: string;
  dt?: string;
  lang?: string;
};
export type Item = {
  id: string;
  name: string;
  desc: string;
  kind: Kind;
  owner: string;
  target: string;
  source: string;
  unit: string;
  options: string[];
  formula: string;
  reverse: string;
  role: string;
  pre: string;
  result: string;
};
export type Position = { x: number; y: number };
export type Issue = {
  subject: string;
  message: string;
  level: "error" | "warning";
};
export const ref = (s: string, p: string, o: string): Row => ({ s, p, o });
export const str = (
  s: string,
  p: string,
  o: string,
  lang = "",
  dt = lang ? RDF + "langString" : XSD + "string",
): Row => ({ s, p, o, dt, lang });
export const key = (r: Row) => JSON.stringify([r.s, r.p, r.o, r.dt, r.lang]);
const unique = (rows: Row[]) => [
  ...new Map(rows.map((t) => [key(t), t])).values(),
];
const node = (id: string) =>
  id.startsWith("_:") ? rdf.blankNode(id.slice(2)) : rdf.namedNode(id);
const id = (n: { termType: string; value: string }) =>
  (n.termType === "BlankNode" ? "_:" : "") + n.value;
const mime = (format: Format) =>
  format === "owl" ? "application/rdf+xml" : "text/turtle";
export class BaseIriRequired extends Error {}
export function parse(text: string, format: Format, baseIri?: string): Row[] {
  if (!text.trim())
    throw Error("Файл пуст. Создайте модель или выберите другой файл.");
  if (format === "owl" && /<!DOCTYPE|<!ENTITY/i.test(text))
    throw Error(
      "XML с DTD не поддерживается. Пересохраните файл в RDF/XML без DTD.",
    );
  if (
    format === "owl" &&
    /<Ontology\b[^>]*xmlns=["']http:\/\/www.w3.org\/2002\/07\/owl#/.test(text)
  )
    throw Error("Это OWL/XML. Сохраните модель в RDF/XML или Turtle.");
  let quads: rdf.Quad[];
  try {
    quads = (
      rdf as unknown as {
        parse: (
          text: string,
          o: { format: string; base_iri?: string },
        ) => rdf.Quad[];
      }
    ).parse(text, {
      format: mime(format),
      ...(baseIri ? { base_iri: baseIri } : {}),
    });
  } catch (e) {
    if (
      !baseIri &&
      /No scheme found in an absolute IRI|relative IRI/i.test(String(e))
    )
      throw new BaseIriRequired(
        "В файле используются относительные адреса. Укажите базовый IRI модели или добавьте в файл @base для Turtle либо xml:base для RDF/XML.",
      );
    throw Error(
      "Не удалось прочитать " +
        (format === "ttl" ? "Turtle" : "RDF/XML") +
        ". Проверьте формат и синтаксис. " +
        String(e).slice(0, 230),
    );
  }
  if (quads.length > 120000)
    throw Error(
      "Слишком много утверждений для редактора. Откройте до 120 000.",
    );
  const rows = quads.map((q) => {
    const s = q.subject,
      p = q.predicate.value,
      o = q.object;
    if (
      s.termType === "Quad" ||
      o.termType === "Quad" ||
      q.graph.termType !== "DefaultGraph" ||
      (o.termType === "Literal" && o.direction)
    )
      throw Error(
        "Вложенные утверждения, направленные литералы и именованные графы не поддерживаются.",
      );
    return o.termType === "Literal"
      ? str(id(s), p, o.value, o.language, o.datatype.value)
      : ref(id(s), p, id(o));
  });
  return unique(rows);
}
function toQuad(t: Row) {
  return rdf.quad(
    node(t.s),
    rdf.namedNode(t.p),
    t.dt ? rdf.literal(t.o, t.lang || rdf.namedNode(t.dt)) : node(t.o),
  );
}
// The review protocol consumes N-Quads, independently of the human-facing format.
export function nTriples(rows: Row[]) {
  return rows.map((row) => toQuad(row).toString() + " .\n").join("");
}

// Parsing [] and RDF collections assigns fresh, random blank-node IDs. Only
// statements touching blank nodes can affect their RDFC-1.0 identifiers.
export async function serializeFile(
  rows: Row[],
  format: Format = defaultFormat,
) {
  if (format !== "ttl") return serialize(rows, format);
  let stable: Row[];
  try {
    stable = await canonicalRows(rows);
  } catch {
    // Even a graph too complex for bounded canonicalization must be saveable.
    stable = rows;
  }
  return serialize(stable, format);
}

export async function canonicalRows(rows: Row[]) {
  const linked = rows.filter(
    (t) => t.s.startsWith("_:") || (!t.dt && t.o.startsWith("_:")),
  );
  if (!linked.length) return rows;
  const ids = new Map<string, string>();
  await canonize(nTriples(linked), {
    algorithm: "RDFC-1.0",
    canonicalIdMap: ids,
    inputFormat: "application/n-quads",
    maxDeepIterations: 20000,
    signal: AbortSignal.timeout(10000),
  });
  const rename = (id: string) => {
    if (!id.startsWith("_:")) return id;
    const stable = ids.get(id.slice(2));
    if (!stable)
      throw Error("Не удалось определить идентификатор пустого узла.");
    return "_:" + stable;
  };
  return rows.map((t) => {
    const s = rename(t.s),
      o = t.dt ? t.o : rename(t.o);
    return s === t.s && o === t.o ? t : { ...t, s, o };
  });
}

export function serialize(rows: Row[], format: Format = defaultFormat) {
  if (!rows.length) throw Error("Нет данных для сохранения.");
  if (format === "ttl") {
    const ttl = turtle(rows);
    verify(rows, ttl, "ttl");
    return ttl;
  }
  // Avoid Oxigraph Store canonicalizing OWL cardinalities or lexical literals.
  const esc = (v: string) =>
    v
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("\r", "&#13;");
  const blanks = new Map<string, string>();
  const fix = (v: string) => {
    if (!v.startsWith("_:")) return v;
    if (!blanks.has(v)) blanks.set(v, "_:b" + blanks.size);
    return blanks.get(v)!;
  };
  const normalized = rows.map((t) => ({
    ...t,
    s: fix(t.s),
    o: t.dt ? t.o : fix(t.o),
  }));
  const term = (v: string, attr: string) =>
    v.startsWith("_:")
      ? 'rdf:nodeID="' + v.slice(2) + '"'
      : "rdf:" + attr + '="' + esc(v) + '"';
  const ns = new Map<string, string>([
    [RDF, "rdf"],
    [RDFS, "rdfs"],
    [OWL, "owl"],
    [SH, "sh"],
  ]);
  const groups = new Map<string, string[]>();
  for (const t of normalized) {
    const last = t.p.match(/[\p{L}_][\p{L}\p{N}\p{M}._-]*$/u)?.[0];
    if (!last || last === t.p)
      throw Error("Для этого IRI нет XML-имени. Выберите Turtle. " + t.p);
    const base = t.p.slice(0, -last.length);
    if (!ns.has(base)) ns.set(base, "ns" + ns.size);
    const tag = ns.get(base) + ":" + last;
    const attrs = t.lang
      ? 'xml:lang="' + esc(t.lang) + '"'
      : t.dt === XSD + "string"
        ? ""
        : t.dt
          ? 'rdf:datatype="' + esc(t.dt) + '"'
          : term(t.o, "resource");
    if (!groups.has(t.s)) groups.set(t.s, []);
    groups
      .get(t.s)!
      .push(
        "    <" +
          tag +
          " " +
          attrs +
          (t.dt ? ">" + esc(t.o) + "</" + tag + ">" : "/>"),
      );
  }
  const xml = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    "<rdf:RDF " +
      [...ns]
        .map(([base, prefix]) => "xmlns:" + prefix + '="' + esc(base) + '"')
        .join(" ") +
      ">",
    ...[...groups].map(
      ([s, lines]) =>
        "  <rdf:Description " +
        term(s, "about") +
        ">\n" +
        lines.join("\n") +
        "\n  </rdf:Description>",
    ),
    "</rdf:RDF>",
    "",
  ].join("\n");
  verify(normalized, xml, "owl");
  return xml;
}
function verify(rows: Row[], content: string, format: Format) {
  const check = parse(content, format),
    original = new Set(rows.map(key));
  if (
    check.length !== original.size ||
    check.some((t) => !original.has(key(t)))
  )
    throw Error(
      "При преобразовании меняются значения. Попробуйте другой формат.",
    );
}
export function local(iri: string) {
  const slug = iri.split(/[/#:]/).pop() || iri;
  try {
    return decodeURIComponent(slug).replace(/_/g, " ");
  } catch {
    return slug;
  }
}
export const norm = (x: string) =>
  x.trim().toLocaleLowerCase("ru").replace(/ё/g, "е").replace(/\s+/g, " ");
export const uid = () => crypto.randomUUID();
export function newModel(title: string, iri: string) {
  rdf.namedNode(iri);
  if (!/^https?:\/\/|^urn:/.test(iri))
    throw Error("Для идентификатора укажите полный адрес HTTPS или URN.");
  return [ref(iri, TYPE, OWL + "Ontology"), str(iri, LABEL, title, "ru")];
}
export type Rule = {
  min: number;
  max: number | null;
  shape?: string;
  path?: string;
  complex: boolean;
  invalid: boolean;
  inverted: boolean;
};
export function index(rows: Row[]) {
  const byS = new Map<string, Row[]>(),
    subjects = new Map<string, string[]>();
  for (const t of rows) {
    if (!byS.has(t.s)) byS.set(t.s, []);
    byS.get(t.s)!.push(t);
    if (t.p === TYPE && !t.dt) {
      if (!subjects.has(t.o)) subjects.set(t.o, []);
      subjects.get(t.o)!.push(t.s);
    }
  }
  const all = (s: string, p: string) =>
    (byS.get(s) || []).filter((t) => t.p === p);
  const get = (s: string, p: string) => all(s, p)[0]?.o ?? "";
  const preferred = (s: string, p: string) => {
    const list = all(s, p);
    return (
      list.find((t) => t.lang === "ru") || list.find((t) => !t.lang) || list[0]
    );
  };
  const text = (s: string, p: string) => preferred(s, p)?.o || "";
  const name = (s: string) => text(s, LABEL) || local(s);
  const root = subjects.get(OWL + "Ontology")?.[0] || "";
  const items: Item[] = [];
  const itemMap = new Map<string, Item>();
  const add = (id: string, kind: Kind) => {
    if (id.startsWith("_:") || itemMap.has(id)) return;
    const item = {
      id,
      kind,
      name: name(id),
      desc: text(id, DESC),
      owner: get(id, DOMAIN),
      target: get(id, RANGE),
      source: get(id, APP + "source"),
      unit: get(id, APP + "unit"),
      options: all(id, APP + "options").map((t) => t.o),
      formula: get(id, APP + "formula"),
      reverse: get(id, APP + "reverse") || name(get(id, OWL + "inverseOf")),
      role: get(id, APP + "role"),
      pre: get(id, APP + "pre"),
      result: get(id, APP + "result"),
    };
    items.push(item);
    itemMap.set(id, item);
  };
  for (const k of Object.keys(kinds) as Kind[])
    for (const s of subjects.get(kinds[k]) || []) add(s, k);
  for (const s of subjects.get(RDFS + "Class") || []) add(s, "entity");
  for (const s of subjects.get(RDF + "Property") || [])
    add(s, get(s, RANGE).startsWith(XSD) ? "attribute" : "relation");
  const entities = items.filter((t) => t.kind === "entity");
  const known = new Set(entities.map((t) => t.id));
  const props = items.filter((t) => t.kind !== "entity");
  const relates = props.filter((t) => t.kind === "relation");
  const parents = (s: string) =>
    all(s, PARENT)
      .map((t) => t.o)
      .filter((v) => !v.startsWith("_:"));
  const propertiesByOwner = new Map<string, Item[]>();
  for (const p of props)
    for (const d of all(p.id, DOMAIN)) {
      if (!propertiesByOwner.has(d.o)) propertiesByOwner.set(d.o, []);
      propertiesByOwner.get(d.o)!.push(p);
    }
  const owned = (s: string) => propertiesByOwner.get(s) || [];
  const incoming = (s: string) =>
    relates.filter((p) => all(p.id, RANGE).some((t) => t.o === s));
  const shapeIndex = new Map<string, ReturnType<typeof propertyShape>[]>();
  const pathUsage = new Map<string, number>();
  for (const t of rows)
    if (t.p === SH + "property")
      pathUsage.set(t.o, (pathUsage.get(t.o) || 0) + 1);
  const ruleKey = (s: string, p: string) => JSON.stringify([s, p]);
  for (const t of rows.filter((t) => t.p === SH + "targetClass")) {
    for (const path of all(t.s, SH + "property").map((t) => t.o)) {
      const k = ruleKey(t.o, get(path, SH + "path"));
      if (!shapeIndex.has(k)) shapeIndex.set(k, []);
      shapeIndex.get(k)!.push(propertyShape(t.s, path));
    }
  }
  // null means no constraint, undefined means an invalid SHACL literal.
  function count(path: string, predicate: string) {
    const values = all(path, predicate);
    if (!values.length) return null;
    const [{ o, dt }] = values;
    if (values.length !== 1 || dt !== XSD + "integer" || !/^[+-]?\d+$/.test(o))
      return;
    const n = Number(o);
    if (Number.isSafeInteger(n) && n >= 0) return n || 0;
  }
  function propertyShape(shape: string, path: string) {
    const min = count(path, SH + "minCount");
    const max = count(path, SH + "maxCount");
    return {
      shape,
      path,
      min,
      max,
      invalid: min === undefined || max === undefined,
      inverted: min != null && max != null && min > max,
    };
  }
  function rule(s: string, p: string): Rule {
    const matches = shapeIndex.get(ruleKey(s, p)) || [];
    const { shape, path, min, max } = matches[0] || {};
    const invalid = matches.some((m) => m.invalid);
    return {
      min: min ?? 0,
      max: max ?? null,
      shape,
      path,
      complex:
        invalid ||
        matches.length > 1 ||
        all(shape, SH + "targetClass").length > 1 ||
        all(path, SH + "path").length > 1 ||
        !!get(path, SH + "deactivated") ||
        !!get(shape, SH + "deactivated") ||
        (pathUsage.get(path) || 0) > 1,
      invalid,
      inverted: matches.some((m) => m.inverted),
    };
  }
  const namespace =
    root && !root.startsWith("_:")
      ? root.replace(/[#/]?$/, "#")
      : entities[0]?.id.replace(/[^/#:]*$/, "") || "urn:ontograph:model:";
  function ancestors(s: string) {
    const seen = new Set<string>(),
      todo = [...parents(s)];
    while (todo.length) {
      const v = todo.pop()!;
      if (!seen.has(v)) {
        seen.add(v);
        todo.push(...parents(v));
      }
    }
    return seen;
  }
  const issues: Issue[] = [];
  const report = (
    subject: string,
    message: string,
    level: Issue["level"] = "warning",
  ) => issues.push({ subject, message, level });
  if (!entities.length)
    report("", "У модели нет именованных классов. Добавьте первую сущность.");
  const labels = new Map<string, string>();
  for (const x of items) {
    const lk = JSON.stringify([x.kind, x.owner, norm(x.name)]);
    if (labels.has(lk))
      report(
        x.id,
        "Такое название уже используется. Уточните смысл или объедините описания.",
      );
    labels.set(lk, x.id);
    if (!text(x.id, LABEL)) report(x.id, "Добавьте понятное название.");
    if (x.kind === "entity") {
      if (!x.desc)
        report(
          x.id,
          "Добавьте описание, чтобы коллегам было понятнее назначение сущности.",
        );
      if (ancestors(x.id).has(x.id))
        report(
          x.id,
          "В иерархии есть цикл. Проверьте родительские сущности.",
          "error",
        );
    } else {
      if (!known.has(x.owner))
        report(x.id, "Проверьте, для какой сущности определено это поле.");
      if (x.kind === "relation" && !known.has(x.target))
        report(x.id, "Уточните, к какой сущности ведёт связь.");
      const r = rule(x.owner, x.id);
      if (r.invalid)
        report(
          x.id,
          "Для минимума и максимума укажите по одному неотрицательному целому числу. Исправьте ограничение в исходном коде.",
          "error",
        );
      else if (r.inverted)
        report(x.id, "Минимум значений больше максимума.", "error");
    }
  }
  if (rows.some((t) => t.p === OWL + "imports"))
    report(
      "",
      "Модель ссылается на внешние онтологии. Ссылки сохранены. Содержимое не загружается.",
    );
  return {
    rows,
    root,
    name,
    title: text(root, LABEL),
    get,
    all,
    byS,
    preferred,
    items,
    itemMap,
    entities,
    props,
    relates,
    parents,
    ancestors,
    owned,
    incoming,
    rule,
    issues,
    namespace,
  };
}
export type Model = ReturnType<typeof index>;
export type Edit = Partial<Item> & {
  name: string;
  kind: Kind;
  parents?: string[];
  min?: number;
  max?: number | null;
  iri?: string;
};
export function saveItem(m: Model, v: Edit) {
  const name = v.name.trim(),
    kind = v.kind;
  if (!name) throw Error("Введите название.");
  if (
    m.items.some(
      (t) =>
        t.id !== v.id &&
        t.kind === kind &&
        t.owner === (v.owner || "") &&
        norm(t.name) === norm(name),
    )
  )
    throw Error(
      "Такое название уже есть. Выберите другое или откройте существующее.",
    );
  const id = v.id || v.iri?.trim() || m.namespace + kind + "-" + uid();
  rdf.namedNode(id);
  if (
    !v.id &&
    m.rows.some((t) => t.s === id || (!t.dt && t.o === id) || t.p === id)
  )
    throw Error("Этот идентификатор уже используется.");
  let rows = m.rows.slice();
  if (!v.id) rows.push(ref(id, TYPE, kinds[kind]));
  function label(p: string, value?: string) {
    if (value === undefined) return;
    const prev = m.preferred(id, p);
    if (prev?.o === value.trim()) return;
    if (prev) rows = rows.filter((t) => t !== prev);
    if (value.trim())
      rows.push(str(id, p, value.trim(), prev ? prev.lang : "ru", prev?.dt));
  }
  function literal(k: string, val?: string) {
    if (val === undefined || m.get(id, APP + k) === val.trim()) return;
    rows = rows.filter((t) => t.s !== id || t.p !== APP + k);
    if (val.trim()) rows.push(str(id, APP + k, val.trim()));
  }
  function set(p: string, o: string) {
    const old = m.all(id, p);
    if (old[0]?.o === o) return;
    if (old.length > 1 || old[0]?.o.startsWith("_:"))
      throw Error("Сложное правило доступно в исходном коде.");
    rows = rows.filter((t) => t.s !== id || t.p !== p);
    if (o) rows.push(ref(id, p, o));
  }
  label(LABEL, name);
  label(DESC, v.desc);
  for (const k of [
    "source",
    "unit",
    "formula",
    "reverse",
    "role",
    "pre",
    "result",
  ] as const) {
    if (k === "reverse" && v[k] === m.itemMap.get(id)?.reverse) continue;
    literal(k, v[k]);
  }
  if (v.options) {
    rows = rows.filter((t) => t.s !== id || t.p !== APP + "options");
    for (const opt of v.options.filter(Boolean))
      rows.push(str(id, APP + "options", opt));
  }
  if (v.parents) {
    rows = rows.filter(
      (t) => t.s !== id || t.p !== PARENT || t.o.startsWith("_:"),
    );
    for (const parent of v.parents) {
      if (parent === id || m.ancestors(parent).has(id))
        throw Error("Такое наследование создаст цикл.");
      rows.push(ref(id, PARENT, parent));
    }
  }
  if (kind !== "entity") {
    if (!v.owner) throw Error("Выберите сущность, к которой относится поле.");
    if (kind !== "action" && !v.target)
      throw Error("Укажите тип значения или связанную сущность.");
    set(DOMAIN, v.owner);
    if (v.target) set(RANGE, v.target);
    const rule = m.rule(v.owner, id);
    if (
      (v.min !== undefined && rule.min !== v.min) ||
      (v.max !== undefined && rule.max !== v.max)
    ) {
      if (rule.complex || m.all(id, DOMAIN).length > 1)
        throw Error(
          "Общее правило используется в нескольких местах. Измените его в исходном коде.",
        );
      const min = v.min ?? rule.min,
        max = v.max === undefined ? rule.max : v.max;
      if (
        !Number.isSafeInteger(min) ||
        min < 0 ||
        (max !== null && (!Number.isSafeInteger(max) || max < min))
      )
        throw Error("Проверьте диапазон допустимых значений.");
      const shape = rule.shape || m.namespace + "shape-" + uid(),
        path = rule.path || "_:r" + uid().replace(/-/g, "");
      if (!rule.path)
        rows.push(
          ref(shape, TYPE, SH + "NodeShape"),
          ref(shape, SH + "targetClass", v.owner),
          ref(shape, SH + "property", path),
          ref(path, SH + "path", id),
        );
      rows = rows.filter(
        (t) =>
          !(t.s === path && [SH + "minCount", SH + "maxCount"].includes(t.p)),
      );
      if (min > 0)
        rows.push(str(path, SH + "minCount", String(min), "", XSD + "integer"));
      if (max !== null)
        rows.push(str(path, SH + "maxCount", String(max), "", XSD + "integer"));
    }
  }
  return { id, rows: unique(rows) };
}
export function deletion(m: Model, x: Item) {
  const trash = new Set([x.id]);
  if (x.kind !== "entity") {
    const r = m.rule(x.owner, x.id);
    if (
      r.path &&
      !r.complex &&
      r.path.startsWith("_:") &&
      m.byS
        .get(r.path)
        ?.every(
          (t) =>
            ["path", "minCount", "maxCount"].includes(t.p.slice(SH.length)) &&
            t.p.startsWith(SH),
        )
    ) {
      trash.add(r.path);
      const shapeRows = r.shape ? m.byS.get(r.shape) || [] : [];
      const simpleShape =
        !!r.shape &&
        shapeRows.length > 0 &&
        shapeRows.every(
          (t) =>
            (t.p === TYPE && t.o === SH + "NodeShape") ||
            (t.p === SH + "targetClass" && t.o === x.owner) ||
            (t.p === SH + "property" && t.o === r.path),
        );
      const referenced = m.rows.some(
        (t) =>
          t.p === r.shape ||
          t.dt === r.shape ||
          (t.s !== r.shape && !t.dt && t.o === r.shape),
      );
      if (simpleShape && !referenced) trash.add(r.shape!);
    }
  }
  const rest = m.rows.filter(
    (t) => !trash.has(t.s) && !(t.p === SH + "property" && trash.has(t.o)),
  );
  const used = rest.filter((t) => t.p === x.id || (!t.dt && trash.has(t.o)));
  return { rows: rest, used };
}
