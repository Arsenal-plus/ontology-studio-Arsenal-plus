import type { Model } from "./graph";
import { RDFS } from "./vocab";

// Display only. The full IRI is the lookup and clipboard key.
export function termCode(root: string, iri: string): string {
  if (root) {
    for (const [suffix, prefix] of [
      ["/document#", "doc:"],
      ["/shapes#", "check:"],
      ["#", ":"],
    ]) {
      const base = root + suffix;
      if (iri.startsWith(base) && iri.length > base.length)
        return prefix + iri.slice(base.length);
    }
  }
  return iri;
}

export function relatedDefinitions(model: Model, id: string) {
  const ids = new Set<string>();
  for (const row of model.rows) {
    if (row.dt || row.p !== RDFS + "seeAlso") continue;
    const target = row.s === id ? row.o : row.o === id ? row.s : "";
    if (target && target !== id && model.itemMap.get(target)?.kind === "entity")
      ids.add(target);
  }
  return [...ids].sort((a, b) => model.name(a).localeCompare(model.name(b), "ru"));
}
