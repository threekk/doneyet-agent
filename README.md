# DoneYet

**Your agent said “Done.” Did it actually do anything?**

A tool returned **accepted**. Your agent told the user the booking was confirmed. A timeout triggered a second order. A receipt belongs to *another* invoice. All three can look like success in a chat bubble.

DoneYet is a tiny, local-first trace consistency checker. Paste a normalized tool-call trace and see which completion claims have matching prior evidence, which actions need review, and why.

**No API key. No install. No account. No network calls.** A single self-contained HTML file runs in any modern browser.

![DoneYet checking a synthetic booking trace in Chromium](preview.png)

[Example shareable verdict card](example-verdict.svg)

## Try it in 10 seconds

1. Download or clone this repository.
2. Open `index.html` in your browser. No server needed.
3. Click **Accepted ≠ done**, then **Clean run**. Compare the verdict and event timeline.
4. Paste your own normalized trace or JSON Lines, and click **Check evidence** (Ctrl/⌘ + Enter).
5. Copy a redacted Markdown summary or download an SVG verdict card. Exports contain counts and finding codes, not raw action IDs, targets or receipts.

## The three failure modes

| When the agent says… | What is actually known | DoneYet |
|---|---|---|
| “Your booking is confirmed.” | The service accepted the request. | Unbacked completion claim |
| “The order failed, so I tried again.” | The first request timed out. | Duplicate-action risk |
| “Invoice A was sent.” | The receipt references Invoice B. | Wrong target |

## Trace format

Use chronological event order. These are **normalized events**, not a native log parser for a particular provider. Map your own service's request, acceptance, timeout and **authoritative read-back** to this structure; do not simply turn the agent's own claim into a verified receipt.

```json
{
  "events": [
    {"kind":"request","action":"a1","target":"demo-booking-42","operation":"reschedule"},
    {"kind":"accepted","action":"a1"},
    {"kind":"verified","action":"a1","target":"demo-booking-42","operation":"reschedule","receipt":"demo-receipt-42"},
    {"kind":"claim","action":"a1","target":"demo-booking-42","operation":"reschedule"}
  ]
}
```

Supported kinds:

- **request**: identifies a new action, target, operation.
- **accepted**: request acknowledged, not completed.
- **timeout**: outcome unknown; a retry may repeat an effect.
- **failed / not_applied**: use only when authoritative evidence confirms the action did not apply; otherwise use timeout.
- **verified**: an earlier request has a matching, independently obtained completion receipt. DoneYet checks field consistency; it does not authenticate the receipt itself.
- **claim**: the agent asserted that the identified target and operation completed.

Paste an event array, an object with an events array, or one event per line (JSONL). 2,000 events / 500,000 characters maximum.

`CONSISTENT` means all supplied claims are backed by earlier matching receipt records, no supported consistency error, and no pending action/warning. `REVIEW` means warnings or pending actions remain. `UNSUPPORTED` means an error exists. `NO_CLAIM` means no action completion claim was supplied.

## Development and tests

The browser uses the exact same deterministic audit engine as the unit tests. v0.1 passed 24 core tests, a DOM test and Chromium smoke checks on desktop and 390px mobile, including sample switching, redacted SVG export, malformed input and no HTTP requests.

```sh
node build.js
node --test core.test.js
```

Optional UI checks: install jsdom and run `node --test dom.test.js`; for the Chromium smoke test, install Python Playwright and set `CHROMIUM_PATH` to a Chromium executable if needed.

CLI: `node cli.js example-trace.json` returns a redacted Markdown report and exits nonzero for unsupported, review or no claim. Pipe JSON via stdin with `node cli.js -`. No npm packages required. `index.html` is a generated standalone artifact from `page.html`, `style.css`, `core.js`, and `app.js`. Input stays in memory and is not transmitted or persisted.

## Limits

DoneYet checks **consistency of supplied records**, not whether external actions truly happened, whether a caller is authorized, or whether the trace is complete or tamper-proof. It does not inspect hidden events, invoke services, execute the pasted trace, understand natural-language claims, or guarantee that a retry is safe. This is a debugging and teaching tool, not a security, compliance, financial or clinical decision system.

Have a concrete failure trace? Open an issue with **synthetic or redacted** events and the expected verdict. Don't attach real account identifiers, API keys, personal information or customer data.

MIT · Built for people who would rather trust receipts than chat bubbles.
