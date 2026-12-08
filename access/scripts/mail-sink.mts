/**
 * Local mail capture for development: an SMTP server on 127.0.0.1 (default port 1025) that keeps every
 * message in .mail/ as an .eml file and prints its recipient and subject. Nothing is relayed anywhere.
 *   npm run mail:sink            then, in another shell:
 *   SMTP_HOST=127.0.0.1 SMTP_PORT=1025 SMTP_SECURE=none MAIL_FROM=noreply@cscs.localhost npm run outbox -- --send
 */
import { startSink } from "../src/lib/mail/sink";

const port = Number(process.env.MAIL_SINK_PORT ?? 1025);
const s = await startSink(port, ".mail");
console.log(`mail sink listening on 127.0.0.1:${s.port}; messages are saved in .mail/`);
let seen = 0;
setInterval(() => {
  for (; seen < s.messages.length; seen++) {
    const m = s.messages[seen];
    console.log(`--- ${m.at.toISOString()} to ${m.to.join(", ")}: ${m.subject}\n${m.text}\n`);
  }
}, 500);
