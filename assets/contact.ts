import type { VercelRequest, VercelResponse } from '@vercel/node';

// Hidden form field real users never fill. Submissions that include it are
// bots: accept them (so the bot moves on) but deliver nothing.
const HONEYPOT_FIELD = 'website';
const MAX_FIELD_LENGTH = 500;

// Slack mrkdwn interprets <!channel>, <!here> and <url|text>. /api/contact is
// public, so escape user-supplied content to stop a submitter from pinging the
// whole channel or injecting links. Per Slack docs, only &, < and > need it.
function escapeSlack(value: string): string {
  return value.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (req.method !== 'POST') {
    return res.status(405).json({ error: 'Method not allowed' });
  }

  const body = (req.body ?? {}) as Record<string, unknown>;

  if (body[HONEYPOT_FIELD]) {
    return res.status(200).json({ ok: true });
  }

  const fields = Object.entries(body).filter(
    ([key, value]) => key !== HONEYPOT_FIELD && typeof value === 'string' && value.trim() !== ''
  ) as Array<[string, string]>;

  const email = fields.find(([key]) => key === 'email')?.[1];
  if (fields.length === 0 || !email || !email.includes('@')) {
    return res.status(400).json({ error: 'Missing required fields' });
  }

  const webhook = process.env.SLACK_WEBHOOK_URL;
  if (!webhook) {
    console.error('SLACK_WEBHOOK_URL is not set');
    return res.status(500).json({ error: 'Server misconfigured' });
  }

  const lines = fields.map(
    ([key, value]) => `• *${escapeSlack(key)}*: ${escapeSlack(value.slice(0, MAX_FIELD_LENGTH))}`
  );

  const slackResponse = await fetch(webhook, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      text: `:incoming_envelope: New contact — {{PRODUCT_NAME}}\n${lines.join('\n')}`,
    }),
  });

  if (!slackResponse.ok) {
    console.error('Slack webhook failed with status', slackResponse.status);
    return res.status(502).json({ error: 'Failed to deliver message' });
  }

  return res.status(200).json({ ok: true });
}
