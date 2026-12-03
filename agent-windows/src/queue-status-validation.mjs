const STATUSES = ["pending", "printed", "failed", "cancelled", "uncertain"];

export function validateQueueStatusPayload(payload) {
  if (!payload || typeof payload !== "object" || Array.isArray(payload)) {
    return { valid: false, error: "objeto de resposta ausente" };
  }
  if (payload.read_only !== true || !payload.queue || typeof payload.queue !== "object" || Array.isArray(payload.queue)) {
    return { valid: false, error: "formato de resposta inesperado" };
  }

  let sum = 0;
  for (const status of STATUSES) {
    const count = payload.queue[status];
    if (!Number.isSafeInteger(count) || count < 0) {
      return { valid: false, error: `contagem inválida para ${status}` };
    }
    sum += count;
  }

  if (!Number.isSafeInteger(payload.total) || payload.total < 0 || payload.total !== sum) {
    return { valid: false, error: "total não corresponde à soma das contagens" };
  }
  if (typeof payload.checked_at !== "string" || !Number.isFinite(Date.parse(payload.checked_at))) {
    return { valid: false, error: "data de consulta inválida" };
  }

  return { valid: true };
}
