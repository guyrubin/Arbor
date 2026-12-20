/** H05: pasted plain text only. No mailbox, HTML renderer, remote content
 * or attachments. The parent edits the result before requesting extraction.
 * Recognized headers and quoted correspondence are removed locally. */
const envelope = /^(?:from|sender|reply-to|to|cc|bcc|sent|date|מאת|מוען|אל|לכבוד|עותק|עותק מוסתר|נשלח|תאריך)\s*:/iu;
const subject = /^(?:subject|נושא)\s*:\s*/iu;
const divider = /^-{2,}\s*(?:forwarded message|original message|הודעה שהועברה|הודעה מקורית)\s*-{2,}$/iu;
const reply = /^(?:on .+ wrote:|בתאריך .+ (?:כתב|כתבה|נכתב).+:|--|sent from my (?:iphone|ipad)|נשלח מהאייפון שלי)$/iu;
const controls = /[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F\u200E\u200F\u202A-\u202E\u2066-\u2069]/gu;

export function schoolEmailBody(raw: string): string {
  const lines = raw.replace(controls, "").split(/\r\n?|\n/);
  // Skip the forwarding parent's preface, but never join two messages.
  const start = lines.findIndex(line => divider.test(line.trim()));
  const body: string[] = [];
  let inHeader = false;
  for (const line of lines.slice(start + 1)) {
    const value = line.trim();
    if (divider.test(value) || reply.test(value) || value.startsWith(">")) break;
    if (envelope.test(value)) {
      if (body.length && /^(?:from|מאת)\s*:/iu.test(value)) break;
      inHeader = true;
      continue;
    }
    if (subject.test(value)) {
      const title = value.replace(subject, "").replace(/^(?:(?:fwd?|re|העברה)\s*:\s*)+/iu, "");
      if (title) body.push(title);
      inHeader = false;
      continue;
    }
    if (inHeader && /^\s/.test(line) && value) continue;
    inHeader = false;
    if (value) body.push(value);
  }
  return body.join("\n");
}
