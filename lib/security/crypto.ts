import {
  createCipheriv,
  createDecipheriv,
  createHash,
  randomBytes,
} from "node:crypto";

const ALGORITHM = "aes-256-gcm";
const IV_LENGTH = 12;

export class EncryptionConfigError extends Error {
  public readonly status = 503 as const;

  constructor(message: string) {
    super(message);
    this.name = "EncryptionConfigError";
  }
}

function getEncryptionKey(): Buffer {
  const rawSecret = process.env.ENCRYPTION_SECRET?.trim();
  if (
    !rawSecret ||
    rawSecret === "replace-with-a-32-byte-hex-or-utf8-encryption-secret"
  ) {
    throw new EncryptionConfigError(
      "ENCRYPTION_SECRET is not configured. Set a strong secret in your environment.",
    );
  }

  return createHash("sha256").update(rawSecret).digest();
}

/**
 * Encrypts a plaintext secret using AES-256-GCM.
 */
export function encryptSecret(plaintext: string): string {
  const key = getEncryptionKey();
  const iv = randomBytes(IV_LENGTH);
  const cipher = createCipheriv(ALGORITHM, key, iv);

  const encrypted = Buffer.concat([
    cipher.update(plaintext, "utf8"),
    cipher.final(),
  ]);
  const authTag = cipher.getAuthTag();

  return `${iv.toString("hex")}:${authTag.toString("hex")}:${encrypted.toString("hex")}`;
}

/**
 * Decrypts an AES-256-GCM encrypted payload back to plaintext.
 */
export function decryptSecret(ciphertext: string): string {
  const key = getEncryptionKey();
  const parts = ciphertext.split(":");
  const ivHex = parts[0];
  const tagHex = parts[1];
  const dataHex = parts[2];

  if (!ivHex || !tagHex || !dataHex || parts.length !== 3) {
    throw new Error("Malformed encrypted payload.");
  }

  const decipher = createDecipheriv(
    ALGORITHM,
    key,
    Buffer.from(ivHex, "hex"),
  );
  decipher.setAuthTag(Buffer.from(tagHex, "hex"));

  const decrypted = Buffer.concat([
    decipher.update(Buffer.from(dataHex, "hex")),
    decipher.final(),
  ]);

  return decrypted.toString("utf8");
}
