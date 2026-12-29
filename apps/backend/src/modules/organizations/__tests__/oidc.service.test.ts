import { describe, expect, it } from "vitest";
import { decryptOidcSecret, encryptOidcSecret } from "../services/oidc.service";

function base64Url(bytes: Uint8Array) {
  let binary = "";
  for (const byte of bytes) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/g,"");
}

const key = base64Url(Uint8Array.from({length:32},(_,index)=>index+1));
const otherKey = base64Url(Uint8Array.from({length:32},(_,index)=>index+2));

describe("OIDC secret encryption", () => {
  it("encrypts provider credentials and decrypts only with the configured key", async () => {
    const secret = "test-provider-client-secret";
    const encrypted = await encryptOidcSecret(secret,key);
    expect(encrypted).not.toContain(secret);
    expect(await decryptOidcSecret(encrypted,key)).toBe(secret);
    await expect(decryptOidcSecret(encrypted,otherKey)).rejects.toThrow(/cannot be decrypted/i);
  });

  it("rejects malformed encryption keys", async () => {
    await expect(encryptOidcSecret("secret","short-key")).rejects.toThrow(/32 bytes/i);
  });
});
