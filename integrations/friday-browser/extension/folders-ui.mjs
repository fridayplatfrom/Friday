import { LinkedFolders } from "./linked-folders.mjs";
import { uploadFiles } from "./uploads-ui.mjs";
import { openLocalPreview } from "./file-preview.mjs";
import { previewDialog } from "./data-table.mjs";
const folders = new LinkedFolders(), el = (tag, text) => {
  const n = document.createElement(tag);
  if (text) n.textContent = text;
  return n;
};
async function folderLibrary(container, { owner, request, onBusy = () => {
}, onAttach = () => {
}, prompt = () => "" }) {
  let selected, path = "", busy = false;
  const head = el("div"), connect = el("button", "Connect computer folder"), list = el("div"), status = el("p");
  head.className = "space-toolbar";
  list.className = "space-file-list";
  connect.type = "button";
  status.setAttribute("role", "status");
  const refresh = el("button", "Refresh folders"), unlink = el("button", "Unlink folder");
  refresh.type = unlink.type = "button";
  refresh.onclick = () => void action(paint);
  unlink.onclick = () => {
    if (selected && confirm("Unlink this computer folder? Original files stay unchanged.")) void action(async () => {
      await folders.remove(owner, selected);
      selected = null;
      path = "";
      await paint();
    });
  };
  head.append(connect, refresh, unlink);
  container.replaceChildren(head, list, status);
  const action = async (fn) => {
    if (busy) return;
    busy = true;
    onBusy(true);
    try {
      status.textContent = "";
      await fn();
    } catch (error) {
      status.textContent = error.message;
    } finally {
      busy = false;
      onBusy(false);
    }
  };
  async function paint() {
    head.querySelectorAll("select").forEach((n) => n.remove());
    const rows = await folders.list(owner);
    list.replaceChildren();
    if (!rows.length) return;
    const choice = el("select");
    choice.setAttribute("aria-label", "Linked computer folder");
    for (const row of rows) choice.append(new Option(row.name, row.id));
    selected = rows.some((r) => r.id === selected) ? selected : rows[0].id;
    choice.value = selected;
    choice.onchange = () => {
      selected = choice.value;
      path = "";
      void action(paint);
    };
    head.append(choice);
    const current = rows.find((r) => r.id === selected), value = await folders.entries(owner, selected, path);
    if (value.needsPermission) {
      const reconnect = el("button", "Reconnect " + current.name);
      reconnect.onclick = () => {
        const granted = current.handle.requestPermission({ mode: "read" });
        void action(async () => {
          if (await granted !== "granted") throw Error("Folder permission was not granted.");
          await paint();
        });
      };
      list.append(reconnect);
      return;
    }
    const location = el("div"), up = el("button", "\u2191 Parent");
    location.append(el("strong", current.name + (path ? "/" + path : "")));
    up.disabled = !path;
    up.onclick = () => {
      path = path.split("/").slice(0, -1).join("/");
      void action(paint);
    };
    location.append(up);
    list.append(location);
    for (const entry of value.entries) {
      const row = el("article"), open = el("button", entry.kind === "directory" ? "Open folder" : "Preview");
      row.className = "space-file";
      row.append(el("strong", entry.name), open);
      const relative = path ? path + "/" + entry.name : entry.name;
      open.onclick = () => void action(async () => {
        if (entry.kind === "directory") {
          path = relative;
          await paint();
        } else {
          const file = await folders.file(owner, selected, relative);
          if (file.type.startsWith("image/")) {
            const { showImage } = await import("./chat-cards.mjs"), url = URL.createObjectURL(file);
            showImage(url, file.name);
            setTimeout(() => URL.revokeObjectURL(url), 6e4);
          } else await openLocalPreview(file);
        }
      });
      if (entry.kind === "file") {
        const attach = el("button", "Attach copy"), edit = el("button", "Edit text");
        attach.onclick = () => void action(async () => {
          await uploadFiles([await folders.file(owner, selected, relative)], { request, prompt, scope:{workspaceId:owner} });
          await onAttach();
        });
        edit.disabled = !/\.(txt|md|json|csv|tsv|log|html|css|js|mjs|ts|py|yaml|yml|sql)$/i.test(entry.name);
        edit.onclick = () => void action(async () => {
          const file = await folders.file(owner, selected, relative);
          if (file.size > 512e3) throw Error("Text editor limit is 512 KB.");
          const original = await file.text(), body = el("section"), input = el("textarea"), save = el("button", "Save original file"), message = el("p");
          input.value = original;
          input.rows = 18;
          input.style.width = "100%";
          input.setAttribute("aria-label", "Edit " + entry.name);
          body.append(input, save, message);
          previewDialog(entry.name, body);
          save.onclick = () => {
            const access = current.handle.requestPermission({ mode: "readwrite" });
            save.disabled = true;
            void access.then(async (granted) => {
              if (granted !== "granted") throw Error("Write access was not granted.");
              await folders.write(owner, selected, relative, input.value, { size: file.size, lastModified: file.lastModified, text: original });
              message.textContent = "Saved";
              save.disabled = true;
            }).catch((error) => {
              message.textContent = error.message;
              save.disabled = false;
            });
          };
        });
        row.append(attach, edit);
      }
      list.append(row);
    }
    if (value.limited) status.textContent = "Showing the first 500 entries.";
  }
  connect.onclick = () => {
    if (!globalThis.showDirectoryPicker) {
      status.textContent = "Folder access requires a supported Chrome extension page.";
      return;
    }
    const choosing = showDirectoryPicker({ mode: "read", id: "friday-computer-folder" });
    void action(async () => {
      const handle = await choosing, record = await folders.save(owner, handle);
      selected = record.id;
      path = "";
      await paint();
    });
  };
  await paint();
}
export {
  folderLibrary
};
