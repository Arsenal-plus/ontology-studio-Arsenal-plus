import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  defaultFormat,
  index,
  key,
  LABEL,
  OWL,
  parse,
  ref,
  serialize,
  serializeFile,
  str,
  TYPE,
  XSD,
} from "../src/graph";
import { fingerprint, loadFile } from "../src/review";
import { SaveDialog } from "../src/SaveDialog";

const example = readFileSync("src/demo.ttl", "utf8");
const base = "https://example.org/catalog#";

test("default to readable Turtle with one block per subject, predicate and value groups", async () => {
  assert.equal(defaultFormat, "ttl");
  const item = base + "Товар";
  const rows = [
    str(item, LABEL, "Яблоко", "ru"),
    ref(item, TYPE, OWL + "Class"),
    str(item, LABEL, "Apple", "en"),
    str(item, base + "code", "01", "", XSD + "integer"),
    str(item, LABEL, "Яблоко", "ru"),
  ];
  const before = structuredClone(rows);
  const text = await serializeFile(rows);
  assert.ok(text.startsWith("@prefix : <https://example.org/catalog#> .\n"));
  assert.ok(!text.includes("@prefix sh:"));
  assert.ok(
    text.endsWith(
      ':Товар a owl:Class ;\n    rdfs:label "Apple"@en,\n        "Яблоко"@ru ;\n    :code "01"^^xsd:integer .\n',
    ),
  );
  assert.equal(text, serialize([...rows].reverse()));
  assert.equal(await serializeFile(parse(text, "ttl")), text);
  assert.deepEqual(rows, before);
});

test("demo has byte-identical TTL after reparse, permutation, RDF/XML and independent blank IDs", async () => {
  const rows = parse(example, "ttl");
  const saved = await serializeFile(rows);
  assert.match(saved, /@prefix sh: <http:\/\/www.w3.org\/ns\/shacl#> \./);
  assert.ok(saved.includes("_:c14n"));
  assert.equal(await serializeFile(parse(example, "ttl").reverse()), saved);
  assert.equal(await serializeFile(parse(saved, "ttl")), saved);
  const xml = await serializeFile(rows, "owl");
  assert.equal(loadFile(xml).format, "owl");
  assert.equal(await serializeFile(loadFile(xml).rows), saved);
  const change = rows.map((t) =>
    t.o === "Заказчик" ? { ...t, o: "Покупатель" } : t,
  );
  assert.equal(
    await serializeFile(change),
    saved.replace('"Заказчик"@ru', '"Покупатель"@ru'),
  );
});

test("preserve shared nodes, cycles, RDF collections, language and typed lexical forms", async () => {
  const text =
    '@prefix : <urn:demo:> . :order :p _:first, _:other ; :list ("b" "a") . _:first :n _:other ; :label "_:first" . _:other :n _:first ; :text "Заказ"@ru .';
  const a = parse(text, "ttl");
  const b = parse(
    text
      .replaceAll("_:first", "_:z")
      .replace('"_:z"', '"_:first"')
      .replaceAll("_:other", "_:y"),
    "ttl",
  );
  const saved = await serializeFile(a);
  assert.equal(await serializeFile(b.reverse()), saved);
  assert.equal(
    await fingerprint(index(a)),
    await fingerprint(index(parse(saved, "ttl"))),
  );
  assert.ok(saved.includes('"_:first"'));
  // Captured with the previous N-Triples based review protocol.
  assert.equal(
    await fingerprint(index(b)),
    "424c5984d2263bd134c0eab5da9ea92fdefef4e6beb0bff1649f7ddcfdde7081",
  );
});

test("escaped literals, colliding prefixes and non-compact IRIs survive a round trip", async () => {
  const rows = [
    ref("https://example.org/catalog", TYPE, OWL + "Ontology"),
    str(base + "s", base + "title", 'Кавычки " \n\\ \t\r <urn:q> ; .', "ru"),
    str(base + "s", "https://a.example/slug#name", "1.00", "", XSD + "decimal"),
    ref(base + "s", "https://b.example/slug#name", base + "trailing."),
    ref(base + "s", "https://c.example/owl#name", base + "a%20b"),
    ref(base + "s", base + "with?query=1", base + "-dash"),
    str(
      base + "s",
      base + "kind",
      "data",
      "",
      "https://example.net/custom#unknown",
    ),
  ];
  const ttl = await serializeFile(rows);
  for (const iri of ["trailing.", "a%20b", "-dash", "with?query=1"])
    assert.ok(ttl.includes("<" + base + iri + ">"));
  assert.ok(
    ttl.includes("@prefix slug:") &&
      ttl.includes("@prefix slug2:") &&
      ttl.includes("@prefix owl2:"),
  );
  assert.deepEqual(loadFile(ttl).rows.map(key).sort(), rows.map(key).sort());
  assert.equal(await serializeFile([...rows].reverse()), ttl);
});

test("save dialog defaults to TTL for downloads but direct updates retain the connected OWL syntax", () => {
  const render = (connected: boolean) =>
    renderToStaticMarkup(
      createElement(SaveDialog, {
        filename: "Заказ.owl",
        fmt: "owl",
        connected,
        canConnect: connected,
        canCreate: false,
        hasOriginal: true,
        busy: false,
        error: "",
        hasNotes: false,
        clearError() {},
        close() {},
        save() {},
      }),
    );
  const download = render(false);
  assert.match(download, /aria-pressed="true"[^>]*>.*?TTL · Turtle/);
  assert.ok(
    download.indexOf("TTL · Turtle") < download.indexOf("OWL · RDF/XML"),
  );
  assert.match(download, /Скачать \.ttl/);
  const original = render(true);
  assert.match(original, /Заказ.owl/);
  assert.match(original, /OWL · RDF\/XML/);
  assert.doesNotMatch(original, /TTL · Turtle/);
  assert.match(original, /Скачать копию/);
});
