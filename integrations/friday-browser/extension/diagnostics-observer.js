(() => {
  if (globalThis.FridayPageDiagnostics) return;
  const startedAt = Date.now(), errors = [];
  const add = (kind, message, file, line) => {
    errors.push({ kind, message: String(message || "").replace(/https?:\/\/[^\s]+/g, value => {try { const url = new URL(value); return url.origin + url.pathname; } catch { return "[URL]"; }}).replace(/Bearer\s+[A-Za-z0-9._~+\/-]+/gi, "Bearer [redacted]").slice(0, 500), file: (() => {
      try {
        const u = new URL(file);
        return u.origin + u.pathname;
      } catch {
        return "";
      }
    })(), line, at: Date.now() });
    if (errors.length > 30) errors.shift();
  };
  window.addEventListener("friday-page-diagnostic", (e) => {
    try {
      const row = JSON.parse(e.detail);
      if (["error", "rejection"].includes(row.kind)) add(row.kind, row.message, row.file, row.line);
    } catch {
    }
  });
  globalThis.FridayPageDiagnostics = () => ({ startedAt, errors: [...errors], resources: performance.getEntriesByType("resource").slice(-50).map((r) => ({ url: (() => {
    try {
      const u = new URL(r.name);
      return u.origin + u.pathname;
    } catch {
      return "";
    }
  })(), type: r.initiatorType, duration: Math.round(r.duration), status: r.responseStatus || null })), notice: "Bounded sample: last 30 of up to 300 errors since the observer was installed; resource status may be unavailable. This is not complete console/network history." });
})();
