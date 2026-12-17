import { useEffect, useRef, useState, type ReactNode } from "react";
import {
  X,
  Trash2,
  ArrowRight,
  Check,
  Plus,
  ChevronDown,
  Info,
  Copy,
} from "lucide-react";
import {
  type Item,
  type Model,
  type Edit,
  type Kind,
  saveItem,
  deletion,
  types,
  XSD,
  norm,
  DOMAIN,
  RANGE,
  local,
} from "./graph";

export const nouns = {
  entity: "Сущность",
  relation: "Связь",
  attribute: "Свойство",
  action: "Действие",
};
export const acc = {
  entity: "сущность",
  relation: "связь",
  attribute: "свойство",
  action: "действие",
};
export type EditState = {
  kind: Kind;
  item?: Item;
  owner?: string;
  seed?: Partial<Edit>;
};
export type Commit = (
  rows: Model["rows"],
  title: string,
  focus?: string,
) => void;
export function Modal({
  title,
  close,
  children,
  wide = false,
}: {
  title: string;
  close: () => void;
  children: ReactNode;
  wide?: boolean;
}) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const d = ref.current!;
    d.showModal();
    return () => d.close();
  }, []);
  return (
    <dialog
      className={wide ? "wide" : ""}
      ref={ref}
      aria-label={title}
      onCancel={(e) => {
        e.preventDefault();
        close();
      }}
    >
      <div className="dialogHead">
        <h2>{title}</h2>
        <button className="icon" aria-label="Закрыть" onClick={close}>
          <X />
        </button>
      </div>
      {children}
    </dialog>
  );
}
export function ErrorNote({ error }: { error: string }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (error) ref.current?.focus();
  }, [error]);
  return error ? (
    <div className="error" tabIndex={-1} role="alert" ref={ref}>
      {error}
    </div>
  ) : null;
}
export function Editor({
  m,
  config,
  commit,
  cancel,
}: {
  m: Model;
  config: EditState;
  commit: Commit;
  cancel: () => void;
}) {
  const { kind, item, seed } = config,
    entity = kind === "entity",
    link = kind === "relation",
    attr = kind === "attribute",
    action = kind === "action";
  const [name, setName] = useState(seed?.name || item?.name || "");
  const [owner, setOwner] = useState(
    item?.owner || seed?.owner || config.owner || "",
  );
  const [target, setTarget] = useState(
    item?.target || seed?.target || (attr ? XSD + "string" : ""),
  );
  const [parents, setParents] = useState(
    item && entity ? m.parents(item.id) : [],
  );
  const [error, setError] = useState(""),
    [remove, setRemove] = useState(false);
  const rule = m.rule(owner, item?.id || "");
  const [min, setMin] = useState(rule.min),
    [max, setMax] = useState<number | null>(item ? rule.max : attr ? 1 : null);
  const [changed, setChanged] = useState(false);
  const close = () => {
    if (
      !changed ||
      window.confirm("Закрыть форму и отменить введённые изменения?")
    )
      cancel();
  };
  const title = (item ? "Изменить " : "Добавить ") + acc[kind];
  const shared =
    !!item &&
    (m.all(item.id, DOMAIN).length > 1 ||
      m.all(item.id, RANGE).length > 1 ||
      item.owner.startsWith("_:") ||
      item.target.startsWith("_:"));
  const confirmRemove = remove && item ? deletion(m, item) : null;
  if (confirmRemove && item)
    return (
      <Modal
        title={"Удалить «" + item.name + "»?"}
        close={() => setRemove(false)}
      >
        <div className="pad">
          {confirmRemove.used.length ? (
            <>
              <p>
                Другие элементы ссылаются на «{item.name}». Сначала измените эти
                связи или правила.
              </p>
              {confirmRemove.used.slice(0, 8).map((t, i) => (
                <p key={i}>
                  {m.name(t.s)} · {m.name(t.p)}
                </p>
              ))}
            </>
          ) : (
            <p>
              Запись исчезнет из текущей модели. Действие можно отменить в
              истории.
            </p>
          )}
        </div>
        <div className="foot">
          <button className="outline" onClick={() => setRemove(false)}>
            Назад
          </button>
          {!confirmRemove.used.length && (
            <button
              className="danger"
              onClick={() =>
                commit(
                  confirmRemove.rows,
                  "Удалено «" + item.name + "»",
                  entity ? "" : undefined,
                )
              }
            >
              Удалить
            </button>
          )}
        </div>
      </Modal>
    );
  const opts = m.entities.map((t) => (
    <option key={t.id} value={t.id}>
      {t.name}
    </option>
  ));
  const duplicate = m.items.find(
    (t) =>
      t.kind === kind &&
      t.id !== item?.id &&
      t.owner === (entity ? "" : owner) &&
      norm(t.name) === norm(name),
  );
  function submit(form: HTMLFormElement) {
    const data = new FormData(form);
    const val = (k: string) => (data.has(k) ? String(data.get(k)) : undefined);
    try {
      const next = saveItem(m, {
        id: item?.id,
        kind,
        name,
        owner: entity ? "" : owner,
        target: entity ? "" : target,
        desc: val("desc"),
        parents: entity ? parents : undefined,
        source: val("source"),
        unit: val("unit"),
        options: val("options")
          ?.split("\n")
          .map((s) => s.trim()),
        formula: val("formula"),
        role: val("role"),
        pre: val("pre"),
        result: val("result"),
        reverse: val("reverse"),
        iri: val("iri"),
        min,
        max,
      });
      commit(
        next.rows,
        (item ? "Изменение" : "Создание") +
          " · " +
          nouns[kind] +
          " «" +
          name.trim() +
          "»",
        entity ? next.id : undefined,
      );
    } catch (e) {
      setError((e as Error).message);
    }
  }
  return (
    <Modal title={title} close={close}>
      <form
        onChange={() => setChanged(true)}
        onSubmit={(e) => {
          e.preventDefault();
          submit(e.currentTarget);
        }}
      >
        <div className="pad formBody">
          <ErrorNote error={error} />
          {link && (
            <div className="sentence">
              <strong>{m.name(owner) || "Откуда"}</strong>
              <ArrowRight />
              <span>{name || "связь"}</span>
              <ArrowRight />
              <strong>{m.name(target) || "Куда"}</strong>
            </div>
          )}
          {link && (
            <label>
              От какой сущности
              <select
                value={owner}
                onChange={(e) => setOwner(e.target.value)}
                disabled={!!item}
                required
              >
                <option value="">Выберите сущность</option>
                {opts}
                {owner && !m.itemMap.has(owner) && (
                  <option value={owner}>{local(owner)}</option>
                )}
              </select>
            </label>
          )}
          {!entity && !link && (
            <div className="hint">
              {nouns[kind]} для «{m.name(owner)}»
            </div>
          )}
          <label>
            {link ? "Как связаны?" : "Название"}
            <input
              name="name"
              autoComplete="off"
              value={name}
              onChange={(e) => setName(e.target.value)}
              required
              maxLength={240}
              placeholder={
                link
                  ? "Например, оформляет…"
                  : entity
                    ? "Например, Поставщик…"
                    : attr
                      ? "Например, Срок поставки…"
                      : "Например, Согласовать заказ…"
              }
            />
            {duplicate && (
              <span className="bad">
                Такое название уже есть в этом разделе.
              </span>
            )}
          </label>
          {link && (
            <label>
              С какой сущностью
              <select
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                required
                disabled={shared}
              >
                <option value="">Выберите сущность</option>
                {opts}
                {target && !m.itemMap.has(target) && (
                  <option value={target}>{m.name(target)}</option>
                )}
              </select>
            </label>
          )}
          {attr && (
            <label>
              Что здесь будет храниться?
              <select
                value={target}
                onChange={(e) => setTarget(e.target.value)}
                required
                disabled={shared}
              >
                {Object.entries(types).map(([v, n]) => (
                  <option value={v} key={v}>
                    {n}
                  </option>
                ))}
                {target && !types[target] && (
                  <option value={target}>{m.name(target)}</option>
                )}
              </select>
            </label>
          )}
          <label>
            Описание
            <textarea
              name="desc"
              defaultValue={item?.desc || seed?.desc}
              rows={2}
              placeholder="Объясните назначение коллеге…"
            />
          </label>
          {entity && (
            <label>
              Это разновидность другой сущности?
              <select
                value=""
                onChange={(e) => {
                  if (e.target.value) setParents([...parents, e.target.value]);
                }}
              >
                <option value="">
                  {parents.length ? "Ещё одна…" : "Нет или пока неизвестно"}
                </option>
                {m.entities
                  .filter((t) => t.id !== item?.id && !parents.includes(t.id))
                  .map((t) => (
                    <option value={t.id} key={t.id}>
                      {t.name}
                    </option>
                  ))}
              </select>
            </label>
          )}
          {parents.length > 0 && (
            <div className="bar wrap">
              {parents.map((p) => (
                <button
                  type="button"
                  className="outline"
                  key={p}
                  onClick={() => {
                    setChanged(true);
                    setParents(parents.filter((v) => v !== p));
                  }}
                >
                  {m.name(p)}
                  <X />
                </button>
              ))}
            </div>
          )}
          {action && (
            <>
              <label>
                Кто может выполнить
                <input
                  name="role"
                  defaultValue={item?.role}
                  placeholder="Например, руководитель отдела…"
                />
              </label>
              <label>
                При каком условии
                <input
                  name="pre"
                  defaultValue={item?.pre}
                  placeholder="Например, заявка открыта…"
                />
              </label>
              <label>
                Что изменится
                <input
                  name="result"
                  defaultValue={item?.result}
                  placeholder="Например, заявка согласована…"
                />
              </label>
            </>
          )}
          {(link || attr) && (
            <fieldset disabled={shared || rule.complex}>
              <legend>Правила заполнения</legend>
              {shared || rule.complex ? (
                <p>
                  Для общего или составного ограничения используйте исходный
                  код.
                </p>
              ) : (
                <>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={min > 0}
                      onChange={(e) => {
                        setMin(Number(e.target.checked));
                        if (max === 0) setMax(1);
                      }}
                    />
                    Обязательно указывать
                  </label>
                  <label className="check">
                    <input
                      type="checkbox"
                      checked={max === null || max > 1}
                      onChange={(e) => {
                        setMax(e.target.checked ? null : 1);
                        if (min > 1) setMin(1);
                      }}
                    />
                    Можно указать несколько значений
                  </label>
                  <div className="hint">
                    <Info size={16} />
                    {min > 0
                      ? "Без значения запись не пройдёт проверку."
                      : "Поле можно оставить пустым."}{" "}
                    {max !== null ? "Максимум значений — " + max + "." : ""}
                  </div>
                </>
              )}
            </fieldset>
          )}
          <details>
            <summary>
              Дополнительно <ChevronDown />
            </summary>
            <div className="formBody inset">
              {link && (
                <label>
                  Обратная формулировка
                  <input
                    name="reverse"
                    defaultValue={item?.reverse}
                    placeholder="Например, оформлена заказчиком…"
                  />
                </label>
              )}
              {attr && (
                <>
                  <label>
                    Единица измерения
                    <input
                      name="unit"
                      defaultValue={item?.unit}
                      placeholder="Например, шт.…"
                    />
                  </label>
                  <label>
                    Допустимые значения, по одному на строку
                    <textarea
                      name="options"
                      defaultValue={item?.options.join("\n")}
                    />
                  </label>
                  <label>
                    Как вычисляется значение
                    <input
                      name="formula"
                      defaultValue={item?.formula}
                      placeholder="Например, цена × количество…"
                    />
                  </label>
                </>
              )}
              <label>
                Источник
                <input
                  name="source"
                  placeholder="Например, справочник товаров… "
                  defaultValue={item?.source}
                />
              </label>
              {(attr || link) && !shared && !rule.complex && (
                <div className="pair">
                  <label>
                    Минимум
                    <input
                      type="number"
                      min={0}
                      required
                      value={min}
                      onChange={(e) => setMin(Number(e.target.value))}
                    />
                  </label>
                  <label>
                    Максимум
                    <input
                      type="number"
                      min={0}
                      value={max ?? ""}
                      placeholder="Без ограничения"
                      onChange={(e) =>
                        setMax(
                          e.target.value === "" ? null : Number(e.target.value),
                        )
                      }
                    />
                  </label>
                </div>
              )}
              <label>
                Идентификатор IRI
                <input
                  name="iri"
                  defaultValue={item?.id}
                  readOnly={!!item}
                  spellCheck={false}
                  placeholder="Создать автоматически"
                />
              </label>
            </div>
          </details>
        </div>
        <div className="foot">
          {item && (
            <button
              className="icon remove"
              type="button"
              title="Удалить"
              aria-label="Удалить"
              onClick={() => setRemove(true)}
            >
              <Trash2 />
            </button>
          )}
          <button type="button" className="outline" onClick={close}>
            Отмена
          </button>
          <button type="submit" className="primary">
            {item ? <Check /> : <Plus />}
            {item ? "Применить" : "Добавить"}
          </button>
        </div>
      </form>
    </Modal>
  );
}
export function CopyText({ value }: { value: string }) {
  const [status, set] = useState("Скопировать");
  return (
    <button
      className="outline"
      type="button"
      onClick={async () => {
        try {
          await navigator.clipboard.writeText(value);
          set("Скопировано");
        } catch {
          set("Выделите текст вручную");
        }
      }}
    >
      <Copy />
      {status}
    </button>
  );
}
