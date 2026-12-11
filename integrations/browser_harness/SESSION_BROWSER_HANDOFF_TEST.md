# Native browser session handoff

Verified 2026-11-13 in Friday Desktop with ChatGPT.

The desktop previously relied on a one-way chat-header notification for its active session. A new conversation could reach the browser relay before that persisted identity was current. The relay correctly rejected the mismatch, but the UI offered no readiness recovery.

Browser attachment now requests an acknowledgement from the actual on-screen native sidebar controller. It waits briefly for a new surface to mount, confirms the exact session through authenticated main-frame IPC, and checks the identity again. Open/focus/close requests use the same gate. The selected session notification also comes from the native dock rather than mounted chat headers. A different conversation, renderer failure or changed selection still fails before dispatch; no browser action is retried by the readiness helper.

Validation:

- Full suite: **502 passed, 0 failed** (`npm test`).
- Helper and real client-handler tests cover stale desktop selection, delayed mounting, two tabs, wrong session, failed acknowledgement, selection changes and no action replay.
- Live fresh conversation: `session-b8c2bd87-f174-4b10-98ba-95f76da64b03`.
- ChatGPT continuation run: `0b44d2da-4447-4a06-9143-dc28bc48aadf`, five native tool calls/results: list, new, snapshot, new, list.
- Final listing contained the original blank tab and exactly one of each synthetic URL: `/browser-blank?case=first` and `/browser-blank?case=second` on loopback port 8766.
- Both creation receipts completed, final pending count was zero, and the full `FRIDAY_NEW_SESSION_TABS_OK` reply was observed in Friday.

The first live attempt was blocked by the separate earlier malformed-click receipt `d77049f5-d683-4a13-a36e-d7cefb2e66d5`. Native validation had rejected that call's missing `target` before input. Only that known non-executed call was reconciled through the existing revision-checked review endpoint as confirmed-not-applied. No other uncertain receipts or permission defaults were cleared.

The existing desktop and server were restarted for activation. Profiles, cookies and login data were not edited. This verifies local tab routing and reply return; it does not certify arbitrary websites or every login flow.
