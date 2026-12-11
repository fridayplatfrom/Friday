# Optional Friday Companion

The Chrome extension works without this helper. Use the helper only when you want MCP tools for an explicitly selected computer folder. Node.js 20 or newer is required for this optional source-distributed helper.

```
node server.mjs --root "C:\Users\you\Documents\Friday"
```

It binds to `127.0.0.1`, prints an MCP endpoint and a private pairing token, and defaults to read-only. Enter those under Friday → Controls → Connected tools. To enable guarded text-file writes, deliberately add `--write`. Keep the token private; don't paste it into model chats or commit it.

Tools: folder listing, paged UTF-8 text reads, OS/memory information, and optional hash-checked text writes and literal edits. Paths stay inside the selected root, including symlink checks. Writes require the hash of the file previously read, and a stable operation ID. An interrupted write is not retried. The durable receipt ledger lives under your user directory, separately from the extension source.

This is not a terminal executor or a desktop mouse/keyboard agent. It cannot bypass OS permissions, browser verification or website sign-in. Linked folders in Space offer a separate browser-native route without this helper.
