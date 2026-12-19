import test from "node:test";
import assert from "node:assert/strict";
import { index, parse, serialize } from "../src/graph";
import { relatedDefinitions, termCode } from "../src/definitions";

const root = "https://example.org/model";
const entity = root + "#Order";
const doc = root + "/document#Order";
const source = `
@prefix : <https://example.org/model#> .
@prefix owl: <http://www.w3.org/2002/07/owl#> .
@prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
<https://example.org/model> a owl:Ontology .
:Order a owl:Class ; rdfs:label "Заказ"@ru .
<https://example.org/model/document#Order> a owl:Class ;
  rdfs:seeAlso :Order, <https://example.com/Order>, :term, "https://example.org/model#Other" .
:Other a owl:Class .
:term a owl:DatatypeProperty .
`;

test("Related definitions use only local entities and work in both directions", () => {
  const rows = parse(source, "ttl");
  for (const graph of [rows, parse(serialize(rows, "ttl"), "ttl")]) {
    const m = index(graph);
    assert.deepEqual(relatedDefinitions(m, doc), [entity]);
    assert.deepEqual(relatedDefinitions(m, entity), [doc]);
    assert.deepEqual(relatedDefinitions(m, root + "#Other"), []);
    assert.equal(termCode(m.root, doc), "doc:Order");
    assert.equal(termCode(m.root, entity), ":Order");
    assert.equal(termCode(m.root, root + "/shapes#Order"), "check:Order");
    assert.equal(termCode(m.root, "urn:test:Order"), "urn:test:Order");
    assert.equal(m.name(entity), "Заказ");
    assert.ok(m.itemMap.has(doc));
  }
});
