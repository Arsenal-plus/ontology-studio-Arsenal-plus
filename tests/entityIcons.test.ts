import { test } from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import {
  Box,
  Building2,
  ClipboardCheck,
  Database,
  Eye,
  FileText,
  FlaskConical,
  History,
  Layers3,
  Lightbulb,
  ListTodo,
  MapPin,
  Megaphone,
  Package,
  PackageOpen,
  ReceiptText,
  ShoppingBag,
  Sparkles,
  TestTubeDiagonal,
  TextQuote,
  Truck,
  Warehouse,
  type LucideIcon,
} from "lucide-react";
import { entityIcon } from "../src/entityIcons";
import { Glyph } from "../src/Map";
import { index, parse, serialize } from "../src/graph";

function check(cases: [string, LucideIcon][]) {
  for (const [name, Icon] of cases)
    assert.equal(entityIcon(name, "urn:example:42").Icon, Icon, name);
}

test("business names use whole words, phrase priority and the main Russian noun", () => {
  check([
    ["Заказ", ShoppingBag],
    ["Заказчик", Building2],
    ["Позиция заказа", PackageOpen],
    ["Компания", Building2],
    ["Рекламная кампания", Megaphone],
    ["Поставщик", Truck],
    ["Склад", Warehouse],
    ["Товар на складе", Package],
    ["Договор поставки", FileText],
    ["Категория товара", Layers3],
    ["Адрес доставки", MapPin],
    ["СЧЁТ-ФАКТУРА", ReceiptText],
    ["База данных", Database],
  ]);
});

test("research and marketing terms distinguish tests, checks and their results", () => {
  check([
    ["тест", TestTubeDiagonal],
    [" A/B-тест ", TestTubeDiagonal],
    ["Гипотеза", Lightbulb],
    ["ПРОВЕРКА   ГИПОТЕЗЫ", FlaskConical],
    ["Результат проверки гипотезы", ClipboardCheck],
    ["Фрагмент источника", TextQuote],
    ["Внутреннее наблюдение", Eye],
    ["Задание маркетологу", ListTodo],
    ["Версия карточки в MongoDB", History],
    ["микроУТП", Sparkles],
    ["Микросегменты", Layers3],
  ]);
});

test("use the label first, then only the local IRI name, with a neutral fallback", () => {
  assert.equal(entityIcon("Товар", "urn:example:Company").Icon, Package);
  for (const [id, Icon] of [
    ["https://example.org/#ProductCategory", Layers3],
    ["urn:example:purchase_order", ShoppingBag],
    ["urn:example:HypothesisTest", FlaskConical],
    ["urn:example:DeliveryAddress", MapPin],
    ["urn:example:TestResult", ClipboardCheck],
    ["urn:example:Customer%20Order", ShoppingBag],
    ["https://example.org/warehouse/unknown", Box],
  ] as const)
    assert.equal(entityIcon("Пример", id).Icon, Icon, id);
  check([
    ["протест", Box],
    ["тестомес", Box],
    ["предзаказчик", Box],
    ["конкурсант", Box],
  ]);
});

test("rendering a glyph at either size leaves both RDF exports untouched", () => {
  const rows = parse(
    `@prefix owl: <http://www.w3.org/2002/07/owl#> .
    @prefix rdfs: <http://www.w3.org/2000/01/rdf-schema#> .
    <urn:example:one> a owl:Class ; rdfs:label "тест"@ru .`,
    "ttl",
  );
  const x = index(rows).entities[0];
  const before = [serialize(rows, "ttl"), serialize(rows, "owl")];
  for (const big of [false, true]) {
    const html = renderToStaticMarkup(createElement(Glyph, { x, big }));
    assert.match(html, /aria-hidden="true"/);
    assert.match(html, /lucide-test-tube-diagonal/);
  }
  assert.deepEqual([serialize(rows, "ttl"), serialize(rows, "owl")], before);
});
