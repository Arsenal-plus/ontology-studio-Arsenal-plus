import assert from "node:assert/strict";
import { test } from "node:test";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { index, parse } from "../src/graph";
import { Nearby } from "../src/Map";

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
