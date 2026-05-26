const http = require("node:http");
const fs = require("node:fs");
const path = require("node:path");
const {
  calculateQuote,
  checkout,
  getInvoice,
  listBootstrap,
  registerCustomer,
  updateSettings,
  upsertProduct,
} = require("./lib/store");

const PORT = Number(process.env.PORT || 3000);
const PUBLIC_DIR = path.join(__dirname, "public");
const CONTENT_TYPES = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
};

function json(res, status, value) {
  res.writeHead(status, { "Content-Type": "application/json; charset=utf-8" });
  res.end(JSON.stringify(value));
}

function readJson(req) {
  return new Promise((resolve, reject) => {
    let body = "";
    req.on("data", (chunk) => {
      body += chunk;
      if (body.length > 1_000_000) reject(new Error("Request is too large."));
    });
    req.on("end", () => {
      try {
        resolve(body ? JSON.parse(body) : {});
      } catch {
        reject(new Error("Invalid JSON request."));
      }
    });
    req.on("error", reject);
  });
}

function sendFile(req, res, pathname) {
  const target = pathname === "/" ? "/index.html" : pathname;
  const safeTarget = path.normalize(target).replace(/^(\.\.[/\\])+/, "");
  const filePath = path.join(PUBLIC_DIR, safeTarget);
  if (!filePath.startsWith(PUBLIC_DIR) || !fs.existsSync(filePath) || fs.statSync(filePath).isDirectory()) {
    res.writeHead(404);
    res.end("Not found");
    return;
  }
  const type = CONTENT_TYPES[path.extname(filePath)] || "application/octet-stream";
  res.writeHead(200, { "Content-Type": type });
  fs.createReadStream(filePath).pipe(res);
}

async function api(req, res, pathname) {
  try {
    if (req.method === "GET" && pathname === "/api/bootstrap") {
      return json(res, 200, listBootstrap());
    }
    if (req.method === "POST" && pathname === "/api/quote") {
      return json(res, 200, calculateQuote(require("./lib/store").readDb(), await readJson(req)));
    }
    if (req.method === "POST" && pathname === "/api/products") {
      return json(res, 200, { products: upsertProduct(await readJson(req)) });
    }
    if (req.method === "POST" && pathname === "/api/customers") {
      return json(res, 200, { customer: registerCustomer(await readJson(req)) });
    }
    if (req.method === "POST" && pathname === "/api/settings") {
      return json(res, 200, { settings: updateSettings(await readJson(req)) });
    }
    if (req.method === "POST" && pathname === "/api/checkout") {
      return json(res, 201, checkout(await readJson(req)));
    }
    const invoiceMatch = pathname.match(/^\/api\/invoices\/([^/]+)$/);
    if (req.method === "GET" && invoiceMatch) {
      return json(res, 200, getInvoice(decodeURIComponent(invoiceMatch[1])));
    }
    return json(res, 404, { error: "API route not found." });
  } catch (error) {
    return json(res, 400, { error: error.message || "Request failed." });
  }
}

const server = http.createServer((req, res) => {
  const pathname = new URL(req.url, `http://${req.headers.host || "localhost"}`).pathname;
  if (pathname.startsWith("/api/")) {
    api(req, res, pathname);
  } else {
    sendFile(req, res, pathname);
  }
});

server.listen(PORT, () => {
  console.log(`Cloth Shop POS running at http://localhost:${PORT}`);
});

module.exports = server;
