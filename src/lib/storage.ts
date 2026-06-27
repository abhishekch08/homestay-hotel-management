import { createCipheriv, createDecipheriv, createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";

const ALLOWED_TYPES = new Set(["application/pdf", "image/jpeg", "image/png", "image/heic", "image/webp"]);

function root() {
  return path.resolve(/* turbopackIgnore: true */ process.env.PRIVATE_STORAGE_PATH ?? "./storage/private");
}

function encryptionKey() {
  return createHash("sha256").update(process.env.SESSION_SECRET ?? "unsafe-development-key").digest();
}

export async function storePrivateFile(file: File) {
  const max = Number(process.env.MAX_UPLOAD_BYTES ?? 10 * 1024 * 1024);
  if (!ALLOWED_TYPES.has(file.type)) throw new Error("Unsupported document type. Upload PDF, JPG, PNG, HEIC, or WebP.");
  if (file.size < 1 || file.size > max) throw new Error(`Document must be smaller than ${Math.round(max / 1024 / 1024)} MB.`);
  const storageKey = `${new Date().getFullYear()}/${randomBytes(20).toString("hex")}.enc`;
  const target = path.resolve(root(), storageKey);
  if (!target.startsWith(root() + path.sep)) throw new Error("Invalid storage path.");
  await mkdir(path.dirname(target), { recursive: true });
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", encryptionKey(), iv);
  const clear = Buffer.from(await file.arrayBuffer());
  const encrypted = Buffer.concat([cipher.update(clear), cipher.final()]);
  await writeFile(target, Buffer.concat([iv, cipher.getAuthTag(), encrypted]), { flag: "wx" });
  return { storageKey, sizeBytes: file.size, mimeType: file.type, originalName: path.basename(file.name).slice(0, 180) };
}

export async function readPrivateFile(storageKey: string) {
  const target = path.resolve(root(), storageKey);
  if (!target.startsWith(root() + path.sep)) throw new Error("Invalid storage path.");
  const payload = await readFile(target);
  const iv = payload.subarray(0, 12);
  const tag = payload.subarray(12, 28);
  const decipher = createDecipheriv("aes-256-gcm", encryptionKey(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(payload.subarray(28)), decipher.final()]);
}

export function signedDocumentToken(documentId: string, expiresAt: number) {
  const message = `${documentId}.${expiresAt}`;
  const signature = createHmac("sha256", process.env.SESSION_SECRET ?? "unsafe-development-key").update(message).digest("base64url");
  return `${expiresAt}.${signature}`;
}

export function verifyDocumentToken(documentId: string, token: string) {
  const [expires, signature] = token.split(".");
  if (!expires || !signature || Number(expires) < Date.now()) return false;
  const expected = signedDocumentToken(documentId, Number(expires)).split(".")[1];
  return signature.length === expected.length && timingSafeEqual(Buffer.from(signature), Buffer.from(expected));
}
