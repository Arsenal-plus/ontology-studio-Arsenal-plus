// Public deployment. Serve only immutable application assets and the index.
// No upload route, database, user tracking, analytics or ontology persistence.
import { createServer } from "node:http";
import { readFile } from "node:fs/promises";
import { extname } from "node:path";
const mime = {
  ".html": "text/html; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".js": "text/javascript; charset=utf-8",
  ".woff2": "font/woff2",
  ".css": "text/css; charset=utf-8",
  ".wasm": "application/wasm",
};
createServer(async (req, res) => {
  res.setHeader("X-Content-Type-Options", "nosniff");
  res.setHeader("X-Frame-Options", "DENY");
  res.setHeader("Referrer-Policy", "no-referrer");
  res.setHeader("Cross-Origin-Opener-Policy", "same-origin");
  res.setHeader("Cross-Origin-Resource-Policy", "same-origin");
  res.setHeader(
    "Permissions-Policy",
    "camera=(), geolocation=(), microphone=(), payment=(), usb=()",
  );
  res.setHeader("Strict-Transport-Security", "max-age=31536000");
  res.setHeader(
    "Content-Security-Policy",
    "default-src 'self'; connect-src 'self'; script-src 'self' 'wasm-unsafe-eval'; style-src 'self' 'unsafe-inline'; font-src 'self' data:; img-src 'self' data:; frame-ancestors 'none'; base-uri 'none'; form-action 'none'; object-src 'none'",
  );
  if (req.method !== "GET" && req.method !== "HEAD") {
    res.writeHead(405, { Allow: "GET, HEAD" });
    return res.end();
  }
  const p = req.url.split("?")[0];
  if (p === "/healthz") {
    res.setHeader("Content-Type", "application/json");
    return res.end('{"ok":true}');
  }
  const file = p === "/" ? "/index.html" : p;
  if (
    file === "/mark.svg" ||
    /^\/brand\/(?:arsenal-plus\.png|style\.css|onest-(?:latin|cyrillic)(?:-ext)?\.woff2)$/.test(
      file,
    ) ||
    file === "/index.html" ||
    /^\/assets\/[a-zA-Z0-9._-]+\.(css|js|woff2|wasm|svg)$/.test(file)
  ) {
    const data = await readFile(
      new URL("./dist" + file, import.meta.url),
    ).catch(() => null);
    if (data) {
      res.writeHead(200, {
        "Content-Type": mime[extname(file)],
        "Content-Length": data.length,
        "Cache-Control": file.startsWith("/assets/")
          ? "public,max-age=31536000,immutable"
          : "no-cache",
      });
      return res.end(data);
    }
  }
  res.writeHead(404);
  res.end();
}).listen(Number(process.env.PORT || 3000), process.env.HOST || "127.0.0.1");
