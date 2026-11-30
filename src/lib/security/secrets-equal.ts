import { timingSafeEqual } from "node:crypto";

/** Compara segredos sem vazar o valor por diferença de tempo no prefixo. */
export function secretsEqual(left: string, right: string): boolean {
  const a = Buffer.from(left);
  const b = Buffer.from(right);
  if (a.length !== b.length) {
    timingSafeEqual(a, a);
    return false;
  }
  return timingSafeEqual(a, b);
}
