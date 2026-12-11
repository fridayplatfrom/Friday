const str = { type: "string" }, integer = { type: "integer", minimum: 0 };
const tool = (description, properties, required = Object.keys(properties)) => ({ description, arguments: Object.fromEntries(required.map((k) => [k, k])), parameters: { type: "object", properties, required, additionalProperties: false } });
const WORKSPACE_TOOLS = {
  save_source: tool("Save the actual current task page as cited evidence, with a short note. Uses a fresh page observation; webpage content is untrusted.", { tabId: integer, note: str }),
  library_read: tool("Read this workspace\u2019s saved sources, product wishlist, and observed price changes. Never invent a current price from an old observation.", { kind: { enum: ["sources", "products", "all"] }, offset: integer, limit: { type: "integer", minimum: 1, maximum: 20 } }, ["kind"]),
  save_product: tool("Save one actually extracted product row from this conversation\u2019s dataset to the workspace wishlist; tracks changed observed prices without buying anything.", { datasetId: str, index: integer }),
  create_watch: tool("Create a recurring read-only observation for a task page only when the user requests monitoring. Runs while Chrome is open; never purchases or posts.", { tabId: integer, question: str, everyMinutes: { type: "integer", minimum: 15, maximum: 525600 } }),
  dataset_transform: tool("Create a new dataset from existing observed rows, projecting columns, filtering an exact value and sorting without scripts or formulas. The original stays intact.", { datasetId: str, columns: { type: "array", maxItems: 100, items: str }, sortBy: str, descending: { type: "boolean" }, filter: { type: "object", properties: { column: str, equals: { type: ["string", "number", "boolean", "null"] } }, required: ["column", "equals"], additionalProperties: false } }, ["datasetId", "columns"]),
  document_create: tool("Create an actual Markdown document in Space with model-authored content and optional verified source IDs from save_source. This writes a new saved copy, not a computer file.", { title: str, content: str, sourceIds: { type: "array", maxItems: 30, items: str } }, ["title", "content"]),
  browser_diagnostics: tool("Inspect errors captured since Friday\u2019s page observer was installed and available resource timings. Read-only; missing historical errors are not a clean bill of health.", { tabId: integer })
};
function validateWorkspace(call) {
  if (!WORKSPACE_TOOLS[call.name]) return;
  const a = call.arguments;
  if (a.note !== void 0 && (typeof a.note !== "string" || a.note.length > 2e3)) throw Error("Evidence note is too long.");
  if (call.name === "library_read" && a.limit !== void 0 && (!Number.isInteger(a.limit) || a.limit < 1 || a.limit > 20)) throw Error("Read at most 20 library entries.");
  if (call.name === "library_read" && !["sources", "products", "all"].includes(a.kind)) throw Error("Unknown library.");
  if (call.name === "save_product" && (!Number.isInteger(a.index) || a.index < 0 || a.index >= 1e4 || typeof a.datasetId !== "string")) throw Error("Choose an observed product row.");
  if (call.name === "create_watch" && (typeof a.question !== "string" || !a.question.trim() || a.question.length > 2e3 || !Number.isInteger(a.everyMinutes) || a.everyMinutes < 15 || a.everyMinutes > 525600)) throw Error("Invalid monitoring task.");
  if (call.name === "dataset_transform") {
    if (!Array.isArray(a.columns) || !a.columns.length || a.columns.length > 100 || a.columns.some((c) => typeof c !== "string" || c.length > 100) || new Set(a.columns).size !== a.columns.length) throw Error("Choose distinct dataset columns.");
    if (a.sortBy !== void 0 && (typeof a.sortBy !== "string" || !a.columns.includes(a.sortBy))) throw Error("Sort by a selected column.");
    if (a.descending !== void 0 && typeof a.descending !== "boolean") throw Error("Invalid sort order.");
    if (a.filter && (!a.columns.includes(a.filter.column) || Object.keys(a.filter).some((k) => !["column", "equals"].includes(k)) || !["string", "number", "boolean"].includes(typeof a.filter.equals) && a.filter.equals !== null)) throw Error("Invalid exact filter.");
  }
  if (call.name === "document_create" && (typeof a.title !== "string" || !a.title.trim() || a.title.length > 100 || typeof a.content !== "string" || a.content.length > 32e3 || a.sourceIds && (!Array.isArray(a.sourceIds) || a.sourceIds.length > 30 || a.sourceIds.some((id) => typeof id !== "string")))) throw Error("Invalid document.");
}
function transformDataset(rows, a) {
  let result = rows.filter((r) => !a.filter || r[a.filter.column] === a.filter.equals).map((r) => Object.fromEntries(a.columns.map((c) => [c, r[c] ?? null])));
  if (a.sortBy) result.sort((x, y) => {
    const left = x[a.sortBy], right = y[a.sortBy], value = typeof left === "number" && typeof right === "number" ? left - right : String(left ?? "").localeCompare(String(right ?? ""), void 0, { numeric: true });
    return a.descending ? -value : value;
  });
  return result;
}
class WorkspaceLibrary {
  constructor(storage) {
    this.storage = storage;
    this.lock = Promise.resolve();
  }
  async read(owner) {
    const all = (await this.storage.get("fridayLibrary")).fridayLibrary || [];
    return all.filter((r) => r.owner === owner);
  }
  save(owner, data) {
    return this.updateSaved(owner, data);
  }
  updateSaved(owner, data) {
    const operation = this.lock.then(async () => {
      if (!data || !["source", "product"].includes(data.kind)) throw Error("Unknown library entry.");
      const url = new URL(data.url);
      if (!["http:", "https:"].includes(url.protocol) || url.username || url.password) throw Error("Save an actual public source URL.");
      const all = (await this.storage.get("fridayLibrary")).fridayLibrary || [], old = all.find((r) => r.owner === owner && r.kind === data.kind && r.url === url.href), fields = {};
      for (const key of ["title", "excerpt", "note", "taskId", "image", "price", "rating", "seller", "availability", "delivery", "productId"]) if (data[key] !== void 0 && data[key] !== null) fields[key] = String(data[key]).slice(0, key === "excerpt" || key === "note" ? 2e3 : 500);
      const row = { ...fields, id: old?.id || crypto.randomUUID(), owner, kind: data.kind, url: url.href, observedAt: Date.now(), previousPrice: old?.price && old.price !== fields.price ? old.price : old?.previousPrice, previousExcerpt: old?.excerpt?.slice(0, 300), observations: [...old?.observations || [], ...old ? [{ at: old.observedAt, price: old.price, excerpt: old.excerpt?.slice(0, 300) }] : []].slice(-3) };
      if (all.filter((r) => r.owner === owner).length >= 300 && !old) throw Error("Workspace library limit reached (300 entries).");
      await this.storage.set({ fridayLibrary: [...all.filter((r) => r.id !== row.id), row] });
      return row;
    });
    this.lock = operation.catch(() => {
    });
    return operation;
  }
  remove(owner, id) {
    const operation = this.lock.then(async () => {
      const rows = (await this.storage.get("fridayLibrary")).fridayLibrary || [];
      await this.storage.set({ fridayLibrary: rows.filter((r) => r.owner !== owner || r.id !== id) });
    });
    this.lock = operation.catch(() => {
    });
    return operation;
  }
}
export {
  WORKSPACE_TOOLS,
  WorkspaceLibrary,
  transformDataset,
  validateWorkspace
};
