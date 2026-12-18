import { readFileText, type FileRef } from "./disk";
import { hash, loadFile } from "./review";

export type Revision = ReturnType<typeof loadFile> & {
  kind: "revision";
  base: string;
};
export type FileNotice = Revision | { kind: "error"; message: string } | null;

// Some editors truncate the file or replace it in several steps. Require the
// same bytes on two polls, including when a partial write happens to parse.
export function fileProbe(
  ref: Pick<FileRef, "getFile">,
  base: string,
  baseIri?: string,
) {
  let candidate = "";
  let checked = "";
  let current: FileNotice = null;
  return async function probe(): Promise<FileNotice | "retry"> {
    try {
      const text = await readFileText(await ref.getFile());
      const stamp = await hash(text);
      if (stamp !== base && stamp !== candidate) {
        candidate = stamp;
        return "retry";
      }
      candidate = stamp;
      if (stamp === checked) return current;
      checked = stamp;
      if (stamp === base) return (current = null);
      try {
        const model = loadFile(text, baseIri);
        if (!model.rows.length) throw Error("В файле нет утверждений.");
        current = { kind: "revision", base: stamp, ...model };
      } catch (error) {
        current = { kind: "error", message: (error as Error).message };
      }
    } catch (error) {
      candidate = checked = "";
      const { name, message } = error as Error;
      const reason =
        name === "NotAllowedError" || name === "SecurityError"
          ? "Браузер закрыл доступ к файлу."
          : name === "NotFoundError"
            ? "Файл перемещён или удалён."
            : error instanceof DOMException
              ? "Файл временно недоступен."
              : message;
      if (current?.kind !== "error" || current.message !== reason)
        current = { kind: "error", message: reason };
    }
    return current;
  };
}

export function watchFile(
  ref: FileRef,
  base: string,
  baseIri: string | undefined,
  notify: (result: FileNotice) => void,
) {
  const probe = fileProbe(ref, base, baseIri);
  let timer: ReturnType<typeof setTimeout>;
  let stopped = false;
  let reading = false;
  let delivered: FileNotice | undefined;
  let retryAt = 0;
  async function check() {
    if (reading || stopped || document.hidden) return;
    clearTimeout(timer);
    const remaining = retryAt - performance.now();
    if (remaining > 0) {
      timer = setTimeout(check, Math.ceil(remaining));
      return;
    }
    reading = true;
    const result = await probe();
    reading = false;
    retryAt = result === "retry" ? performance.now() + 450 : 0;
    if (stopped || document.hidden) return;
    if (result !== "retry" && result !== delivered) {
      delivered = result;
      notify(result);
    }
    if (!stopped) timer = setTimeout(check, result === "retry" ? 450 : 2000);
  }
  document.addEventListener("visibilitychange", check);
  window.addEventListener("focus", check);
  window.addEventListener("pageshow", check);
  void check();
  return () => {
    stopped = true;
    clearTimeout(timer);
    document.removeEventListener("visibilitychange", check);
    window.removeEventListener("focus", check);
    window.removeEventListener("pageshow", check);
  };
}
