async function renderQueue(container, { request, onError = () => {
} }) {
  const value = await request("queue-list"), items = value.items.filter((i) => !["complete", "cancelled"].includes(i.status));
  const stamp = JSON.stringify([value.paused, items.map(i => [i.id, i.status, i.providerName, i.message])]);
  if (container.dataset.queueStamp === stamp) return;
  container.dataset.queueStamp = stamp;
  container.hidden = !items.length;
  if (!items.length) {
    container.replaceChildren();
    return;
  }
  const el = (tag, text) => {
    const n = document.createElement(tag);
    n.textContent = text;
    return n;
  }, head = el("div", ""), title = el("strong", "Queue \xB7 " + items.length), toggle = el("button", value.paused ? "Resume queue" : "Pause queue"), list = el("ol", "");
  head.className = "queue-heading";
  toggle.type = "button";
  toggle.className = "text-button";
  toggle.onclick = () => void request("queue-pause", { paused: !value.paused }).then(() => renderQueue(container, { request, onError })).catch(onError);
  head.append(title, toggle);
  for (const item of items) {
    const row = el("li", ""), label = el("span", item.prompt), status = el("small", (item.providerName ? item.providerName + " · " : "") + item.status.replaceAll("-", " "));
    label.title = item.prompt;
    row.append(label, status);
    if (item.status === "awaiting-review") {
      const approve = el("button", "Run step");
      approve.type = "button";
      approve.onclick = () => void request("queue-release", { id: item.id }).then(() => renderQueue(container, { request, onError })).catch(onError);
      row.append(approve);
    }
    if (["queued", "needs-review", "awaiting-review"].includes(item.status)) {
      if (item.status === "queued") {
        const up = el("button", "\u2191");
        up.type = "button";
        up.setAttribute("aria-label", "Move queued request earlier");
        up.onclick = () => void request("queue-move", { id: item.id, delta: -1 }).then(() => renderQueue(container, { request, onError })).catch(onError);
        row.append(up);
      }
      const cancel = el("button", "\xD7");
      cancel.type = "button";
      cancel.setAttribute("aria-label", "Remove queued request");
      cancel.onclick = () => void request("queue-cancel", { id: item.id }).then(() => renderQueue(container, { request, onError })).catch(onError);
      row.append(cancel);
    }
    if (item.message) row.title = item.message;
    list.append(row);
  }
  container.replaceChildren(head, list);
}
export {
  renderQueue
};
