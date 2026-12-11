// HMAC impede que os hashes persistidos sejam facilmente enumerados
// sem o segredo mantido exclusivamente no ambiente da Edge Function.
export async function hashRateLimitKey(ip: string, secret: string): Promise<string> {
  const secretBytes = new TextEncoder().encode(secret);
  if (secretBytes.length < 32) throw new Error("BOBINA_RATE_LIMIT_HMAC_SECRET deve ter ao menos 32 bytes.");

  const key = await crypto.subtle.importKey(
    "raw",
    secretBytes,
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  const message = new TextEncoder().encode(`bobina-access-lookup-v1|${ip}`);
  const digest = await crypto.subtle.sign("HMAC", key, message);
  return Array.from(new Uint8Array(digest), (byte) => byte.toString(16).padStart(2, "0")).join("");
}
