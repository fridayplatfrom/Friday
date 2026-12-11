# Friday

Friday connects a desktop Harness workspace and a Chrome side panel to supported AI websites and API models. Both surfaces live in this repository and share browser connector code.

| Component | Source |
| --- | --- |
| Friday Harness, provider connector, and desktop app | [Harness integration](integrations/browser_harness/README.md) |
| Windows desktop startup and packaging | [Desktop guide](integrations/browser_harness/desktop/README.md) and [installer guide](integrations/browser_harness/desktop/packaging/README.md) |
| Standalone Chrome extension | [Friday Browser guide](integrations/friday-browser/README.md) |

## Build and test

Use the Node.js and platform prerequisites described in each component's guide. Install the Harness integration first. The extension build copies shared connector modules from its sibling directory, and some browser smoke tests use the Harness integration's Playwright dependency.

```powershell
npm --prefix integrations/browser_harness ci
npm --prefix integrations/browser_harness test
npm --prefix integrations/friday-browser ci
npm --prefix integrations/friday-browser run build
npm --prefix integrations/friday-browser test
npm --prefix integrations/friday-browser run package
```

The Chrome extension package is written to the extension project's release directory. Keep browser profiles, account state, credentials, and runtime captures outside source control.
