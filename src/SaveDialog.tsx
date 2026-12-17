import { useState } from "react";
import { Check, Download, FileText, FolderOpen, Save } from "lucide-react";
import { Modal, ErrorNote } from "./Editor";
import { defaultFormat, type Format } from "./graph";

export type SaveAction = "update" | "connect" | "create" | "download";

export function SaveDialog({
  filename,
  fmt,
  connected,
  canConnect,
  canCreate,
  hasOriginal,
  busy,
  error,
  hasNotes,
  clearError,
  close,
  save,
}: {
  filename: string;
  fmt: Format;
  connected: boolean;
  canConnect: boolean;
  canCreate: boolean;
  hasOriginal: boolean;
  busy: boolean;
  error: string;
  hasNotes: boolean;
  clearError: () => void;
  close: () => void;
  save: (action: SaveAction, format?: Format, name?: string) => void;
}) {
  const [copy, setCopy] = useState(false);
  const toggleCopy = () => {
    clearError();
    setCopy(!copy);
  };
  const [format, setFormat] = useState<Format>(defaultFormat);
  const [name, setName] = useState(filename.replace(/\.[^.]+$/, ""));
  const original = hasOriginal && (connected || canConnect);
  const direct = original && !copy;
  const create = !hasOriginal && canCreate;
  const action = direct
    ? connected
      ? "update"
      : "connect"
    : create
      ? "create"
      : "download";

  return (
    <Modal
      title={copy ? "Скачать копию" : "Сохранить модель"}
      close={() => !busy && close()}
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          save(action, direct ? fmt : format, name);
        }}
      >
        <div className="pad formBody">
          <ErrorNote error={error} />
          {direct ? (
            <>
              <div className="saveTarget">
                <FileText aria-hidden="true" />
                <div>
                  <strong>{filename}</strong>
                  <p>{fmt === "owl" ? "OWL · RDF/XML" : "TTL · Turtle"}</p>
                </div>
              </div>
              <p>
                {connected
                  ? "Изменения запишутся в этот файл в исходной папке. Браузер может запросить разрешение на запись."
                  : "Укажите исходный файл на компьютере. Мы сверим его содержимое с открытой версией. Правки в редакторе останутся на месте."}
              </p>
              {connected && canConnect && error && (
                <button
                  type="button"
                  className="outline"
                  disabled={busy}
                  onClick={() => save("connect")}
                >
                  <FolderOpen /> Выбрать оригинал заново
                </button>
              )}
            </>
          ) : (
            <>
              <label>
                Имя файла
                <input
                  required
                  name="file"
                  value={name}
                  disabled={busy}
                  onChange={(e) => setName(e.target.value)}
                />
              </label>
              <div className="pair">
                {(["ttl", "owl"] as const).map((f) => (
                  <button
                    className="choice"
                    type="button"
                    key={f}
                    disabled={busy}
                    aria-pressed={format === f}
                    onClick={() => setFormat(f)}
                  >
                    <FileText />
                    {f === "owl" ? "OWL · RDF/XML" : "TTL · Turtle"}
                    {format === f && <Check />}
                  </button>
                ))}
              </div>
              <p>
                {copy
                  ? "Оригинал останется без изменений. Редактор продолжит работу с ним."
                  : hasOriginal
                    ? "Здесь браузер не поддерживает запись в исходный файл. Скачайте копию с правками."
                    : create
                      ? "Выберите папку для модели. Следующие правки можно будет сохранять в этот же файл."
                      : "Один файл со всей моделью и правилами."}
              </p>
            </>
          )}
          {hasNotes && (
            <p className="hint">
              Файл содержит комментарии и имена участников согласования.
            </p>
          )}
        </div>
        <div className="foot saveActions">
          {direct ? (
            <button
              className="outline"
              disabled={busy}
              type="button"
              onClick={toggleCopy}
            >
              <Download /> Скачать копию
            </button>
          ) : create ? (
            <button
              className="outline"
              disabled={busy}
              type="button"
              onClick={() => save("download", format, name)}
            >
              <Download /> Скачать .{format}
            </button>
          ) : (
            <button
              className="outline"
              disabled={busy}
              type="button"
              onClick={copy ? toggleCopy : close}
            >
              {copy ? "Назад" : "Отмена"}
            </button>
          )}
          <button type="submit" disabled={busy} className="primary">
            {busy ? (
              "Подождите…"
            ) : action === "update" ? (
              <>
                <Save /> Сохранить в файл
              </>
            ) : action === "connect" ? (
              <>
                <FolderOpen /> Выбрать оригинал
              </>
            ) : action === "create" ? (
              <>
                <Save /> Сохранить на диск
              </>
            ) : (
              <>
                <Download /> Скачать .{format}
              </>
            )}
          </button>
        </div>
      </form>
    </Modal>
  );
}
