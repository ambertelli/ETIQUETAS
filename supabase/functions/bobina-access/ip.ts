// Normaliza somente endereços IP literais. Não aceita listas, portas,
// zonas IPv6, nomes DNS ou valores concatenados de cabeçalhos.
export function normalizeClientIp(raw: string | null): string | null {
  if (!raw) return null;
  const value = raw.trim();
  if (!value || value.length > 64 || /[,%\s]/.test(value)) return null;

  // IPv4 estrito: quatro octetos decimais, sem zeros à esquerda.
  if (!value.includes(":")) {
    const parts = value.split(".");
    if (parts.length !== 4) return null;
    const octets: number[] = [];
    for (const part of parts) {
      if (!/^(0|[1-9][0-9]{0,2})$/.test(part)) return null;
      const octet = Number(part);
      if (octet > 255) return null;
      octets.push(octet);
    }
    return octets.join(".");
  }

  // O parser URL do runtime valida e canonicaliza IPv6.
  // Colchetes fornecidos pelo próprio cabeçalho são rejeitados.
  if (value.startsWith("[") || value.endsWith("]") || value.includes("%")) return null;
  try {
    const parsed = new URL(`http://[${value}]/`);
    if (!parsed.hostname.startsWith("[") || parsed.port || parsed.username || parsed.password) return null;
    return parsed.hostname.toLowerCase();
  } catch {
    return null;
  }
}
