/** Formatação e sanitização de CPF (11 dígitos) e CNPJ (14 dígitos). */

export function stripCpfCnpj(raw: string): string {
  return raw.replace(/\D/g, "").slice(0, 14);
}

export function formatCpfCnpj(raw: string): string {
  const digits = stripCpfCnpj(raw);
  if (digits.length <= 11) {
    if (digits.length <= 3) return digits;
    if (digits.length <= 6) return `${digits.slice(0, 3)}.${digits.slice(3)}`;
    if (digits.length <= 9) {
      return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6)}`;
    }
    return `${digits.slice(0, 3)}.${digits.slice(3, 6)}.${digits.slice(6, 9)}-${digits.slice(9)}`;
  }

  if (digits.length <= 12) {
    return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8)}`;
  }
  return `${digits.slice(0, 2)}.${digits.slice(2, 5)}.${digits.slice(5, 8)}/${digits.slice(8, 12)}-${digits.slice(12)}`;
}

export function hasMinCpfCnpjDigits(raw: string): boolean {
  return stripCpfCnpj(raw).length >= 11;
}
