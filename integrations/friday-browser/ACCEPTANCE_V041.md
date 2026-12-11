# Friday Browser 0.4.1 validation

Runtime fixes:
- Connection-test admission is atomic; simultaneous clicks submit one test prompt. Missing delivery acknowledgement fails promptly.
- One bounded retry is allowed for timed-out read-only provider pings. Actions and prompts are never wrapped by that retry.
- Uncertain receipts retain a final review warning even if the model claims success; History retains that status.
- Native Enter includes carriage-return text, enabling normal form submission.

Evidence under repository `output/playwright/friday-browser`:

| Check | Result | Evidence |
| --- | --- | --- |
| Extension plus shared upstream regressions | 118 passed | `engine-shared-regression-v041.log` |
| Actual Chrome, synthetic provider → read → approved fill → approved submit → full reply | Passed; one form submission, four prompts | `basic-v040/result.json`, `browser-v041.log` |
| Refresh during approval and after completion; dropdown, checkbox, child-frame read; sensitive-value exclusion | Passed in normal-controls fixture | `basic-v040/result.json` |
| Native model-driven fill and click | Verified one submission and completed receipts before the later keyboard check failed | Combined native fixture diagnostics |
| Native Enter after keyboard fix | Passed; exactly one local submission, zero retries | `keyboard-v041/result.json` |
| Full combined native scenario after final keyboard fix | Not rerun to completion | Not claimed as passing |
| Real signed-in model accounts | Not exercised | Synthetic routed model only |

The test code now uses a durable extension page for Chrome API probes instead of holding an idle MV3 worker reference. It targets frame 0 for top-document reads and call IDs for successive approvals. No user browser profile, login or real website submission was used. The desktop application was not updated. Twelve original shared source files remain byte-identical; Chrome-specific fixes live in adapters.
