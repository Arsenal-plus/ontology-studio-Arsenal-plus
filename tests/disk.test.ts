import { test } from "node:test";
import assert from "node:assert/strict";
import {
  checkOriginal,
  writeModel,
  maxFileBytes,
  type FileRef,
} from "../src/disk";
import { hash } from "../src/review";
import { LABEL, serialize, str } from "../src/graph";

function disk(name: string, text: string) {
  const state = { text, writes: 0, aborts: 0, granted: true, onWrite() {} };
  const ref: FileRef = {
    name,
    async requestPermission(options) {
      assert.equal(options.mode, "readwrite");
      return state.granted ? "granted" : "denied";
    },
    async getFile() {
      return new File([state.text], name);
    },
    async createWritable(options) {
      assert.equal(options.mode, "exclusive");
      state.writes++;
      let pending = "";
      return {
        async write(data) {
          pending = String(data);
          state.onWrite();
        },
        async close() {
          state.text = pending;
        },
        async abort() {
          state.aborts++;
        },
      };
    },
  };
  return { ref, state };
}

for (const fmt of ["owl", "ttl"] as const) {
  test(
    "save twice to the same " + fmt + " file using the latest revision",
    async () => {
      const filename = "проект." + fmt;
      const model = (v: string) =>
        serialize([str("urn:example", LABEL, v)], fmt);
      const { ref, state } = disk(filename, model("Начало"));
      const original = { filename, fmt, base: await hash(state.text) };
      for (const label of ["Первый", "Второй"]) {
        original.base = await writeModel(ref, model(label), original);
        assert.equal(state.text, model(label));
        assert.equal(original.base, await hash(state.text));
      }
      assert.equal(state.writes, 2);
    },
  );
}

test("reconnect checks the filename, format and original content without writing", async () => {
  const { ref, state } = disk("test.ttl", "<urn:s> <urn:p> <urn:o> .");
  const original = {
    filename: ref.name,
    fmt: "ttl" as const,
    base: await hash(state.text),
  };
  await checkOriginal(ref, original);
  await assert.rejects(
    checkOriginal(ref, { ...original, filename: "other.ttl" }),
    /other.ttl/,
  );
  await assert.rejects(
    checkOriginal(ref, { ...original, fmt: "owl" }),
    /отличается/,
  );
  state.text += "\n# changed elsewhere";
  await assert.rejects(writeModel(ref, "new", original), /отличается/);
  assert.equal(state.writes, 0);
});

test("denied permission and oversized exports do not open a writer", async () => {
  const { ref, state } = disk("test.owl", "original");
  state.granted = false;
  await assert.rejects(writeModel(ref, "new"), { name: "NotAllowedError" });
  state.granted = true;
  await assert.rejects(
    writeModel(ref, "я".repeat(maxFileBytes / 2 + 1)),
    /12 МБ/,
  );
  assert.equal(state.writes, 0);
  assert.equal(state.text, "original");
});

test("abort a staged write on an external edit or a failed write", async () => {
  const { ref, state } = disk("test.ttl", "before");
  const original = {
    filename: ref.name,
    fmt: "ttl" as const,
    base: await hash(state.text),
  };
  state.onWrite = () => {
    state.text = "another editor";
  };
  await assert.rejects(writeModel(ref, "update", original), /отличается/);
  assert.equal(state.text, "another editor");
  state.onWrite = () => {
    throw Error("disk full");
  };
  await assert.rejects(
    writeModel(ref, "update", { ...original, base: await hash(state.text) }),
    /disk full/,
  );
  assert.equal(state.text, "another editor");
  assert.equal(state.aborts, 2);
});
