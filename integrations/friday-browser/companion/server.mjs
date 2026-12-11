// Optional local MCP host. Explicit root, bearer authentication, no shell executor.
import http from "node:http";
import fs from "node:fs/promises";
import path from "node:path";
import os from "node:os";
import { randomBytes, createHash, timingSafeEqual } from "node:crypto";
import { fileURLToPath } from "node:url";
const hash = (data) => createHash("sha256").update(data).digest("hex"), inside = (root, file) => {
  const relative = path.relative(root, file);
  return !relative || !path.isAbsolute(relative) && relative !== ".." && !relative.startsWith(".." + path.sep);
};
async function startCompanion({ root, token = randomBytes(32).toString("hex"), port = 0, write = false, ledgerFile } = {}) {
  if (!root) throw Error("Choose an explicit --root folder.");
  root = await fs.realpath(root);
  if (!(await fs.stat(root)).isDirectory()) throw Error("Root must be a folder.");
  if (typeof token !== "string" || token.length < 24) throw Error("Use a long random pairing token.");
  ledgerFile ||= path.join(os.homedir(), ".friday-companion", "ledger-" + hash(root).slice(0, 20) + ".json");
  let ledger = {};
  try {
    ledger = JSON.parse(await fs.readFile(ledgerFile, "utf8"));
  } catch (error) {
    if (error.code !== "ENOENT") throw error;
  }
  let lock = Promise.resolve();
  const persist = async () => {
    await fs.mkdir(path.dirname(ledgerFile), { recursive: true });
    const next = ledgerFile + ".pending";
    await fs.writeFile(next, JSON.stringify(ledger), { mode: 384 });
    await fs.rename(next, ledgerFile);
  };
  async function resolve(relative, { create = false } = {}) {
    if (typeof relative !== "string" || relative.length > 500 || path.isAbsolute(relative) || relative.includes("\\") || relative.split("/").some((part) => !part || part === "." || part === ".." || part.includes(":"))) throw Error("Use a relative path inside the connected folder.");
    const target = path.resolve(root, relative);
    if (!inside(root, target)) throw Error("Path escapes the connected folder.");
    try {
      const actual = await fs.realpath(target);
      if (!inside(root, actual)) throw Error("Linked paths outside the folder are unavailable.");
      return actual;
    } catch (error) {
      if (!create || error.code !== "ENOENT") throw error;
      const parent = await fs.realpath(path.dirname(target));
      if (!inside(root, parent)) throw Error("Parent escapes the connected folder.");
      return path.join(parent, path.basename(target));
    }
  }
  const string = { type: "string" }, object = (properties, required = Object.keys(properties)) => ({ type: "object", properties, required, additionalProperties: false }), tools = [{ name: "system_info", description: "Read OS name, architecture and free memory. Does not run programs or change the computer.", inputSchema: object({}) }, { name: "folder_list", description: "List up to 200 entries inside the explicitly connected root; linked entries are excluded.", inputSchema: object({ path: string }, []) }, { name: "file_read", description: "Read a UTF-8 text file up to 256 KB inside the connected root and return its SHA-256 for safe editing.", inputSchema: object({ path: string, offset: {type:"integer",minimum:0}, limit:{type:"integer",minimum:1,maximum:12000} },["path"]) }, ...write ? [{ name: "file_write", description: "Write a UTF-8 text file inside the explicitly connected root. expectedHash must match file_read, or be empty to create a new file. operationId is a stable unique ID; retries never repeat a committed write.", inputSchema: object({ path: string, content: string, expectedHash: string, operationId: string }) },{name:"file_edit",description:"Replace one unique literal text match inside a selected-root UTF-8 file. Requires the current full-file SHA-256 and a stable operationId. No regex or scripts; no repeated committed edit.",inputSchema:object({path:string,oldText:string,newText:string,expectedHash:string,operationId:string})}] : []];
  async function call(name, input) {
    if (!input || Array.isArray(input) || typeof input !== "object") throw Error("Invalid tool input.");
    const spec = tools.find((t) => t.name === name);
    const valid = key => spec.inputSchema.properties[key]?.type === "integer" ? Number.isInteger(input[key]) : typeof input[key] === "string";
    if (!spec || Object.keys(input).some((k) => !Object.hasOwn(spec.inputSchema.properties, k) || !valid(k)) || spec.inputSchema.required.some((k) => !Object.hasOwn(input,k) || !valid(k))) throw Error("Tool or arguments are unavailable.");
    if (name === "system_info") return { platform: os.platform(), architecture: os.arch(), freeMemory: os.freemem(), rootName: path.basename(root), writeEnabled: write };
    if (name === "folder_list") {
      const directory = input.path ? await resolve(input.path) : root, rows = await fs.readdir(directory, { withFileTypes: true });
      return { entries: rows.filter((e) => !e.isSymbolicLink()).slice(0, 200).map((e) => ({ name: e.name, kind: e.isDirectory() ? "directory" : "file" })), limited: rows.length > 200 };
    }
    if (name === "file_read") {
      const file = await resolve(input.path), stat = await fs.stat(file);
      if (!stat.isFile() || stat.size > 256e3) throw Error("Read text files up to 256 KB.");
      const bytes = await fs.readFile(file);
      if (bytes.length > 256e3) throw Error("File grew beyond the read limit.");
      const text=new TextDecoder("utf-8",{fatal:true}).decode(bytes),offset=input.offset??0,limit=input.limit??12000;if(offset<0||offset>256000||limit<1||limit>12000)throw Error("Invalid text read range.");const end=Math.min(text.length,offset+limit);return {path:input.path,content:text.slice(offset,end),offset,nextOffset:end<text.length?end:null,sha256:hash(bytes),size:bytes.length,notice:"Offset/limit are UTF-16 text positions; SHA-256 covers the complete file."};
    }
    if (name === "file_write" || name === "file_edit") {
      if (!/^[a-zA-Z0-9-]{1,80}$/.test(input.operationId) || (name === "file_write" ? Buffer.byteLength(input.content) > 256e3 : !input.oldText || input.oldText.length > 12000 || input.newText.length > 12000)) throw Error("Invalid operation ID or text size.");
      const fingerprint = hash(JSON.stringify({name,path:input.path,expectedHash:input.expectedHash,...(name === "file_write"?{content:input.content}:{oldText:input.oldText,newText:input.newText})})), previous = ledger[input.operationId];
      if (previous) {
        if (previous.fingerprint !== fingerprint) throw Error("This operation ID belongs to different content.");
        if (previous.status === "completed") return { ...previous.result, alreadyHandled: true };
        throw Error("This write was interrupted. Inspect file_read before explicitly creating a new operation; it was not replayed.");
      }
      if (Object.keys(ledger).length >= 1e3) throw Error("Companion write ledger is full. Archive it explicitly before more writes.");
      const file = await resolve(input.path, { create: true });
      let before;
      try {
        if ((await fs.stat(file)).size > 256e3) throw Error("Write files up to 256 KB.");
        before = await fs.readFile(file);
      } catch (error) {
        if (error.code !== "ENOENT") throw error;
      }
      if ((before ? hash(before) : "") !== input.expectedHash) throw Error("File changed since it was read. No overwrite occurred.");
      let content=input.content;if(name==="file_edit"){if(!before)throw Error("Read an existing text file before editing.");const text=new TextDecoder("utf-8",{fatal:true}).decode(before);if(text.split(input.oldText).length!==2)throw Error("Edit text must match exactly once. Nothing was written.");content=text.replace(input.oldText,()=>input.newText);if(Buffer.byteLength(content)>256000)throw Error("Edited text exceeds 256 KB.");}
      ledger[input.operationId] = { status: "started", fingerprint, at: Date.now() };
      await persist();
      const temporary = file + ".friday-" + randomBytes(6).toString("hex");
      try {
        await fs.writeFile(temporary, content, { flag: "wx", mode: 384 });
        let current;
        try {
          current = await fs.readFile(file);
        } catch (error) {
          if (error.code !== "ENOENT") throw error;
        }
        if ((current ? hash(current) : "") !== input.expectedHash) throw Error("File changed before commit; no replacement occurred.");
        if (input.expectedHash === "") {
          await fs.link(temporary, file);
          await fs.unlink(temporary);
        } else await fs.rename(temporary, file);
        const result = { written: true, path: input.path, sha256: hash(content) };
        ledger[input.operationId] = { ...ledger[input.operationId], status: "completed", result };
        await persist();
        return result;
      } catch (error) {
        await fs.unlink(temporary).catch(() => {
        });
        throw error;
      }
    }
  }
  const server = http.createServer(async (req, res) => {
    res.setHeader("Content-Type", "application/json");
    const origin = req.headers.origin;
    if (origin && !/^chrome-extension:\/\/[a-p]{32}$/.test(origin)) {
      res.writeHead(403);
      res.end(JSON.stringify({ error: "Extension origins only." }));
      return;
    }
    if (origin) {
      res.setHeader("Access-Control-Allow-Origin", origin);
      res.setHeader("Access-Control-Allow-Headers", "authorization,content-type,mcp-protocol-version,mcp-session-id");
      res.setHeader("Access-Control-Allow-Methods", "POST,OPTIONS");
    }
    if (req.url !== "/mcp") {
      res.writeHead(404);
      res.end("{}");
      return;
    }
    if (req.method === "OPTIONS") {
      res.writeHead(204);
      res.end();
      return;
    }
    const supplied = Buffer.from(req.headers.authorization || ""), expected = Buffer.from("Bearer " + token);
    if (supplied.length !== expected.length || !timingSafeEqual(supplied, expected)) {
      res.writeHead(401);
      res.end(JSON.stringify({ error: "Pair Friday using the companion token." }));
      return;
    }
    if (req.method !== "POST") {
      res.writeHead(405);
      res.end("{}");
      return;
    }
    if (req.url !== "/mcp" || req.method !== "POST") {
      res.writeHead(404);
      res.end("{}");
      return;
    }
    let message;
    try {
      let bytes = 0, text = "";
      for await (const chunk of req) {
        bytes += chunk.length;
        if (bytes > 512e3) throw Error("Request too large.");
        text += chunk;
      }
      message = JSON.parse(text);
      if (message.jsonrpc !== "2.0") throw Error("Invalid JSON-RPC.");
      if (message.method === "notifications/initialized") {
        res.writeHead(202);
        res.end();
        return;
      }
      let result;
      if (message.method === "initialize") result = { protocolVersion: "2025-06-18", capabilities: { tools: {} }, serverInfo: { name: "Friday Companion", version: "0.11.0" } };
      else if (message.method === "tools/list") result = { tools };
      else if (message.method === "tools/call") {
        const operation = lock.then(() => call(message.params?.name, message.params?.arguments || {}));
        lock = operation.catch(() => {
        });
        const value = await operation;
        result = { content: [{ type: "text", text: JSON.stringify(value) }] };
      } else throw Error("Unknown method.");
      res.end(JSON.stringify({ jsonrpc: "2.0", id: message.id, result }));
    } catch (error) {
      res.end(JSON.stringify({ jsonrpc: "2.0", id: message?.id, error: { code: -32e3, message: error.message } }));
    }
  });
  await new Promise((resolve2, reject) => {
    server.requestTimeout = 15e3;
    server.headersTimeout = 1e4;
    server.once("error", reject);
    server.listen(port, "127.0.0.1", resolve2);
  });
  return { url: "http://127.0.0.1:" + server.address().port + "/mcp", token, close: () => new Promise((resolve2) => server.close(resolve2)) };
}
if (process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const args = process.argv.slice(2), value = (flag) => args[args.indexOf(flag) + 1], root = args.includes("--root") ? value("--root") : null;
  try {
    const host = await startCompanion({ root, write: args.includes("--write"), port: args.includes("--port") ? Number(value("--port")) : 39281 });
    console.log("Friday Companion\nMCP URL: " + host.url + "\nPairing token: " + host.token + "\nAdd these in Friday \u2192 Controls \u2192 Connected tools. Keep the token private.");
  } catch (error) {
    console.error(error.message);
    process.exitCode = 1;
  }
}
export {
  startCompanion
};
