import { test } from "node:test";
import assert from "node:assert/strict";
import { index, parse, serialize } from "../src/graph";
import { businessView, visibleFact } from "../src/businessView";
import { relatedDefinitions } from "../src/definitions";
import { catalog } from "../src/statements";

const rdf = `@prefix : <https://test.example/model#> .
@prefix owl: <http://www.w3.org/2002/07/owl#> .
@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
<https://test.example/model> a owl:Ontology .
:Offer a owl:Class .
:Record a owl:Class ; :служебноеПредставление true ; rdfs:seeAlso :Offer .
:id a owl:DatatypeProperty ; rdfs:domain :Record .
:stored a owl:ObjectProperty ; rdfs:domain :Offer ; rdfs:range :Record .
:a a :Record ; :id "hidden" .`;
test("technical forms stay editable in the full model and survive saving", () => {
  const full = index(parse(rdf, "ttl"));
  const view = businessView(full);
  assert.equal(view.entities.length, 1);
  assert.equal(view.relates.length, 0);
  assert.equal(view.owned(view.entities[0].id).length, 0);
  assert.equal(relatedDefinitions(view, view.entities[0].id).length, 0);
  assert.equal(relatedDefinitions(full, view.entities[0].id).length, 1);
  const table = catalog(full);
  assert.ok(table.facts.length);
  assert.ok(table.facts.every((f) => f.row && !visibleFact(full, view, f.row)));
  assert.equal(full.rows, view.rows);
  const reopened = index(parse(serialize(view.rows, "ttl"), "ttl"));
  assert.equal(reopened.entities.length, 2);
  assert.equal(reopened.relates.length, 1);
  assert.equal(reopened.rows.length, full.rows.length);
});
test("ordinary files use their full index", () => {
  const full = index(parse(rdf.replace(":служебноеПредставление true ;", ""), "ttl"));
  assert.equal(businessView(full), full);
});
