const key = 'fridaySavedPageAnnotations';
const maxBytes = 2 * 1024 * 1024;

export async function annotationPageKey(url) {
  const page = new URL(url);
  if (!['http:', 'https:'].includes(page.protocol) || page.username || page.password) {
    throw Error('Open a website to manage its annotations.');
  }
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(page.href));
  return [...new Uint8Array(bytes)].map(v => v.toString(16).padStart(2, '0')).join('');
}

export class PageAnnotations {
  constructor(storage) {
    this.storage = storage;
    this.pending = Promise.resolve();
  }
  async get(owner, pageKey) {
    const { [key]: rows = [] } = await this.storage.get(key);
    return rows.find(row => row.owner === owner && row.pageKey === pageKey);
  }
  change(owner, pageKey, value) {
    const operation = this.pending.then(async () => {
      const { [key]: rows = [] } = await this.storage.get(key);
      const next = rows.filter(row => row.owner !== owner || row.pageKey !== pageKey);
      const saved = value && {...value, owner, pageKey, savedAt: Date.now()};
      if (saved) next.push(saved);
      if (next.length > 100 || new TextEncoder().encode(JSON.stringify(next)).length > maxBytes) {
        throw Error('Saved pages are full. Forget an existing annotation set to make room.');
      }
      await this.storage.set({[key]: next});
      return saved;
    });
    this.pending = operation.catch(() => {});
    return operation;
  }
}
