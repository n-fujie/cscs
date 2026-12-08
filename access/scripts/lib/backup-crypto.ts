/**
 * Backup encryption: AES-256-GCM, streamed. File layout: "CSCSBK1\n" | 12-byte IV | ciphertext | 16-byte tag.
 * A wrong key or any changed byte fails authentication, so a tampered or truncated file never restores.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { closeSync, createReadStream, createWriteStream, openSync, readFileSync, readSync, statSync } from "node:fs";
import { pipeline } from "node:stream/promises";
import { Transform } from "node:stream";

const MAGIC = Buffer.from("CSCSBK1\n");

/** BACKUP_KEY (base64 of 32 bytes) or BACKUP_KEY_FILE (a file holding that). No key, no backup. */
export function backupKey(env: NodeJS.ProcessEnv = process.env): Buffer {
  const raw = env.BACKUP_KEY ?? (env.BACKUP_KEY_FILE ? readFileSync(env.BACKUP_KEY_FILE, "utf8").trim() : "");
  const key = Buffer.from(raw, "base64");
  if (key.length !== 32) throw new Error("BACKUP_KEY (or BACKUP_KEY_FILE) must hold 32 random bytes in base64; backups are never written unencrypted. Create one with: openssl rand -base64 32");
  return key;
}

export async function encryptFile(src: string, dst: string, key: Buffer) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key, iv);
  await pipeline(createReadStream(src), cipher, async function* (source: AsyncIterable<Buffer>) {
    yield Buffer.concat([MAGIC, iv]);
    for await (const chunk of source) yield chunk;
    yield cipher.getAuthTag(); // available once the cipher has ended
  }, createWriteStream(dst, { mode: 0o600 }));
}

export async function decryptFile(src: string, dst: string, key: Buffer) {
  const size = statSync(src).size;
  const head = Buffer.alloc(MAGIC.length + 12), tag = Buffer.alloc(16);
  const fd = openSync(src, "r");
  try {
    readSync(fd, head, 0, head.length, 0);
    readSync(fd, tag, 0, 16, size - 16);
  } finally { closeSync(fd); }
  if (!head.subarray(0, MAGIC.length).equals(MAGIC)) throw new Error("not a CSCS backup file");
  const decipher = createDecipheriv("aes-256-gcm", key, head.subarray(MAGIC.length));
  decipher.setAuthTag(tag);
  await pipeline(createReadStream(src, { start: head.length, end: size - 17 }), decipher, createWriteStream(dst, { mode: 0o600 }));
}

export async function sha256File(path: string) {
  const h = createHash("sha256");
  await pipeline(createReadStream(path), new Transform({ transform(chunk, _e, cb) { h.update(chunk); cb(); } }));
  return h.digest("hex");
}
