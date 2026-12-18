import type { Format, Row } from "./graph";
import type { FileRef } from "./disk";

export type Snapshot = {
  login: string;
  filename: string;
  fmt: Format;
  base: string;
  baseIri?: string;
  diskKey?: string;
  dirty: boolean;
  demo: boolean;
  rows: Row[];
};
type View = { selected: string; tab: number };
export type Restored = Snapshot & View;

// No origin-wide storage. The graph and the browser's file handle belong to
// the current tab. The handle is never serialized into a model or its JSON.
const modelKey = "ontograph.model.v1";
const viewKey = "ontograph.view.v1";

export function rememberFile(ref: FileRef | null) {
  const link = ref ? { key: crypto.randomUUID(), ref } : null;
  try {
    if (link || history.state?.ontographFile)
      history.replaceState({ ...history.state, ontographFile: link }, "");
  } catch {
    // A browser can support file pickers but refuse to clone handles. The
    // in-memory handle remains usable, and after reload we can reconnect.
  }
  return link;
}

export function restoreFile(model?: Restored) {
  try {
    const link = history.state?.ontographFile as ReturnType<
      typeof rememberFile
    >;
    if (
      model?.diskKey &&
      !model.demo &&
      model.base &&
      link?.key === model.diskKey &&
      link.ref?.name === model.filename &&
      typeof link.ref.getFile === "function" &&
      typeof link.ref.createWritable === "function"
    )
      return link;
  } catch {
    // Recover the model even when the browser discarded the file reference.
  }
  return null;
}

export function clearSession() {
  rememberFile(null);
  try {
    sessionStorage.removeItem(modelKey);
    sessionStorage.removeItem(viewKey);
  } catch {
    // Browsers can deny access to storage altogether, e.g. for file: URLs.
  }
}

export function saveView(view: View) {
  try {
    sessionStorage.setItem(viewKey, JSON.stringify(view));
  } catch {
    // Losing the selected card must not invalidate a saved model.
  }
}

export async function saveSnapshot(snapshot: Snapshot, signal: AbortSignal) {
  if (signal.aborted) return;
  const text = JSON.stringify(snapshot);
  try {
    sessionStorage.setItem(modelKey, text);
  } catch (error) {
    // Don't restore a different file or an obsolete edit after a failed write.
    sessionStorage.removeItem(modelKey);
    if (!(error instanceof DOMException && error.name === "QuotaExceededError"))
      throw error;
    const gzip = new Blob([text])
      .stream()
      .pipeThrough(new CompressionStream("gzip"), { signal });
    const bytes = new Uint8Array(await new Response(gzip).arrayBuffer());
    let binary = "";
    for (let i = 0; i < bytes.length; i += 32768)
      binary += String.fromCharCode(...bytes.subarray(i, i + 32768));
    if (!signal.aborted)
      sessionStorage.setItem(modelKey, "gzip:" + btoa(binary));
  }
}

function validRow(row: Row) {
  return (
    row &&
    typeof row.s === "string" &&
    typeof row.p === "string" &&
    typeof row.o === "string" &&
    (row.lang === undefined || typeof row.lang === "string") &&
    (row.dt === undefined || typeof row.dt === "string")
  );
}

export async function restoreSnapshot(
  login: string,
): Promise<Restored | undefined> {
  let text = sessionStorage.getItem(modelKey);
  if (!text) return;
  if (text.startsWith("gzip:")) {
    const bytes = Uint8Array.from(atob(text.slice(5)), (c) => c.charCodeAt(0));
    const stream = new Blob([bytes])
      .stream()
      .pipeThrough(new DecompressionStream("gzip"));
    text = await new Response(stream).text();
  }
  const data = JSON.parse(text);
  if (data?.login !== login) {
    clearSession();
    return;
  }
  if (
    !Array.isArray(data.rows) ||
    !data.rows.every(validRow) ||
    typeof data.filename !== "string" ||
    typeof data.base !== "string" ||
    (data.baseIri !== undefined && typeof data.baseIri !== "string") ||
    typeof data.dirty !== "boolean" ||
    typeof data.demo !== "boolean" ||
    (data.fmt !== "ttl" && data.fmt !== "owl")
  )
    throw Error("Повреждена копия модели в этой вкладке.");
  let view;
  try {
    view = JSON.parse(sessionStorage.getItem(viewKey) || "{}");
  } catch {
    // A damaged view preference shouldn't prevent recovery of the file.
  }
  return {
    ...data,
    selected: typeof view?.selected === "string" ? view.selected : "",
    tab: [0, 1, 2, 3, 4, 5].includes(view?.tab) ? view.tab : 0,
  };
}
