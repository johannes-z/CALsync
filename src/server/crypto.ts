/** Encrypts short secrets (tokens, feed addresses, login state) with AES-256-GCM. */
export class Vault {
  private constructor(private readonly key: CryptoKey) {}

  static async create(secret: string): Promise<Vault> {
    const bytes = Buffer.from(secret, "base64");
    if (bytes.length !== 32) {
      throw new Error(
        "SECRET_KEY must be 32 bytes in base64. Create one with: openssl rand -base64 32",
      );
    }
    return new Vault(
      await crypto.subtle.importKey("raw", bytes, "AES-GCM", false, [
        "encrypt",
        "decrypt",
      ]),
    );
  }

  async seal(text: string): Promise<string> {
    const iv = crypto.getRandomValues(new Uint8Array(12));
    const data = await crypto.subtle.encrypt(
      { name: "AES-GCM", iv },
      this.key,
      new TextEncoder().encode(text),
    );
    return Buffer.concat([iv, new Uint8Array(data)]).toString("base64url");
  }

  async open(sealed: string): Promise<string> {
    const bytes = Buffer.from(sealed, "base64url");
    const data = await crypto.subtle.decrypt(
      { name: "AES-GCM", iv: bytes.subarray(0, 12) },
      this.key,
      bytes.subarray(12),
    );
    return new TextDecoder().decode(data);
  }
}

export const sha256 = (text: string) =>
  new Bun.CryptoHasher("sha256").update(text).digest("hex");
