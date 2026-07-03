# {{PRODUCT_NAME}} — Landing + Slack contact form

Static landing page with a contact form delivered straight to a Slack channel.
The Slack webhook URL lives in a Vercel environment variable and is only read
by the serverless function in `api/contact.ts` — it is never shipped to the
browser, so it cannot be scraped from the page source.

```
Browser ──POST /api/contact──▶ Vercel function ──POST──▶ Slack channel
          (relative route,      (reads SLACK_WEBHOOK_URL
           no secrets)           from env, server-side)
```

## Setup (one time)

### 1. Create the Slack incoming webhook

1. Go to https://api.slack.com/apps → **Create New App** → *From scratch*.
2. Name it (e.g. `{{PRODUCT_NAME}} Leads`) and pick your workspace.
3. In the app config, open **Incoming Webhooks** → toggle **On** → **Add New Webhook to Workspace** → choose the channel.
4. Copy the webhook URL (`https://hooks.slack.com/services/...`). Treat it as a secret.

### 2. Deploy to Vercel

```bash
npm i -g vercel   # if you don't have it
vercel            # link/create the project
```

### 3. Set the environment variable

In the Vercel dashboard: **Project → Settings → Environment Variables** →
add `SLACK_WEBHOOK_URL` with the webhook URL, mark it **Sensitive**, apply to
Production (and Preview if you want test submissions in Slack too).

Or via CLI:

```bash
vercel env add SLACK_WEBHOOK_URL
```

Then deploy to production:

```bash
vercel --prod
```

## Smoke test

```bash
curl -X POST https://<your-domain>/api/contact \
  -H "Content-Type: application/json" \
  -d '{"name":"Test User","email":"test@example.com","message":"Hello from curl"}'
```

Expected: `{"ok":true}` and the message appears in your Slack channel.

## Iterating on the design

The frontend and backend are decoupled on purpose:

1. Export the new HTML from Claude Design.
2. Overwrite `index.html`.
3. Make sure the form still POSTs JSON to `/api/contact` and keeps the hidden
   `website` honeypot field (see below).
4. Push / `vercel --prod`. `api/contact.ts` never needs to change.

New form fields need **zero backend changes** — the function forwards every
field it receives to Slack automatically.

## Form contract

The form must:

- `fetch('/api/contact', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(data) })`
- Include an `email` field (minimal validation server-side).
- Include a hidden text input named `website` left empty (honeypot — bots fill
  it, humans never see it; such submissions are silently dropped).
- Show inline success/error states; disable the submit button while sending.

## Anti-spam

The honeypot filters basic bots. If you ever get real spam volume, add rate
limiting in front (Vercel WAF rules) or inside the function (per-IP throttle).
Worst case today is a fake lead in Slack — the webhook itself is never exposed.
