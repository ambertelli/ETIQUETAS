import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { normalizeClientIp } from "./ip.ts";

Deno.test("normaliza IPv4 válido", () => {
  assertEquals(normalizeClientIp("203.0.113.7"), "203.0.113.7");
});

Deno.test("normaliza IPv6 equivalente para uma chave estável", () => {
  assertEquals(normalizeClientIp("2001:0DB8:0:0:0:0:0:1"), "[2001:db8::1]");
  assertEquals(normalizeClientIp("2001:db8::1"), "[2001:db8::1]");
});

Deno.test("rejeita IP ausente, listas, espaços e formatos ambíguos", () => {
  for (const value of [null, "", " 203.0.113.7", "203.0.113.7 ", "203.0.113.1, 198.51.100.2", "203.000.113.1", "256.1.1.1", "host.example", "2001:db8::1%eth0", "[2001:db8::1]"]) {
    assertEquals(normalizeClientIp(value), null, String(value));
  }
});
