// Only a dedicated inbox receiving filtered copies of TEST messages may be used here.
// Gmail internalDate is the receipt time at that inbox (including forwarding delay).
import { request } from "./cloudflare.mjs";
import { label } from "./drill.mjs";
import { requireCheck } from "./monitors.mjs";

const sender = "noreply@notify.cloudflare.com";
const subject = test => "[Alert] Custom Alert '" + label(test) + "' triggered";
function plain(part) {
  if (part.mimeType === "text/plain" && part.body?.data)
    return Buffer.from(part.body.data, "base64url").toString("utf8");
  return (part.parts || []).map(plain).join("\n");
}

export function parseReceipt(test, message) {
  const header = name => message.payload.headers.find(h => h.name.toLowerCase() === name)?.value;
  const from = header("from") || "";
  if (header("subject") !== subject(test) || !(from === sender || from.endsWith("<" + sender + ">")) ||
      !message.labelIds.includes("INBOX") || message.labelIds.some(x => x === "TRASH" || x === "SPAM")) return null;
  const match = /Alert started:\s*(\d{4}-\d\d-\d\dT[\d:.]+Z)/.exec(plain(message.payload));
  requireCheck(match, "scheduled trigger time missing");
  return { triggered: Date.parse(match[1]), received: Number(message.internalDate) };
}

export async function receipt(config, test) {
  const form = new URLSearchParams({
    grant_type: "refresh_token", client_id: config.GMAIL_CLIENT_ID,
    client_secret: config.GMAIL_CLIENT_SECRET, refresh_token: config.GMAIL_REFRESH_TOKEN
  });
  const token = await (await request("https://oauth2.googleapis.com/token", { method: "POST", body: form })).json();
  requireCheck(token.access_token && token.scope === "https://www.googleapis.com/auth/gmail.readonly",
    "use a read-only test inbox grant");
  const get = async path => (await request("https://gmail.googleapis.com/gmail/v1/users/me/" + path, {
    headers: { Authorization: "Bearer " + token.access_token }
  })).json();
  const inbox = (await get("profile")).emailAddress?.toLowerCase();
  requireCheck(inbox && inbox === config.GMAIL_TEST_INBOX?.toLowerCase() &&
    inbox !== config.ALERT_RECIPIENT.toLowerCase(), "wrong receipt inbox");
  const q = `from:${sender} subject:"${test.nonce}" after:${Math.floor(test.started / 1000)}`;
  const list = await get("messages?" + new URLSearchParams({ q, labelIds: "INBOX", maxResults: "10" }));
  for (const { id } of list.messages || []) {
    const mail = parseReceipt(test, await get("messages/" + encodeURIComponent(id) + "?format=full"));
    if (mail) return mail;
  }
  return null;
}
