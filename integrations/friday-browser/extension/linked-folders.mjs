// Handles are structured-cloned by IndexedDB; never exported into model history.
const safeSegments = (path) => {
  if (typeof path !== "string" || path.length > 500 || path.startsWith("/") || path.includes("\\")) throw Error("Use a relative folder path.");
  const parts = path ? path.split("/") : [];
  if (parts.some((p) => !p || p === "." || p === ".." || /[\u0000-\u001f:]/.test(p))) throw Error("Invalid folder path.");
  return parts;
};
class LinkedFolders {
  constructor(idb = globalThis.indexedDB) {
    this.idb = idb;
    this.memory = /* @__PURE__ */ new Map();
  }
  async db() {
    if (!this.idb) return null;
    if (!this.opened) this.opened = new Promise((resolve, reject) => {
      const r = this.idb.open("friday-linked-folders", 1);
      r.onupgradeneeded = () => r.result.createObjectStore("folders", { keyPath: "id" });
      r.onsuccess = () => { r.result.onversionchange = () => { r.result.close(); this.opened = null; }; resolve(r.result); };
      r.onerror = () => reject(r.error);
      r.onblocked = () => reject(Error("Close older Friday folder views before upgrading storage."));
    }).catch(error => { this.opened = null; throw error; });
    return this.opened;
  }
  async op(mode, fn) {
    const db = await this.db();
    if (!db) return fn(null);
    return new Promise((resolve, reject) => {
      const tx = db.transaction("folders", mode), r = fn(tx.objectStore("folders"));
      let value;
      r.onsuccess = () => value = r.result;
      tx.oncomplete = () => resolve(value);
      tx.onabort = tx.onerror = () => reject(tx.error);
    });
  }
  async save(owner, handle) {
    if (handle?.kind !== "directory") throw Error("Choose a folder.");
    const row = { id: crypto.randomUUID(), owner, name: handle.name || "Linked folder", handle, createdAt: Date.now() };
    if (this.idb) await this.op("readwrite", (s) => s.put(row));
    else this.memory.set(row.id, row);
    return { id: row.id, name: row.name };
  }
  async list(owner) {
    const all = this.idb ? await this.op("readonly", (s) => s.getAll()) : [...this.memory.values()];
    return all.filter((r) => r.owner === owner);
  }
  async get(owner, id) {
    const row = (await this.list(owner)).find((r) => r.id === id);
    if (!row) throw Error("Folder is outside this workspace.");
    return row;
  }
  async remove(owner, id) {
    await this.get(owner, id);
    if (this.idb) await this.op("readwrite", (s) => s.delete(id));
    else this.memory.delete(id);
  }
  async directory(row, path) {
    let handle = row.handle;
    for (const part of safeSegments(path)) handle = await handle.getDirectoryHandle(part);
    return handle;
  }
  async entries(owner, id, path = "") {
    const row = await this.get(owner, id);
    if (await row.handle.queryPermission({ mode: "read" }) !== "granted") return { needsPermission: true, entries: [] };
    const dir = await this.directory(row, path), entries = [];
    for await (const [name, handle] of dir.entries()) {
      entries.push({ name, kind: handle.kind });
      if (entries.length >= 500) break;
    }
    return { entries: entries.sort((a, b) => a.kind === b.kind ? a.name.localeCompare(b.name) : a.kind === "directory" ? -1 : 1), limited: entries.length === 500 };
  }
  async file(owner, id, path) {
    const parts = safeSegments(path), name = parts.pop();
    if (!name) throw Error("Choose a file.");
    const row = await this.get(owner, id);
    if (await row.handle.queryPermission({ mode: "read" }) !== "granted") throw Error("Reconnect the selected folder first.");
    const dir = await this.directory(row, parts.join("/"));
    return (await dir.getFileHandle(name)).getFile();
  }
  async write(owner, id, path, text, expected) {
    if (typeof text !== "string" || new TextEncoder().encode(text).length > 512e3) throw Error("Edit text files smaller than 512 KB.");
    const parts = safeSegments(path), name = parts.pop(), row = await this.get(owner, id);
    if (!name || await row.handle.queryPermission({ mode: "readwrite" }) !== "granted") throw Error("Grant folder write access using Save first.");
    const dir = await this.directory(row, parts.join("/")), handle = await dir.getFileHandle(name), before = await handle.getFile();
    if (before.size !== expected.size || before.lastModified !== expected.lastModified || await before.text() !== expected.text) throw Error("The original file changed. Reopen it before saving; no overwrite occurred.");
    const writer = await handle.createWritable();
    try {
      await writer.write(text);
      await writer.close();
    } catch (error) {
      await writer.abort().catch(() => {
      });
      throw error;
    }
    return { saved: true };
  }
}
export {
  LinkedFolders,
  safeSegments
};
