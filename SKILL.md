---
name: slack-form-connect
description: Connect the contact form of a static HTML landing page (e.g. exported from Claude Design or Claude Artifacts) to Slack without exposing the webhook URL, by scaffolding a Vercel project with a serverless proxy function. Use this whenever the user wants form submissions from a static site delivered to Slack, wants to deploy a Claude Design landing with a working lead/contact form, mentions "contact form to Slack", "lead form webhook", or asks how to hide a Slack webhook URL (or any secret) in a static/frontend project.
---

# Claude Design → Slack contact form

Scaffold a Vercel-ready project that serves a static landing page and delivers its contact-form submissions to a Slack channel. The Slack webhook URL stays server-side in an environment variable; the browser only ever sees a relative `/api/contact` route, so the secret is never exposed.

## Why this architecture

A static HTML file cannot read environment variables (it is shipped verbatim to the browser), and hardcoding a Slack webhook in frontend JS lets anyone who views source spam the channel. The fix is a tiny serverless proxy: the form POSTs to `/api/contact` on the site's own domain (no CORS, no secrets in the client), and a Vercel function reads `SLACK_WEBHOOK_URL` from the environment and forwards the message to Slack. Design iterations only ever touch `index.html`; the function is written once.

## Inputs to gather

1. **Product name** (required) — used for the project directory, Slack message header, and placeholder page. If the user gave only this, that's enough: scaffold with the bundled placeholder page.
2. **Exported HTML** (optional) — a single-file landing exported from Claude Design or similar. If provided, it becomes `index.html` and its form gets wired to `/api/contact`.
3. **Form fields** (optional) — the function forwards whatever fields the form sends, so custom fields need no backend changes. Only ask if the HTML has no form at all.

Don't block on missing optional inputs; scaffold with sensible defaults and tell the user what to replace later.

## Workflow

### 1. Scaffold the project

Create `<product-name-kebab>-landing/` with:

```
<product>-landing/
├── index.html          ← user's HTML, or assets/placeholder-index.html
├── api/
│   └── contact.ts      ← from assets/contact.ts
├── package.json        ← from assets/package.json
├── .gitignore          ← node_modules, .vercel, .env*
└── README.md           ← from assets/README.template.md
```

In every copied asset, replace `{{PRODUCT_NAME}}` with the product name and `{{PROJECT_DIR}}` with the directory name.

### 2. Wire the form (when the user supplied HTML)

Read the HTML and check its contact form against this contract:

- Submits via `fetch('/api/contact', { method: 'POST' })` with a JSON body and `Content-Type: application/json` — not `mailto:`, not a classic `action=` post, not an absolute URL.
- Includes a hidden honeypot input named `website` (hide it with CSS, e.g. `position:absolute; left:-9999px`, not `display:none` alone — some bots skip display:none fields). Real users never fill it; the function silently accepts and drops any submission that does.
- Has an inline success state ("thanks, we'll be in touch") and an inline error state; the submit button disables while the request is in flight.
- Has an `email` field (the function requires it as minimal validation).

If any piece is missing, patch minimally: keep the design's markup and styles intact, adjust only the form attributes and add/replace the submit handler. `assets/form-handler.html` has the canonical snippet — adapt selectors and field names to the actual markup rather than pasting blindly.

### 3. Verify

- Field names in the HTML form are what will appear in Slack (the function forwards them as-is), so make sure they are human-readable (`name`, `email`, `company`), not `field_1`.
- `npx tsc --noEmit api/contact.ts` if TypeScript is available, otherwise a careful read — the function is small.
- If a local run is possible, `vercel dev` + the curl command from the README is the full end-to-end test (use a dummy webhook URL and expect a 502 — that still proves routing and validation work).

### 4. Hand off

Point the user at the generated README: it walks through creating the Slack incoming webhook, setting `SLACK_WEBHOOK_URL` in Vercel (marked sensitive), deploying, and a curl smoke test. Remind them of the one recurring step: each design iteration = overwrite `index.html`, re-check the form contract (step 2), push.

## Design decisions baked into the assets

- **The function is field-agnostic.** It forwards every non-empty field except the honeypot, formatted as Slack bullet lines, capped at 500 chars per field. New form fields require zero backend changes — this is what keeps the skill generic across products.
- **Honeypot over CAPTCHA.** Zero friction for real users, filters basic bots. If serious spam arrives later, add rate limiting (e.g. Vercel WAF or an in-function IP throttle); don't reach for CAPTCHA first on a B2B lead form.
- **Fail loud on misconfiguration.** A missing `SLACK_WEBHOOK_URL` returns 500 and logs — never a silent 200 that swallows leads.
- **`/api/contact` is public by design.** That's true of every contact form on the internet; the worst case is a fake lead in Slack, never a compromised webhook.
- **User content is escaped before it hits Slack.** Because the endpoint is public, field values are escaped (`&`, `<`, `>`) so a submitter can't use Slack mrkdwn (`<!channel>`, `<url|text>`) to ping the channel or inject links.
