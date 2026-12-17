import { createServer } from "node:http";
import { DatabaseSync } from "node:sqlite";
import { readFile, mkdir } from "node:fs/promises";
import { resolve, extname } from "node:path";
import {
  randomBytes,
  timingSafeEqual,
  scrypt,
  createHash,
  createHmac,
} from "node:crypto";
import { promisify } from "node:util";
import { fileURLToPath } from "node:url";

process.umask(0o077);
const here = fileURLToPath(new URL(".", import.meta.url));
const dir = resolve(process.env.DATA_DIR || resolve(here, "data"));
await mkdir(dir, { recursive: true, mode: 0o700 });
const db = new DatabaseSync(resolve(dir, "access.sqlite"));
db.exec(
  "PRAGMA foreign_keys=ON; PRAGMA journal_mode=WAL; PRAGMA busy_timeout=5000;",
);
db.exec(
  "CREATE TABLE IF NOT EXISTS users (login TEXT PRIMARY KEY, salt TEXT NOT NULL, hash TEXT NOT NULL, role TEXT NOT NULL, enabled INTEGER NOT NULL DEFAULT 1, temporary INTEGER NOT NULL DEFAULT 1); CREATE TABLE IF NOT EXISTS sessions (sid TEXT PRIMARY KEY,login TEXT NOT NULL REFERENCES users(login),until INTEGER NOT NULL); CREATE TABLE IF NOT EXISTS config (k TEXT PRIMARY KEY,v TEXT NOT NULL);",
);
const q = (sql) => db.prepare(sql);
const random = () => randomBytes(32).toString("base64url");
const digest = (s) => createHash("sha256").update(s).digest("hex");
const derive = async (p, s) =>
  (
    await promisify(scrypt)(p, s, 64, {
      N: 32768,
      r: 8,
      p: 3,
      maxmem: 67108864,
    })
  ).toString("hex");
const equal = (a, b) =>
  a.length === b.length && timingSafeEqual(Buffer.from(a), Buffer.from(b));
const roles = ["author", "expert", "architect", "admin"];
function validName(s) {
  return /^[a-zA-Zа-яёА-ЯЁ0-9._@-]{2,64}$/u.test(s);
}
const username = (v) => (typeof v === "string" ? v.trim().toLowerCase() : "");
async function password(p) {
  const salt = random();
  return [salt, await derive(p, salt)];
}
if (process.argv[2] === "admin") {
  const login = username(process.argv[3]);
  if (!validName(login))
    throw Error(
      "Укажите логин администратора, например npm run admin -- owner",
    );
  if (q("SELECT 1 FROM users WHERE login=?").get(login))
    throw Error("Логин занят. Укажите другой логин.");
  const pass = random().slice(0, 22);
  q("INSERT INTO users (login,salt,hash,role) VALUES(?,?,?,?)").run(
    login,
    ...(await password(pass)),
    "admin",
  );
  process.stdout.write(
    "Одноразовый пароль для " + login + " (смените при входе)\n" + pass + "\n",
  );
  db.close();
  process.exit(0);
}
q("INSERT OR IGNORE INTO config VALUES('secret',?)").run(random());
const signingKey = q("SELECT v FROM config WHERE k='secret'").get().v;
const sign = (stamp) =>
  createHmac("sha256", signingKey)
    .update(
      JSON.stringify([
        stamp.login,
        stamp.role,
        stamp.stage,
        stamp.hash,
        stamp.meta,
        stamp.time,
      ]),
    )
    .digest("hex");
const isProof = (p) =>
  p &&
  typeof p === "object" &&
  typeof p.signature === "string" &&
  /^[a-f0-9]{64}$/.test(p.signature) &&
  equal(sign(p), p.signature);
const mime = {
  ".html": "text/html; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".js": "text/javascript; charset=utf-8",
  ".woff2": "font/woff2",
  ".css": "text/css; charset=utf-8",
  ".wasm": "application/wasm",
};
const tries = new Map();
let active = 0;
const ttl = 8 * 3600;
const origin = process.env.APP_ORIGIN;
if (origin && !/^https:\/\/[a-z0-9.-]+(:\d+)?$/i.test(origin))
  throw Error("APP_ORIGIN должен быть HTTPS-адресом без завершающего слеша.");
const cookieName = origin ? "__Host-studio" : "studio";
function cookie(res, token) {
  res.setHeader(
    "Set-Cookie",
    cookieName +
      "=" +
      token +
      "; HttpOnly; SameSite=Strict; Path=/; Max-Age=" +
      (token ? ttl : 0) +
      (origin ? "; Secure" : ""),
  );
}
const getUser = (login) => q("SELECT * FROM users WHERE login=?").get(login);
const userInfo = (u) => ({
  login: u.login,
  role: u.role,
  temporary: !!u.temporary,
  enabled: !!u.enabled,
});
const session = (res, login) => {
  const token = random();
  q("DELETE FROM sessions WHERE until<?").run(Date.now());
  q("INSERT INTO sessions VALUES(?,?,?)").run(
    digest(token),
    login,
    Date.now() + ttl * 1000,
  );
  cookie(res, token);
};
function limited(id, n) {
  const now = Date.now();
  if (tries.size > 5000)
    for (const [k, v] of tries) if (v.until < now) tries.delete(k);
  if (!tries.has(id) && tries.size > 10000) return true;
  if (!tries.has(id) || tries.get(id).until < now)
    tries.set(id, { until: now + 300000, count: 0 });
  return ++tries.get(id).count > n;
}
async function respond(req, res) {
  const pathname = new URL(req.url, "http://local").pathname;
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Cache-Control", "private, no-store");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
  res.setHeader(
    "Permissions-Policy",
    "camera=(), geolocation=(), microphone=(), payment=(), usb=()",
  );
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; img-src 'self' data:; font-src 'self' data:; connect-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; frame-ancestors 'none'; base-uri 'none'; form-action 'self'; object-src 'none'",
  );
  if (origin) res.setHeader("Strict-Transport-Security", "max-age=31536000");
  const json = (data, status = 200) => {
    res.writeHead(status, {
      "Content-Type": "application/json; charset=utf-8",
    });
    res.end(JSON.stringify(data));
  };
  const fail = (msg = "Нет доступа.", code = 403) => json({ error: msg }, code);
  const sid = digest(
    (req.headers.cookie || "")
      .split(";")
      .map((s) => s.trim())
      .find((s) => s.startsWith(cookieName + "="))
      ?.slice(cookieName.length + 1) || "",
  );
  const me = q(
    "SELECT u.* FROM users u JOIN sessions s ON s.login=u.login WHERE sid=? AND until>? AND enabled=1",
  ).get(sid, Date.now());
  if (req.method === "GET" || req.method === "HEAD") {
    if (pathname === "/healthz") return json({ ok: true });
    if (pathname === "/api/me")
      return me ? json(userInfo(me)) : fail("Войдите снова.", 401);
    if (pathname === "/api/users")
      return me?.role === "admin" && !me.temporary
        ? json(
            q("SELECT login,role,enabled,temporary FROM users ORDER BY login")
              .all()
              .map(userInfo),
          )
        : fail();
    let file;
    if (pathname === "/" || pathname === "/index.html")
      file = me && !me.temporary ? "dist/index.html" : "auth/login.html";
    else if (["/auth/login.css", "/auth/login.js"].includes(pathname))
      file = pathname.slice(1);
    else if (
      pathname === "/mark.svg" ||
      /^\/brand\/(?:arsenal-plus\.png|style\.css|onest-(?:latin|cyrillic)(?:-ext)?\.woff2)$/.test(
        pathname,
      )
    )
      file = "dist" + pathname;
    else if (!me || me.temporary) return fail("Войдите в систему.", 401);
    else if (
      /^\/assets\/[a-zA-Z0-9_.-]+\.(js|css|woff2|wasm|svg)$/.test(pathname)
    )
      file = "dist" + pathname;
    else return fail("Не найдено.", 404);
    const data = await readFile(
      resolve(here, file.replace(/^dist\//, "dist-private/")),
    ).catch(() => null);
    if (!data) return fail("Ресурс не найден.", 404);
    res.writeHead(200, {
      "Content-Type": mime[extname(file)],
      "Content-Length": data.length,
    });
    return res.end(data);
  }
  if (req.method !== "POST" || !pathname.startsWith("/api/"))
    return fail("Не найдено.", 404);
  if (
    req.headers["x-studio"] !== "1" ||
    req.headers["content-type"] !== "application/json" ||
    (req.headers.origin &&
      req.headers.origin !== (origin || "http://" + req.headers.host))
  )
    return fail();
  let bytes = 0,
    parts = [];
  for await (const part of req) {
    bytes += part.length;
    if (bytes > 8192) return fail("Слишком большой запрос.", 413);
    parts.push(part);
  }
  let form;
  try {
    form = JSON.parse(Buffer.concat(parts).toString());
    if (!form || typeof form !== "object") throw Error();
  } catch {
    return fail("Проверьте данные.", 400);
  }
  const login = username(form.login),
    pw = typeof form.password === "string" ? form.password : "";
  if (pathname === "/api/login") {
    if (
      active >= 4 ||
      limited("login:" + login, 12) ||
      limited(
        "ip:" +
          (origin
            ? req.headers["x-real-ip"] || req.socket.remoteAddress
            : req.socket.remoteAddress),
        100,
      )
    )
      return fail("Слишком много попыток. Повторите через пять минут.", 429);
    const u = getUser(login);
    active++;
    let actual;
    try {
      actual = await derive(pw, u?.salt || random());
    } finally {
      active--;
    }
    if (
      !u ||
      !u.enabled ||
      !equal(actual, u.hash) ||
      getUser(login)?.hash !== u.hash
    )
      return fail("Проверьте логин и пароль.", 401);
    tries.delete("login:" + login);
    session(res, login);
    return json(userInfo(u));
  }
  if (pathname === "/api/logout") {
    q("DELETE FROM sessions WHERE sid=?").run(sid);
    cookie(res, "");
    return json({ ok: true });
  }
  if (!me) return fail("Сеанс истёк. Войдите снова в другой вкладке.", 401);
  if (pathname === "/api/password") {
    if (pw.length < 12 || pw.length > 256 || pw === form.current)
      return fail("Нужен новый пароль длиной от 12 до 256 символов.", 400);
    if (limited("password:" + me.login, 10))
      return fail("Повторите через пять минут.", 429);
    if (
      typeof form.current !== "string" ||
      !equal(await derive(form.current, me.salt), me.hash)
    )
      return fail("Текущий пароль неверен.", 400);
    if (
      !q(
        "UPDATE users SET salt=?,hash=?,temporary=0 WHERE login=? AND hash=? AND enabled=1",
      ).run(...(await password(pw)), me.login, me.hash).changes
    )
      return fail();
    q("DELETE FROM sessions WHERE login=?").run(me.login);
    session(res, me.login);
    return json({ ok: true });
  }
  if (me.temporary) return fail("Сначала смените временный пароль.");
  if (pathname === "/api/verify") return json({ valid: !!isProof(form.proof) });
  if (pathname === "/api/decision") {
    const { stage, hash, meta, previous } = form;
    if (
      ![hash, meta].every(
        (x) => typeof x === "string" && /^[a-f0-9]{64}$/.test(x),
      ) ||
      ![0, 1, 2, 3].includes(stage)
    )
      return fail("Неверные данные.", 400);
    if (stage > 0) {
      if (
        !isProof(previous) ||
        previous.hash !== hash ||
        previous.stage !== (stage === 3 ? 2 : 0)
      )
        return fail("Сначала передайте текущую редакцию на проверку.");
      if (roles.indexOf(me.role) < (stage === 3 ? 2 : 1))
        return fail("Для этого решения недостаточно прав.");
    }
    const proof = {
      login: me.login,
      role: me.role,
      stage,
      hash,
      meta,
      time: new Date().toISOString(),
    };
    return json({ ...proof, signature: sign(proof) });
  }
  if (
    pathname !== "/api/users" ||
    me.role !== "admin" ||
    !validName(login) ||
    login === me.login
  )
    return fail();
  const old = getUser(login);
  const { action, role } = form;
  if (action === "create" && !old && roles.includes(role)) {
    const temp = random().slice(0, 22);
    q("INSERT INTO users(login,salt,hash,role) VALUES(?,?,?,?)").run(
      login,
      ...(await password(temp)),
      role,
    );
    return json({ temp });
  }
  if (!old) return fail("Пользователь не найден.", 404);
  let temp;
  if (action === "reset") {
    temp = random().slice(0, 22);
    q("UPDATE users SET salt=?,hash=?,temporary=1 WHERE login=?").run(
      ...(await password(temp)),
      login,
    );
  } else if (action === "role" && roles.includes(role))
    q("UPDATE users SET role=? WHERE login=?").run(role, login);
  else if (action === "toggle")
    q("UPDATE users SET enabled=1-enabled WHERE login=?").run(login);
  else return fail("Проверьте логин и роль. Возможно, логин уже занят.", 400);
  q("DELETE FROM sessions WHERE login=?").run(login);
  return json({ ok: true, temp });
}
const server = createServer((req, res) =>
  respond(req, res).catch(() => {
    if (!res.headersSent) res.writeHead(500);
    res.end("Ошибка сервера.");
  }),
);
server.listen(
  Number(process.env.PORT || 3000),
  process.env.HOST || "127.0.0.1",
  () => console.log("Онтограф запущен. Порт " + server.address().port),
);
