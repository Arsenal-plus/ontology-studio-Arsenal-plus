import type { Item, Model, Row } from "./graph";
import { TYPE } from "./vocab";

// A view never owns file contents. Editing, validation, undo and export use the full index.
export function businessView(model: Model): Model {
  const marker = model.root + "#служебноеПредставление";
  const docs = model.root + "/document#";
  const marked = model.entities.filter((e) =>
    ["true", "1"].includes(model.get(e.id, marker)),
  );
  // Earlier Arsenal files had the same document namespace without the annotation.
  const legacy =
    !marked.length &&
    model.root === "https://github.com/Arsenal-plus/ontology/microsegmentation" &&
    model.itemMap.has(docs + "Record");
  const hidden = new Set(
    (legacy ? model.entities.filter((e) => e.id.startsWith(docs)) : marked)
      .map((e) => e.id),
  );
  if (!hidden.size || hidden.size === model.entities.length) return model;
  const parents = (id: string) => model.parents(id).filter((p) => !hidden.has(p));
  const visible = (x: Item) =>
    !hidden.has(x.id) && !hidden.has(x.owner) && !hidden.has(x.target);
  const items = model.items.filter(visible);
  const itemMap = new Map(items.map((item) => [item.id, item]));
  const known = (id: string) => !model.itemMap.has(id) || itemMap.has(id);
  const byS = new Map<string, Row[]>();
  for (const [subject, rows] of model.byS)
    if (known(subject))
      byS.set(subject, rows.filter((r) => known(r.p) && (r.dt || known(r.o))));
  return {
    ...model,
    items,
    itemMap,
    byS,
    parents,
    entities: model.entities.filter(visible),
    props: model.props.filter(visible),
    relates: model.relates.filter(visible),
    owned: (id) => model.owned(id).filter(visible),
    incoming: (id) => model.incoming(id).filter(visible),
    ancestors: (id) => new Set([...model.ancestors(id)].filter(known)),
  };
}

export function visibleFact(model: Model, view: Model, row: Row): boolean {
  if (model === view) return true;
  const visible = (id: string) => !model.itemMap.has(id) || view.itemMap.has(id);
  const shown = (id: string) =>
    visible(id) && model.all(id, TYPE).every((t) => visible(t.o));
  return visible(row.p) && shown(row.s) && (!!row.dt || shown(row.o));
}
