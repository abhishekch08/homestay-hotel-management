import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";

function key() {
  const source = process.env.CONNECTOR_ENCRYPTION_KEY || process.env.SESSION_SECRET;
  if (!source || source.startsWith("replace-with") || source.length < 32) {
    throw new Error("Set CONNECTOR_ENCRYPTION_KEY to a private value of at least 32 characters before linking a feed.");
  }
  return createHash("sha256").update(source).digest();
}

export function encryptConnectorConfig(value: object) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", key(), iv);
  const encrypted = Buffer.concat([cipher.update(JSON.stringify(value), "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return ["v1", iv.toString("base64url"), tag.toString("base64url"), encrypted.toString("base64url")].join(".");
}

export function decryptConnectorConfig<T>(value: string): T {
  const [version, ivValue, tagValue, encryptedValue] = value.split(".");
  if (version !== "v1" || !ivValue || !tagValue || !encryptedValue) throw new Error("The connector configuration is invalid.");
  const decipher = createDecipheriv("aes-256-gcm", key(), Buffer.from(ivValue, "base64url"));
  decipher.setAuthTag(Buffer.from(tagValue, "base64url"));
  return JSON.parse(Buffer.concat([decipher.update(Buffer.from(encryptedValue, "base64url")), decipher.final()]).toString("utf8")) as T;
}
