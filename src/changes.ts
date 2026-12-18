import {
  type Row,
  type Model,
  canonicalRows,
  TYPE,
  LABEL,
  DESC,
  DOMAIN,
  RANGE,
  PARENT,
  SH,
  OWL,
  APP,
  types,
  XSD,
} from "./graph";
import { diff } from "./review";

export async function compareStatements(before: Row[], after: Row[]) {
  const [a, b] = await Promise.all([
    canonicalRows(before),
    canonicalRows(after),
  ]);
  // Editing one SHACL limit can renumber every canonical blank node.
  // Align unique property shapes by their named owner and path in both files.
  const left = ruleNodes(a),
    right = ruleNodes(b);
  const aIds = new Map<string, string>(),
    bIds = new Map<string, string>();
  for (const [path, from] of left) {
    const to = right.get(path);
    if (from && to) {
      const id = "_:rule" + aIds.size;
      aIds.set(from, id);
      bIds.set(to, id);
    }
  }
  return diff(align(a, aIds), align(b, bIds));
}

function ruleNodes(rows: Row[]) {
  const owners = new Map<string, string>();
  const paths = new Map<string, string>();
  for (const t of rows) {
    if (t.p === SH + "property" && t.o.startsWith("_:") && !t.dt)
      owners.set(t.o, owners.has(t.o) || t.s.startsWith("_:") ? "" : t.s);
    if (t.p === SH + "path" && t.s.startsWith("_:") && !t.dt)
      paths.set(t.s, paths.has(t.s) || t.o.startsWith("_:") ? "" : t.o);
  }
  const rules = new Map<string, string>();
  for (const [id, owner] of owners) {
    const path = paths.get(id);
    if (!owner || !path) continue;
    const k = JSON.stringify([owner, path]);
    rules.set(k, rules.has(k) ? "" : id);
  }
  return rules;
}
function align(rows: Row[], ids: Map<string, string>) {
  if (!ids.size) return rows;
  return rows.map((t) => {
    const s = ids.get(t.s) ?? t.s,
      o = t.dt ? t.o : (ids.get(t.o) ?? t.o);
    return s === t.s && o === t.o ? t : { ...t, s, o };
  });
}

const captions = new Map<string, string>([
  [TYPE, "тип"],
  [LABEL, "название"],
  [DESC, "описание"],
  [PARENT, "разновидность"],
  [DOMAIN, "относится к классу"],
  [RANGE, "тип значения"],
  [OWL + "Class", "Класс"],
  [OWL + "ObjectProperty", "Связь"],
  [OWL + "DatatypeProperty", "Свойство"],
  [OWL + "NamedIndividual", "Объект"],
  [OWL + "Ontology", "Онтология"],
  [SH + "targetClass", "класс правила"],
  [SH + "property", "правило"],
  [SH + "path", "путь"],
  [SH + "minCount", "минимум"],
  [SH + "maxCount", "максимум"],
  [APP + "review", "комментарий"],
]);
export function describe(m: Model, t: Row) {
  const name = (id: string) =>
    id.startsWith("_:")
      ? "Узел " + id.slice(2)
      : captions.get(id) || types[id] || m.name(id);
  const prop = m.itemMap.get(t.s);
  if (
    t.p === RANGE &&
    prop?.kind === "relation" &&
    prop.owner &&
    m.all(t.s, DOMAIN).length === 1
  )
    return [name(prop.owner), prop.name, name(t.o)];
  if (t.p === DOMAIN && prop?.kind === "attribute")
    return [name(t.o), "имеет свойство", prop.name];
  const value = t.dt
    ? "«" +
      t.o +
      "»" +
      (t.lang
        ? " @" + t.lang
        : t.dt !== XSD + "string"
          ? " · " + name(t.dt)
          : "")
    : name(t.o);
  return [name(t.s), name(t.p), value];
}

export function cardChanges(prior: Model, m: Model) {
  const changes: string[] = [];
  for (const x of m.items) {
    const before = prior.itemMap.get(x.id);
    if (!before) changes.push("Добавлено · " + x.name);
    else if (
      JSON.stringify(x) !== JSON.stringify(before) ||
      m.rule(x.owner, x.id).min !== prior.rule(before.owner, x.id).min ||
      m.rule(x.owner, x.id).max !== prior.rule(before.owner, x.id).max ||
      JSON.stringify(m.parents(x.id).sort()) !==
        JSON.stringify(prior.parents(x.id).sort())
    )
      changes.push("Изменено · " + x.name);
  }
  for (const t of prior.items)
    if (!m.itemMap.has(t.id)) changes.push("Удалено · " + t.name);
  return changes;
}
