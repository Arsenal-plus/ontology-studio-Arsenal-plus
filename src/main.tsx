import { createRoot } from "react-dom/client";
import {
  useEffect,
  useEffectEvent,
  useLayoutEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from "react";
import init from "oxigraph/web.js";
import {
  Plus,
  Search,
  FolderOpen,
  Save,
  Undo2,
  Redo2,
  PanelsTopLeft,
  Table2,
  Network,
  ShieldCheck,
  History,
  ChevronDown,
  ChevronRight,
  Menu,
  X,
  Pencil,
  FilePlus2,
  Lightbulb,
  FileCode2,
  LockKeyhole,
  Check,
  AlertTriangle,
  Type,
  CalendarDays,
  Hash,
  Link2,
  ToggleLeft,
  Settings2,
  Sparkles,
  Play,
  SquareStack,
  ListChecks,
  Trash2,
  ArrowUpRight,
  BookOpen,
  FileText,
  Ellipsis,
  ChevronsUpDown,
} from "lucide-react";
import "./ui.css";
import { businessView } from "./businessView";
import { relatedDefinitions, termCode } from "./definitions";
import "./table.css";
import { StatementTable } from "./Table";
import { Comparison } from "./Comparison";
import sample from "./demo.ttl?raw";
import {
  BaseIriRequired,
  type Format,
  type Model,
  type Item,
  type Row,
  index,
  serializeFile,
  defaultFormat,
  parse,
  newModel,
  types,
  XSD,
  local,
  uid,
  norm,
  APP,
} from "./graph";
import {
  Editor,
  ErrorNote,
  Modal,
  type EditState,
  type Commit,
  CopyText,
} from "./Editor";
import { api, loadFile, roles, hash, notes, type User } from "./review";
import { Timeline, Account, type Version } from "./Team";
import { Assistant } from "./Assistant";
import { Glyph, Nearby, MapView } from "./Map";
import {
  clearSession,
  restoreSnapshot,
  rememberFile,
  restoreFile,
  saveSnapshot,
  saveView,
  type Restored,
} from "./session";
import {
  checkOriginal,
  diskError,
  maxFileBytes,
  readFileText,
  writeModel,
  type FileRef,
} from "./disk";
import { watchFile, type FileNotice, type Revision } from "./fileWatch";
import { SaveDialog, type SaveAction } from "./SaveDialog";

const external = {
  target: "_blank",
  rel: "noopener noreferrer",
  referrerPolicy: "no-referrer",
} as const;

function ArsenalLogo() {
  return (
    <a
      className="arsenalLogo"
      href="https://arsplus.ru/"
      {...external}
      title="Сайт Арсенал+ (откроется в новой вкладке)"
    >
      <img
        src="./brand/arsenal-plus.png"
        alt="Арсенал+"
        width="1933"
        height="218"
      />
    </a>
  );
}

function BrandLinks() {
  return (
    <div
      className="brandLinks"
      role="group"
      aria-label="Сайты и канал Арсенал+"
    >
      <a href="https://arsplus.ru/" {...external}>
        arsplus.ru <ArrowUpRight aria-hidden="true" />
      </a>
      <a href="https://itpartner.cc/" {...external}>
        IT Партнёр <ArrowUpRight aria-hidden="true" />
      </a>
      <a
        href="https://t.me/my_it_news"
        {...external}
        aria-label="Telegram-канал IT-мир по-русски"
        title="Telegram · @my_it_news"
      >
        <svg
          className="telegram"
          viewBox="0 0 24 24"
          fill="currentColor"
          aria-hidden="true"
        >
          <circle cx="12" cy="12" r="12" />
          <path
            fill="white"
            d="M5.2 11.6 17.9 6.7c.68-.24 1.06.06.93.95l-2.04 10.02c-.14.69-.61.89-1.21.48l-4.25-3.15c-.56-.4-.48-.67-.12-1.02l4.88-4.59c.24-.24.12-.44-.19-.25l-6.57 4.13c-.42.26-.81.3-1.23.17l-2.85-.92c-.68-.24-.66-.66-.05-.92Z"
          />
        </svg>
        IT-мир по-русски
      </a>
      <a
        href="https://github.com/Arsenal-plus/ontology-studio-Arsenal-plus"
        {...external}
        title="Репозиторий Онтографа на GitHub"
      >
        GitHub <ArrowUpRight aria-hidden="true" />
      </a>
    </div>
  );
}

const restricted = import.meta.env.MODE === "private";
const tabs = [
  [0, "Карточка", PanelsTopLeft],
  [1, "Карта", Network],
  [4, "Таблица", Table2],
  [2, "Проверка", ShieldCheck],
  [3, "История", History],
] as const;
const version = (rows: Row[], label: string) => ({
  rows,
  label,
  at: Date.now(),
});
type Popup =
  | "save"
  | "open"
  | "new"
  | "menu"
  | "account"
  | "source"
  | "help"
  | "assistant"
  | "compare"
  | "external"
  | "close"
  | null;
const browser = window as Window & {
  showOpenFilePicker?: (opts: object) => Promise<FileRef[]>;
  showSaveFilePicker?: (opts: object) => Promise<FileRef>;
};
const canConnect = window.self === window.top && !!browser.showOpenFilePicker;
const canCreate = window.self === window.top && !!browser.showSaveFilePicker;
const demoFilename = "Закупки." + defaultFormat;
const inputTypes = [
  {
    description: "Онтология",
    accept: {
      "text/turtle": [".ttl"],
      "application/rdf+xml": [".owl", ".rdf", ".xml"],
    },
  },
];

function download(text: string, name: string) {
  const url = URL.createObjectURL(
    new Blob([text], { type: "application/octet-stream" }),
  );
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 20000);
}
function Properties({
  m,
  x,
  edit,
  add,
  open,
}: {
  m: Model;
  x: Item;
  edit: (x: Item) => void;
  add: (k: "attribute" | "action") => void;
  open: (id: string) => void;
}) {
  const code = termCode(m.root, x.id);
  const props = m.owned(x.id).filter((i) => i.kind === "attribute");
  const inherited = [...m.ancestors(x.id)].flatMap((p) =>
    m.owned(p).filter((t) => t.kind === "attribute"),
  );
  const acts = m.owned(x.id).filter((i) => i.kind === "action");
  return (
    <>
      <div className="panel">
        <div className="panelHead">
          <h2>
            Свойства <small>{props.length}</small>
          </h2>
          <button className="add" onClick={() => add("attribute")}>
            <Plus />
            Добавить свойство
          </button>
        </div>
        {!props.length && (
          <p className="emptyLine">
            Добавьте характеристику, например название или дату.
          </p>
        )}
        {!!props.length && (
          <div className="props">
            <div className="tr headings">
              <span>Название</span>
              <span>Тип значения</span>
              <span>Обязательно</span>
              <span />
            </div>
            {props.map((p) => {
              const r = m.rule(x.id, p.id),
                kind = types[p.target] || local(p.target) || "Не задан",
                Icon = p.options.length
                  ? ListChecks
                  : p.target === XSD + "string"
                    ? Type
                    : p.target.startsWith(XSD + "date")
                      ? CalendarDays
                      : p.target === XSD + "boolean"
                        ? ToggleLeft
                        : p.target === XSD + "anyURI"
                          ? Link2
                          : Hash;
              return (
                <button key={p.id} className="tr" title={p.desc} onClick={() => edit(p)}>
                  <strong>
                    {p.name}
                    {p.id.startsWith(m.root + "/document#") && (
                      <small className="field-key">{termCode(m.root, p.id)}</small>
                    )}
                    {p.unit ? " · " + p.unit : ""}
                  </strong>
                  <span>
                    <Icon />
                    {p.options.length ? "Список" : kind}
                  </span>
                  <span>
                    {r.min > 0 ? (
                      <b className="yes">
                        <Check />
                        Да
                      </b>
                    ) : (
                      "Нет"
                    )}
                  </span>
                  <Pencil />
                </button>
              );
            })}
          </div>
        )}
        {inherited.length > 0 && (
          <details className="below">
            <summary>
              Унаследованные свойства ({inherited.length})<ChevronDown />
            </summary>
            {inherited.map((p, i) => (
              <button
                className="plain wrap"
                key={i}
                onClick={() => open(p.owner)}
              >
                {p.name} · {m.name(p.owner)}
                <ChevronRight />
              </button>
            ))}
          </details>
        )}
      </div>
      <div className="panel">
        <div className="panelHead">
          <h2>
            Действия <small>{acts.length}</small>
          </h2>
          <button className="add" onClick={() => add("action")}>
            <Plus />
            Добавить действие
          </button>
        </div>
        {acts.map((p) => (
          <button key={p.id} className="listed" onClick={() => edit(p)}>
            <Play />
            {p.name} · {p.role}
            <Pencil />
          </button>
        ))}
      </div>
      <details className="panel pad">
        <summary>
          Технические сведения
          <ChevronDown />
        </summary>
        <p>Идентификатор в модели</p>
        {code !== x.id && <code>{code}</code>}
        <details className="iriDetails" key={x.id}>
          <summary>Полный идентификатор (IRI) <ChevronDown /></summary>
          <p>По этому коду программы находят термин. Веб-страницы по такому адресу может не быть.</p>
          <div className="row">
            <code>{x.id}</code>
            <CopyText value={x.id} />
          </div>
        </details>
        {x.source && <p>Источник · {x.source}</p>}
        {m.byS.get(x.id)?.map((t, i) => {
          const item = !t.dt && t.o !== x.id ? m.itemMap.get(t.o) : undefined;
          const fields = !t.dt && !item && !t.o.startsWith("_:")
            ? m.byS.get(t.o)?.filter((row) => row.dt)
            : undefined;
          const label = m.name(t.p);
          const target = t.dt ? t.o : m.name(t.o);
          return (
            <div className="technical" key={i}>
              {item ? (
                <>
                  {label} ·{" "}
                  <button className="plain definitionLink"
                    onClick={() => item.kind === "entity" ? open(item.id) : edit(item)}>
                    {item.name} <ChevronRight />
                  </button>
                </>
              ) : fields?.length ? (
                <details>
                  <summary>{label} · {target}<ChevronDown /></summary>
                  {fields.map((row, j) => (
                    <p key={j}><strong>{m.name(row.p)}</strong> · {row.o}</p>
                  ))}
                </details>
              ) : (
                <>{label} · {target}</>
              )}
            </div>
          );
        })}
      </details>
    </>
  );
}

function App({
  user,
  initial,
  restored,
  restoreFailed,
}: {
  user: User;
  initial: Row[];
  restored?: Restored;
  restoreFailed: boolean;
}) {
  const [versions, setVersions] = useState<Version[]>([
    restored
      ? version(restored.rows, "Восстановлено после обновления страницы")
      : version(initial, "Открыт учебный пример"),
  ]);
  const [cursor, go] = useState(0),
    [saved, setSaved] = useState(
      restored?.dirty ? [] : (restored?.rows ?? initial),
    );
  const rows = versions[cursor].rows,
    m = useMemo(() => index(rows), [rows]),
    business = useMemo(() => businessView(m), [m]);
  const [technical, showTechnical] = useState(false);
  const view = technical ? m : business;
  const hiddenCount = m.entities.length - business.entities.length;
  const [selected, select] = useState(
      restored?.selected ?? "https://example.org/orders#Purchase",
    ),
    [tab, setTab] = useState(restored?.tab ?? 0);
  const [demo, isDemo] = useState(restored?.demo ?? true),
    [filename, fileName] = useState(restored?.filename ?? demoFilename),
    [base, setBase] = useState(restored?.base ?? "");
  const [query, search] = useState(""),
    [modal, show] = useState<Popup>(null),
    [editing, edit] = useState<EditState | null>(null);
  const [toast, say] = useState(
      restored ? "Модель восстановлена из копии в этой вкладке" : "",
    ),
    [error, fail] = useState(""),
    [drawer, toggle] = useState(false),
    [busy, wait] = useState(false);
  const [code, codeSet] = useState(""),
    [fmt, format] = useState<Format>(restored?.fmt ?? defaultFormat),
    [other, compare] = useState<Model | null>(null);
  const [comparedHash, compareHash] = useState("");
  const [priorName, namePrior] = useState("");
  const [disk, setDisk] = useState(() => restoreFile(restored));
  const [baseIri, setBaseIri] = useState(restored?.baseIri);
  const [notice, setNotice] = useState<FileNotice>(null);
  const [reviewing, setReviewing] = useState(false);
  const [tableEditing, setTableEditing] = useState(false);
  const ioLock = useRef(false);
  const drawerTrigger = useRef<HTMLButtonElement>(null);
  const drawerClose = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!drawer) return;
    const narrow = window.matchMedia("(max-width: 900px)");
    const onResize = () => {
      if (!narrow.matches) toggle(false);
    };
    narrow.addEventListener("change", onResize);
    drawerClose.current?.focus({ preventScroll: true });
    return () => {
      narrow.removeEventListener("change", onResize);
      drawerTrigger.current?.focus({ preventScroll: true });
    };
  }, [drawer]);
  const input = useRef<HTMLInputElement>(null),
    panel = useRef<HTMLElement>(null),
    cardTitle = useRef<HTMLHeadingElement>(null),
    finder = useRef<HTMLInputElement>(null);
  const x = view.entities.find((t) => t.id === selected) || view.entities[0];
  const dirty = rows !== saved;
  const keepSnapshot = !demo || dirty;
  const [recoveryError, setRecoveryError] = useState(restoreFailed);
  const pendingWrite = useRef<AbortController | null>(null);
  const alreadyStored = useRef(!!restored);
  useLayoutEffect(() => {
    // Keep an existing compressed snapshot intact during repeated reloads.
    if (alreadyStored.current) {
      alreadyStored.current = false;
      return;
    }
    if (!keepSnapshot) {
      clearSession();
      return;
    }
    const writer = new AbortController();
    pendingWrite.current = writer;
    saveSnapshot(
      {
        login: user.login,
        rows,
        filename,
        fmt,
        dirty,
        demo,
        base,
        baseIri,
        diskKey: disk?.key,
      },
      writer.signal,
    )
      .then(
        () => {
          if (!writer.signal.aborted) setRecoveryError(false);
        },
        () => {
          if (!writer.signal.aborted) setRecoveryError(true);
        },
      )
      .finally(() => {
        if (pendingWrite.current === writer) pendingWrite.current = null;
      });
    return () => writer.abort();
  }, [
    user.login,
    rows,
    filename,
    fmt,
    dirty,
    demo,
    base,
    baseIri,
    keepSnapshot,
    disk,
  ]);
  useLayoutEffect(() => {
    if (keepSnapshot) saveView({ selected, tab });
  }, [keepSnapshot, selected, tab]);
  const project = m.title || filename.replace(/\.[^.]+$/, "");
  const results = useMemo(
    () =>
      view.entities
        .filter((t) =>
          norm(
            t.name +
              " " +
              t.id +
              " " +
              termCode(m.root, t.id) +
              " " +
              view
                .owned(t.id)
                .map((a) => a.name + " " + termCode(view.root, a.id))
                .join(" "),
          ).includes(norm(query)),
        )
        .sort((a, b) => a.name.localeCompare(b.name, "ru")),
    [m, view, query],
  );
  const popup = (v: Popup) => {
    fail("");
    toggle(false);
    show(v);
  };
  const close = () => popup(null);
  const open = (id: string) => {
    if (m.itemMap.has(id) && !business.itemMap.has(id)) showTechnical(true);
    select(id);
    setTab(0);
    toggle(false);
    panel.current?.scrollTo(0, 0);
  };
  const start = (state: EditState) => {
    close();
    edit(state);
  };
  const itemEdit = (item: Item) => start({ item, kind: item.kind });
  const create = () => start({ kind: "entity" });
  const add = (kind: "attribute" | "relation" | "action") =>
    start({ kind, owner: x.id });
  function pushVersion(r: Row[], title: string) {
    const next = [...versions.slice(0, cursor + 1), version(r, title)].slice(
      -45,
    );
    setVersions(next);
    go(next.length - 1);
    say(title);
  }
  const commit: Commit = (r, title, focus) => {
    pushVersion(r, title);
    if (focus !== undefined) open(focus);
    edit(null);
    close();
  };
  function applyRevision(revision: Revision) {
    pushVersion(revision.rows, "Модель обновлена с диска");
    // Preserve the current card even if it was implicitly the first one.
    select(x?.id || "");
    setSaved(revision.rows);
    setBase(revision.base);
    format(revision.format);
    setNotice(null);
  }
  const onDiskChange = useEffectEvent((change: FileNotice) => {
    if (ioLock.current) return;
    if (change?.kind === "revision" && !dirty) applyRevision(change);
    else {
      if (change) say("");
      setNotice(change);
    }
  });
  // No background changes underneath a form, a pending decision or file I/O.
  const paused = !!modal || !!editing || busy || reviewing || tableEditing;
  useLayoutEffect(() => {
    if (!disk || !base || paused) return;
    return watchFile(disk.ref, base, baseIri, onDiskChange);
  }, [disk, base, baseIri, paused, dirty]);
  async function acceptRevision(revision: Revision) {
    if (!disk || ioLock.current) return;
    ioLock.current = true;
    wait(true);
    try {
      // The file may have changed again while the comparison was open.
      await checkOriginal(disk.ref, {
        filename,
        fmt: revision.format,
        base: revision.base,
      });
      applyRevision(revision);
      close();
    } catch {
      fail(
        "Не удалось подтвердить эту версию. Закройте сравнение, чтобы проверить файл заново.",
      );
    } finally {
      ioLock.current = false;
      wait(false);
    }
  }
  const leave = () =>
    !dirty ||
    confirm("Есть несохранённые изменения. Закрыть модель без сохранения?");
  function replace(
    r: Row[],
    name: string,
    example = false,
    created = false,
    ref: FileRef | null = null,
    fileFormat: Format = defaultFormat,
  ) {
    setRecoveryError(false);
    showTechnical(false);
    setVersions([
      version(
        r,
        created
          ? "Новая модель"
          : example
            ? "Открыт учебный пример"
            : "Открыт файл " + name,
      ),
    ]);
    go(0);
    fileName(name);
    setSaved(created ? [] : r);
    isDemo(example);
    format(fileFormat);
    search("");
    open(example ? "https://example.org/orders#Purchase" : "");
    close();
    setBase("");
    setBaseIri(undefined);
    setNotice(null);
    setDisk(rememberFile(ref));
    compare(null);
  }
  async function read(
    file: File,
    otherMode = false,
    ref: FileRef | null = null,
  ) {
    if (ioLock.current || !file || (!otherMode && !leave())) return;
    ioLock.current = true;
    wait(true);
    fail("");
    try {
      const text = await readFileText(file);
      let resolvedIri: string | undefined;
      let data;
      try {
        data = loadFile(text);
      } catch (e) {
        if (!(e instanceof BaseIriRequired)) throw e;
        const iri = window.prompt(
          e.message +
            " Этот адрес используется только как идентификатор. Редактор не будет открывать его в сети.",
        );
        if (!iri?.trim()) return;
        resolvedIri = iri.trim();
        data = loadFile(text, resolvedIri);
      }
      if (!otherMode) {
        const stamp = await hash(text);
        replace(data.rows, file.name, false, false, ref, data.format);
        setBaseIri(resolvedIri);
        setBase(stamp);
        say("Открыт файл " + file.name);
      } else {
        compareHash(await hash(text));
        namePrior(file.name);
        compare(index(data.rows));
        popup("compare");
      }
    } catch (e) {
      if (otherMode) compare(null);
      show(otherMode ? "compare" : "open");
      fail((e as Error).message);
    } finally {
      ioLock.current = false;
      wait(false);
    }
  }
  async function dropFile(data: DataTransfer) {
    const file = data.files[0];
    if (!file) return;
    const item = Array.from(data.items).find(
      (entry) => entry.kind === "file",
    ) as
      | (DataTransferItem & {
          getAsFileSystemHandle?: () => Promise<FileRef | null>;
        })
      | undefined;
    // Obtain the handle during the drop event, before DataTransfer expires.
    let ref: FileRef | null = null;
    try {
      ref = (await item?.getAsFileSystemHandle?.()) ?? null;
    } catch {
      // The read-only File is still usable.
    }
    await read(
      file,
      false,
      ref?.name === file.name && typeof ref.createWritable === "function"
        ? ref
        : null,
    );
  }
  async function choose() {
    if (!canConnect || !browser.showOpenFilePicker || modal === "compare") {
      input.current?.click();
      return;
    }
    try {
      const [f] = await browser.showOpenFilePicker({
        types: inputTypes,
        multiple: false,
      });
      if (f) await read(await f.getFile(), false, f);
    } catch (e) {
      if ((e as Error).name !== "AbortError") input.current?.click();
    }
  }
  const conflict = dirty && notice?.kind === "revision" ? notice : null;
  const diskModel = useMemo(
    () => (modal === "external" && conflict ? index(conflict.rows) : null),
    [modal, conflict],
  );
  const beginSave = () => popup(conflict ? "external" : "save");
  async function save(action: SaveAction, targetFormat = fmt, name = "") {
    if (ioLock.current) return;
    ioLock.current = true;
    wait(true);
    fail("");
    let picking = false;
    try {
      const original = { filename, fmt, base };
      if (action === "connect") {
        picking = true;
        const [ref] = await browser.showOpenFilePicker!({
          types: inputTypes,
          multiple: false,
        });
        picking = false;
        if (!ref) return;
        await checkOriginal(ref, original);
        setNotice(null);
        setDisk(rememberFile(ref));
        return;
      }
      if (action === "update") {
        if (!disk || !base || demo) throw Error("Сначала выберите оригинал.");
        if (!dirty) {
          // Avoid rewriting comments and formatting on an unchanged model.
          await checkOriginal(disk.ref, original);
          close();
          say("Нет изменений для сохранения");
          return;
        }
        const stamp = await writeModel(
          disk.ref,
          await serializeFile(rows, fmt),
          original,
        );
        setBase(stamp);
        setSaved(rows);
        setNotice(null);
        close();
        say("Изменения сохранены в «" + filename + "»");
        return;
      }
      const stem = name.trim().replace(/\.(ttl|owl|rdf|xml)$/i, "");
      if (!stem || /[\\/:*?"<>|]/.test(stem))
        throw Error("Укажите допустимое имя файла.");
      const full = stem + "." + targetFormat;
      const text = await serializeFile(rows, targetFormat);
      if (new Blob([text]).size > maxFileBytes) {
        if (action === "create")
          throw Error("Файл больше 12 МБ. Скачайте его отдельной копией.");
        if (
          !confirm(
            "Сохранённый файл будет больше 12 МБ. Его не получится снова открыть в этом редакторе. Всё равно скачать?",
          )
        )
          return;
      }
      if (action === "create") {
        picking = true;
        const ref = await browser.showSaveFilePicker!({
          suggestedName: full,
          types: [
            {
              description: "Онтология",
              accept:
                targetFormat === "ttl"
                  ? { "text/turtle": [".ttl"] }
                  : { "application/rdf+xml": [".owl"] },
            },
          ],
          excludeAcceptAllOption: true,
        });
        picking = false;
        if (!ref.name.toLowerCase().endsWith("." + targetFormat))
          throw Error("Укажите расширение ." + targetFormat);
        const stamp = await writeModel(ref, text);
        setBaseIri(undefined);
        setNotice(null);
        setBase(stamp);
        setDisk(rememberFile(ref));
        fileName(ref.name);
        format(targetFormat);
        isDemo(false);
        setSaved(rows);
        say("Модель сохранена в «" + ref.name + "»");
      } else {
        download(text, full);
        // Exporting a copy must not detach the original or mark it as updated.
        if (!base || (!disk && !canConnect)) {
          setBase(await hash(text));
          fileName(full);
          format(targetFormat);
          isDemo(false);
          setSaved(rows);
        }
        say("Файл подготовлен для скачивания");
      }
      close();
    } catch (e) {
      const error = e as Error;
      if (!picking || error.name !== "AbortError") fail(diskError(error));
    } finally {
      ioLock.current = false;
      wait(false);
    }
  }
  const original = useRef("");
  const source = async () => {
    if (ioLock.current) return;
    ioLock.current = true;
    wait(true);
    popup("source");
    try {
      original.current = await serializeFile(rows, fmt);
      codeSet(original.current);
    } catch (e) {
      close();
      say(String(e));
    } finally {
      wait(false);
      ioLock.current = false;
    }
  };
  useEffect(() => {
    const warn = (e: BeforeUnloadEvent) => {
      if (
        dirty ||
        ioLock.current ||
        (keepSnapshot && (recoveryError || pendingWrite.current)) ||
        editing ||
        !!document.querySelector(".statementPage dialog[open]") ||
        (modal === "source" && code !== original.current)
      ) {
        e.preventDefault();
        e.returnValue = true;
      }
    };
    const keys = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.code === "KeyS") e.preventDefault();
      if (modal || editing || document.querySelector("dialog[open]")) return;
      const typing = (e.target as HTMLElement)?.closest?.(
        "input,textarea,select,[contenteditable]",
      );
      if (e.key === "Escape") toggle(false);
      if (e.key === "/" && !typing) {
        e.preventDefault();
        toggle(window.innerWidth <= 900);
        setTimeout(() => finder.current?.focus(), 25);
      }
      if (!(e.ctrlKey || e.metaKey)) return;
      const k = e.code;
      if (k === "KeyS" && !e.repeat) {
        beginSave();
        if (disk && dirty && !conflict && !e.shiftKey) void save("update");
      }
      if (k === "KeyO") {
        e.preventDefault();
        popup("open");
      }
      if (k === "KeyZ" && !typing) {
        e.preventDefault();
        go(
          Math.min(
            versions.length - 1,
            Math.max(0, cursor + (e.shiftKey ? 1 : -1)),
          ),
        );
      }
    };
    const block = (e: DragEvent) => e.preventDefault();
    const drop = (e: DragEvent) => {
      e.preventDefault();
      if (
        !modal &&
        !editing &&
        !document.querySelector("dialog[open]") &&
        e.dataTransfer?.files[0]
      )
        void dropFile(e.dataTransfer);
    };
    window.addEventListener("keydown", keys);
    window.addEventListener("beforeunload", warn);
    window.addEventListener("drop", drop);
    window.addEventListener("dragover", block);
    return () => {
      window.removeEventListener("keydown", keys);
      window.removeEventListener("beforeunload", warn);
      window.removeEventListener("drop", drop);
      window.removeEventListener("dragover", block);
    };
  });
  useEffect(() => {
    if (!toast) return;
    const t = setTimeout(() => say(""), 3400);
    return () => clearTimeout(t);
  }, [toast]);
  const decision = notes(m)[0];
  const newModelForm = (
    <form
      onSubmit={(e) => {
        e.preventDefault();
        try {
          const f = new FormData(e.currentTarget),
            n = String(f.get("name")).trim();
          if (!n) throw Error("Введите название модели.");
          const r = newModel(
            n,
            String(f.get("iri")).trim() || "urn:uuid:" + uid(),
          );
          if (leave()) replace(r, n + "." + defaultFormat, false, true);
        } catch (e) {
          fail((e as Error).message);
        }
      }}
    >
      <div className="pad formBody">
        <ErrorNote error={error} />
        <label>
          Название модели
          <input
            required
            name="name"
            maxLength={120}
            placeholder="Например, Управление проектами…"
          />
        </label>
        <details>
          <summary>
            Идентификатор онтологии <ChevronDown />
          </summary>
          <label>
            IRI
            <input
              name="iri"
              placeholder="Создать автоматически"
              spellCheck={false}
            />
          </label>
        </details>
      </div>
      <div className="foot">
        <button type="button" className="outline" onClick={close}>
          Отмена
        </button>
        <button className="primary">Создать</button>
      </div>
    </form>
  );
  return (
    <div className="shell">
      <a href="#main" className="skip" inert={drawer}>
        Перейти к модели
      </a>
      <input
        type="file"
        ref={input}
        hidden
        accept=".ttl,.owl,.rdf,.xml"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) void read(f, modal === "compare");
          e.target.value = "";
        }}
      />
      {drawer && (
        <button
          aria-label="Закрыть словарь"
          className="scrim"
          tabIndex={-1}
          onClick={() => toggle(false)}
        />
      )}
      <aside
        id="catalog"
        aria-label="Словарь сущностей"
        aria-modal={drawer ? true : undefined}
        role={drawer ? "dialog" : undefined}
        className={drawer ? "shown" : ""}
        onKeyDown={(e) => {
          if (!drawer || e.key !== "Tab") return;
          const items = Array.from(
            e.currentTarget.querySelectorAll<HTMLElement>(
              'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [tabindex]:not([tabindex="-1"])',
            ),
          ).filter((el) => el.getClientRects().length > 0);
          const first = items[0],
            last = items.at(-1);
          if (!first || !last) return;
          if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }}
      >
        <div className="brand">
          <ArsenalLogo />
          <span className="mobileProduct">
            <img width="30" height="22" src="./mark.svg" alt="" />
            Онтограф
          </span>
          <button
            ref={drawerClose}
            className="icon mobile"
            aria-label="Закрыть"
            onClick={() => toggle(false)}
          >
            <X />
          </button>
        </div>
        <button
          className="project"
          title={filename}
          onClick={() => popup("menu")}
        >
          <span className="projGlyph">
            <SquareStack />
          </span>
          <strong>{project}</strong>
          {demo && <small>Пример</small>}
          <ChevronsUpDown />
        </button>
        <div className="asideMain">
          <div className="asideHeading">
            <h2>
              Сущности <small>{view.entities.length}</small>
            </h2>
            <button
              className="icon"
              title="Добавить сущность"
              aria-label="Добавить сущность"
              onClick={create}
            >
              <Plus />
            </button>
          </div>
          {hiddenCount > 0 && (
            <label className="technical-toggle">
              <input
                type="checkbox"
                checked={technical}
                disabled={tableEditing}
                onChange={(e) => {
                  const enabled = e.currentTarget.checked;
                  if (!enabled && x && !business.itemMap.has(x.id)) {
                    const target = relatedDefinitions(m, x.id).find((id) =>
                      business.itemMap.has(id),
                    );
                    select(target ?? business.entities[0]?.id ?? "");
                  }
                  showTechnical(enabled);
                  search("");
                }}
              />
              Показать служебные сущности ({hiddenCount})
            </label>
          )}
          <div className="find">
            <Search />
            <input
              aria-label="Поиск сущности"
              placeholder="Найти сущность…"
              ref={finder}
              value={query}
              onChange={(e) => search(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === "Enter" && results.length) open(results[0].id);
              }}
            />
            {query ? (
              <button
                aria-label="Очистить"
                className="icon"
                onClick={() => search("")}
              >
                <X />
              </button>
            ) : (
              <kbd>/</kbd>
            )}
          </div>
          <div className="catalog">
            {results.map((t) => (
              <button
                key={t.id}
                title={t.name}
                aria-current={x?.id === t.id ? "true" : undefined}
                onClick={() => {
                  if (tab === 1) {
                    select(t.id);
                    toggle(false);
                  } else open(t.id);
                }}
              >
                <Glyph x={t} />
                <span>{t.name}</span>
                {x?.id === t.id && <ChevronRight />}
              </button>
            ))}
            {!results.length && (
              <p>{query ? "Совпадений нет" : "Добавьте первую сущность"}</p>
            )}
            <button className="newitem" onClick={create}>
              <Plus />
              Новая сущность
            </button>
          </div>
        </div>
        <div className="asideFoot">
          <button
            className="navLink assistant"
            onClick={() => popup("assistant")}
          >
            <Sparkles />
            Помощник
          </button>
          <button className="navLink" onClick={() => popup("help")}>
            <BookOpen />
            Как работать
          </button>
          {restricted ? (
            <button className="account" onClick={() => popup("account")}>
              <b>{user.login.slice(0, 2).toUpperCase()}</b>
              <span>
                <strong>{user.login}</strong>
                <small>{roles[user.role]}</small>
              </span>
              <Settings2 />
            </button>
          ) : (
            <button className="account localfile" onClick={() => popup("menu")}>
              <FileText />
              <span>
                <strong>{filename}</strong>
                <small>
                  {dirty
                    ? "Есть изменения"
                    : demo
                      ? "Учебная модель"
                      : notice?.kind === "error"
                        ? "Ошибка чтения файла"
                        : disk
                          ? "Автообновление включено"
                          : "Без автообновления"}
                </small>
              </span>
              <Ellipsis />
            </button>
          )}
        </div>
        <BrandLinks />
      </aside>
      <div className="workspace" inert={drawer}>
        <header>
          <div className="mobileTop">
            <button
              aria-label="Открыть словарь"
              className="icon mobile"
              aria-expanded={drawer}
              ref={drawerTrigger}
              aria-controls="catalog"
              onClick={() => toggle(true)}
            >
              <Menu />
            </button>
            <ArsenalLogo />
          </div>
          <div className="appName">Онтограф</div>
          <nav aria-label="Разделы редактора">
            {tabs.map(([i, label, Icon]) => (
              <button
                key={label}
                aria-pressed={tab === i || (tab === 5 && i === 4)}
                onClick={() => {
                  setTab(i === 4 && tab === 5 ? 5 : i);
                  panel.current?.scrollTo(0, 0);
                }}
              >
                <Icon />
                {label}
                {i === 2 && !!m.issues.length && (
                  <small>{m.issues.length}</small>
                )}
              </button>
            ))}
          </nav>
          <div className="controls bar">
            <button
              className="icon undo"
              title="Отменить (Ctrl Z)"
              aria-label="Отменить"
              disabled={!cursor}
              onClick={() => go(cursor - 1)}
            >
              <Undo2 />
            </button>
            <button
              className="icon undo"
              aria-label="Повторить"
              title="Повторить"
              disabled={cursor === versions.length - 1}
              onClick={() => go(cursor + 1)}
            >
              <Redo2 />
            </button>
            <i />
            <button
              aria-label="Открыть файл"
              className="outline"
              onClick={() => popup("open")}
            >
              <FolderOpen />
              <span>Открыть</span>
            </button>
            <button
              aria-label="Сохранить файл"
              className="primary"
              onClick={beginSave}
            >
              <Save />
              <span>Сохранить</span>
              {dirty && <b aria-label="Есть изменения">•</b>}
            </button>
          </div>
        </header>
        {conflict && (
          <div className="row notice fileNotice" role="status">
            <span>
              Файл изменён на диске. Ваши правки остались в редакторе.
            </span>
            <button className="outline" onClick={() => popup("external")}>
              Сравнить версии
            </button>
          </div>
        )}
        {notice?.kind === "error" && (
          <div className="row error fileNotice" role="status">
            <span>
              Модель не обновлена. {notice.message} Повторим проверку
              автоматически.
            </span>
            <button className="outline" onClick={() => popup("open")}>
              Открыть заново
            </button>
          </div>
        )}
        {recoveryError && (
          <div className="error" role="alert">
            {keepSnapshot
              ? "Браузер не смог сохранить копию вкладки. Сохраните файл перед обновлением страницы."
              : "Не удалось восстановить модель. Откройте файл с компьютера."}
          </div>
        )}
        <main id="main" ref={panel} className={tab === 1 ? "mapping" : ""}>
          {tab === 0 &&
            (x ? (
              <div className="page">
                <div className="hero">
                  <Glyph x={x} big />
                  <div className="title">
                    <h1 id="entity-card" ref={cardTitle} tabIndex={-1}>
                      {x.name}
                    </h1>
                    {x.desc && <p>{x.desc}</p>}
                    {relatedDefinitions(view, x.id).map((id) => (
                      <button
                        className="plain definitionLink"
                        key={id}
                        onClick={() => {
                          search("");
                          open(id);
                          requestAnimationFrame(() =>
                            cardTitle.current?.focus({ preventScroll: true }),
                          );
                        }}
                      >
                        {m.name(id)} <ChevronRight />
                      </button>
                    ))}
                    {view.parents(x.id).map((id) => (
                      <button
                        className="plain parent"
                        key={id}
                        onClick={() => open(id)}
                      >
                        Разновидность · {m.name(id)} <ArrowUpRight />
                      </button>
                    ))}
                  </div>
                  <button
                    className="outline editBtn"
                    aria-label="Изменить сущность"
                    onClick={() => itemEdit(x)}
                  >
                    <Pencil />
                    <span>Изменить</span>
                  </button>
                </div>
                <Nearby
                  m={view}
                  x={x}
                  onSelect={(id) => {
                    open(id);
                    requestAnimationFrame(() =>
                      cardTitle.current?.focus({ preventScroll: true }),
                    );
                  }}
                  onEdit={itemEdit}
                  onCreate={() => add("relation")}
                />
                <Properties m={view} x={x} edit={itemEdit} add={add} open={open} />
              </div>
            ) : (
              <div className="blank">
                <BoxesIcon />
                <h1>{project}</h1>
                <p>
                  Начните с главного понятия. Например, «Клиент» или «Заявка».
                </p>
                <button className="primary" onClick={create}>
                  <Plus />
                  Добавить сущность
                </button>
              </div>
            ))}
          {tab === 1 &&
            (x ? (
              <MapView m={view} selected={x.id} open={open} edit={itemEdit} />
            ) : (
              <div className="blank">
                <button className="primary" onClick={create}>
                  <Plus />
                  Добавить сущность
                </button>
              </div>
            ))}
          {(tab === 4 || tab === 5) && (
            <StatementTable
              m={m}
              view={view}
              setTableEditing={setTableEditing}
              mode={tab === 4 ? "relations" : "facts"}
              switchMode={(v) => setTab(v === "relations" ? 4 : 5)}
              open={open}
              edit={itemEdit}
              commit={commit}
            />
          )}
          {tab === 2 && (
            <div className="page">
              <h1>Проверка модели</h1>
              <p>
                Проверяем названия, описания, циклы наследования, концы связей и
                границы количества значений. Это проверка структуры. Содержимое
                записей и произвольные правила SHACL здесь не выполняются.
              </p>
              <section className="panel pad">
                {!m.issues.length ? (
                  <h2>
                    <Check />
                    Замечаний нет
                  </h2>
                ) : (
                  m.issues.map((v, i) => {
                    const t = m.itemMap.get(v.subject);
                    const rule =
                      t && t.kind !== "entity" ? m.rule(t.owner, t.id) : null;
                    const invalidRule =
                      rule && (rule.invalid || (rule.complex && rule.inverted));
                    return (
                      <div className="issue" key={i}>
                        <AlertTriangle className={v.level} />
                        <div>
                          <strong>{t?.name || "Модель"}</strong>
                          <p>{v.message}</p>
                        </div>
                        <button
                          className="outline"
                          onClick={() =>
                            t && !invalidRule ? itemEdit(t) : source()
                          }
                        >
                          {t && !invalidRule ? "Изменить" : "Исходный код"}
                        </button>
                      </div>
                    );
                  })
                )}
              </section>
            </div>
          )}
          {tab === 3 && (
            <Timeline
              m={m}
              me={user}
              versions={versions.slice(0, cursor + 1)}
              go={go}
              commit={commit}
              save={beginSave}
              setReviewing={setReviewing}
              base={base}
              compare={(v) => {
                compare(v ? index(v.rows) : null);
                namePrior(v?.label || "");
                compareHash("");
                popup("compare");
              }}
            />
          )}
        </main>
      </div>
      <footer inert={drawer}>
        <span className="privacy">
          <LockKeyhole aria-hidden="true" />
          <span className="fullPrivacy">Файл остаётся на устройстве</span>
          <span className="shortPrivacy">На устройстве</span>
        </span>
        <button
          className="mobileFile"
          title={filename}
          onClick={() => popup("menu")}
        >
          <span>{filename}</span>
        </button>
        <button
          aria-label={"Исходный код " + fmt.toUpperCase()}
          title="Исходный код"
          onClick={source}
        >
          <FileCode2 />
          {fmt.toUpperCase()}
        </button>
        <span className="counts">
          {view.entities.length} сущн. · {view.relates.length} связ. ·{" "}
          {view.props.filter((p) => p.kind === "attribute").length} свойств
        </span>
        <BrandLinks />
      </footer>
      <div aria-live="polite" className={toast ? "toast" : "silent"}>
        {toast}
      </div>
      {editing && (
        <Editor
          m={m}
          config={editing}
          commit={commit}
          cancel={() => edit(null)}
        />
      )}
      {modal === "assistant" && (
        <Assistant m={m} owner={x?.id || ""} start={start} close={close} />
      )}
      {restricted && modal === "account" && (
        <Account
          me={user}
          close={close}
          logout={async () => {
            if (!leave()) return;
            try {
              await api("logout", {});
              pendingWrite.current?.abort();
              clearSession();
              location.replace("/");
            } catch {
              say("Не удалось выйти. Попробуйте ещё раз.");
            }
          }}
        />
      )}
      {modal === "new" && (
        <Modal title="Новая онтология" close={close}>
          {newModelForm}
        </Modal>
      )}
      {(modal === "open" || modal === "menu") && (
        <Modal
          title={modal === "open" ? "Открыть модель" : "Файл модели"}
          close={close}
        >
          <div className="pad formBody">
            <ErrorNote error={error} />
            <button
              className="drop"
              disabled={busy}
              onClick={choose}
              onDragOver={(e) => e.preventDefault()}
              onDrop={(e) => {
                e.preventDefault();
                e.stopPropagation();
                void dropFile(e.dataTransfer);
              }}
            >
              <FolderOpen />
              <strong>
                {busy ? "Открываем…" : "Выберите файл или перетащите сюда"}
              </strong>
              <span>Turtle (.ttl) или OWL (RDF/XML) · до 12 МБ</span>
            </button>
            <p className="hint">
              <LockKeyhole />
              Модель остаётся в браузере. Временная копия позволяет обновить
              страницу. Сервер не получает содержимое файла.
            </p>
            {base && !demo && (
              <p className="hint">
                {disk
                  ? "Автообновление включено. Изменения на диске появятся после закрытия окна. При несохранённых правках вы сможете сравнить версии."
                  : "Эта копия открыта без автообновления. Для доступа к оригиналу выберите файл через «Открыть» в настольном Chrome или Edge."}
              </p>
            )}
            <button className="outline" onClick={() => popup("new")}>
              <FilePlus2 />
              Создать пустую модель
            </button>
            <button
              className="outline"
              onClick={() => {
                if (leave()) replace(initial, demoFilename, true);
              }}
            >
              <Lightbulb />
              Открыть учебный пример
            </button>
            <button className="outline" onClick={source}>
              <FileCode2 />
              Исходный код текущей модели
            </button>
          </div>
        </Modal>
      )}
      {modal === "save" && (
        <SaveDialog
          filename={filename}
          fmt={fmt}
          hasOriginal={!!base && !demo}
          connected={!!disk}
          canConnect={canConnect}
          canCreate={canCreate}
          busy={busy}
          error={error}
          hasNotes={!!decision}
          clearError={() => fail("")}
          close={close}
          save={save}
        />
      )}
      {modal === "source" && (
        <Modal
          title={"Исходный код · " + fmt.toUpperCase()}
          wide
          close={() => {
            if (busy) return;
            if (
              original.current === code ||
              confirm("Отменить изменения кода?")
            )
              close();
          }}
        >
          {busy ? (
            <p className="pad" role="status">
              Готовим исходный код…
            </p>
          ) : (
            <div className="pad formBody">
              <ErrorNote error={error} />
              <textarea
                className="code"
                rows={17}
                spellCheck={false}
                aria-label="Код модели"
                value={code}
                onChange={(e) => codeSet(e.target.value)}
              />
              <div className="row">
                <CopyText value={code} />
                <button
                  className="primary"
                  onClick={() => {
                    try {
                      commit(parse(code, fmt), "Изменение исходного кода");
                    } catch (e) {
                      fail((e as Error).message);
                    }
                  }}
                >
                  Применить код
                </button>
              </div>
            </div>
          )}
        </Modal>
      )}
      {modal === "external" && conflict && diskModel && (
        <Modal title="Изменения на диске" wide close={() => !busy && close()}>
          <div className="pad formBody">
            <ErrorNote error={error} />
            <p>
              Так изменится текущая модель, если загрузить файл с диска.
              Несохранённые правки будут заменены. Чтобы сохранить их отдельно,
              скачайте копию.
            </p>
            <Comparison
              m={diskModel}
              prior={m}
              priorName="Мои правки"
              currentName="Файл на диске"
              comparedHash={conflict.base}
              expected=""
            />
          </div>
          <div className="foot">
            <button disabled={busy} className="outline" onClick={close}>
              Оставить мои
            </button>
            <button
              disabled={busy}
              className="outline"
              onClick={() =>
                save(
                  "download",
                  fmt,
                  filename.replace(/\.[^.]+$/, "") + "-мои-правки",
                )
              }
            >
              Скачать мои правки
            </button>
            <button
              disabled={busy}
              className="primary"
              onClick={() => acceptRevision(conflict)}
            >
              Загрузить с диска
            </button>
          </div>
        </Modal>
      )}
      {modal === "compare" && (
        <Modal title="Сравнить версии" wide close={close}>
          <div className="pad formBody">
            <ErrorNote error={error} />
            <p>
              Выберите более раннюю версию, чтобы увидеть, что добавлено и
              удалено в текущей модели.
            </p>
            <button className="outline" disabled={busy} onClick={choose}>
              <FolderOpen />
              Выбрать исходный файл
            </button>
            {other && (
              <Comparison
                m={m}
                priorName={priorName}
                prior={other}
                comparedHash={comparedHash}
                expected={comparedHash ? decision?.base || "" : ""}
              />
            )}
          </div>
        </Modal>
      )}
      {modal === "help" && (
        <Modal title="Как работать с моделью" close={close}>
          <div className="pad formBody">
            <h3>С чего начать</h3>
            <p>
              Выберите сущность в словаре или откройте свой файл. Начать с нуля
              можно в меню «Открыть».
            </p>
            <h3>Как открыть определение</h3>
            <p>
              Найдите сущность по названию, коду или полному идентификатору.
              Под описанием можно перейти к связанным определениям из открытого
              файла. Полный код для копирования находится в технических сведениях.
            </p>
            <h3>Свойство или связь?</h3>
            <p>
              Если нужен текст, число или дата, добавьте свойство. Для перехода
              к другой сущности добавьте связь. В списке связей нажмите на
              название сущности с любой стороны стрелки, чтобы открыть её
              карточку. Чтобы изменить связь, нажмите на её название.
            </p>
            <h3>Связь или факт?</h3>
            <p>
              В разделе «Таблица» на вкладке «Связи» опишите классы, например
              «Закупка → включает → Товар». На вкладке «Факты» укажите
              конкретные объекты, например «Закупка №17 → включает → Ноутбук
              №42». Для свойств можно указать число, текст или дату. Кнопка
              «Вставить строки» принимает три столбца из Excel. Проверьте новые
              названия и подтвердите добавление. Отменить весь пакет можно одним
              нажатием Ctrl + Z.
            </p>
            <h3>У связи есть свои свойства?</h3>
            <p>
              Создайте отдельную сущность. Например, «Участие» связывает
              сотрудника с закупкой и хранит его роль в ней.
            </p>
            <h3>Как сохранить изменения на компьютере</h3>
            <p>
              В меню «Сохранить» нажмите «Сохранить в файл». Ctrl + S сразу
              запишет правки в подключённый файл. Если браузер потерял доступ к
              файлу, нажмите «Выбрать оригинал». Правки останутся в редакторе.
              Чтобы изменить формат или передать файл коллеге, скачайте копию.
              Если прямая запись недоступна, сохраните загрузку в нужной папке.
            </p>
            <h3>Как редактировать файл с ИИ</h3>
            <p>
              Откройте файл в настольном Chrome или Edge и проверьте надпись
              «Автообновление включено». Сохраните правки и попросите ИИ-агента
              на вашем компьютере изменить этот же файл. Вернитесь во вкладку и
              закройте диалоги. Модель обновится автоматически. Если в редакторе
              остались правки, нажмите «Сравнить версии».
            </p>
            <h3>Как работать вместе</h3>
            <p>
              В истории оставьте комментарий и передайте сохранённый файл
              коллеге. Для сверки правок используйте «Сравнить с файлом». После
              обновления страницы восстановятся модель и применённые правки.
              Перед закрытием вкладки сохраните результат. Чтобы убрать
              временную копию, откройте учебный пример.
            </p>
            <p>
              Ctrl + S — сохранить, Ctrl + Z — отменить, / — поиск. Исходный код
              открывается по кнопке формата внизу. На карте стрелки сдвигают
              область, Enter открывает выбранную сущность, + и − меняют масштаб,
              а 0 умещает карту в окне.
            </p>
          </div>
        </Modal>
      )}
    </div>
  );
}

function BoxesIcon() {
  return <SquareStack size={40} />;
}
const root = createRoot(document.getElementById("root")!);
async function boot() {
  try {
    const user: User = restricted
      ? await api<User>("me")
      : { login: "", role: "author", temporary: false, enabled: true };
    const embedded = document.getElementById("wasm")?.textContent;
    if (embedded) {
      const bytes = Uint8Array.from(atob(embedded), (c) => c.charCodeAt(0));
      await init({ module_or_path: bytes });
    } else await init();
    let restored: Restored | undefined;
    let restoreFailed = false;
    const navigation = performance.getEntriesByType("navigation")[0] as
      PerformanceNavigationTiming | undefined;
    // A new tab may inherit a copy of the opener's sessionStorage.
    if (navigation?.type === "reload") {
      try {
        restored = await restoreSnapshot(user.login);
      } catch {
        restoreFailed = true;
      }
    }
    if (!restored) rememberFile(null);
    root.render(
      <App
        user={user}
        initial={parse(sample, "ttl")}
        restored={restored}
        restoreFailed={restoreFailed}
      />,
    );
  } catch (e) {
    root.render(
      <div className="blank">
        <h1>Редактор не открылся</h1>
        <p>{String(e)}</p>
        <button className="primary" onClick={() => location.reload()}>
          Повторить
        </button>
      </div>,
    );
  }
}
void boot();
