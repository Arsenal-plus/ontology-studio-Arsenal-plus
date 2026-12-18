import { test } from "node:test";
import assert from "node:assert/strict";
import {
  clearSession,
  rememberFile,
  restoreFile,
  restoreSnapshot,
  saveSnapshot,
  saveView,
  type Snapshot,
} from "../src/session";
import { ref, str, TYPE, LABEL, OWL } from "../src/graph";

const model: Snapshot = {
  filename: "model.owl",
  fmt: "owl",
  login: "author",
  base: "a".repeat(64),
  baseIri: "https://example.org/model/",
  dirty: true,
  demo: false,
  rows: [
    ref("urn:item", TYPE, OWL + "Class"),
    str("urn:item", LABEL, "Товар", "ru"),
  ],
};
const view = { selected: "urn:item", tab: 1 };

function storage(limit = Infinity) {
  const values = new Map<string, string>();
  Object.defineProperty(globalThis, "sessionStorage", {
    configurable: true,
    value: {
      getItem: (key: string) => values.get(key) ?? null,
      removeItem: (key: string) => values.delete(key),
      setItem(key: string, value: string) {
        if (value.length > limit)
          throw new DOMException("Full", "QuotaExceededError");
        values.set(key, value);
      },
    },
  });
  return values;
}

test("recover a model including edits, file identity, current entity and view", async () => {
  const values = storage();
  await saveSnapshot(model, new AbortController().signal);
  saveView(view);
  assert.deepEqual(await restoreSnapshot(model.login), { ...model, ...view });
  assert.equal(await restoreSnapshot("other"), undefined);
  assert.equal(values.size, 0);
});

test("compress large snapshots and clear them on return to the example", async () => {
  const values = storage(1024);
  const large: Snapshot = {
    ...model,
    fmt: "ttl",
    filename: "example.ttl",
    dirty: false,
    rows: [...model.rows, str("urn:other", LABEL, "Тест".repeat(10000))],
  };
  await saveSnapshot(large, new AbortController().signal);
  assert.deepEqual((await restoreSnapshot(model.login))?.rows, large.rows);
  saveView(view);
  clearSession();
  assert.equal(values.size, 0);
});

test("older compression cannot overwrite a more recent file", async () => {
  storage(1024);
  const writer = new AbortController();
  const first = saveSnapshot(
    { ...model, rows: Array(500).fill(model.rows[0]) },
    writer.signal,
  );
  writer.abort();
  await saveSnapshot(model, new AbortController().signal);
  await first.catch((e) => assert.equal(e.name, "AbortError"));
  assert.deepEqual((await restoreSnapshot(model.login))?.rows, model.rows);
});

test("a failed save cannot silently restore the previous file", async () => {
  storage(1024);
  await saveSnapshot(model, new AbortController().signal);
  const rows = [
    str(
      "urn:other",
      LABEL,
      Array.from({ length: 100 }, () => crypto.randomUUID()).join(""),
    ),
  ];
  await assert.rejects(
    saveSnapshot({ ...model, rows }, new AbortController().signal),
    { name: "QuotaExceededError" },
  );
  assert.equal(await restoreSnapshot(model.login), undefined);
});

test("recover only this snapshot's file handle and unlink it on logout or reset", async () => {
  const values = storage();
  const entry = {
    state: { previous: 1 },
    replaceState(state: typeof this.state) {
      this.state = state;
    },
  };
  Object.defineProperty(globalThis, "history", {
    configurable: true,
    value: entry,
  });
  const ref = {
    name: model.filename,
    async getFile() {
      throw Error("no implicit read");
    },
    async createWritable() {
      throw Error("no implicit write");
    },
  };
  const link = rememberFile(ref)!;
  await saveSnapshot(
    { ...model, diskKey: link.key },
    new AbortController().signal,
  );
  const restored = (await restoreSnapshot(model.login))!;
  assert.equal(restoreFile(restored)?.ref, ref);
  assert.equal(restoreFile({ ...restored, demo: true }), null);
  assert.equal(restoreFile({ ...restored, filename: "other.owl" }), null);
  assert.equal(restoreFile({ ...restored, diskKey: undefined }), null);
  assert.ok(![...values.values()].join("").includes('"ref":'));
  rememberFile({ ...ref });
  assert.equal(restoreFile(restored), null);
  assert.equal(await restoreSnapshot("different account"), undefined);
  assert.deepEqual(entry.state, { previous: 1, ontographFile: null });
});

test("unsupported handle cloning leaves a usable file and a recoverable model", async () => {
  storage();
  Object.defineProperty(globalThis, "history", {
    configurable: true,
    value: {
      replaceState() {
        throw new DOMException("Unsupported", "DataCloneError");
      },
    },
  });
  const ref = {
    name: model.filename,
    async getFile() {
      throw Error("no read");
    },
    async createWritable() {
      throw Error("no write");
    },
  };
  const link = rememberFile(ref)!;
  assert.equal(link.ref, ref);
  await saveSnapshot(
    { ...model, diskKey: link.key },
    new AbortController().signal,
  );
  const restored = (await restoreSnapshot(model.login))!;
  assert.deepEqual(restored.rows, model.rows);
  assert.equal(restoreFile(restored), null);
});

test("reload restores both table views without reassigning existing tabs", async () => {
  storage();
  await saveSnapshot(model, new AbortController().signal);
  for (const tab of [0, 1, 2, 3, 4, 5]) {
    saveView({ ...view, tab });
    assert.equal((await restoreSnapshot(model.login))?.tab, tab);
  }
});
