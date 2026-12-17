// Make a network-free, single HTML file from the public build only.
import { readFileSync, readdirSync, mkdirSync, writeFileSync } from "node:fs";
import { basename } from "node:path";
const one = (ext) => {
  const files = readdirSync("dist/assets").filter((f) => f.endsWith(ext));
  if (files.length !== 1) throw Error("Expected exactly one " + ext + " file");
  return "dist/assets/" + files[0];
};
const b64 = (path) => readFileSync(path).toString("base64");
const icon = "data:image/svg+xml;base64," + b64("dist/mark.svg");
const wasm = b64(one(".wasm"));
const css = readFileSync(one(".css"), "utf8").replace(
  /url\(([^)]+\.woff2)\)/g,
  (_, src) =>
    "url(data:font/woff2;base64," + b64("dist/assets/" + basename(src)) + ")",
);
const script = readFileSync(one(".js"), "utf8").replaceAll("./mark.svg", icon);
const csp =
  "default-src 'none'; script-src data: 'wasm-unsafe-eval'; style-src 'unsafe-inline'; font-src data:; img-src data:; base-uri 'none'; form-action 'none'";
const html = readFileSync("dist/index.html", "utf8")
  .replace(
    "<head>",
    '<head><meta http-equiv="Content-Security-Policy" content="' + csp + '">',
  )
  .replace("./mark.svg", icon)
  .replace(/<link rel="stylesheet"[^>]+>/, () => "<style>" + css + "</style>")
  .replace(
    /<script type="module"[^>]+><\/script>/,
    () =>
      '<script type="application/octet-stream" id="wasm">' +
      wasm +
      '</script><script type="module" src="data:text/javascript;base64,' +
      Buffer.from(script).toString("base64") +
      '"></script>',
  );
if (!html.includes('id="wasm"') || html.includes("./assets/"))
  throw Error("Unexpected public build structure");
mkdirSync("release", { recursive: true });
writeFileSync("release/ontograph.html", html);
console.log("release/ontograph.html");
