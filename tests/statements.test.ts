import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  index,
  parse,
  ref,
  str,
  serializeFile,
  TYPE,
  LABEL,
  PARENT,
  OWL,
  XSD,
  SH,
  key,
  newModel,
} from "../src/graph";
import { catalog, prepare } from "../src/statements";
import { readGrid } from "../src/grid";
import { compareStatements, describe } from "../src/changes";

const sample = readFileSync("src/demo.ttl", "utf8");
const demo = () => catalog(index(parse(sample, "ttl")));
const ns = "https://example.org/orders#";

test("clipboard accepts Excel, quoted CSV, Markdown and both kinds of arrows", () => {
  const cells = ["Архив", "хранит", "Договор"];
  for (const input of [
    "\uFEFFОткуда\tКак связаны\tКуда\r\nАрхив\tхранит\tДоговор",
    '"Архив";хранит;Договор',
    "Архив,хранит,Договор",
    "Архив → хранит → Договор",
    "Архив -> хранит -> Договор",
    "| Субъект | Предикат | Объект |\n|:---|:---:|---:|\n|Архив|хранит|Договор|",
  ]) {
    const rows = readGrid(input);
    assert.equal(rows.length, 1);
    assert.deepEqual(rows[0].cells, cells);
    assert.equal(rows[0].error, undefined);
  }
  assert.equal(readGrid('x,y,"a, ""b"""')[0].cells[2], 'a, "b"');
  assert.equal(readGrid("x\ty\t00045")[0].cells[2], "00045");
  assert.ok(readGrid("x\ty\tz\textra")[0].error);
  assert.ok(readGrid('x;y;"z')[0].error);
  assert.ok(readGrid("x\ty\t")[0].cells[2] === "");
});

test("a single schema batch creates missing classes once and skips repetitions", () => {
  const initial = newModel("Тест", "urn:demo");
  const c = catalog(index(initial));
  const input = readGrid(
    "Склад\tхранит\tТовар\nсклад\tхранит\tтовар\nТовар\tвходит в\tКаталог",
  );
  const plan = prepare(c, "relations", input);
  assert.deepEqual(
    plan.results.map((t) => t.status),
    ["add", "skip", "add"],
  );
  assert.equal(initial.length, 2);
  const next = catalog(index(plan.rows!));
  assert.equal(next.m.entities.length, 3);
  assert.equal(next.relations.length, 2);
  assert.equal(next.facts.length, 0);
  assert.equal(next.m.relates[0].target, next.m.relates[1].owner);
  assert.equal(prepare(next, "relations", input).rows, null);
  assert.equal(
    prepare(next, "relations", readGrid("Склад\tхранит\tДокумент")).rows,
    null,
  );
});

test("bad or ambiguous rows block the entire transaction, including undeclared references", () => {
  const c = demo();
  for (const input of [
    "Товар\t\tСклад",
    "плохо",
    "Склад\tвключает\turn:unknown",
  ]) {
    const plan = prepare(
      c,
      "relations",
      readGrid("Проект\tиспользует\tРесурс\n" + input),
    );
    assert.equal(plan.rows, null);
    assert.equal(plan.results[1].line, 2);
    assert.equal(plan.results[1].status, "error");
    assert.equal(c.m.entities.length, 7);
  }
  const ambiguous = catalog(
    index([
      ...c.m.rows,
      ref("urn:second", TYPE, OWL + "Class"),
      str("urn:second", LABEL, "Товар", "ru"),
    ]),
  );
  assert.match(
    prepare(ambiguous, "relations", readGrid("Склад;хранит;Товар")).results[0]
      .message,
    /IRI/,
  );
  assert.ok(
    prepare(ambiguous, "relations", readGrid("Склад;хранит;urn:second")).rows,
  );
  assert.match(
    prepare(c, "facts", readGrid("a;b;c\n".repeat(1001))).error,
    /1 000/,
  );
});

test("individuals, references, dates, decimals and leading zeroes survive TTL and RDF/XML", async () => {
  const c = demo();
  const input = readGrid(
    "Закупка №17\tвключает\tНоутбук №42\nЗакупка №17\tСумма\t45000,50\nНоутбук №42\tАртикул\t000123\nЗакупка №17\tДата создания\t2025-03-11\nЗакупка №17\tвключает\tНоутбук №42",
  );
  const plan = prepare(c, "facts", input);
  const next = catalog(index(plan.rows!));
  assert.equal(next.relations.length, c.relations.length);
  assert.equal(next.m.entities.length, c.m.entities.length);
  const id = next.individuals.find("Закупка №17")!,
    other = next.individuals.find("Ноутбук №42")!;
  assert.equal(next.m.get(id, ns + "includes"), other);
  assert.equal(next.m.get(other, ns + "sku"), "000123");
  assert.ok(next.m.all(other, TYPE).some((t) => t.o === ns + "Product"));
  assert.deepEqual(next.m.all(id, ns + "amount"), [
    str(id, ns + "amount", "45000.50", "", XSD + "decimal"),
  ]);
  assert.equal(next.m.all(id, ns + "date")[0].dt, XSD + "date");
  assert.equal(next.facts.length, 6);
  assert.equal(prepare(next, "facts", input).rows, null);
  for (const fmt of ["ttl", "owl"] as const) {
    const rows = parse(await serializeFile(next.m.rows, fmt), fmt);
    assert.deepEqual(await compareStatements(rows, next.m.rows), {
      added: [],
      removed: [],
    });
    assert.equal(catalog(index(rows)).facts.length, 6);
  }
});

test("selection of a fact updates only its triple, retaining language and the identity of the subject", async () => {
  const rows = parse(
    sample + '\n:one a :Product ; rdfs:label "Образец"@ru ; :sku "АБ"@ru .',
    "ttl",
  );
  const c = catalog(index(rows));
  const original = c.facts.find((t) => t.row?.p === ns + "sku")!.row!;
  const edited = prepare(c, "facts", readGrid("Образец;Артикул;АВ"), original);
  const difference = await compareStatements(rows, edited.rows!);
  assert.deepEqual(difference.removed, [original]);
  assert.deepEqual(difference.added, [str(ns + "one", ns + "sku", "АВ", "ru")]);
  assert.equal(
    prepare(c, "facts", readGrid("Образец;Артикул;АБ"), original).rows,
    null,
  );
});

test("fact input validates types and maxCount across the batch, and respects subclasses", () => {
  const c = demo();
  for (const input of [
    "Закупка;Сумма;45",
    "Заказ №2;Сумма;три",
    "Заказ №2;Дата создания;2025-02-29",
    "Заказ №2;Сумма;10\nЗаказ №2;Сумма;20",
    "Заказ №2;Статус;прочее",
    "Заказ №2;неизвестно;№1",
    "Заказ №2;Тип;Товар\nЗаказ №2;Сумма;30",
  ]) {
    const plan = prepare(c, "facts", readGrid(input));
    assert.equal(plan.rows, null, input);
    assert.ok(plan.results.some((t) => t.status === "error"));
  }
  const laptop = catalog(
    index([
      ...c.m.rows,
      ref("urn:Laptop", TYPE, OWL + "Class"),
      ref("urn:Laptop", PARENT, ns + "Product"),
      str("urn:Laptop", LABEL, "Ноутбук", "ru"),
    ]),
  );
  const plan = prepare(
    laptop,
    "facts",
    readGrid("N1;Тип;Ноутбук\nN1;Артикул;123"),
  );
  assert.ok(plan.rows);
  assert.equal(catalog(index(plan.rows)).facts.length, 2);
});

test("RDF comparison detects individual statements invisible to the card editor and ignores blank node IDs and order", async () => {
  const one = parse(sample, "ttl");
  const old = str(ns + "Product", "urn:custom", "материал", "ru");
  const changed = str(ns + "Product", "urn:custom", "материал", "uk");
  const parent = ref(ns + "Product", PARENT, ns + "Category");
  const other = parse(sample, "ttl").reverse();
  assert.notEqual(
    one.find((r) => r.p === SH + "property")?.o,
    other.find((r) => r.p === SH + "property")?.o,
  );
  const changes = await compareStatements(
    [...one, old],
    [...other, parent, changed],
  );
  assert.deepEqual(changes.removed.map(key), [key(old)]);
  assert.deepEqual(changes.added.map(key), [key(parent), key(changed)]);
  assert.deepEqual(describe(index(other), parent), [
    "Товар",
    "разновидность",
    "Категория",
  ]);
  assert.equal(describe(index(other), changed)[2], "«материал» @uk");
});

test("qualified names distinguish repeated labels and a property named Тип from rdf:type", () => {
  const rows = parse(
    sample +
      `
  :cost a owl:DatatypeProperty ; rdfs:domain :Product ; rdfs:label "Сумма"@ru ; rdfs:range xsd:decimal .
  :kind a owl:DatatypeProperty ; rdfs:domain :Product ; rdfs:label "Тип"@ru ; rdfs:range xsd:string .`,
    "ttl",
  );
  const c = catalog(index(rows));
  assert.equal(prepare(c, "facts", readGrid("N1;Сумма;65")).rows, null);
  const add = prepare(
    c,
    "facts",
    readGrid("N1;Тип;Товар\nN1;Сумма · Товар;65\nN1;Тип · Товар;Ноутбук"),
  );
  assert.ok(add.rows);
  const after = catalog(index(add.rows));
  const id = after.individuals.find("N1")!;
  assert.equal(after.m.get(id, ns + "kind"), "Ноутбук");
  assert.equal(after.m.get(id, ns + "cost"), "65");
  assert.equal(after.m.get(id, ns + "amount"), "");
  assert.ok(after.facts.some((r) => r.cells[1] === "Тип · Товар"));
  assert.equal(
    prepare(after, "relations", readGrid("N1;пример;Товар")).rows,
    null,
  );
});

test("changing one SHACL bound does not mark other anonymous constraints as modified", async () => {
  const before = parse(sample, "ttl");
  const after = parse(
    sample.replace(
      "sh:path :date ; sh:minCount 1",
      "sh:path :date ; sh:minCount 0",
    ),
    "ttl",
  );
  const result = await compareStatements(before, after);
  assert.equal(result.added.length, 1);
  assert.equal(result.removed.length, 1);
  assert.equal(result.added[0].p, SH + "minCount");
  assert.equal(result.added[0].o, "0");
  assert.equal(result.removed[0].o, "1");
});
