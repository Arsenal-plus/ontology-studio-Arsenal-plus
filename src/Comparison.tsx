import { useEffect, useMemo, useState } from "react";
import { ArrowRight, ChevronDown, Plus, Minus } from "lucide-react";
import { type Model, nTriples, norm } from "./graph";
import { cardChanges, compareStatements, describe } from "./changes";
import { Pager } from "./Table";

type Changes = Awaited<ReturnType<typeof compareStatements>>;
export function Comparison({
  prior,
  m,
  expected,
  comparedHash,
  priorName,
  currentName = "Текущая модель",
}: {
  prior: Model;
  m: Model;
  expected: string;
  comparedHash: string;
  priorName: string;
  currentName?: string;
}) {
  const [result, set] = useState<Changes | "error" | null>(null);
  const [query, search] = useState(""),
    [filter, choose] = useState<"all" | "added" | "removed">("all");
  const [page, go] = useState(0);
  useEffect(() => {
    let active = true;
    set(null);
    go(0);
    search("");
    choose("all");
    compareStatements(prior.rows, m.rows).then(
      (v) => {
        if (active) set(v);
      },
      () => {
        if (active) set("error");
      },
    );
    return () => {
      active = false;
    };
  }, [prior, m]);
  const cards = useMemo(() => cardChanges(prior, m), [prior, m]);
  const changes = useMemo(() => {
    if (!result || result === "error") return [];
    const needle = norm(query);
    return (["added", "removed"] as const).flatMap((kind) => {
      if (filter !== "all" && filter !== kind) return [];
      const model = kind === "added" ? m : prior;
      return result[kind]
        .filter(
          (t) =>
            !needle ||
            norm(
              [...describe(model, t), t.s, t.p, t.o, t.dt, t.lang].join(" "),
            ).includes(needle),
        )
        .map((row) => ({ kind, row, model }));
    });
  }, [result, prior, m, filter, query]);
  const count =
    result && result !== "error"
      ? result.added.length + result.removed.length
      : 0;
  return (
    <>
      <div className="diffTitle">
        <strong>{priorName}</strong>
        <ArrowRight />
        <strong>{currentName}</strong>
      </div>
      {expected && (
        <div className={expected === comparedHash ? "notice" : "error"}>
          {expected === comparedHash
            ? "Исходный файл совпадает с версией из комментария."
            : "Сравниваемый файл отличается от исходной версии."}
        </div>
      )}
      {!result ? (
        <p role="status">Сравниваем утверждения…</p>
      ) : result === "error" ? (
        <div className="error" role="alert">
          Не удалось сопоставить анонимные узлы модели. Сравните исходный код
          файлов.
        </div>
      ) : !count ? (
        <p className="notice">Все утверждения совпадают.</p>
      ) : (
        <>
          {!!cards.length && (
            <details className="cardChanges">
              <summary>
                Изменения в карточках · {cards.length}
                <ChevronDown />
              </summary>
              <div>{cards.join("\n")}</div>
            </details>
          )}
          <div role="group" aria-label="Изменения" className="changeFilters">
            {(["all", "added", "removed"] as const).map((k) => (
              <button
                className="choice"
                key={k}
                aria-pressed={filter === k}
                onClick={() => {
                  choose(k);
                  go(0);
                }}
              >
                {k === "all" ? "Все" : k === "added" ? "Добавлено" : "Удалено"}{" "}
                · {k === "all" ? count : result[k].length}
              </button>
            ))}
          </div>
          <input
            type="search"
            aria-label="Поиск по изменениям"
            placeholder="Найти объект, связь или значение"
            value={query}
            onChange={(e) => {
              search(e.target.value);
              go(0);
            }}
          />
          <div className="diffRows">
            {changes
              .slice(page * 40, (page + 1) * 40)
              .map(({ kind, model, row }, i) => {
                const [s, p, o] = describe(model, row);
                return (
                  <details key={kind + "-" + i + "-" + page + "-" + query}>
                    <summary className={"diffLine " + kind}>
                      <span className="changeMark">
                        {kind === "added" ? <Plus /> : <Minus />}
                        <span className="srOnly">
                          {kind === "added" ? "Добавлено" : "Удалено"}
                        </span>
                      </span>
                      <span>
                        {s} <b>→ {p} →</b> {o}
                      </span>
                      <ChevronDown />
                    </summary>
                    <code>{nTriples([row])}</code>
                  </details>
                );
              })}
            {!changes.length && <p>Совпадений нет.</p>}
          </div>
          <Pager count={changes.length} size={40} page={page} change={go} />
        </>
      )}
    </>
  );
}
