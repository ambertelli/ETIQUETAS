import { assertEquals, assertNotEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { hashRateLimitKey } from "./rate_limit.ts";

Deno.test("HMAC é estável para mesmo IP e segredo", async () => {
  const a = await hashRateLimitKey("203.0.113.7", "a".repeat(32));
  const b = await hashRateLimitKey("203.0.113.7", "a".repeat(32));
  assertEquals(a, b);
  assertEquals(a.length, 64);
});

Deno.test("HMAC muda quando o segredo muda", async () => {
  const a = await hashRateLimitKey("203.0.113.7", "a".repeat(32));
  const b = await hashRateLimitKey("203.0.113.7", "b".repeat(32));
  assertNotEquals(a, b);
});

Deno.test("recusa segredo curto", async () => {
  let rejected = false;
  try { await hashRateLimitKey("203.0.113.7", "short"); } catch { rejected = true; }
  assertEquals(rejected, true);
});
