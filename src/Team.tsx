import { useEffect, useState } from "react";
import {
  ShieldCheck,
  Check,
  UserPlus,
  History,
  LogOut,
  UsersRound,
  MessageCircle,
} from "lucide-react";
import { type Model, type Row } from "./graph";
import {
  api,
  roles,
  steps,
  notes,
  record,
  verify,
  fingerprint,
  metadata,
  type Proof,
  type User,
  type Role,
} from "./review";
import { ErrorNote, Modal, type Commit, CopyText } from "./Editor";

export function Account({
  me,
  close,
  logout,
}: {
  me: User;
  close: () => void;
  logout: () => void;
}) {
  const [users, list] = useState<User[]>([]),
    [error, fail] = useState(""),
    [temp, set] = useState(""),
    [busy, wait] = useState(false),
    [changed, mark] = useState(false);
  const refresh = async () => {
    if (me.role === "admin")
      try {
        list(await api<User[]>("users"));
      } catch (e) {
        fail(String(e));
      }
  };
  useEffect(() => {
    void refresh();
  }, []);
  async function update(login: string, action: string, role?: string) {
    if (
      action !== "create" &&
      !window.confirm(
        "Изменить доступ для " +
          login +
          "? Текущие сеансы пользователя завершатся.",
      )
    )
      return;
    try {
      wait(true);
      fail("");
      const u = await api<{ temp?: string }>("users", { login, action, role });
      set(u.temp || "");
      await refresh();
    } catch (e) {
      fail((e as Error).message);
    } finally {
      wait(false);
    }
  }
  const options = Object.entries(roles).map(([v, t]) => (
    <option key={v} value={v}>
      {t}
    </option>
  ));
  return (
    <Modal title="Учётная запись" close={close} wide={me.role === "admin"}>
      <div className="pad formBody">
        <div className="row">
          <strong>
            {me.login} · {roles[me.role]}
          </strong>
          <button className="outline" onClick={logout}>
            <LogOut /> Выйти
          </button>
        </div>
        <ErrorNote error={error} />
        <details>
          <summary>Изменить пароль</summary>
          <form
            className="formBody inset"
            onSubmit={async (e) => {
              e.preventDefault();
              const f = e.currentTarget;
              try {
                wait(true);
                fail("");
                await api("password", Object.fromEntries(new FormData(f)));
                f.reset();
                mark(true);
              } catch (e) {
                fail((e as Error).message);
              } finally {
                wait(false);
              }
            }}
          >
            <label>
              Текущий пароль
              <input
                name="current"
                type="password"
                autoComplete="current-password"
                required
              />
            </label>
            <label>
              Новый пароль
              <input
                name="password"
                type="password"
                autoComplete="new-password"
                minLength={12}
                maxLength={256}
                required
              />
            </label>
            <button className="primary" disabled={busy}>
              Сменить пароль
            </button>
            {changed && "Пароль обновлён"}
          </form>
        </details>
        {me.role === "admin" && (
          <>
            <h3>
              <UsersRound /> Участники
            </h3>
            <form
              className="bar wrap"
              onSubmit={async (e) => {
                e.preventDefault();
                const f = new FormData(e.currentTarget);
                await update(
                  String(f.get("login")),
                  "create",
                  String(f.get("role")),
                );
              }}
            >
              <input
                required
                name="login"
                autoComplete="off"
                placeholder="Логин участника…"
                minLength={2}
                maxLength={64}
                aria-label="Логин участника"
              />
              <select name="role" aria-label="Роль">
                {options}
              </select>
              <button disabled={busy} className="primary">
                <UserPlus />
                Добавить
              </button>
            </form>
            {temp && (
              <div className="notice">
                Передайте временный пароль лично. При входе его потребуется
                заменить.
                <div className="row">
                  <code>{temp}</code>
                  <CopyText value={temp} />
                </div>
              </div>
            )}
            {users
              .filter((x) => x.login !== me.login)
              .map((u) => (
                <div key={u.login} className="row user">
                  <strong>{u.login}</strong>
                  <select
                    disabled={busy}
                    aria-label={"Роль " + u.login}
                    value={u.role}
                    onChange={(e) => update(u.login, "role", e.target.value)}
                  >
                    {options}
                  </select>
                  <button
                    disabled={busy}
                    className="outline"
                    onClick={() => update(u.login, "reset")}
                  >
                    Новый пароль
                  </button>
                  <button
                    disabled={busy}
                    className="outline"
                    onClick={() => update(u.login, "toggle")}
                  >
                    {u.enabled ? "Отключить" : "Включить"}
                  </button>
                </div>
              ))}
          </>
        )}
      </div>
    </Modal>
  );
}
export type Version = { rows: Row[]; label: string; at: number };
export function Timeline({
  m,
  me,
  versions,
  go,
  commit,
  save,
  setReviewing,
  base,
  compare,
}: {
  m: Model;
  me: User;
  versions: Version[];
  go: (i: number) => void;
  commit: Commit;
  save: () => void;
  setReviewing: (active: boolean) => void;
  base: string;
  compare: (version?: Version) => void;
}) {
  const restricted = import.meta.env.MODE === "private";
  const [author, rename] = useState(""),
    [choice, choose] = useState("Комментарий");
  const log = notes(m),
    latest = log[0];
  const [ok, trust] = useState(false),
    [rev, set] = useState(""),
    [error, fail] = useState(""),
    [comment, write] = useState(""),
    [busy, wait] = useState(false);
  useEffect(() => {
    let alive = true;
    trust(false);
    set("");
    fail("");
    if (!m.root || !restricted) return;
    fingerprint(m)
      .then(async (r) => {
        const valid = latest ? await verify(latest, r) : false;
        if (alive) {
          set(r);
          trust(valid);
        }
      })
      .catch(() => {
        if (alive)
          fail(
            "Не удалось проверить версию. Проверьте подключение и сложность модели.",
          );
      });
    return () => {
      alive = false;
    };
  }, [m]);
  const last = ok ? latest?.proof?.stage : undefined;
  const expert = me.role !== "author",
    architect = me.role === "admin" || me.role === "architect";
  async function decide(stage: number) {
    setReviewing(true);
    wait(true);
    fail("");
    try {
      const payload = {
        changes: versions.slice(1).map((v) => v.label),
        comment: comment.trim(),
        base,
      };
      if (!restricted) {
        if (!comment.trim()) throw Error("Введите комментарий.");
        commit(
          record(m, {
            ...payload,
            created: new Date().toISOString(),
            author: author.trim() || "Участник",
            stage: choice,
          }),
          "Добавлен комментарий",
        );
        write("");
        return;
      }
      const proof = await api<Proof>("decision", {
        stage,
        hash: rev,
        meta: await metadata(payload),
        previous: stage > 0 ? latest?.proof : undefined,
      });
      commit(
        record(m, {
          ...payload,
          proof,
          created: proof.time,
          author: proof.login,
          stage: steps[stage],
        }),
        "Решение · " + steps[stage],
      );
      write("");
    } catch (e) {
      fail((e as Error).message);
    } finally {
      setReviewing(false);
      wait(false);
    }
  }
  return (
    <div className="page">
      <div className="row">
        <h1>История</h1>
        <button className="outline" onClick={() => compare()}>
          Сравнить с файлом
        </button>
      </div>
      <div className="panel pad formBody">
        <h2>
          <ShieldCheck />
          {restricted ? "Согласование" : "Обсуждение"}
        </h2>
        {!m.root ? (
          <p>
            Для согласования нужен заголовок owl:Ontology. Добавьте его через
            исходный код.
          </p>
        ) : (
          <>
            <ErrorNote error={error} />
            {!restricted ? (
              <>
                <p>
                  Добавьте заметку к модели и передайте сохранённый файл
                  коллеге. Автор и статус указываются вручную.
                </p>
                <div className="pair">
                  <label>
                    Ваше имя
                    <input
                      value={author}
                      onChange={(e) => rename(e.target.value)}
                      placeholder="Участник"
                      maxLength={70}
                    />
                  </label>
                  <label>
                    Статус
                    <select
                      value={choice}
                      onChange={(e) => choose(e.target.value)}
                    >
                      {["Комментарий", ...steps].map((s) => (
                        <option key={s}>{s}</option>
                      ))}
                    </select>
                  </label>
                </div>
                <label>
                  Комментарий
                  <textarea
                    value={comment}
                    onChange={(e) => write(e.target.value)}
                    rows={2}
                    placeholder="Что изменилось и что проверить…"
                    maxLength={1500}
                  />
                </label>
                <div className="bar wrap">
                  <button className="primary" onClick={() => decide(0)}>
                    Добавить комментарий
                  </button>
                  <button className="outline" onClick={save}>
                    Сохранить версию
                  </button>
                </div>
              </>
            ) : (
              <>
                <p>
                  {!rev
                    ? "Проверяем версию…"
                    : ok
                      ? "После решения сохраните файл и передайте его коллеге."
                      : latest
                        ? "Нет подтверждения для этой версии. Модель изменилась или решение выдано другим сервером."
                        : "Добавьте комментарий, сохраните файл и передайте его проверяющему."}
                </p>
                <label>
                  Комментарий к решению
                  <textarea
                    value={comment}
                    onChange={(e) => write(e.target.value)}
                    rows={2}
                    maxLength={1500}
                    placeholder="Что изменилось и что проверить…"
                  />
                </label>
                <div className="bar wrap">
                  {last !== 0 && last !== 2 && (
                    <button
                      disabled={busy || !rev}
                      className="primary"
                      onClick={() => decide(0)}
                    >
                      Передать на проверку
                    </button>
                  )}
                  {last === 0 && expert && (
                    <>
                      <button
                        className="primary"
                        disabled={busy}
                        onClick={() => decide(2)}
                      >
                        <Check />
                        Проверено
                      </button>
                      <button
                        className="outline"
                        disabled={busy}
                        onClick={() => decide(1)}
                      >
                        Вернуть автору
                      </button>
                    </>
                  )}
                  {last === 0 && !expert && (
                    <span>Ожидает решения эксперта</span>
                  )}
                  {last === 2 &&
                    (architect ? (
                      <button
                        className="primary"
                        disabled={
                          busy || m.issues.some((i) => i.level === "error")
                        }
                        onClick={() => decide(3)}
                      >
                        Утвердить версию
                      </button>
                    ) : (
                      <span>Ожидает решения архитектора</span>
                    ))}
                  {latest && (
                    <button className="outline" onClick={save}>
                      Сохранить версию
                    </button>
                  )}
                </div>
              </>
            )}
            {log.map((n, i) => (
              <div className="entry" key={i}>
                <strong>
                  {n.stage} · {n.author}
                </strong>
                <span>
                  {new Date(n.created).toLocaleString("ru")}
                  {i === 0 && ok
                    ? " · Подтверждено сервером"
                    : " · Запись из файла"}
                </span>
                <p>{n.comment}</p>
                {n.changes.length > 0 && (
                  <details>
                    <summary>Правки в версии</summary>
                    {n.changes.map((c, j) => (
                      <div key={j}>{c}</div>
                    ))}
                  </details>
                )}
              </div>
            ))}
          </>
        )}
      </div>
      <div className="panel pad">
        <h2>
          <History />
          Текущий сеанс
        </h2>
        {versions
          .map((v, i) => (
            <div className="entry row" key={i}>
              <div>
                <strong>{v.label}</strong>
                <span>{new Date(v.at).toLocaleTimeString("ru")}</span>
              </div>
              {i < versions.length - 1 ? (
                <div className="bar wrap">
                  <button className="outline" onClick={() => compare(v)}>
                    Сравнить
                  </button>
                  <button className="outline" onClick={() => go(i)}>
                    Восстановить
                  </button>
                </div>
              ) : (
                <span>Текущая</span>
              )}
            </div>
          ))
          .reverse()}
      </div>
      <div className="hint">
        <MessageCircle />
        Комментарии и имена участников попадут в сохранённый файл.{" "}
        {restricted
          ? "На сервер передаются только отпечатки и этап решения."
          : "Файл остаётся на вашем устройстве."}
      </div>
    </div>
  );
}
