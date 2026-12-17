import { type Model, type Row, APP, str, parse, key } from "./graph";
export const steps = [
  "На проверке",
  "Нужны изменения",
  "Проверено",
  "Утверждено",
];
export type Note = {
  author: string;
  stage: string;
  comment: string;
  created: string;
  base: string;
  changes: string[];
  proof?: Proof;
};
export function notes(m: Model) {
  const result: Note[] = [];
  for (const t of m.all(m.root, APP + "review")) {
    try {
      const entry = JSON.parse(t.o);
      if (
        ["author", "stage", "comment", "created", "base"].every(
          (k) => typeof entry?.[k] === "string",
        ) &&
        Array.isArray(entry.changes) &&
        entry.changes.every((c: unknown) => typeof c === "string")
      )
        result.push({ ...entry, proof: readProof(entry.proof) });
    } catch {
      /* Keep unrelated RDF annotations untouched. */
    }
  }
  return result.sort((a, b) => b.created.localeCompare(a.created));
}
export function record(m: Model, entry: Note) {
  if (!m.root)
    throw Error("Для истории у модели должен быть заголовок owl:Ontology.");
  return [...m.rows, str(m.root, APP + "review", JSON.stringify(entry))];
}
export function detectFormat(text: string) {
  const xml =
    /^\s*<(?:\?xml|[\w.-]+:RDF\b|RDF\s|!--|!DOCTYPE|[\w.:-]+\s+[^>]*xmlns[:=])/.test(
      text,
    );
  return xml ? "owl" : "ttl";
}
export function loadFile(text: string, baseIri?: string) {
  if (text.length > 12 * 1024 * 1024)
    throw Error("Откройте файл размером до 12 МБ.");
  const format = detectFormat(text);
  return {
    rows: parse(text, format, baseIri),
    format: format as "owl" | "ttl",
  };
}
export async function hash(text: string) {
  const buf = await crypto.subtle.digest(
    "SHA-256",
    new TextEncoder().encode(text),
  );
  return Array.from(new Uint8Array(buf))
    .map((n) => n.toString(16).padStart(2, "0"))
    .join("");
}
export function diff(a: Row[], b: Row[]) {
  const before = new Set(a.map(key)),
    after = new Set(b.map(key));
  return {
    added: b.filter((t) => !before.has(key(t))),
    removed: a.filter((t) => !after.has(key(t))),
  };
}
import { canonize } from "rdf-canonize";
import { serialize } from "./graph";
export const roles = {
  author: "Автор",
  expert: "Эксперт",
  architect: "Архитектор",
  admin: "Администратор",
};
export type Role = keyof typeof roles;
export type User = {
  login: string;
  role: Role;
  temporary: boolean;
  enabled: boolean;
};
export type Proof = {
  signature: string;
  hash: string;
  meta: string;
  time: string;
  role: Role;
  stage: number;
  login: string;
};
// Imported annotations can contain arbitrary fields. Only allow the signed
// decision fields to cross the private instance API boundary.
function readProof(p?: Proof): Proof | undefined {
  if (!p || typeof p !== "object") return;
  const { login, role, stage, time, hash, meta, signature } = p;
  if (
    typeof login !== "string" ||
    !/^[a-zA-Zа-яёА-ЯЁ0-9._@-]{2,64}$/u.test(login) ||
    typeof role !== "string" ||
    !Object.hasOwn(roles, role) ||
    ![0, 1, 2, 3].includes(stage) ||
    typeof time !== "string" ||
    !/^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d\.\d{3}Z$/.test(time) ||
    ![hash, meta, signature].every(
      (x) => typeof x === "string" && /^[a-f0-9]{64}$/.test(x),
    )
  )
    return;
  return { login, role, stage, time, hash, meta, signature };
}
export async function api<T>(path: string, body?: object): Promise<T> {
  const res = await fetch(
    "/api/" + path,
    body
      ? {
          method: "POST",
          headers: { "X-Studio": "1", "Content-Type": "application/json" },
          body: JSON.stringify(body),
        }
      : {},
  );
  const data = await res
    .json()
    .catch(() => ({ error: "Сервер недоступен. Повторите вход." }));
  if (!res.ok || data.error) throw Error(data.error || "Сервер недоступен.");
  return data;
}
export async function fingerprint(m: Model) {
  const ttl = serialize(
    m.rows.filter((r) => r.p !== APP + "review"),
    "ttl",
  );
  const canonical = await canonize(ttl, {
    algorithm: "RDFC-1.0",
    inputFormat: "application/n-quads",
    maxDeepIterations: 20000,
    signal: AbortSignal.timeout(10000),
  });
  return hash(canonical);
}
export const metadata = (n: Pick<Note, "comment" | "changes" | "base">) =>
  hash(JSON.stringify([n.comment, n.changes, n.base]));
export async function verify(n: Note, revision: string) {
  const p = n.proof;
  if (
    !p ||
    n.author !== p.login ||
    n.created !== p.time ||
    n.stage !== steps[p.stage] ||
    p.hash !== revision ||
    p.meta !== (await metadata(n))
  )
    return false;
  return (await api<{ valid: boolean }>("verify", { proof: p })).valid;
}
