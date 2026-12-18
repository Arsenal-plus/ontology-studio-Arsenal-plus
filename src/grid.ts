// Three-column clipboard data. Preserve cell values as text (including leading zeroes).
export type Cells = [string, string, string];
export type InputLine = { line: number; cells: Cells; error?: string };

function splitLine(line: string, separator: string) {
  const parts: string[] = [];
  let value = "",
    quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (
      ch === '"' &&
      separator.length === 1 &&
      separator !== "|" &&
      (quoted || !value.trim())
    ) {
      if (quoted && line[i + 1] === '"') {
        value += '"';
        i++;
      } else quoted = !quoted;
    } else if (ch === "\\" && separator === "|" && line[i + 1] === "|") {
      value += "|";
      i++;
    } else if (!quoted && line.startsWith(separator, i)) {
      parts.push(value.trim());
      value = "";
      i += separator.length - 1;
    } else value += ch;
  }
  parts.push(value.trim());
  return { parts, quoted };
}

export function readGrid(input: string): InputLine[] {
  const lines = input
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    .split("\n");
  const rows: InputLine[] = [];
  let separator = "";
  for (const [index, raw] of lines.entries()) {
    if (!raw.trim() || /^\s*```/.test(raw)) continue;
    separator ||=
      ["\t", "|", "→", "->", ";", ","].find((s) => raw.includes(s)) ?? "\t";
    const line =
      separator === "|"
        ? raw.trim().replace(/^\|/, "").replace(/\|$/, "")
        : raw;
    const { parts, quoted } = splitLine(line, separator);
    if (!rows.length && parts.length === 3) {
      if (separator === "|" && parts.every((v) => /^:?-{2,}:?$/.test(v)))
        continue;
      if (
        /^(откуда|субъект|кто|объект|subject)$/i.test(parts[0]) &&
        /^(как связаны\??|связь|предикат|свойство( или связь)?|predicate)$/i.test(
          parts[1],
        ) &&
        /^(куда|объект|значение( или объект)?|object)$/i.test(parts[2])
      )
        continue;
    }
    if (rows.length > 1000) break;
    rows.push({
      line: index + 1,
      cells: [parts[0] ?? "", parts[1] ?? "", parts[2] ?? ""],
      error: quoted
        ? "Проверьте кавычки. Одна запись должна занимать одну строку."
        : parts.length !== 3
          ? "Нужны ровно три столбца."
          : undefined,
    });
  }
  return rows;
}
