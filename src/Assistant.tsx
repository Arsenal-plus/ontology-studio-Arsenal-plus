import { useState } from "react";
import { Sparkles, Plus } from "lucide-react";
import { type Model, norm, XSD } from "./graph";
import { type EditState, ErrorNote, Modal, acc } from "./Editor";

type Suggestion = {
  kind: "entity" | "attribute" | "relation";
  name: string;
  owner?: string;
  target?: string;
};
type LanguageAPI = {
  availability: () => Promise<string>;
  create: (
    options: object,
  ) => Promise<{
    prompt: (prompt: string) => Promise<string>;
    destroy: () => void;
  }>;
};
export function Assistant({
  m,
  owner,
  start,
  close,
}: {
  m: Model;
  owner: string;
  start: (s: EditState) => void;
  close: () => void;
}) {
  const [text, set] = useState(""),
    [error, fail] = useState(""),
    [busy, wait] = useState(false),
    [suggestions, show] = useState<Suggestion[]>([]);
  const [how, method] = useState("");
  const resolve = (label: string) =>
    m.entities.find((x) => norm(x.name) === norm(label))?.id;
  async function run() {
    fail("");
    wait(true);
    show([]);
    try {
      const api = (window as Window & { LanguageModel?: LanguageAPI })
        .LanguageModel;
      let list: Suggestion[] = [];
      if (api && (await api.availability()) === "available") {
        try {
          const model = await api.create({
            expectedInputs: [{ type: "text", languages: ["ru"] }],
            expectedOutputs: [{ type: "text", languages: ["ru"] }],
          });
          try {
            const result = await model.prompt(
              'Разбери описание процесса как онтологию. Сохрани русские названия. Выдели сущности, свойства и связи. Для участия с ролью или сроком создай отдельную сущность. Используй имеющиеся названия, избегай дублей. Верни только JSON-массив объектов {kind:"entity"|"attribute"|"relation", name:string,owner?:название сущности,target?:название сущности}. Известны ' +
                JSON.stringify(m.entities.map((x) => x.name)) +
                ". Текст: " +
                text,
            );
            list = JSON.parse(
              result.slice(result.indexOf("["), result.lastIndexOf("]") + 1),
            );
            if (
              !Array.isArray(list) ||
              !list.every(
                (s) =>
                  s &&
                  ["entity", "relation", "attribute"].includes(s.kind) &&
                  typeof s.name === "string" &&
                  (!s.owner || typeof s.owner === "string") &&
                  (!s.target || typeof s.target === "string"),
              )
            )
              list = [];
          } finally {
            model.destroy();
          }
        } catch {
          list = [];
        }
      }
      method(
        list.length
          ? "Локальная модель браузера"
          : "Локальный разбор по шаблону",
      );
      if (!list.length) {
        for (const line of text
          .split(/[\n.;]+/)
          .map((x) => x.trim())
          .filter(Boolean)) {
          const [a, b, c] = line.split(/\s*(?:→|->|—)\s*/).map((s) => s.trim());
          if (a && b && c) {
            list.push(
              { kind: "entity", name: a },
              { kind: "entity", name: c },
              { kind: "relation", owner: a, target: c, name: b },
            );
          } else if (line.includes(":")) {
            const [who, ...parts] = line.split(":");
            list.push({ kind: "entity", name: who.trim() });
            for (const n of parts.join(":").split(","))
              list.push({
                kind: "attribute",
                name: n.trim(),
                owner: who.trim(),
              });
          } else {
            const words = line.split(" ");
            if (words.length === 3)
              list.push(
                { kind: "entity", name: words[0] },
                { kind: "entity", name: words[2] },
                {
                  kind: "relation",
                  name: words[1],
                  owner: words[0],
                  target: words[2],
                },
              );
            else list.push({ kind: "entity", name: line });
          }
        }
      }
      const filtered = list.filter(
        (s) =>
          s.name &&
          !m.items.some(
            (t) =>
              t.kind === s.kind &&
              norm(t.name) === norm(s.name) &&
              (s.kind === "entity" || resolve(s.owner || "") === t.owner),
          ),
      );
      const unique = [
        ...new Map(filtered.map((x) => [JSON.stringify(x), x])).values(),
      ].slice(0, 20);
      if (!unique.length) fail("Похожие элементы уже есть. Уточните описание.");
      show(unique);
    } catch {
      fail("Используйте формат «Сущность → связь → Сущность».");
    } finally {
      wait(false);
    }
  }
  return (
    <Modal title="Помощник по модели" close={close}>
      <div className="pad formBody">
        <p>
          Если в браузере доступна встроенная языковая модель, она предложит
          структуру. Без неё работает разбор по шаблону. Текст остаётся на
          устройстве.
        </p>
        <label>
          Опишите понятия и связи
          <textarea
            rows={4}
            value={text}
            onChange={(e) => set(e.target.value)}
            placeholder="Склад → хранит → Товар"
          />
        </label>
        <div className="bar wrap">
          <button
            className="outline"
            onClick={() => set("Склад → хранит → Товар")}
          >
            Пример связи
          </button>
          <button
            className="outline"
            onClick={() => set((m.name(owner) || "Товар") + ": Вес, Цвет")}
          >
            Пример свойств
          </button>
        </div>
        <button
          className="primary"
          onClick={run}
          disabled={!text.trim() || busy}
        >
          <Sparkles />
          {busy ? "Разбираем…" : "Предложить структуру"}
        </button>
        <ErrorNote error={error} />
        {how && <div className="hint">{how}</div>}
        {suggestions.map((s, i) => (
          <button
            key={i}
            className="outline wrap"
            onClick={() =>
              start({
                kind: s.kind,
                owner: resolve(s.owner || "") || owner,
                seed: {
                  name: s.name,
                  target:
                    s.kind === "attribute"
                      ? XSD + "string"
                      : resolve(s.target || ""),
                },
              })
            }
          >
            <Plus />
            Добавить {acc[s.kind]} ·{" "}
            {[s.owner, s.name, s.target].filter(Boolean).join(" → ")}
          </button>
        ))}
      </div>
    </Modal>
  );
}
