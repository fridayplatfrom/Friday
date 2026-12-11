/** Validate declarative website contracts before generating any runtime files. */
export function validateProviderCatalog(catalog) {
  const hosts = new Map();
  for (const [id, provider] of Object.entries(catalog)) {
    const fail = reason => { throw new Error(`Provider ${id}: ${reason}`); };
    if (!/^[a-z][a-z0-9-]*-web$/.test(id) || provider.id !== id) fail('invalid or mismatched ID');
    if (typeof provider.name !== 'string' || !provider.name.trim()) fail('name is required');
    if (!Number.isSafeInteger(provider.revision) || provider.revision < 1) fail('revision must be positive');
    const selectors = provider.selectors;
    if (!selectors || !Array.isArray(selectors.hosts) || !selectors.hosts.length) fail('exact hosts are required');
    for (const host of selectors.hosts) {
      if (typeof host !== 'string' || !/^[a-z0-9]+(?:[.-][a-z0-9]+)+$/.test(host)) fail('invalid host');
      if (hosts.has(host)) fail(`host is already owned by ${hosts.get(host)}`);
      hosts.set(host, id);
    }
    let url;
    try { url = new URL(provider.url); } catch { fail('invalid home URL'); }
    if (url.protocol !== 'https:' || url.username || url.password || url.search || url.hash || !selectors.hosts.includes(url.host)) fail('home URL must use an owned HTTPS origin');
    for (const field of ['composer', 'send', 'responses', 'stop', 'complete']) {
      if (!Array.isArray(selectors[field]) || !selectors[field].length || selectors[field].some(s => typeof s !== 'string' || !s.trim())) fail(`missing ${field} selectors`);
    }
    if (selectors.correlation === 'ordered-user-message' && !selectors.users?.length) fail('ordered correlation requires user selectors');
    if (selectors.correlation && selectors.correlation !== 'ordered-user-message') fail('unsupported correlation strategy');
    for (const field of ['conversationPath', 'provisionalConversationPath']) {
      if (provider[field]) { if (!provider[field].startsWith('^/')) fail(`${field} must be path anchored`); new RegExp(provider[field]); }
    }
    for (const capability of ['text', 'toolProtocol', 'imageInput', 'imageOutput', 'fileTransfer', 'twoWay']) {
      if (typeof provider.capabilities?.[capability] !== 'boolean') fail(`capability ${capability} must be explicit`);
    }
  }
  return catalog;
}

/** Generation must stop if source markers drift, before writing any output. */
export function replaceExactlyOnce(source, pattern, replacement, label) {
  const matches = [...source.matchAll(new RegExp(pattern.source, pattern.flags.replace('g', '') + 'g'))];
  if (matches.length !== 1) throw new Error(`Expected one ${label} build marker; found ${matches.length}`);
  return source.replace(pattern, () => replacement);
}
