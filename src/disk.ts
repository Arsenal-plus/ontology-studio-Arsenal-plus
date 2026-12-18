import type { Format } from "./graph";
import { detectFormat, hash } from "./review";

export const maxFileBytes = 12 * 1024 * 1024;
export type FileRef = {
  name: string;
  getFile(): Promise<File>;
  requestPermission?(options: { mode: "readwrite" }): Promise<PermissionState>;
  createWritable(options: {
    mode: "exclusive";
  }): Promise<Pick<FileSystemWritableFileStream, "write" | "close" | "abort">>;
};

export type Original = { filename: string; base: string; fmt: Format };

export async function readFileText(file: File) {
  if (file.size > maxFileBytes)
    throw Error("Максимальный размер файла — 12 МБ.");
  const bytes = await file.arrayBuffer();
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    throw Error("Для открытия сохраните файл в кодировке UTF-8.");
  }
}

// A file input returns a read-only snapshot. Reselecting the original must
// never replace the in-memory graph, especially after restoring unsaved edits.
export async function checkOriginal(ref: FileRef, original: Original) {
  if (ref.name !== original.filename)
    throw Error("Выберите исходный файл «" + original.filename + "».");
  const file = await ref.getFile();
  if (file.size > maxFileBytes)
    throw Error("Файл на диске теперь больше 12 МБ. Скачайте копию правок.");
  const text = await readFileText(file);
  if (
    (await hash(text)) !== original.base ||
    detectFormat(text) !== original.fmt
  )
    throw Error(
      "Содержимое файла отличается от исходного. Скачайте копию правок и сравните версии в «Истории».",
    );
}

export async function writeModel(
  ref: FileRef,
  text: string,
  original?: Original,
) {
  if (!text || new Blob([text]).size > maxFileBytes)
    throw Error("Не удалось подготовить файл до 12 МБ. Скачайте копию.");
  // Ask during the user's click, before hashing or reading a large file.
  if (
    ref.requestPermission &&
    (await ref.requestPermission({ mode: "readwrite" })) !== "granted"
  )
    throw new DOMException("Запись запрещена", "NotAllowedError");

  const stamp = await hash(text);
  if (original) await checkOriginal(ref, original);
  const stream = await ref.createWritable({ mode: "exclusive" });
  try {
    await stream.write(text);
    // Changes are staged until close(). Check again after acquiring the lock
    // and staging the new content, in case another editor wrote in between.
    if (original) await checkOriginal(ref, original);
    await stream.close();
    return stamp;
  } catch (error) {
    await stream.abort().catch(() => {});
    throw error;
  }
}

export function diskError(error: Error) {
  switch (error.name) {
    case "NotAllowedError":
    case "SecurityError":
      return "Браузер не разрешил запись. Выберите оригинал ещё раз или скачайте копию.";
    case "NotFoundError":
      return "Файл перемещён или удалён. Выберите его заново или скачайте копию.";
    case "NoModificationAllowedError":
    case "InvalidStateError":
      return "Файл занят. Закройте его в другом редакторе и повторите сохранение.";
    case "QuotaExceededError":
      return "На диске недостаточно места для сохранения файла.";
    case "AbortError":
      return "Сохранение прервано. Правки остались в редакторе.";
    default:
      return (
        error.message || "Не удалось сохранить файл. Скачайте копию правок."
      );
  }
}
