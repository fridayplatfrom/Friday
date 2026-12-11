import { productCard, safeLink } from "./chat-cards.mjs";
import { previewDialog } from "./data-table.mjs";
const el = (tag, text) => {
  const n = document.createElement(tag);
  if (text) n.textContent = text;
  return n;
};
async function openLibrary(request) {
  const content = el("section"), status = el("p"), list = el("div");
  content.append(list, status);
  previewDialog("Research & shopping", content);
  async function paint() {
    const rows = await request("library-list");
    list.replaceChildren();
    for (const row of rows) {
      const node = el("article");
      node.className = "workflow-entry";
      if (row.kind === "product") {
        node.append(productCard(row));
        if (row.previousPrice && row.previousPrice !== row.price) node.append(el("small", "Previously observed: " + row.previousPrice));
      } else {
        const link = el("a", row.title || row.url);
        if (safeLink(row.url)) {
          link.href = row.url;
          link.target = "_blank";
          link.rel = "noopener noreferrer";
        }
        node.append(link, el("p", row.note || row.excerpt));
      }
      node.append(el("small", "Observed " + new Date(row.observedAt).toLocaleString()));
      const remove = el("button", "Remove");
      remove.type = "button";
      remove.onclick = () => void request("library-remove", { id: row.id }).then(paint).catch((e) => status.textContent = e.message);
      node.append(remove);
      list.append(node);
    }
    if (!rows.length) list.append(el("p", "Ask Friday to save research sources or products while browsing. Entries retain their actual observed source."));
  }
  await paint();
}
function browserInspector(request, { preview } = {}) {
  const content = el("section"), status = el("p"), list = el("div"), inspect = el("button", "Inspect current pages");
  inspect.type = "button";
  content.append(inspect, status, list);
  const dialog = previewDialog("Live browser", content);
  let busy = false, lastImage;
  const paint = async () => {
    if (busy || !dialog.open) return;
    busy = true;
    try {
      const value = await request("state"), task = value.task;
      status.textContent = task?.status || "No running task";
      list.replaceChildren();
      for (const tab of task?.tabs || []) {
        const row = el("article"), open = el("button", tab.title || tab.url || "Open task tab");
        row.className = "workflow-entry";
        open.onclick = () => void request("focus-task-tab", { tabId: tab.tabId }).catch((e) => status.textContent = e.message);
        row.append(open, el("small", tab.url));
        list.append(row);
      }
      const captures = (task?.events || []).filter((e) => e.captureId), capture = captures.at(-1);
      if (capture && preview) {
        lastImage = await preview(capture.captureId);
        const image = el("img");
        image.src = lastImage;
        image.alt = "Last saved browser screenshot";
        image.style.maxWidth = "100%";
        list.append(el("small", "Last saved screenshot \u2014 not a live video feed"), image);
      }
    } catch (error) {
      status.textContent = error.message;
    } finally {
      busy = false;
    }
  };
  inspect.onclick = () => void request("inspect-state").then(paint).catch((e) => status.textContent = e.message);
  const timer = setInterval(() => void paint(), 2e3);
  dialog.addEventListener("close", () => clearInterval(timer), { once: true });
  void paint();
  return dialog;
}
export {
  browserInspector,
  openLibrary
};
