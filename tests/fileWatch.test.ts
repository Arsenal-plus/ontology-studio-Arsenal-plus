import { test } from "node:test";
import assert from "node:assert/strict";
import { fileProbe, watchFile, type FileNotice } from "../src/fileWatch";
import { checkOriginal, maxFileBytes, type FileRef } from "../src/disk";
import { LABEL, serialize, str } from "../src/graph";
import { hash } from "../src/review";

function source(text: string) {
  const state = { data: text as BlobPart, error: "", reads: 0 };
  const ref: FileRef = {
    name: "model.ttl",
    async getFile() {
      state.reads++;
      if (state.error) throw new DOMException("", state.error);
      return new File([state.data], this.name, { lastModified: 42 });
    },
    async createWritable() {
      throw Error("watching must never write");
    },
  };
  return { ref, state };
}

for (const fmt of ["ttl", "owl"] as const) {
  test(
    "detects stable " + fmt + " changes with identical timestamps and sizes",
    async () => {
      const text = (label: string) =>
        serialize([str("urn:model", LABEL, label)], fmt);
      const { ref, state } = source(text("A"));
      const base = await hash(text("A"));
      const probe = fileProbe(ref, base);
      assert.equal(await probe(), null);
      state.data = text("B");
      assert.equal(await probe(), "retry");
      state.data = text("C");
      assert.equal(await probe(), "retry");
      const result = await probe();
      assert.ok(result && result !== "retry" && result.kind === "revision");
      assert.equal(result.format, fmt);
      assert.equal(result.rows[0].o, "C");
      assert.equal(result.base, await hash(text("C")));
      assert.equal(await probe(), result);
      // Reuse the new baseline for saving, skip our own writes and reject
      // an older version if it has changed since comparison.
      const accepted = { filename: ref.name, fmt, base: result.base };
      await checkOriginal(ref, accepted);
      assert.equal(await fileProbe(ref, result.base)(), null);
      state.data = text("A");
      await assert.rejects(checkOriginal(ref, accepted), /отличается/);
      assert.equal(await probe(), null);
    },
  );
}

test("invalid, empty, oversized and unavailable files can recover without a reopen", async () => {
  const good = '<urn:s> <urn:p> "first" .';
  const { ref, state } = source(good);
  const probe = fileProbe(ref, await hash(good));
  for (const data of [
    "",
    "@prefix a: <urn:a:> .",
    "<urn:s> <urn:p>",
    new Uint8Array([0xff]),
    new Uint8Array(maxFileBytes + 1),
  ]) {
    state.data = data;
    await probe();
    const result = await probe();
    assert.ok(result && result !== "retry" && result.kind === "error");
    assert.equal(await probe(), result);
  }
  for (const error of ["NotFoundError", "NotAllowedError"]) {
    state.error = error;
    const result = await probe();
    assert.ok(result && result !== "retry" && result.kind === "error");
    assert.ok(result.message);
    assert.equal(await probe(), result);
  }
  state.error = "";
  state.data = good;
  assert.equal(await probe(), null);
  state.data = '<urn:s> <urn:p> "next" .';
  assert.equal(await probe(), "retry");
  const fixed = await probe();
  assert.ok(fixed && fixed !== "retry" && fixed.kind === "revision");
  assert.equal(fixed.rows[0].o, "next");
});

test("reuses the base IRI from the initial open without another prompt", async () => {
  const { ref } = source('<item> <urn:p> "label" .');
  const probe = fileProbe(
    ref,
    await hash("before"),
    "https://example.org/model/",
  );
  assert.equal(await probe(), "retry");
  const result = await probe();
  assert.ok(result && result !== "retry" && result.kind === "revision");
  assert.equal(result.rows[0].s, "https://example.org/model/item");
});

test("hidden tabs pause, focus resumes, and a detached handle cannot deliver a late result", async () => {
  const page = Object.assign(new EventTarget(), { hidden: true });
  const win = new EventTarget();
  Object.defineProperties(globalThis, {
    document: { value: page, configurable: true },
    window: { value: win, configurable: true },
  });
  const notices: FileNotice[] = [];
  const { ref, state } = source("");
  let reject!: (error: Error) => void;
  const pending = new Promise<File>((_, fail) => {
    reject = fail;
  });
  ref.getFile = () => {
    state.reads++;
    return pending;
  };
  const stop = watchFile(ref, "before", undefined, (change) =>
    notices.push(change),
  );
  try {
    assert.equal(state.reads, 0);
    page.hidden = false;
    page.dispatchEvent(new Event("visibilitychange"));
    win.dispatchEvent(new Event("focus"));
    assert.equal(state.reads, 1);
    stop();
    reject(new DOMException("", "NotFoundError"));
    await new Promise((resolve) => setImmediate(resolve));
    win.dispatchEvent(new Event("focus"));
    page.dispatchEvent(new Event("visibilitychange"));
    assert.equal(state.reads, 1);
    assert.deepEqual(notices, []);
  } finally {
    stop();
    Reflect.deleteProperty(globalThis, "document");
    Reflect.deleteProperty(globalThis, "window");
  }
});
