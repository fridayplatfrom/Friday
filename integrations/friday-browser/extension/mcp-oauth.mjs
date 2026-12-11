// User-initiated OAuth authorization-code + PKCE, for public clients only.
import { mcpEndpoint, mcpId } from "./mcp-client.mjs";
const b64 = (bytes) => btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replace(/=+$/, "");
async function pkce() {
  const verifier = b64(crypto.getRandomValues(new Uint8Array(32)));
  return { verifier, challenge: b64(new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(verifier)))) };
}
function oauthConfig(row) {
  mcpId(row.serverId);
  const authorizationURL = mcpEndpoint(row.authorizationURL), tokenURL = mcpEndpoint(row.tokenURL);
  if (typeof row.clientId !== "string" || !row.clientId.trim() || row.clientId.length > 500 || typeof row.scope !== "string" || row.scope.length > 1e3) throw Error("Invalid OAuth public-client settings.");
  return { serverId: row.serverId, authorizationURL, tokenURL, clientId: row.clientId.trim(), scope: row.scope };
}
function authorizationCode(callback, redirect, state) {
  const got = new URL(callback), expected = new URL(redirect);
  if (got.origin !== expected.origin || got.pathname !== expected.pathname || got.hash || got.searchParams.getAll("state").length !== 1 || got.searchParams.get("state") !== state || got.searchParams.getAll("code").length !== 1) throw Error("OAuth callback did not match this sign-in attempt.");
  if (got.searchParams.has("error")) throw Error("OAuth sign-in was declined.");
  const code = got.searchParams.get("code");
  if (!code || code.length > 8e3) throw Error("Missing OAuth authorization code.");
  return code;
}
async function connectOAuth(chrome2, row, { fetcher = globalThis.fetch.bind(globalThis) } = {}) {
  const config = oauthConfig(row);
  if (!await chrome2.permissions.contains({ permissions: ["identity"], origins: [new URL(config.authorizationURL).origin + "/*", new URL(config.tokenURL).origin + "/*"] })) throw Error("Allow identity and the selected authorization websites first.");
  const redirect = chrome2.identity.getRedirectURL("friday-mcp"), state = crypto.randomUUID(), proof = await pkce(), url = new URL(config.authorizationURL);
  for (const [key, value] of Object.entries({ response_type: "code", client_id: config.clientId, redirect_uri: redirect, scope: config.scope, state, code_challenge: proof.challenge, code_challenge_method: "S256" })) url.searchParams.set(key, value);
  const started = Date.now(), callback = await chrome2.identity.launchWebAuthFlow({ url: url.href, interactive: true });
  if (Date.now() - started > 3e5) throw Error("OAuth sign-in expired. Start a new sign-in.");
  const code = authorizationCode(callback, redirect, state), response = await fetcher(config.tokenURL, { method: "POST", headers: { "Content-Type": "application/x-www-form-urlencoded" }, body: new URLSearchParams({ grant_type: "authorization_code", code, client_id: config.clientId, redirect_uri: redirect, code_verifier: proof.verifier }), credentials: "omit", redirect: "error", referrerPolicy: "no-referrer", signal: AbortSignal.timeout(3e4) });
  if (!response.ok) throw Error("OAuth token exchange failed (" + response.status + "). No tool was called.");
  const reader = response.body.getReader();
  let length = 0, text = "";
  const decoder = new TextDecoder();
  try {
    for (; ; ) {
      const part = await reader.read();
      if (part.done) break;
      length += part.value.length;
      if (length > 64e3) throw Error("OAuth response is too large.");
      text += decoder.decode(part.value, { stream: true });
    }
    text += decoder.decode();
  } finally {
    await reader.cancel().catch(() => {
    });
  }
  const token = JSON.parse(text);
  if (typeof token.access_token !== "string" || !token.access_token || token.access_token.length > 8192 || /[\r\n]/.test(token.access_token) || token.token_type?.toLowerCase() !== "bearer") throw Error("Provider did not return a supported Bearer token.");
  await chrome2.storage.session.set({ ["fridayMcpSecret:" + config.serverId]: { token: token.access_token, expiresAt: Date.now() + Math.min(86400, Math.max(0, Number.isFinite(Number(token.expires_in)) ? Number(token.expires_in) : 3600)) * 1e3 } });
  const profiles = (await chrome2.storage.local.get("fridayMcpOAuth")).fridayMcpOAuth || [];
  await chrome2.storage.local.set({ fridayMcpOAuth: [...profiles.filter((p) => p.serverId !== config.serverId), config] });
  return { connected: true, redirect };
}
function oauthDialog(server) {
  const dialog = document.createElement("dialog"), form = document.createElement("form"), message = document.createElement("p"), fields = {};
  dialog.className = "document-viewer";
  form.className = "mcp-settings";
  const title = document.createElement("h2");
  title.textContent = "OAuth \xB7 " + server.name;
  form.append(title);
  for (const [key, label] of [["authorizationURL", "Authorization endpoint"], ["tokenURL", "Token endpoint"], ["clientId", "Public client ID"], ["scope", "Scopes"]]) {
    const input = document.createElement("input"), wrap = document.createElement("label");
    wrap.textContent = label;
    input.setAttribute("aria-label", label);
    input.required = key !== "scope";
    input.type = key.endsWith("URL") ? "url" : "text";
    wrap.append(input);
    form.append(wrap);
    fields[key] = input;
  }
  const note = document.createElement("small");
  note.textContent = "Requires a public OAuth client with this extension\u2019s redirect URL registered. Tokens stay in this browser session. No tools are called during sign-in.";
  const showRedirect = document.createElement("button");
  showRedirect.type = "button";
  showRedirect.textContent = "Show redirect URL";
  showRedirect.onclick = () => {
    const access = chrome.permissions.request({ permissions: ["identity"] });
    void access.then((granted) => {
      message.textContent = granted ? chrome.identity.getRedirectURL("friday-mcp") : "Identity permission was not granted.";
    });
  };
  const submit = document.createElement("button"), close = document.createElement("button");
  submit.textContent = "Sign in";
  close.textContent = "Close";
  close.type = "button";
  close.onclick = () => dialog.close();
  form.append(note, showRedirect, submit, close, message);
  dialog.append(form);
  document.body.append(dialog);
  dialog.addEventListener("close", () => dialog.remove(), { once: true });
  dialog.showModal();
  void chrome.storage.local.get("fridayMcpOAuth").then((value) => {
    const saved = value.fridayMcpOAuth?.find((p) => p.serverId === server.id);
    if (saved) for (const [key, input] of Object.entries(fields)) input.value = saved[key] || "";
  });
  form.onsubmit = (e) => {
    e.preventDefault();
    let config;
    try {
      config = oauthConfig({ serverId: server.id, ...Object.fromEntries(Object.entries(fields).map(([key, input]) => [key, input.value])) });
    } catch (error) {
      message.textContent = error.message;
      return;
    }
    const access = chrome.permissions.request({ permissions: ["identity"], origins: [new URL(config.authorizationURL).origin + "/*", new URL(config.tokenURL).origin + "/*"] });
    submit.disabled = true;
    void access.then(async (allowed) => {
      if (!allowed) throw Error("OAuth permission was not granted.");
      await connectOAuth(chrome, config);
      message.textContent = "Signed in. Use Test to verify this MCP server.";
    }).catch((error) => message.textContent = error.message).finally(() => submit.disabled = false);
  };
  return dialog;
}
export {
  authorizationCode,
  connectOAuth,
  oauthConfig,
  oauthDialog,
  pkce
};
