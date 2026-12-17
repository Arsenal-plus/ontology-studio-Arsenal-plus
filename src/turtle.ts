import { literal, namedNode } from "oxigraph";
import type { Row } from "./graph";
import {
  APP,
  DESC,
  DOMAIN,
  LABEL,
  OWL,
  PARENT,
  RANGE,
  RDF,
  RDFS,
  SH,
  TYPE,
  XSD,
} from "./vocab";

const known = new Map([
  [RDF, "rdf"],
  [RDFS, "rdfs"],
  [OWL, "owl"],
  [XSD, "xsd"],
  [SH, "sh"],
  [APP, "app"],
  ["http://www.w3.org/2004/02/skos/core#", "skos"],
  ["http://purl.org/dc/terms/", "dct"],
  ["http://purl.org/dc/elements/1.1/", "dc"],
  ["https://schema.org/", "schema"],
  ["http://xmlns.com/foaf/0.1/", "foaf"],
]);
const order = [
  TYPE,
  LABEL,
  DESC,
  PARENT,
  DOMAIN,
  RANGE,
  SH + "targetClass",
  SH + "path",
  SH + "minCount",
  SH + "maxCount",
];
const rank = (p: string) => {
  const i = order.indexOf(p);
  return i < 0 ? order.length : i;
};
// Compare code units, not the browser's current locale.
const compare = (a: string, b: string) => (a < b ? -1 : a > b ? 1 : 0);

// Use a conservative subset of Turtle local names. Never decode or repair IRIs.
function namespace(iri: string) {
  const cut =
    Math.max(iri.lastIndexOf("#"), iri.lastIndexOf("/"), iri.lastIndexOf(":")) +
    1;
  const local = iri.slice(cut);
  return cut &&
    !iri.slice(0, cut).endsWith("://") &&
    /^[\p{L}_0-9][\p{L}\u0300-\u036f0-9_.-]*$/u.test(local) &&
    !local.endsWith(".")
    ? iri.slice(0, cut)
    : "";
}

function prefixes(rows: Row[], root: string) {
  const names = new Map(known);
  const candidates = new Set<string>();
  for (const { s, p } of rows) {
    for (const iri of [s, p]) {
      if (iri.startsWith("_:") || iri === root) continue;
      const base = namespace(iri);
      if (base && !names.has(base)) candidates.add(base);
    }
  }
  const sorted = [...candidates].sort();
  const preferred = root
    ? [root.replace(/[#/]?$/, "#"), root, root + "/", root + ":"].find((base) =>
        candidates.has(base),
      )
    : undefined;
  const primary = preferred ?? sorted[0];
  if (primary) names.set(primary, "");
  // Derive additional names from the namespace itself so inserting another
  // vocabulary does not renumber every existing prefix.
  const taken = new Set(names.values());
  for (const base of sorted) {
    if (names.size >= 64) break;
    if (names.has(base)) continue;
    const stem =
      base.match(/(?:^|[/#:])([A-Za-z][A-Za-z0-9_-]*)[/#:]$/)?.[1] ?? "ns";
    let name = stem;
    for (let i = 2; taken.has(name); i++) name = stem + i;
    taken.add(name);
    names.set(base, name);
  }
  return names;
}

export function turtle(rows: Row[]) {
  const roots = rows
    .filter((t) => t.p === TYPE && !t.dt && t.o === OWL + "Ontology")
    .map((t) => t.s)
    .sort();
  const root = roots[0] ?? "";
  const names = prefixes(rows, root);
  const used = new Map<string, string>();
  const term = (iri: string) => {
    if (iri.startsWith("_:")) return iri;
    const base = namespace(iri);
    const prefix = names.get(base);
    if (prefix === undefined) return namedNode(iri).toString();
    used.set(prefix, base);
    return prefix + ":" + iri.slice(base.length);
  };
  function object(t: Row) {
    if (!t.dt) return term(t.o);
    // Oxigraph escapes only the value. Preserve lexical forms such as "01".
    const text = literal(t.o, t.lang || undefined).toString();
    return t.lang || t.dt === XSD + "string" ? text : text + "^^" + term(t.dt);
  }

  const groups = new Map<string, Map<string, Set<string>>>();
  for (const t of rows) {
    let props = groups.get(t.s);
    if (!props) groups.set(t.s, (props = new Map()));
    let values = props.get(t.p);
    if (!values) props.set(t.p, (values = new Set()));
    values.add(object(t));
  }
  const subjects = [...groups.keys()].sort(
    (a, b) =>
      Number(b === root) - Number(a === root) ||
      Number(a.startsWith("_:")) - Number(b.startsWith("_:")) ||
      compare(a, b),
  );
  const blocks = subjects.map((s) => {
    const lines = [...groups.get(s)!]
      .sort(([a], [b]) => rank(a) - rank(b) || compare(a, b))
      .map(
        ([p, values]) =>
          (p === TYPE ? "a" : term(p)) +
          " " +
          [...values].sort().join(",\n        "),
      );
    return term(s) + " " + lines.join(" ;\n    ") + " .";
  });
  const header = [...used]
    .sort(([a], [b]) => compare(a, b))
    .map(
      ([prefix, base]) =>
        "@prefix " + prefix + ": " + namedNode(base).toString() + " .",
    )
    .join("\n");
  if (header) blocks.unshift(header);
  return blocks.join("\n\n") + "\n";
}
