import { describe, expect, it } from "vitest";
import {
  formatPhone,
  hasPhoneShape,
  isSamePhone,
  isValidPhone,
  phoneToApi,
  sanitizePhone,
} from "./phone";

describe("sanitizePhone", () => {
  it("keeps digits, spaces and a leading plus only", () => {
    expect(sanitizePhone("+222 22a-41+18")).toBe("+222 224118");
  });
});

describe("isValidPhone", () => {
  it("accepts a local number with or without the country code", () => {
    expect(isValidPhone("22334455")).toBe(true);
    expect(isValidPhone("+222 22 33 44 55")).toBe(true);
    expect(isValidPhone("22233445")).toBe(true);
  });

  it("rejects a number with the wrong length", () => {
    expect(isValidPhone("2233445")).toBe(false);
    expect(isValidPhone("+222 22 33 44 556")).toBe(false);
  });

  it("accepts only a local number starting with 2, 3 or 4", () => {
    expect(isValidPhone("32334455")).toBe(true);
    expect(isValidPhone("222 42334455")).toBe(true);
    expect(isValidPhone("52334455")).toBe(false);
    expect(isValidPhone("+222 12 33 44 55")).toBe(false);
  });

  it("rejects another country code", () => {
    expect(isValidPhone("00222 22 33 44 55")).toBe(false);
    expect(isValidPhone("+221 22 33 44 55")).toBe(false);
  });
});

describe("hasPhoneShape", () => {
  it("accepts any 8-digit local number, whatever its first digit", () => {
    expect(hasPhoneShape("52334455")).toBe(true);
    expect(hasPhoneShape("+222 12 33 44 55")).toBe(true);
    expect(hasPhoneShape("2233445")).toBe(false);
  });
});

describe("isSamePhone", () => {
  it("matches the same number written with or without the country code", () => {
    expect(isSamePhone("+222 22 41 18 30", "22411830")).toBe(true);
  });

  it("tells different numbers apart", () => {
    expect(isSamePhone("+222 22 41 18 30", "+222 22 41 18 31")).toBe(false);
  });
});

describe("formatPhone", () => {
  it("writes every valid number in the same +222 XX XX XX XX form", () => {
    expect(formatPhone("22411830")).toBe("+222 22 41 18 30");
    expect(formatPhone("+22222411830")).toBe("+222 22 41 18 30");
    expect(formatPhone("+222 22 41 18 30")).toBe("+222 22 41 18 30");
  });

  it("leaves a missing or unusual number as it is", () => {
    expect(formatPhone("")).toBe("");
    expect(formatPhone("123")).toBe("123");
  });
});

describe("phoneToApi", () => {
  it("sends every number to the backend without spaces", () => {
    expect(phoneToApi("22411830")).toBe("+22222411830");
    expect(phoneToApi("+222 22 41 18 30")).toBe("+22222411830");
  });
});
