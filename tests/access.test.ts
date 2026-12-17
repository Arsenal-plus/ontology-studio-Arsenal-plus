import { test } from "node:test";
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { once } from "node:events";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { randomBytes } from "node:crypto";

test("private instance, mandatory password change, permissions, signed lifecycle and revocation", async () => {
  const dir = mkdtempSync(join(tmpdir(), "studio-test-"));
  const env = {
    ...process.env,
    PORT: "0",
    HOST: "127.0.0.1",
    DATA_DIR: dir,
    APP_ORIGIN: "",
  };
  const temp = execFileSync(
    process.execPath,
    ["server.mjs", "admin", "owner"],
    { env, encoding: "utf8" },
  )
    .trim()
    .split("\n")
    .at(-1)!;
  const proc = spawn(process.execPath, ["server.mjs"], { env });
  try {
    const [message] = await once(proc.stdout, "data");
    const origin =
      "http://127.0.0.1:" + String(message).trim().split(" ").at(-1);
    function client() {
      let cookie = "";
      const request = async (url: string, body?: object) => {
        const response = await fetch(origin + url, {
          method: body ? "POST" : "GET",
          headers: {
            cookie,
            "content-type": "application/json",
            "x-studio": "1",
          },
          body: JSON.stringify(body),
        });
        if (response.headers.has("set-cookie"))
          cookie = response.headers.get("set-cookie")!.split(";")[0];
        return response;
      };
      async function login(login: string, password: string) {
        const r = await request("/api/login", { login, password });
        assert.equal(r.status, 200);
        assert.equal((await request("/assets/editor.js")).status, 401);
        const changed = await request("/api/password", {
          current: password,
          password: randomBytes(18).toString("hex"),
        });
        assert.equal(changed.status, 200);
      }
      return { request, login };
    }
    const admin = client();
    const loginResponse = await admin.request("/");
    assert.equal(loginResponse.headers.get("x-frame-options"), "DENY");
    assert.equal(
      loginResponse.headers.get("cross-origin-opener-policy"),
      "same-origin",
    );
    assert.equal(
      loginResponse.headers.get("cross-origin-resource-policy"),
      "same-origin",
    );
    assert.equal(
      loginResponse.headers.get("permissions-policy"),
      "camera=(), geolocation=(), microphone=(), payment=(), usb=()",
    );
    const loginPage = await loginResponse.text();
    assert.match(loginPage, /Вход в редактор/);
    assert.ok(loginPage.includes('src="/brand/arsenal-plus.png"'));
    for (const url of [
      "https://arsplus.ru/",
      "https://itpartner.cc/",
      "https://t.me/my_it_news",
      "https://github.com/Arsenal-plus/ontology-studio-Arsenal-plus",
    ]) {
      assert.ok(loginPage.includes('href="' + url + '"'));
    }
    assert.equal((await admin.request("/brand/access.sqlite")).status, 401);
    assert.equal((await admin.request("/brand/editor.js")).status, 401);
    assert.equal((await admin.request("/assets/bundle.js")).status, 401);
    assert.equal((await admin.request("/api/users")).status, 403);
    await admin.login("owner", temp);
    assert.equal(
      (await client().request("/api/login", { login: "owner", password: temp }))
        .status,
      401,
    );
    assert.equal((await admin.request("/data/access.sqlite")).status, 404);
    assert.equal(
      (await fetch(origin + "/api/logout", { method: "POST" })).status,
      403,
    );
    const create = async (role: string) => {
      const { temp } = await (
        await admin.request("/api/users", {
          action: "create",
          login: role,
          role,
        })
      ).json();
      const c = client();
      await c.login(role, temp);
      return c.request;
    };
    const author = await create("author"),
      expert = await create("expert"),
      architect = await create("architect");
    assert.equal((await author("/api/users")).status, 403);
    const step = { hash: "a".repeat(64), meta: "0".repeat(64), stage: 0 };
    const first = await (await author("/api/decision", step)).json();
    assert.equal(
      (await author("/api/decision", { ...step, stage: 2, previous: first }))
        .status,
      403,
    );
    assert.equal(
      (await architect("/api/decision", { ...step, stage: 3, previous: first }))
        .status,
      403,
    );
    const second = await (
      await expert("/api/decision", { ...step, stage: 2, previous: first })
    ).json();
    assert.equal(
      (await expert("/api/decision", { ...step, stage: 3, previous: second }))
        .status,
      403,
    );
    assert.equal(
      (
        await architect("/api/decision", {
          ...step,
          hash: "b".repeat(64),
          stage: 3,
          previous: second,
        })
      ).status,
      403,
    );
    const last = await (
      await architect("/api/decision", { ...step, stage: 3, previous: second })
    ).json();
    assert.deepEqual(
      await (await author("/api/verify", { proof: last })).json(),
      { valid: true },
    );
    assert.deepEqual(
      await (
        await author("/api/verify", { proof: { ...last, login: "other" } })
      ).json(),
      { valid: false },
    );
    await admin.request("/api/users", { login: "author", action: "toggle" });
    assert.equal((await author("/api/me")).status, 401);
    await admin.request("/api/logout", {});
    assert.equal((await admin.request("/api/me")).status, 401);
  } finally {
    proc.kill();
    await once(proc, "exit");
    rmSync(dir, { recursive: true, force: true });
  }
});
