import { describe, expect, it } from "vitest";
import {
  formatCpfCnpj,
  hasMinCpfCnpjDigits,
  stripCpfCnpj,
} from "@/lib/payments/cpf-cnpj";

describe("cpf-cnpj helpers", () => {
  it("aplica máscara progressiva de CPF (11 dígitos)", () => {
    expect(formatCpfCnpj("123")).toBe("123");
    expect(formatCpfCnpj("1234")).toBe("123.4");
    expect(formatCpfCnpj("1234567")).toBe("123.456.7");
    expect(formatCpfCnpj("1234567890")).toBe("123.456.789-0");
    expect(formatCpfCnpj("12345678901")).toBe("123.456.789-01");
  });

  it("aplica máscara progressiva de CNPJ (12 a 14 dígitos)", () => {
    expect(formatCpfCnpj("123456780001")).toBe("12.345.678/0001");
    expect(formatCpfCnpj("1234567800019")).toBe("12.345.678/0001-9");
    expect(formatCpfCnpj("12345678000195")).toBe("12.345.678/0001-95");
  });

  it("limita a 14 dígitos e remove caracteres não numéricos", () => {
    expect(formatCpfCnpj("12.345.678/0001-95999abc")).toBe(
      "12.345.678/0001-95",
    );
    expect(stripCpfCnpj("123.456.789-01")).toBe("12345678901");
    expect(stripCpfCnpj("12.345.678/0001-95")).toBe("12345678000195");
  });

  it("preserva validação mínima de 11 dígitos", () => {
    expect(hasMinCpfCnpjDigits("123.456.789-0")).toBe(false);
    expect(hasMinCpfCnpjDigits("123.456.789-01")).toBe(true);
    expect(hasMinCpfCnpjDigits("12.345.678/0001-95")).toBe(true);
  });
});
