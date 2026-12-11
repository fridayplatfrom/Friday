// Fixed observer only. No console replacement, requests, credentials or execution bridge.
(() => {
  if (globalThis.__fridayDiagnosticObserver) return;
  globalThis.__fridayDiagnosticObserver = true;
  let count = 0;
  const send = (kind, message, file, line) => {
    if (++count > 300) return;
    window.dispatchEvent(new CustomEvent("friday-page-diagnostic", { detail: JSON.stringify({ kind, message: String(message || "").slice(0, 500), file: String(file || "").slice(0, 1e3), line: Number(line) || 0 }) }));
  };
  window.addEventListener("error", (event) => send("error", event.message, event.filename, event.lineno));
  window.addEventListener("unhandledrejection", (event) => send("rejection", event.reason?.message || event.reason, "", 0));
})();
