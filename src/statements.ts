import {
  type Item,
  type Model,
  type Row,
  key,
  ref,
  str,
  uid,
  norm,
  local,
  kinds,
  types,
  TYPE,
  LABEL,
  DOMAIN,
  RANGE,
  OWL,
  XSD,
  RDFS,
  RDF,
  SH,
  APP,
} from "./graph";
import type { Cells, InputLine } from "./grid";

export type Mode = "relations" | "facts";
export type TableRow = {
  cells: Cells;
  row?: Row;
  relation?: Item;
  detail: string;
};
const isBlank = (id: string) => id.startsWith("_:");
const isIRI = (value: string) => /^(https?:\/\/|urn:)/i.test(value);
const standard = [OWL, RDF, RDFS, SH, APP];
const isClass = (m: Model, id: string) => m.itemMap.get(id)?.kind === "entity";
const property = (m: Model, p: string) => {
  const item = m.itemMap.get(p);
  return item?.kind === "attribute" || item?.kind === "relation"
    ? item
    : undefined;
};

// Only domain data is editable as facts. Schema, reviews, restrictions and
// annotations of classes/properties remain in their respective editors.
function instanceData(m: Model) {
  const individuals = new Set<string>();
  const schema = new Set(m.items.map((x) => x.id));
  schema.add(m.root);
  for (const t of m.rows) {
    if (
      t.p === TYPE &&
      !t.dt &&
      (isClass(m, t.o) || t.o === OWL + "NamedIndividual")
    )
      individuals.add(t.s);
    if (t.p === TYPE && !t.dt && t.o.startsWith(SH)) schema.add(t.s);
  }
  const rows = m.rows.filter((t) => {
    if (isBlank(t.s) || schema.has(t.s) || (!t.dt && isBlank(t.o)))
      return false;
    if (t.p === TYPE) return !t.dt && isClass(m, t.o);
    if (property(m, t.p)) return true;
    return (
      individuals.has(t.s) &&
      !standard.some((ns) => t.p.startsWith(ns)) &&
      !m.itemMap.has(t.p)
    );
  });
  for (const t of rows) {
    individuals.add(t.s);
    if (!t.dt && t.p !== TYPE && !schema.has(t.o)) individuals.add(t.o);
  }
  return {
    rows,
    individuals: [...individuals].filter(
      (id) => !schema.has(id) && !isBlank(id),
    ),
  };
}

export const isMembership = (label: string) =>
  ["тип", "rdf:type"].includes(norm(label));
function names(m: Model, ids: string[], reserved?: (label: string) => boolean) {
  const map = new Map<string, string[]>();
  for (const id of ids) {
    const label = norm(m.name(id));
    if (!map.has(label)) map.set(label, []);
    map.get(label)!.push(id);
  }
  const exact = new Set(ids);
  // Duplicate property labels are common on different classes. Let the
  // user choose by owner without conflating two distinct RDF predicates.
  const display = new Map<string, string>();
  for (const id of ids) {
    const name = m.name(id);
    if (!reserved?.(name) && map.get(norm(name))?.length === 1) continue;
    const owner = property(m, id)?.owner;
    const alias = owner ? name + " · " + m.name(owner) : "";
    if (alias && !map.has(norm(alias)) && !exact.has(alias)) {
      display.set(id, alias);
      map.set(norm(alias), [id]);
    } else display.set(id, id);
  }
  const label = (id: string) => display.get(id) ?? m.name(id);
  const choices = ids.map(label).sort((a, b) => a.localeCompare(b, "ru"));
  function find(name: string) {
    if (exact.has(name)) return name;
    const found = map.get(norm(name));
    if (found && found.length > 1)
      throw Error(
        "Несколько совпадений для «" +
          name +
          "». Выберите уточнённое название или укажите IRI.",
      );
    return found?.[0];
  }
  return { find, choices, label };
}
export function catalog(m: Model) {
  const data = instanceData(m);
  const entities = names(
    m,
    m.entities.map((x) => x.id),
  );
  const individuals = names(m, data.individuals);
  const predicates = names(
    m,
    [
      ...new Set([
        ...m.props.filter((x) => x.kind !== "action").map((x) => x.id),
        ...data.rows.map((x) => x.p).filter((p) => p !== TYPE),
      ]),
    ],
    isMembership,
  );
  const examples = new Map<string, Row>();
  for (const row of data.rows)
    if (!examples.has(row.p)) examples.set(row.p, row);
  const relations: TableRow[] = m.relates.map((relation) => ({
    cells: [m.name(relation.owner), relation.name, m.name(relation.target)],
    relation,
    detail: relation.id,
  }));
  const facts: TableRow[] = data.rows.map((row) => ({
    cells: [
      individuals.label(row.s),
      row.p === TYPE ? "Тип" : predicates.label(row.p),
      row.dt
        ? row.o
        : row.p === TYPE
          ? entities.label(row.o)
          : individuals.label(row.o),
    ],
    row,
    detail: row.lang
      ? "@" + row.lang
      : row.dt
        ? types[row.dt] || local(row.dt)
        : row.p === TYPE
          ? "Класс"
          : "Объект",
  }));
  return { m, entities, individuals, predicates, relations, facts, examples };
}
export type Catalog = ReturnType<typeof catalog>;
export type Preview = InputLine & {
  status: "add" | "skip" | "error";
  message: string;
};

function typedValue(value: string, dt: string, lang = "") {
  if (dt.startsWith(XSD)) {
    const kind = dt.slice(XSD.length);
    if (["decimal", "double", "float"].includes(kind)) {
      value = value.replace(",", ".");
      if (
        !/^[+-]?(?:\d+\.?\d*|\.\d+)(?:[eE][+-]?\d+)?$/.test(value) ||
        (kind === "decimal" && /e/i.test(value))
      )
        throw Error("Введите число.");
    }
    if (kind === "integer" && !/^[+-]?\d+$/.test(value))
      throw Error("Введите целое число.");
    if (kind === "boolean") {
      if (/^да$/i.test(value)) value = "true";
      if (/^нет$/i.test(value)) value = "false";
      if (!/^(true|false|0|1)$/.test(value))
        throw Error("Укажите «да» или «нет».");
    }
    if (kind === "date" || kind === "dateTime") {
      const parts =
        /^(\d{4}-\d\d-\d\d)(T\d\d:\d\d:\d\d(?:\.\d+)?)?(?:Z|[+-]\d\d:\d\d)?$/.exec(
          value,
        );
      if (
        !parts ||
        !!parts[2] !== (kind === "dateTime") ||
        !Number.isFinite(Date.parse(parts[1])) ||
        new Date(parts[1]).toISOString().slice(0, 10) !== parts[1] ||
        (kind === "dateTime" && !Number.isFinite(Date.parse(value)))
      )
        throw Error(
          kind === "date"
            ? "Укажите дату в формате ГГГГ-ММ-ДД."
            : "Укажите дату и время, например 2026-04-15T10:30:00.",
        );
    }
  }
  if (dt === RDF + "langString" && !lang)
    throw Error(
      "Для этого свойства нужен языковой тег. Укажите его в исходном коде.",
    );
  return { value, dt, lang };
}

export function prepare(
  c: Catalog,
  mode: Mode,
  lines: InputLine[],
  original?: Row,
) {
  const { m, entities, individuals, predicates } = c;
  if (lines.length > 1000 || (original && lines.length !== 1)) {
    return {
      results: [] as Preview[],
      rows: null,
      error: "За один раз можно добавить до 1 000 строк.",
    };
  }
  if (
    original &&
    (mode !== "facts" || !c.facts.some((f) => f.row === original))
  ) {
    return {
      results: [] as Preview[],
      rows: null,
      error: "Факт изменился. Откройте строку заново.",
    };
  }
  const base = original ? m.rows.filter((t) => t !== original) : m.rows;
  const known = new Set(base.map(key)),
    additions: Row[] = [],
    results: Preview[] = [];
  const created = new Map<string, string>(),
    assigned = new Map<string, Set<string>>();
  const existingRelations = new Map<string, string>();
  const signature = (id: string, label: string) =>
    JSON.stringify([id, norm(label)]);
  for (const item of m.relates)
    existingRelations.set(signature(item.owner, item.name), item.target);
  const counts = new Map<string, number>();
  const claim = (s: string, p: string) => JSON.stringify([s, p]);
  const assign = (id: string, type: string) => {
    if (!assigned.has(id)) assigned.set(id, new Set());
    assigned.get(id)!.add(type);
  };
  if (mode === "facts")
    for (const t of base) {
      if (t.p === TYPE && !t.dt && isClass(m, t.o)) assign(t.s, t.o);
      if (property(m, t.p)) {
        const k = claim(t.s, t.p);
        counts.set(k, (counts.get(k) ?? 0) + 1);
      }
    }
  for (const line of lines) {
    const [from, predicate, to] = line.cells.map((v) => v.trim());
    const staged: Row[] = [],
      pending = new Map<string, string>(),
      descriptions: string[] = [];
    const skip = (message: string) =>
      results.push({ ...line, status: "skip", message });
    function resource(label: string, type?: string): string {
      const names = mode === "relations" ? entities : individuals;
      const existing = names.find(label);
      const normalized = norm(label);
      const id = existing || created.get(normalized) || pending.get(normalized);
      if (id) {
        if (type) {
          const kindsHere = [
            ...(assigned.get(id) ?? []),
            ...staged.filter((t) => t.s === id && t.p === TYPE).map((t) => t.o),
          ];
          if (
            kindsHere.length &&
            !kindsHere.some((k) => k === type || m.ancestors(k).has(type))
          )
            throw Error(
              "«" +
                label +
                "» не относится к классу «" +
                m.name(type) +
                "». Проверьте тип объекта.",
            );
          if (!kindsHere.length && !existing) {
            staged.push(ref(id, TYPE, type));
            descriptions.push(label + " → " + m.name(type));
          }
        }
        return id;
      }
      if (isIRI(label) || isBlank(label))
        throw Error(
          "Неизвестный идентификатор. Для нового объекта введите название.",
        );
      if (mode === "relations" && individuals.find(label))
        throw Error(
          "«" + label + "» — конкретный объект. Перейдите на вкладку «Факты».",
        );
      if (mode === "facts" && entities.find(label))
        throw Error(
          "«" +
            label +
            "» — класс. Укажите конкретный объект, например «" +
            label +
            " №1».",
        );
      const next =
        m.namespace + (mode === "facts" ? "individual-" : "entity-") + uid();
      pending.set(normalized, next);
      staged.push(str(next, LABEL, label, "ru"));
      if (mode === "relations") staged.push(ref(next, TYPE, kinds.entity));
      else {
        staged.push(ref(next, TYPE, OWL + "NamedIndividual"));
        if (type) staged.push(ref(next, TYPE, type));
      }
      descriptions.push(label + (type ? " (" + m.name(type) + ")" : ""));
      return next;
    }
    try {
      if (line.error) throw Error(line.error);
      if (!from || !predicate || !to) throw Error("Заполните все три ячейки.");
      if (
        line.cells.some((value) =>
          /[\u0000-\u0008\u000b\u000c\u000e-\u001f]/.test(value),
        )
      )
        throw Error("Удалите управляющие символы.");
      if (mode === "relations") {
        if (isIRI(predicate) || isBlank(predicate))
          throw Error(
            "Для новой связи укажите название вместо идентификатора.",
          );
        const s = resource(from),
          o = resource(to),
          k = signature(s, predicate);
        if (existingRelations.has(k)) {
          if (existingRelations.get(k) === o) {
            skip("Связь уже есть");
            continue;
          }
          throw Error(
            "У этой связи уже есть другая цель. Измените связь или уточните название.",
          );
        }
        const p = m.namespace + "relation-" + uid();
        staged.push(
          ref(p, TYPE, kinds.relation),
          str(p, LABEL, predicate, "ru"),
          ref(p, DOMAIN, s),
          ref(p, RANGE, o),
        );
        existingRelations.set(k, o);
      } else {
        const p = isMembership(predicate) ? TYPE : predicates.find(predicate);
        if (!p)
          throw Error(
            "Сначала добавьте связь или свойство в модель. Для класса укажите «Тип».",
          );
        let fact: Row;
        if (p === TYPE) {
          const type = entities.find(to);
          if (!type) throw Error("Выберите класс из словаря сущностей.");
          fact = ref(resource(from), TYPE, type);
        } else {
          const prop = property(m, p);
          if (
            m.all(p, DOMAIN).length > 1 ||
            m.all(p, RANGE).length > 1 ||
            prop?.target.startsWith("_:") ||
            prop?.owner.startsWith("_:")
          )
            throw Error(
              "Сложное описание связи. Измените утверждение в исходном коде.",
            );
          const example = original?.p === p ? original : c.examples.get(p);
          const domain = prop?.owner || undefined;
          const s = resource(
            from,
            domain && isClass(m, domain) ? domain : undefined,
          );
          const range = prop?.target;
          if (prop?.kind === "attribute" || (!prop && example?.dt)) {
            const preserve = original?.p === p && original.dt;
            const dt = preserve
              ? original.dt!
              : range || example?.dt || XSD + "string";
            const v = typedValue(
              original && (dt === XSD + "string" || dt === RDF + "langString")
                ? line.cells[2]
                : to,
              dt,
              preserve ? original.lang : undefined,
            );
            if (prop?.options.length && !prop.options.includes(v.value))
              throw Error(
                "Допустимые значения — " + prop.options.join(", ") + ".",
              );
            fact = str(s, p, v.value, v.lang, v.dt);
          } else
            fact = ref(
              s,
              p,
              resource(to, range && isClass(m, range) ? range : undefined),
            );
          const max = domain ? m.rule(domain, p).max : null;
          const k = claim(s, p);
          if (
            !known.has(key(fact)) &&
            max !== null &&
            (counts.get(k) ?? 0) >= max
          )
            throw Error(
              "Максимум значений для этого свойства — " +
                max +
                ". Измените существующую строку.",
            );
          if (!known.has(key(fact))) counts.set(k, (counts.get(k) ?? 0) + 1);
        }
        if (original && key(fact) === key(original)) {
          skip("Нет изменений");
          continue;
        }
        if (known.has(key(fact))) {
          if (original) throw Error("Такой факт уже есть.");
          skip("Факт уже есть");
          continue;
        }
        staged.push(fact);
      }
      for (const [name, id] of pending) created.set(name, id);
      for (const t of staged) {
        if (known.has(key(t))) continue;
        known.add(key(t));
        additions.push(t);
        if (t.p === TYPE) assign(t.s, t.o);
      }
      results.push({
        ...line,
        status: "add",
        message: descriptions.length
          ? (mode === "relations" ? "Новые сущности · " : "Объекты · ") +
            descriptions.join(", ")
          : original
            ? "Изменить"
            : "Добавить",
      });
    } catch (e) {
      results.push({ ...line, status: "error", message: (e as Error).message });
    }
  }
  const error =
    base.length + additions.length > 120000
      ? "Модель превысит 120 000 утверждений. Уменьшите объём вставки."
      : "";
  const ok =
    !error && additions.length && !results.some((r) => r.status === "error");
  if (!ok) return { results, rows: null, error };
  if (original) {
    // Keep the edited assertion in its original position, including in paged views.
    base.splice(m.rows.indexOf(original), 0, ...additions);
    return { results, rows: base, error };
  }
  return { results, rows: [...base, ...additions], error };
}
