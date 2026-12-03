import test from "node:test";
import assert from "node:assert/strict";
import { validateQueueStatusPayload } from "../src/queue-status-validation.mjs";

const validPayload = () => ({
  read_only: true,
  queue: { pending: 2, printed: 5, failed: 1, cancelled: 0, uncertain: 1 },
  total: 9,
  checked_at: "2026-12-02T19:00:00.000Z",
});

test("aceita resposta agregada consistente", () => {
  assert.deepEqual(validateQueueStatusPayload(validPayload()), { valid: true });
});

test("rejeita resposta que não seja somente leitura", () => {
  const payload = validPayload();
  payload.read_only = false;
  assert.equal(validateQueueStatusPayload(payload).valid, false);
});

test("rejeita contagem negativa ou não inteira", () => {
  const payload = validPayload();
  payload.queue.pending = -1;
  assert.equal(validateQueueStatusPayload(payload).valid, false);
});

test("rejeita total diferente da soma", () => {
  const payload = validPayload();
  payload.total = 8;
  assert.equal(validateQueueStatusPayload(payload).valid, false);
});

test("rejeita data inválida", () => {
  const payload = validPayload();
  payload.checked_at = "não é data";
  assert.equal(validateQueueStatusPayload(payload).valid, false);
});

test("rejeita resposta sem objeto de fila", () => {
  assert.equal(validateQueueStatusPayload({ ...validPayload(), queue: [] }).valid, false);
});
