import { visibleFact } from "./businessView";
import { useState, useMemo, useRef, useEffect, useLayoutEffect } from "react";
import {
  ArrowRight,
  ClipboardPaste,
  Plus,
  Pencil,
  Trash2,
  Check,
  Search,
  ChevronRight,
  ChevronLeft,
  Network,
  ListChecks,
  X,
} from "lucide-react";
import { type Item, type Model, norm, types } from "./graph";
import { Modal, type Commit } from "./Editor";
import { Glyph } from "./Map";
import { readGrid, type Cells } from "./grid";
import {
  catalog,
  isMembership,
  prepare,
  type Catalog,
  type Mode,
  type TableRow,
} from "./statements";

export function Pager({
  count,
  page,
  size,
  change,
}: {
  count: number;
  page: number;
  size: number;
  change: (page: number) => void;
}) {
  if (count <= size) return null;
  return (
    <div className="tablePager">
      <button
        className="icon"
        disabled={!page}
        aria-label="Предыдущая страница"
        onClick={() => change(page - 1)}
      >
        <ChevronLeft />
      </button>
      <span>
        {page * size + 1}–{Math.min(count, (page + 1) * size)} из {count}
      </span>
      <button
        className="icon"
        disabled={(page + 1) * size >= count}
        aria-label="Следующая страница"
        onClick={() => change(page + 1)}
      >
        <ChevronRight />
      </button>
    </div>
  );
}

type DialogState = { paste?: string; edit?: TableRow };
const headers = {
  relations: ["Откуда", "Как связаны", "Куда"],
  facts: ["Объект", "Свойство или связь", "Значение или объект"],
};
const example = {
  relations: "Склад\tхранит\tТовар\nТовар\tвходит в\tКаталог",
  facts: "Закупка №17\tвключает\tНоутбук №42\nЗакупка №17\tСумма\t85000",
};
function RowDialog({
  catalog: c,
  mode,
  state,
  close,
  commit,
}: {
  catalog: Catalog;
  mode: Mode;
  state: DialogState;
  close: () => void;
  commit: Commit;
}) {
  const facts = mode === "facts",
    bulk = state.paste !== undefined;
  const original = state.edit?.row;
  const [cells, setCells] = useState<Cells>(state.edit?.cells ?? ["", "", ""]);
  const [text, write] = useState(state.paste ?? "");
  const [deleting, remove] = useState(false);
  const [page, go] = useState(0);
  const [excluded, exclude] = useState(new Set<number>());
  const form = useRef<HTMLDivElement>(null);
  useEffect(() => {
    form.current?.querySelector<HTMLElement>("input,textarea")?.focus();
  }, [deleting]);
  const lines = useMemo(
    () => (bulk ? readGrid(text) : [{ line: 1, cells }]),
    [bulk, cells, text],
  );
  const plan = useMemo(
    () =>
      lines.length && (bulk || cells.every((v) => v.trim()))
        ? prepare(
            c,
            mode,
            lines.filter((r) => !excluded.has(r.line)),
            original,
          )
        : null,
    [c, mode, lines, bulk, cells, original, excluded],
  );
  const selected = new Map(plan?.results.map((r) => [r.line, r]));
  const preview =
    plan && !plan.error
      ? lines.map(
          (r) =>
            selected.get(r.line) ?? {
              ...r,
              status: "excluded",
              message: "Пропущено",
            },
        )
      : [];
  const errors = preview.filter((r) => r.status === "error");
  const skipped = preview.filter((r) => r.status === "skip").length;
  const added = preview.length - errors.length - skipped - excluded.size;
  const title = bulk
    ? facts
      ? "Вставить факты"
      : "Вставить связи"
    : original
      ? "Изменить факт"
      : facts
        ? "Добавить факт"
        : "Добавить связь";
  const changed = bulk
    ? !!text
    : cells.some((value, i) => value !== (state.edit?.cells[i] ?? ""));
  const cancel = () => {
    if (deleting) remove(false);
    else if (!changed || confirm("Закрыть без применения правок?")) close();
  };
  const rels = useMemo(() => [...new Set(c.m.relates.map((x) => x.name))], [c]);
  const prop = facts
    ? c.m.props.find(
        (t) =>
          t.id === cells[1] ||
          norm(c.predicates.label(t.id)) === norm(cells[1]),
      )
    : null;
  const membership = facts && isMembership(cells[1]);
  const suggestions = facts
    ? [
        c.individuals.choices,
        ["Тип", ...c.predicates.choices],
        membership
          ? c.entities.choices
          : prop?.kind === "attribute"
            ? prop.options
            : c.individuals.choices,
      ]
    : [c.entities.choices, rels, c.entities.choices];
  const hints = facts
    ? ["Закупка №17", "включает", "Ноутбук №42"]
    : ["Склад", "хранит", "Товар"];
  function apply() {
    if (plan?.rows)
      commit(
        plan.rows,
        bulk
          ? (facts ? "Добавлены факты" : "Добавлены связи") + " · " + added
          : (original
              ? "Изменён факт"
              : facts
                ? "Добавлен факт"
                : "Добавлена связь") +
              " «" +
              cells[1].trim() +
              "»",
      );
  }
  if (deleting && original)
    return (
      <Modal title="Удалить факт?" close={cancel}>
        <div className="pad formBody">
          <div className="sentence">{state.edit?.cells.join(" → ")}</div>
          <p>
            Исчезнет только это утверждение. Остальные сведения об объектах
            сохранятся.
          </p>
        </div>
        <div className="foot">
          <button className="outline" onClick={cancel}>
            Назад
          </button>
          <button
            className="danger"
            onClick={() =>
              commit(
                c.m.rows.filter((t) => t !== original),
                "Удалён факт «" + state.edit?.cells[1] + "»",
              )
            }
          >
            Удалить
          </button>
        </div>
      </Modal>
    );
  return (
    <Modal title={title} wide close={cancel}>
      <div className="pad formBody" ref={form}>
        {bulk ? (
          <>
            <label>
              Вставьте три столбца в порядке «{headers[mode].join(" → ")}»
              <textarea
                value={text}
                onChange={(e) => {
                  const next = e.target.value;
                  if (excluded.size) {
                    const before = text.split("\n"),
                      after = next.split("\n");
                    exclude(
                      new Set(
                        [...excluded].filter(
                          (line) => before[line - 1] === after[line - 1],
                        ),
                      ),
                    );
                  }
                  write(next);
                  go(0);
                }}
                rows={5}
                spellCheck={false}
                placeholder={example[mode]}
              />
            </label>
            <p className="hint">
              До 1 000 строк из Excel, CSV или Markdown. Можно разделять ячейки
              стрелками →. Чтобы пропустить строку, снимите с неё отметку.
            </p>
          </>
        ) : (
          <div className="cellFields">
            {cells.map((value, i) => (
              <label key={i}>
                {headers[mode][i]}
                <input
                  value={value}
                  list={"options-" + i}
                  placeholder={hints[i]}
                  autoComplete="off"
                  onKeyDown={(e) => {
                    if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) apply();
                  }}
                  onChange={(e) => {
                    const next: Cells = [...cells];
                    next[i] = e.target.value;
                    setCells(next);
                  }}
                />
                <datalist id={"options-" + i}>
                  {suggestions[i]
                    .filter((s) => !value || norm(s).includes(norm(value)))
                    .slice(0, 150)
                    .map((s) => (
                      <option key={s} value={s} />
                    ))}
                </datalist>
              </label>
            ))}
          </div>
        )}
        {!bulk && !!prop && !membership ? (
          <div className="sentence">
            {c.m.name(prop.owner)} <ArrowRight />
            {prop.name}
            <ArrowRight />
            {types[prop.target] || c.m.name(prop.target)}
          </div>
        ) : (
          <p className="hint">
            {facts
              ? "Используйте связи и свойства модели. Для новых объектов тип определяется по связи. Строка «Объект → Тип → Класс» задаёт его явно."
              : "Названия сверяются со словарём. Недостающие сущности будут созданы вместе со связями."}
          </p>
        )}
        {plan?.error && (
          <div role="alert" className="error">
            {plan.error}
          </div>
        )}
        {!bulk &&
          preview.length > 0 &&
          (preview[0].status !== "add" ||
            preview[0].message.includes(" · ")) && (
            <div role="status" className={errors.length ? "error" : "notice"}>
              {preview[0].message}
            </div>
          )}
        {bulk && !!text.trim() && !lines.length && (
          <p className="notice">Добавьте строки с данными после заголовка.</p>
        )}
        {bulk && preview.length > 0 && (
          <>
            <div className="previewCounts" role="status">
              <strong>К добавлению · {added}</strong>
              {!!skipped && <span>Повторы · {skipped}</span>}
              {!!excluded.size && <span>Пропущено · {excluded.size}</span>}
              {!!errors.length && (
                <button
                  className="plain bad"
                  onClick={() => {
                    go(Math.floor(preview.indexOf(errors[0]) / 25));
                    requestAnimationFrame(() =>
                      form.current
                        ?.querySelector<HTMLElement>(
                          '[data-status="error"] input',
                        )
                        ?.focus(),
                    );
                  }}
                >
                  Ошибки · {errors.length}
                </button>
              )}
            </div>
            <div className="previewRows" key={page}>
              {preview.slice(page * 25, page * 25 + 25).map((r) => (
                <div
                  key={r.line}
                  className="previewLine"
                  data-status={r.status}
                >
                  <input
                    type="checkbox"
                    checked={!excluded.has(r.line)}
                    aria-label={"Включить строку " + r.line}
                    onChange={() => {
                      const next = new Set(excluded);
                      if (next.has(r.line)) next.delete(r.line);
                      else next.add(r.line);
                      exclude(next);
                    }}
                  />
                  <span>№ {r.line}</span>
                  <div>
                    <strong>
                      {r.error
                        ? text.split("\n")[r.line - 1]
                        : r.cells.join(" → ")}
                    </strong>
                    <p>{r.message}</p>
                  </div>
                </div>
              ))}
            </div>
            <Pager page={page} size={25} count={preview.length} change={go} />
          </>
        )}
      </div>
      <div className="foot">
        {original && (
          <button
            className="icon remove"
            title="Удалить факт"
            aria-label="Удалить факт"
            onClick={() => remove(true)}
          >
            <Trash2 />
          </button>
        )}
        <button className="outline" onClick={cancel}>
          Отмена
        </button>
        <button className="primary" disabled={!plan?.rows} onClick={apply}>
          <Check />
          {bulk
            ? "Добавить" + (added ? " · " + added : "")
            : original
              ? "Применить"
              : "Добавить"}
        </button>
      </div>
    </Modal>
  );
}

export function StatementTable({
  m,
  view = m,
  mode,
  switchMode,
  open,
  edit,
  commit,
  setTableEditing,
}: {
  m: Model;
  view?: Model;
  mode: Mode;
  switchMode: (mode: Mode) => void;
  open: (id: string) => void;
  edit: (x: Item) => void;
  commit: Commit;
  setTableEditing: (active: boolean) => void;
}) {
  const c = useMemo(() => catalog(m), [m]);
  const facts = mode === "facts";
  const [query, search] = useState("");
  const [state, show] = useState<DialogState | null>(null);
  useLayoutEffect(() => {
    if (!state) return;
    setTableEditing(true);
    return () => setTableEditing(false);
  }, [state, setTableEditing]);
  const [page, go] = useState(0);
  const result = useMemo(() => {
    const needle = norm(query);
    return c[mode].filter((r) => {
      if (r.relation && !view.itemMap.has(r.relation.id)) return false;
      if (r.row && !visibleFact(m, view, r.row)) return false;
      return !needle || norm(r.cells.join(" ")).includes(needle);
    });
  }, [c, m, view, mode, query]);
  const size = 50,
    current = Math.min(page, Math.max(0, Math.ceil(result.length / size) - 1));
  useEffect(() => {
    const paste = (event: ClipboardEvent) => {
      if (
        document.querySelector("dialog[open],aside.shown") ||
        (event.target as HTMLElement)?.closest?.(
          "input,textarea,[contenteditable]",
        )
      )
        return;
      const text = event.clipboardData?.getData("text/plain");
      if (text) {
        event.preventDefault();
        show({ paste: text });
      }
    };
    document.addEventListener("paste", paste);
    return () => document.removeEventListener("paste", paste);
  }, []);
  const editRow = (t: TableRow) =>
    t.relation ? edit(t.relation) : show({ edit: t });
  const changePage = (p: number) => {
    go(p);
    document.querySelector("main")?.scrollTo(0, 0);
  };
  return (
    <div className="page statementPage">
      <div className="row sheetHead">
        <h1>Таблица</h1>
        <div className="bar">
          <button className="outline" onClick={() => show({ paste: "" })}>
            <ClipboardPaste />
            Вставить строки
          </button>
          <button className="primary" onClick={() => show({})}>
            <Plus />
            {facts ? "Добавить факт" : "Добавить связь"}
          </button>
        </div>
      </div>
      <section className="panel sheet">
        <div className="sheetBar">
          <div
            className="sheetModes"
            role="group"
            aria-label="Содержимое таблицы"
          >
            {(["relations", "facts"] as const).map((k) => (
              <button
                key={k}
                aria-pressed={mode === k}
                onClick={() => {
                  go(0);
                  search("");
                  switchMode(k);
                }}
              >
                {k === "facts" ? <ListChecks /> : <Network />}
                {k === "facts" ? "Факты" : "Связи"} <span>{c[k].length}</span>
              </button>
            ))}
          </div>
          <div className="sheetSearch">
            <Search aria-hidden="true" />
            <input
              aria-label="Поиск по таблице"
              placeholder="Поиск по таблице"
              value={query}
              onChange={(e) => {
                search(e.target.value);
                go(0);
              }}
            />
            {!!query && (
              <button
                className="icon"
                aria-label="Очистить поиск по таблице"
                onClick={() => {
                  search("");
                  go(0);
                }}
              >
                <X />
              </button>
            )}
          </div>
        </div>
        <p className="sheetHelp">
          {facts
            ? "Сведения о конкретных объектах. Например, «Закупка №17 → включает → Ноутбук №42»."
            : "Связи между классами. Например, «Закупка → включает → Товар»."}
        </p>
        <table className="dataSheet">
          <thead>
            <tr>
              {headers[mode].map((h) => (
                <th scope="col" key={h}>
                  {h}
                </th>
              ))}
              <th scope="col">
                <span className="srOnly">Изменить</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {result.slice(current * size, (current + 1) * size).map((t, i) => (
              <tr key={i}>
                {t.cells.map((value, j) => {
                  const id = j === 0 ? t.relation?.owner : t.relation?.target;
                  const item = id ? m.itemMap.get(id) : undefined;
                  return (
                    <td key={j} data-label={headers[mode][j]}>
                      {j === 1 ? (
                        <button
                          className="cellName"
                          title={t.relation?.id || t.row?.p}
                          onClick={() => editRow(t)}
                        >
                          {value}
                        </button>
                      ) : item?.kind === "entity" ? (
                        <button
                          className="cellLink"
                          title={item.id}
                          onClick={() => open(item.id)}
                        >
                          <Glyph x={item} />
                          <span>{value}</span>
                        </button>
                      ) : (
                        <span
                          className="cellText"
                          title={j === 0 ? t.row?.s : t.row?.dt || t.row?.o}
                        >
                          {value || "—"}
                          {facts && j === 2 && <small>{t.detail}</small>}
                        </span>
                      )}
                    </td>
                  );
                })}
                <td>
                  <button
                    className="icon"
                    aria-label={"Изменить строку " + (current * size + i + 1)}
                    onClick={() => editRow(t)}
                  >
                    <Pencil />
                  </button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!result.length && (
          <p className="sheetEmpty">
            {query
              ? "По вашему запросу ничего не найдено."
              : facts
                ? "Пока нет фактов. Добавьте первую запись или вставьте строки из таблицы."
                : "Связей пока нет. Можно добавить сразу несколько строк."}
          </p>
        )}
        <div className="row sheetBottom">
          <button className="add" onClick={() => show({})}>
            <Plus />
            Добавить строку
          </button>
          <Pager
            page={current}
            size={size}
            count={result.length}
            change={changePage}
          />
        </div>
      </section>
      {state && (
        <RowDialog
          catalog={c}
          mode={mode}
          state={state}
          close={() => show(null)}
          commit={(rows, title) => {
            show(null);
            search("");
            go(state.edit ? current : Math.floor(c[mode].length / size));
            commit(rows, title);
          }}
        />
      )}
    </div>
  );
}
