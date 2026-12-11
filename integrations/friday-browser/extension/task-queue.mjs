// Durable admission ledger. A claimed item is never implicitly redispatched.
const terminal = /* @__PURE__ */ new Set(["complete", "cancelled"]);
class TaskQueue {
  constructor(storage) {
    this.storage = storage;
    this.lock = Promise.resolve();
  }
  async read() {
    return { items: [], paused: false, admissions: {}, ...structuredClone((await this.storage.get("fridayTaskQueue")).fridayTaskQueue || {}) };
  }
  update(fn) {
    const operation = this.lock.then(async () => {
      const data = await this.read(), result = await fn(data);
      pruneQueue(data);
      await this.storage.set({ fridayTaskQueue: data });
      return result;
    });
    this.lock = operation.catch(() => {
    });
    return operation;
  }
  enqueue(input) {
    return this.enqueueMany([input]).then((rows) => rows[0]);
  }
  enqueueMany(inputs) {
    return this.update((data) => {
      const results = [];
      for (const input of inputs) {
        if (typeof input.id !== "string" || !/^[a-zA-Z0-9-]{1,80}$/.test(input.id) || typeof input.prompt !== "string" || !input.prompt.trim() || input.prompt.length > 6e3 || !input.owner || !input.conversationId || !input.provider) throw Error("Invalid queued request.");
        const previous = data.items.find((i) => i.id === input.id);
        if (previous) {
          results.push({ ...previous, duplicate: true });
          continue;
        }
        if (Object.hasOwn(data.admissions, input.id)) {
          results.push({ id: input.id, status: "archived", duplicate: true });
          continue;
        }
        if (Object.keys(data.admissions).length >= 20000) throw Error("The durable request ledger is full. No request identities were silently forgotten.");
        if (data.items.filter((i) => !terminal.has(i.status)).length >= 50) throw Error("The queue is full (50 requests).");
        const row = { ...structuredClone(input), prompt: input.prompt.trim(), status: input.review === true ? "awaiting-review" : "queued", createdAt: Date.now() };
        data.items.push(row);
        data.admissions[input.id] = true;
        results.push(row);
      }
      return results;
    });
  }
  claim(owner, conversationId) {
    return this.update((data) => {
      if (data.paused || data.items.some((i) => ["dispatching", "running", "needs-review"].includes(i.status))) return null;
      const next = data.items.find((i) => i.status === "queued" && i.owner === owner && i.conversationId === conversationId && (!i.dependsOn || data.items.some((done) => done.id === i.dependsOn && done.status === "complete")));
      if (!next) return null;
      next.status = "dispatching";
      next.claimedAt = Date.now();
      return structuredClone(next);
    });
  }
  attach(id, taskId) {
    return this.update((data) => {
      const row = data.items.find((i) => i.id === id);
      if (row && row.status === "dispatching") {
        row.status = "running";
        row.taskId = taskId;
      }
      return row;
    });
  }
  finish(id, status = "complete") {
    return this.update((data) => {
      const row = data.items.find((i) => i.id === id);
      if (row && !terminal.has(row.status)) {
        row.status = status;
        row.finishedAt = Date.now();
        if (status === "cancelled") cancelDependents(data, id);
      }
      return row;
    });
  }
  recover(task) {
    return this.update((data) => {
      for (const row of data.items) data.admissions[row.id] = true;
      for (const row of data.items) if (["dispatching", "running"].includes(row.status)) {
        if (task?.queueId === row.id) {
          row.taskId = task.id;
          if (task.phase === "stopped") {
            row.status = "cancelled";
            cancelDependents(data, row.id);
          } else if (task.uncertain) {
            row.status = "needs-review";
            row.message = "An action outcome needs review. Open the task receipts before continuing the queue.";
            data.paused = true;
          } else {
            row.status = task.phase === "complete" ? "complete" : "running";
          }
        } else {
          row.status = "needs-review";
          row.message = "Dispatch was interrupted. It was not retried; inspect the saved chat before clearing this item.";
          data.paused = true;
        }
      }
    });
  }
  pause(value) {
    return this.update((data) => {
      data.paused = value === true;
    });
  }
  release(id) {
    return this.update((data) => {
      const row = data.items.find((i) => i.id === id);
      if (!row || row.status !== "awaiting-review") throw Error("This review is no longer pending.");
      row.status = "queued";
    });
  }
  cancel(id) {
    return this.update((data) => {
      const row = data.items.find((i) => i.id === id);
      if (!row) return;
      if (["running", "dispatching"].includes(row.status)) throw Error("Stop the running task first.");
      row.status = "cancelled";
      row.finishedAt = Date.now();
      cancelDependents(data, id);
    });
  }
  move(id, delta) {
    if (![-1, 1].includes(delta)) return Promise.reject(Error("Move one queue position at a time."));
    return this.update((data) => {
      const rows = data.items.filter((i) => i.status === "queued"), at = rows.findIndex((i) => i.id === id), to = at + delta;
      if (at < 0 || to < 0 || to >= rows.length) return;
      const a = data.items.indexOf(rows[at]), b = data.items.indexOf(rows[to]);
      [data.items[a], data.items[b]] = [data.items[b], data.items[a]];
    });
  }
}
function pruneQueue(data) {
  const dependencies = new Set(data.items.filter(i => !terminal.has(i.status)).map(i => i.dependsOn).filter(Boolean));
  const retained = new Set(data.items.filter(i => terminal.has(i.status)).slice(-50).map(i => i.id));
  data.items = data.items.filter(i => !terminal.has(i.status) || retained.has(i.id) || dependencies.has(i.id));
}
function cancelDependents(data, id) {
  for (const row of data.items) if (row.dependsOn === id && ["queued", "awaiting-review", "needs-review"].includes(row.status)) {
    row.status = "cancelled";
    row.message = "Previous workflow step was cancelled.";
    cancelDependents(data, row.id);
  }
}
export {
  TaskQueue
};
