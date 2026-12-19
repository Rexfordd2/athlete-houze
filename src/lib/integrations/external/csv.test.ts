import { describe, expect, it } from "vitest";
import { headerUnit, normalizeHeader, parseCsv, parseDate, parseNumber } from "./csv";

describe("parseCsv", () => {
  it("reads quoted fields, escaped quotes, CRLF and a BOM", () => {
    const table = parseCsv('\uFEFFName,Note\r\n"Smith, J","said ""hi"""\r\nLee,ok\r\n');
    expect(table.headers).toEqual(["Name", "Note"]);
    expect(table.rows).toEqual([["Smith, J", 'said "hi"'], ["Lee", "ok"]]);
  });

  it("detects semicolon and tab delimiters", () => {
    expect(parseCsv("a;b\n1;2").rows).toEqual([["1", "2"]]);
    expect(parseCsv("a\tb\n1\t2").rows).toEqual([["1", "2"]]);
  });

  it("drops blank lines", () => {
    expect(parseCsv("a,b\n\n1,2\n\n").rows).toEqual([["1", "2"]]);
  });
});

describe("headers and values", () => {
  it("normalizes headers and reads units", () => {
    expect(normalizeHeader("Mean Velocity (m/s)")).toBe("mean velocity");
    expect(headerUnit("Load [kg]")).toBe("kg");
  });

  it("parses numbers strictly", () => {
    expect(parseNumber("1,234.5")).toBe(1234.5);
    expect(parseNumber("12 reps")).toBe(12);
    expect(parseNumber("0.85m/s")).toBe(0.85);
    expect(parseNumber("abc")).toBeNull();
    expect(parseNumber("")).toBeNull();
    expect(parseNumber("1-2")).toBeNull();
  });

  it("parses US, ISO and date-only values", () => {
    expect(parseDate("2026-03-04")).toBe("2026-03-04T12:00:00.000Z");
    expect(parseDate("3/4/2026")?.startsWith("2026-03-04")).toBe(true);
    expect(parseDate("2026-03-04T10:15:00Z")).toBe("2026-03-04T10:15:00.000Z");
    expect(parseDate("not a date")).toBeNull();
  });
});
