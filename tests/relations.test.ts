import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { index, parse } from "../src/graph";
import { MapView, Nearby } from "../src/Map";

test("relation names edit links, only local entities navigate to cards", () => {
  const m = index(
    parse(
      `@prefix : <https://example.org/model#> .
       @prefix owl: <http://www.w3.org/2002/07/owl#> .
       @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
       :Order a owl:Class .
       :Product a owl:Class .
       :includes a owl:ObjectProperty ; rdfs:domain :Order ; rdfs:range :Product .
       :from a owl:ObjectProperty ; rdfs:domain :Unknown ; rdfs:range :Order .`,
      "ttl",
    ),
  );
  const html = renderToStaticMarkup(
    createElement(Nearby, {
      m,
      x: m.entities.find((e) => e.name === "Order")!,
      onSelect() {},
      onEdit() {},
      onCreate() {},
    }),
  );
  assert.match(html, /<strong>includes<\/strong><\/button>/);
  assert.deepEqual(
    Array.from(
      html.matchAll(/<a href="#entity-card"[^>]*>([^<]*)<\/a>/g),
      (a) => a[1],
    ).sort(),
    ["Order", "Order", "Product"],
  );
  assert.match(html, /<span>Unknown<\/span>/);
});

test("map shows subclass arrows without badges and keeps named relations editable", () => {
  const m = index(
    parse(
      `@prefix : <https://example.org/model#> .
       @prefix owl: <http://www.w3.org/2002/07/owl#> .
       @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
       :Laptop a owl:Class ; rdfs:label "Ноутбук"@ru ; rdfs:subClassOf :Computer .
       :Computer a owl:Class ; rdfs:label "Компьютер"@ru .
       :Order a owl:Class ; rdfs:label "Заказ"@ru .
       :includes a owl:ObjectProperty ; rdfs:label "включает"@ru ;
         rdfs:domain :Order ; rdfs:range :Laptop .`,
      "ttl",
    ),
  );
  const html = renderToStaticMarkup(
    createElement(MapView, {
      m,
      selected: "https://example.org/model#Laptop",
      open() {},
      edit() {},
    }),
  );
  const [header, graph] = html.split('class="world"');
  assert.match(header, /aria-label="Легенда карты"/);
  assert.match(header, /Связь/);
  assert.match(header, /Разновидность .*от частного к общему/);
  const arrows = graph.match(/<polyline[^>]*>/g)!;
  assert.equal(arrows.length, 2);
  const hierarchy = arrows.find((a) => a.includes("parentArrow"))!;
  assert.match(hierarchy, /stroke-dasharray=/);
  assert.match(hierarchy, /role="img"/);
  assert.match(
    hierarchy,
    /aria-label="«Ноутбук» — разновидность сущности «Компьютер»"/,
  );
  assert.doesNotMatch(
    arrows.find((a) => a.includes("relationArrow"))!,
    /stroke-dasharray=/,
  );
  assert.doesNotMatch(graph, /parentLabel|>разновидность</);
  assert.equal(graph.match(/class="linkLabel"/g)?.length, 1);
  assert.match(graph, />включает</);
  assert.match(
    graph,
    /aria-label="Изменить связь «Заказ» → включает → «Ноутбук»"/,
  );
});
