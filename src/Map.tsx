import {
  useState,
  useRef,
  useMemo,
  useLayoutEffect,
  type CSSProperties,
} from "react";
import {
  Network,
  List,
  Plus,
  Minus,
  Scan,
  ChevronRight,
  Link2,
  ArrowRight,
} from "lucide-react";
import { graphlib, layout } from "@dagrejs/dagre";
import { type Item, type Model, type Position } from "./graph";
import { entityIcon } from "./entityIcons";

export function Glyph({ x, big = false }: { x: Item; big?: boolean }) {
  const { Icon, tone } = entityIcon(x.name, x.id);
  return (
    <span aria-hidden className={"glyph glyph-" + tone + (big ? " big" : "")}>
      <Icon size={big ? 28 : 17} strokeWidth={1.85} />
    </span>
  );
}
const parentDash = "6 5";
const arrowTip = "M0 0 L12 6 L0 12 L2 6 Z";
function Arrowhead({ id }: { id: string }) {
  return (
    <marker
      id={id}
      markerUnits="userSpaceOnUse"
      markerWidth="12"
      markerHeight="12"
      refX="12"
      refY="6"
      orient="auto"
    >
      <path fill="currentColor" d={arrowTip} />
    </marker>
  );
}
function LegendArrow({ parent = false }: { parent?: boolean }) {
  return (
    <svg
      width="44"
      height="16"
      viewBox="0 0 44 16"
      aria-hidden="true"
      className={parent ? "parentArrow" : "relationArrow"}
    >
      <path
        d="M0 8 H35"
        stroke="currentColor"
        strokeWidth="2"
        strokeDasharray={parent ? parentDash : undefined}
      />
      <path d={arrowTip} transform="translate(32 2)" fill="currentColor" />
    </svg>
  );
}
function MapLegend() {
  return (
    <div className="mapLegend" role="group" aria-label="Легенда карты">
      <span className="legendTitle">Легенда</span>
      <span>
        <LegendArrow />
        Связь
      </span>
      <span>
        <LegendArrow parent />
        <span>
          Разновидность <small>от частного к общему</small>
        </span>
      </span>
    </div>
  );
}
export function Nearby({
  m,
  x,
  onSelect,
  onEdit,
  onCreate,
}: {
  m: Model;
  x: Item;
  onSelect: (id: string) => void;
  onEdit: (item: Item) => void;
  onCreate: () => void;
}) {
  const [listed, setList] = useState(false);
  const links = m.relates.filter((p) => p.owner === x.id || p.target === x.id);
  const isEntity = (id: string) => m.itemMap.get(id)?.kind === "entity";
  const sources = links.filter((p) => p.target === x.id),
    targets = links.filter((p) => p.owner === x.id);
  const complex =
    sources.length > 3 ||
    targets.length > 3 ||
    links.some(
      (t) => t.owner === t.target || !isEntity(t.target) || !isEntity(t.owner),
    );
  const list = listed || complex;
  const [w, setW] = useState(860);
  const ref = useRef<HTMLDivElement>(null);
  useLayoutEffect(() => {
    const obs = new ResizeObserver(([e]) => setW(e.contentRect.width));
    obs.observe(ref.current!);
    return () => obs.disconnect();
  }, []);
  const isList = list || w < 656;
  function endpoint(id: string) {
    const name = m.name(id);
    if (!isEntity(id)) return <span>{name || "Не указано"}</span>;
    return (
      <a
        href="#entity-card"
        title={"Открыть карточку «" + name + "»"}
        aria-current={id === x.id ? "location" : undefined}
        onClick={(event) => {
          event.preventDefault();
          onSelect(id);
        }}
      >
        {name}
      </a>
    );
  }
  const height = Math.max(sources.length, targets.length) > 2 ? 264 : 212;
  const left = Math.max(16, Math.min(w * 0.045, 64)),
    width = Math.min(180, w * 0.202),
    mid = width + 6,
    base = height / 2;
  const center =
    sources.length && targets.length
      ? w / 2
      : sources.length
        ? w - left - mid / 2
        : left + mid / 2;
  const at = (
    k: string,
    l: number,
    top: number,
    wide: number,
    style?: CSSProperties,
  ) => {
    const item = m.itemMap.get(k)!;
    return (
      <button
        key={k + l + top}
        className={"node" + (x.id === k ? " central" : "")}
        style={{ left: l, top, width: wide, ...style }}
        title={item.name}
        onClick={() => (x.id === k ? setList(true) : onSelect(k))}
      >
        <Glyph x={item} />
        <span>{item.name}</span>
      </button>
    );
  };
  function side(items: Item[], direction: number) {
    return items.map((p, i) => {
      const outgoing = direction === 1;
      const far = outgoing ? w - left - width : left + width;
      const near = center + (direction * mid) / 2;
      const y = Math.round(((i + 0.5) * height) / items.length);
      // Separate the arrowheads where several branches meet the central card.
      const port = base + (i - (items.length - 1) / 2) * 18;
      const start = outgoing ? near : far,
        end = outgoing ? far : near;
      const y0 = outgoing ? port : y,
        y1 = outgoing ? y : port;
      const bend = near + (far - near) * 0.28;
      const span = end - start;
      const inset = items.length === 3 && i === 1 ? 12 : 0;
      const other = outgoing ? p.target : p.owner;
      return (
        <div key={p.id} className="branch">
          <svg className="line" width={w} height={height} aria-hidden>
            <path
              d={`M ${start} ${y0} C ${bend} ${y0} ${bend} ${y1} ${end - 4} ${y1}`}
              markerEnd="url(#pin)"
            />
          </svg>
          {at(other, outgoing ? far : far - width, y, width)}
          <button
            className="linkLabel"
            title={"Изменить связь «" + p.name + "»"}
            style={{
              left: (start + end) / 2 + direction * inset,
              top: y + (y > base ? 18 : -18),
              maxWidth: span - 2 * inset - 6,
            }}
            onClick={() => onEdit(p)}
          >
            {p.name}
          </button>
        </div>
      );
    });
  }
  return (
    <div className="panel connections" ref={ref}>
      <div className="panelHead">
        <h2>
          Связи <small>{links.length}</small>
        </h2>
        <div className="bar">
          {!complex && w >= 656 && links.length > 0 && (
            <button
              className="icon quiet"
              title={listed ? "Показать схему" : "Показать список"}
              aria-label={listed ? "Показать схему" : "Показать список"}
              onClick={() => setList(!listed)}
            >
              {listed ? <Network /> : <List />}
            </button>
          )}
          <button className="add" onClick={onCreate}>
            <Plus />
            Добавить связь
          </button>
        </div>
      </div>
      {!links.length ? (
        <p className="emptyLine">
          Свяжите сущность с другими понятиями модели.
        </p>
      ) : isList ? (
        <div className="linkList">
          {links.map((p) => {
            const other = p.owner === x.id ? p.target : p.owner;
            return (
              <div className="listed" key={p.id}>
                <div className="relationText">
                  <button
                    className="plain relationRow"
                    onClick={() => onEdit(p)}
                    title={"Изменить связь «" + p.name + "»"}
                  >
                    <span className="srOnly">Изменить связь</span>
                    <Link2 aria-hidden="true" />
                    <strong>{p.name}</strong>
                  </button>
                  <span className="endpoints">
                    {endpoint(p.owner)}
                    <ArrowRight aria-hidden="true" />
                    <span className="srOnly">направление к</span>
                    {endpoint(p.target)}
                  </span>
                </div>
                {isEntity(other) && (
                  <button
                    aria-label={"Открыть " + m.name(other)}
                    className="icon"
                    onClick={() => onSelect(other)}
                  >
                    <ChevronRight />
                  </button>
                )}
              </div>
            );
          })}
        </div>
      ) : (
        <div className="mini dots" style={{ height }}>
          <svg width="0" height="0" aria-hidden>
            <defs>
              <Arrowhead id="pin" />
            </defs>
          </svg>
          {side(sources, -1)}
          {side(targets, 1)}
          {at(x.id, center - mid / 2, base, mid)}
        </div>
      )}
    </div>
  );
}
type Edge = {
  id: string;
  owner: string;
  target: string;
  name: string;
  parent?: boolean;
};
function describeEdge(m: Model, edge: Edge) {
  const from = m.name(edge.owner);
  const to = m.name(edge.target);
  return edge.parent
    ? `«${from}» — ${edge.name} сущности «${to}»`
    : `«${from}» → ${edge.name} → «${to}»`;
}
function arrange(m: Model, focus: string) {
  const keys = new Set(m.entities.map((t) => t.id));
  const edges: Edge[] = [
    ...m.relates,
    ...m.entities.flatMap((t) =>
      m.parents(t.id).map((target) => ({
        id: t.id + "|" + target,
        owner: t.id,
        target,
        name: "разновидность",
        parent: true,
      })),
    ),
  ].filter(
    (e) =>
      keys.has(e.owner) &&
      keys.has(e.target) &&
      (!focus || e.owner === focus || e.target === focus),
  );
  const shown = focus
    ? new Set([focus, ...edges.flatMap((x) => [x.owner, x.target])])
    : keys;
  const g = new graphlib.Graph({ multigraph: true }).setGraph({
    rankdir: "TB",
    nodesep: 75,
    ranksep: 74,
    marginx: 32,
    marginy: 32,
  });
  const nodes = m.entities.filter((x) => shown.has(x.id));
  // Use generated IDs so arbitrary user-defined IRIs cannot collide with graph internals.
  const ids = new Map(nodes.map((x, i) => [x.id, "x" + i]));
  nodes.forEach((x) => g.setNode(ids.get(x.id)!, { width: 195, height: 58 }));
  edges.forEach((e, i) =>
    g.setEdge(
      ids.get(e.owner)!,
      ids.get(e.target)!,
      {
        width: e.parent
          ? 0
          : Math.min(218, Math.max(84, e.name.length * 9 + 28)),
        height: e.parent ? 0 : e.name.length > 20 ? 52 : 32,
        labelpos: "c",
      },
      "e" + i,
    ),
  );
  layout(g);
  return {
    width: g.graph().width || 100,
    height: g.graph().height || 100,
    nodes: nodes.map((n) => ({ ...g.node(ids.get(n.id)!), item: n })),
    edges: edges.map((e, i) => ({
      ...g.edge(ids.get(e.owner)!, ids.get(e.target)!, "e" + i),
      item: e,
      key: (e.parent ? "parent:" : "relation:") + e.id,
      description: describeEdge(m, e),
    })),
  };
}
export function MapView({
  m,
  selected,
  open,
  edit,
}: {
  m: Model;
  selected: string;
  open: (id: string) => void;
  edit: (x: Item) => void;
}) {
  const [local, setLocal] = useState(m.entities.length > 22);
  const limit = m.entities.length > 200 || m.relates.length > 500;
  const data = useMemo(
    () => arrange(m, local || limit ? selected : ""),
    [local, limit, m, selected],
  );
  const [zoom, set] = useState(1),
    [offset, move] = useState({ x: 0, y: 0 });
  const container = useRef<HTMLDivElement>(null);
  const [hint, setHint] = useState<{ text: string; below: boolean } | null>(
    null,
  );
  const showHint = (el: HTMLElement, text: string) => {
    const area = container.current!.getBoundingClientRect();
    setHint({
      text,
      below: el.getBoundingClientRect().top < area.top + area.height / 2,
    });
  };
  const drag = useRef<Position | null>(null);
  const fit = () => {
    setHint(null);
    const el = container.current!;
    const scale = Math.min(
      1.15,
      el.clientWidth / data.width,
      el.clientHeight / data.height,
    );
    set(Math.max(0.05, scale));
    move({ x: 0, y: 0 });
  };
  useLayoutEffect(() => {
    const o = new ResizeObserver(fit);
    o.observe(container.current!);
    fit();
    return () => o.disconnect();
  }, [data]);
  const adjust = (by: number) => {
    setHint(null);
    const z = Math.max(0.05, Math.min(2.5, zoom * by));
    set(z);
    move({ x: (offset.x * z) / zoom, y: (offset.y * z) / zoom });
  };
  return (
    <div className="fullMap panel">
      <div className="panelHead">
        <h2>
          Карта <small>{data.nodes.length}</small>
        </h2>
        <MapLegend />
        <div className="bar">
          <button
            className="outline"
            disabled={limit}
            title={limit ? "Большая модель показывается по частям" : undefined}
            onClick={() => setLocal(!local)}
          >
            {limit ? "Соседи" : local ? "Вся модель" : "Только соседи"}
          </button>
        </div>
      </div>
      <div
        className="mapArea dots"
        tabIndex={0}
        role="region"
        aria-label="Карта связей. Стрелки перемещают карту, Enter открывает выбранную сущность, плюс и минус меняют масштаб, 0 умещает карту."
        onKeyDown={(e) => {
          if (e.key === "Escape") setHint(null);
          if (
            e.target !== e.currentTarget ||
            e.ctrlKey ||
            e.metaKey ||
            e.altKey
          )
            return;
          if (e.key === "Enter") {
            e.preventDefault();
            open(selected);
            return;
          }
          if (["+", "=", "-", "0", "Home"].includes(e.key)) {
            e.preventDefault();
            if (e.key === "+" || e.key === "=") adjust(1.25);
            else if (e.key === "-") adjust(0.8);
            else fit();
            return;
          }
          const delta: Record<string, Position> = {
            ArrowUp: { x: 0, y: 60 },
            ArrowDown: { x: 0, y: -60 },
            ArrowLeft: { x: 60, y: 0 },
            ArrowRight: { x: -60, y: 0 },
          };
          if (delta[e.key]) {
            e.preventDefault();
            move({
              x: offset.x + delta[e.key].x,
              y: offset.y + delta[e.key].y,
            });
          }
        }}
        onPointerDown={(e) => {
          if ((e.target as HTMLElement).closest("button")) return;
          setHint(null);
          drag.current = { x: e.clientX - offset.x, y: e.clientY - offset.y };
          e.currentTarget.setPointerCapture(e.pointerId);
        }}
        onPointerMove={(e) => {
          if (drag.current)
            move({
              x: e.clientX - drag.current.x,
              y: e.clientY - drag.current.y,
            });
        }}
        onLostPointerCapture={() => (drag.current = null)}
        onWheel={(e) => adjust(e.deltaY < 0 ? 1.12 : 1 / 1.12)}
      >
        <div ref={container} className="mapViewport">
          <div
            className="world"
            style={{
              width: data.width,
              height: data.height,
              transform:
                "translate(-50%, -50%) translate(" +
                offset.x +
                "px," +
                offset.y +
                "px) scale(" +
                zoom +
                ")",
            }}
          >
            <svg width={data.width} height={data.height} role="presentation">
              <defs>
                <Arrowhead id="end" />
                <g className="parentArrow">
                  <Arrowhead id="parentEnd" />
                </g>
              </defs>
              {data.edges.map((e) => (
                <polyline
                  key={e.key}
                  role={e.item.parent ? "img" : "presentation"}
                  aria-label={e.item.parent ? e.description : undefined}
                  className={e.item.parent ? "parentArrow" : "relationArrow"}
                  strokeDasharray={e.item.parent ? parentDash : undefined}
                  points={e.points
                    .map((p: Position) => p.x + "," + p.y)
                    .join(" ")}
                  markerEnd={e.item.parent ? "url(#parentEnd)" : "url(#end)"}
                />
              ))}
            </svg>
            {data.edges.map((e) => {
              if (e.item.parent) return null;
              return (
                <button
                  key={e.key}
                  className="linkLabel"
                  aria-label={"Изменить связь " + e.description}
                  style={{ left: e.x, top: e.y, maxWidth: e.width }}
                  onPointerEnter={(event) =>
                    showHint(event.currentTarget, e.description)
                  }
                  onPointerLeave={(event) => {
                    if (event.pointerType !== "touch") setHint(null);
                  }}
                  onFocus={(event) =>
                    showHint(event.currentTarget, e.description)
                  }
                  onBlur={() => setHint(null)}
                  onClick={() => {
                    setHint(null);
                    edit(m.itemMap.get(e.item.id)!);
                  }}
                >
                  <span>{e.item.name}</span>
                </button>
              );
            })}
            {data.nodes.map((n) => (
              <button
                key={n.item.id}
                style={{ left: n.x - 97.5, top: n.y, width: 195, height: 58 }}
                title={n.item.name}
                className={"node" + (n.item.id === selected ? " central" : "")}
                onClick={() => open(n.item.id)}
              >
                <Glyph x={n.item} />
                <span>{n.item.name}</span>
              </button>
            ))}
          </div>
          {hint && (
            <div
              aria-hidden="true"
              className={"edgeHint" + (hint.below ? " belowEdge" : "")}
            >
              {hint.text}
            </div>
          )}
        </div>
      </div>
      <div className="zoombar bar">
        <button
          className="icon"
          aria-label="Уменьшить"
          onClick={() => adjust(0.8)}
        >
          <Minus />
        </button>
        {Math.round(zoom * 100)}%
        <button
          className="icon"
          aria-label="Увеличить"
          onClick={() => adjust(1.25)}
        >
          <Plus />
        </button>
        <button className="icon" aria-label="Уместить карту" onClick={fit}>
          <Scan />
        </button>
        <span className="zoomHint">Enter — открыть · 0 — уместить</span>
      </div>
    </div>
  );
}
