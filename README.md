# slack-form-connect

A [Claude Skill](https://docs.claude.com/en/docs/agents-and-tools/agent-skills/overview) that connects the contact form of a **static HTML landing page** (e.g. one exported from [Claude Design](https://claude.ai), Claude Artifacts, or Google Stitch) to a **Slack channel** — without ever exposing your Slack webhook URL in the browser.

You design the page with an AI agent, run the skill, deploy to Vercel, and lead submissions land in Slack. The webhook stays server-side.

---

## The problem it solves

AI design tools give you a single `index.html`. That file is shipped verbatim to the browser, so:

- It **can't read environment variables** — there's nowhere to safely keep a secret.
- If you hardcode a Slack webhook URL in the page's JavaScript, **anyone who views source can grab it** and spam your channel.

The fix is a tiny serverless proxy. The form POSTs to a relative `/api/contact` route on your own domain; a Vercel function reads `SLACK_WEBHOOK_URL` from the server environment and forwards the message to Slack. The browser never sees the secret.

```
Browser ──POST /api/contact──▶ Vercel function ──POST──▶ Slack channel
          (relative route,      (reads SLACK_WEBHOOK_URL
           no secrets in page)   from env, server-side)
```

Design iterations only ever touch `index.html`. The function is written once and never changes — even when you add new form fields.

---

## What the skill generates

Running the skill scaffolds a Vercel-ready project:

```
your-product-landing/
├── index.html          ← your exported design (or a wired-up placeholder)
├── api/
│   └── contact.ts      ← serverless proxy: validates, drops bots, forwards to Slack
├── package.json
├── .gitignore
└── README.md           ← step-by-step deploy guide for this specific project
```

The `api/contact.ts` function is **field-agnostic**: it forwards every non-empty field the form sends, formatted as Slack bullet lines. Add `company`, `phone`, `budget` to your form and they show up in Slack with **zero backend changes**.

It also ships with sensible hardening out of the box:

- **Honeypot anti-spam** — a hidden `website` field real users never fill; bot submissions are silently dropped (no CAPTCHA friction).
- **Minimal validation** — requires a plausible `email`, rejects empty payloads.
- **Fails loud on misconfiguration** — a missing `SLACK_WEBHOOK_URL` returns 500 and logs, instead of a silent 200 that swallows leads.
- **Escapes user content** — the public endpoint escapes Slack mrkdwn so a submitter can't `<!channel>`-ping your team or inject links.

---

## How to use it

### 1. Install the skill

**Claude Code / Cowork** — drop this repo into your skills directory:

```bash
git clone https://github.com/fedecaccia/slack-form-connect.git \
  ~/.claude/skills/slack-form-connect
```

(or add it as a plugin / place it wherever your agent loads skills from).

### 2. Run it

Ask your agent, for example:

> Connect this landing page's contact form to Slack.
> *(attach or point it at your exported `index.html` — or just give it a product name to start from the placeholder)*

The skill scaffolds the project, wires the form to `/api/contact`, and hands you a project-specific README.

### 3. Deploy (one time, ~2 minutes)

The generated README walks you through it, but in short:

1. **Create a Slack incoming webhook** — https://api.slack.com/apps → *Create New App* → *Incoming Webhooks* → add to a channel → copy the `https://hooks.slack.com/services/...` URL.
2. **Deploy to Vercel** — `vercel` from the project directory.
3. **Set the secret** — add `SLACK_WEBHOOK_URL` in *Vercel → Settings → Environment Variables* (mark it **Sensitive**), then `vercel --prod`.

### 4. Smoke test

```bash
curl -X POST https://<your-domain>/api/contact \
  -H "Content-Type: application/json" \
  -d '{"name":"Test","email":"test@example.com","message":"Hello from curl"}'
```

Expected: `{"ok":true}` and the message in your Slack channel.

---

## Iterating on the design

The frontend and backend are decoupled on purpose:

1. Re-export the HTML from your design tool.
2. Overwrite `index.html`.
3. Keep the form POSTing JSON to `/api/contact` and keep the hidden `website` honeypot field (the skill re-checks this for you).
4. Push. `api/contact.ts` never needs to change.

---

## What's in this repo

| File | Purpose |
| --- | --- |
| `SKILL.md` | The skill definition (instructions the agent follows). |
| `assets/contact.ts` | The serverless proxy function template. |
| `assets/placeholder-index.html` | A minimal wired-up landing to start from. |
| `assets/form-handler.html` | Canonical form + submit-handler snippet for wiring an existing design. |
| `assets/README.template.md` | The per-project deploy guide the skill generates. |
| `assets/package.json` | Minimal Vercel project manifest. |

---

Built with [Claude](https://claude.ai). MIT-licensed — use it, fork it, ship it.
