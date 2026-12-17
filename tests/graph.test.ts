import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  parse,
  serialize,
  index,
  saveItem,
  deletion,
  OWL,
  XSD,
  ref,
  str,
  SH,
  TYPE,
  PARENT,
} from "../src/graph";
import { fingerprint, loadFile, notes, record } from "../src/review";
const demo = parse(readFileSync("src/demo.ttl", "utf8"), "ttl");
test("one file round trip keeps lists, languages, numeric datatypes and node references", async () => {
  const original = index([
    ...demo,
    ref("urn:product", PARENT, "_:a"),
    ref("_:a", TYPE, OWL + "Restriction"),
    str("_:a", OWL + "cardinality", "01", "", XSD + "nonNegativeInteger"),
    str("urn:product", "urn:comment", 'A < B & "C"\nЯ', "ru"),
  ]);
  const h = await fingerprint(original);
  for (const format of ["ttl", "owl"] as const) {
    const copy = index(parse(serialize(original.rows, format), format));
    assert.equal(copy.rows.length, original.rows.length);
    assert.equal(await fingerprint(copy), h);
  }
});
test("editing one label preserves other languages, unknown rules and identifier", () => {
  const m = index(demo),
    t = m.entities.find((x) => x.name === "Закупка")!;
  const original = index([
    ...demo,
    str(t.id, "http://www.w3.org/2000/01/rdf-schema#label", "Order", "en"),
    ref(t.id, PARENT, "_:other"),
  ]);
  const next = index(
    saveItem(original, { ...t, name: "Заказ", parents: [] }).rows,
  );
  assert.equal(next.name(t.id), "Заказ");
  assert.ok(next.rows.some((r) => r.lang === "en" && r.o === "Order"));
  assert.ok(next.rows.some((r) => r.o === "_:other"));
  assert.throws(() => saveItem(next, { kind: "entity", name: " заказ " }));
  assert.ok(deletion(next, t).used.length > 0);
});
test("adding a link, its constraints and deleting the link", () => {
  const m = index(demo);
  const v = saveItem(m, {
    kind: "relation",
    owner: m.entities[0].id,
    target: m.entities[1].id,
    name: "для",
    min: 1,
    max: 4,
  });
  const model = index(v.rows),
    item = model.itemMap.get(v.id)!;
  const r = model.rule(item.owner, item.id);
  assert.equal(r.max, 4);
  assert.equal(r.min, 1);
  const d = deletion(model, item);
  assert.equal(d.used.length, 0);
  assert.ok(!d.rows.some((t) => t.o === item.id));
  assert.ok(!d.rows.some((t) => t.s === r.path || t.s === r.shape));
  assert.throws(() => saveItem(model, { ...item, min: 9, max: 2 }));
});
test("refuse DTD, malformed XML and cyclic inheritance", () => {
  assert.throws(() => parse("<!DOCTYPE rdf:RDF><rdf:RDF/>", "owl"));
  assert.throws(() => parse("<rdf:RDF>", "owl"));
  const m = index(demo);
  assert.throws(() =>
    saveItem(m, { ...m.entities[0], parents: [m.entities[0].id] }),
  );
});
test("inherited properties and unfamiliar constraints survive an edit", () => {
  const m = index(demo),
    prop = m.props.find((t) => t.name === "Номер закупки")!;
  const id = m.rule(prop.owner, prop.id).path!;
  const graph = index([
    ...demo,
    str(id, SH + "pattern", "^A"),
    ref("urn:test", PARENT, prop.owner),
  ]);
  const saved = index(saveItem(graph, { ...prop, min: 0, max: null }).rows);
  assert.equal(saved.get(id, SH + "pattern"), "^A");
  assert.ok(saved.ancestors("urn:test").has(prop.owner));
});

test("read by syntax and never silently rebase relative local identifiers", () => {
  const ttl = "<#A> <urn:b> <urn:c> .";
  assert.throws(() => loadFile(ttl), /базовый IRI/);
  const model = loadFile(ttl, "https://example.net/doc");
  assert.equal(model.rows[0].s, "https://example.net/doc#A");
  assert.equal(loadFile(serialize(model.rows, "owl")).format, "owl");
  assert.equal(loadFile(serialize(model.rows, "ttl")).format, "ttl");
});
test("review proof never forwards extra properties from an imported file", () => {
  const m = index(demo);
  const proof = {
    hash: "a".repeat(64),
    meta: "b".repeat(64),
    signature: "c".repeat(64),
    stage: 0,
    time: new Date().toISOString(),
    role: "author" as const,
    login: "alice",
    extra: "private",
  };
  const entries = notes(
    index(
      record(m, {
        author: "alice",
        stage: "На проверке",
        comment: "local",
        created: proof.time,
        changes: [],
        base: "",
        proof,
      }),
    ),
  );
  assert.ok(entries[0].proof);
  assert.ok(!("extra" in entries[0].proof));
});

test("invalid SHACL counts are reported and cannot be overwritten silently", () => {
  const m = index(demo);
  const created = saveItem(m, {
    kind: "relation",
    owner: m.entities[0].id,
    target: m.entities[1].id,
    name: "проверяемое ограничение",
    min: 0,
    max: 1,
  });
  let model = index(created.rows);
  const item = model.itemMap.get(created.id)!;
  const path = model.rule(item.owner, item.id).path!;
  model = index(
    model.rows.map((t) =>
      t.s === path && t.p === SH + "maxCount" ? { ...t, o: "много" } : t,
    ),
  );
  const rule = model.rule(item.owner, item.id);
  assert.equal(rule.invalid, true);
  assert.equal(rule.complex, true);
  assert.ok(
    model.issues.some(
      (issue) =>
        issue.subject === item.id &&
        issue.level === "error" &&
        issue.message.includes("неотрицательному целому"),
    ),
  );
  assert.throws(() => saveItem(model, { ...item, min: 1, max: 1 }));
});

test("deleting a property preserves custom annotations on its shape", () => {
  const m = index(demo);
  const created = saveItem(m, {
    kind: "relation",
    owner: m.entities[0].id,
    target: m.entities[1].id,
    name: "связь с примечанием",
    min: 0,
    max: 1,
  });
  let model = index(created.rows);
  const item = model.itemMap.get(created.id)!;
  const rule = model.rule(item.owner, item.id);
  model = index([
    ...model.rows,
    str(rule.shape!, SH + "message", "Сохранить примечание", "ru"),
  ]);
  const result = deletion(model, item);
  assert.ok(!result.rows.some((t) => t.s === rule.path));
  assert.ok(
    result.rows.some(
      (t) =>
        t.s === rule.shape &&
        t.p === SH + "message" &&
        t.o === "Сохранить примечание",
    ),
  );
});
