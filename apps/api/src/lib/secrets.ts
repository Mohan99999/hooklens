import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

export const generateSigningSecret = () => `whsec_${randomBytes(32).toString("base64url")}`;

/**
 * AES-256-GCM: encrypts and detects tampering. `context` (the endpoint id) is not stored in the
 * output but must match on decryption, so a value copied onto another row will not open.
 */
export function encryptSecret(plain: string, keyHex: string, context: string) {
  const iv = randomBytes(12); // must never repeat for the same key
  const cipher = createCipheriv("aes-256-gcm", Buffer.from(keyHex, "hex"), iv);
  cipher.setAAD(Buffer.from(context));
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  return ["v1", iv, cipher.getAuthTag(), data]
    .map((part) => (typeof part === "string" ? part : part.toString("base64url")))
    .join(".");
}

export function decryptSecret(stored: string, keyHex: string, context: string) {
  const [version, iv, tag, data] = stored.split(".");
  if (version !== "v1" || !iv || !tag || !data) throw new Error("Unknown secret format");
  const decipher = createDecipheriv("aes-256-gcm", Buffer.from(keyHex, "hex"), Buffer.from(iv, "base64url"), {
    authTagLength: 16,
  });
  decipher.setAAD(Buffer.from(context));
  decipher.setAuthTag(Buffer.from(tag, "base64url"));
  return Buffer.concat([decipher.update(Buffer.from(data, "base64url")), decipher.final()]).toString("utf8");
}
