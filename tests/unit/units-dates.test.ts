import { describe, expect, it } from "vitest";
import { feddanQiratToM2, m2ToFeddan, m2ToFeddanQirat, pricePerTonToPerKg, tonToKg } from "@/core/units";
import { daysBetween, formatDate, parseDate } from "@/core/dates";

describe("units", () => {
  it("converts feddan and qirat", () => {
    expect(feddanQiratToM2(1).toFixed(3)).toBe("4200.833");
    expect(feddanQiratToM2(0, 24).toFixed(3)).toBe("4200.833");
    expect(m2ToFeddan(feddanQiratToM2(228)).toFixed(2)).toBe("228.00");
    const split = m2ToFeddanQirat(feddanQiratToM2(110, 6, 10));
    expect(split.feddan).toBe(110);
    expect(split.qirat).toBe(6);
    expect(split.m2.toFixed(0)).toBe("10");
  });

  it("converts weight and price per ton", () => {
    expect(tonToKg(5).toFixed(0)).toBe("5000");
    expect(pricePerTonToPerKg(3500).toFixed(2)).toBe("3.50");
  });
});

describe("dates", () => {
  it("parses and formats DD/MM/YYYY", () => {
    const d = parseDate("01/10/2026")!;
    expect(d.toISOString()).toBe("2026-10-01T00:00:00.000Z");
    expect(formatDate(d)).toBe("01/10/2026");
    expect(parseDate("31/02/2026")).toBeNull();
    expect(parseDate("2026-11-23")?.toISOString().slice(0, 10)).toBe("2026-11-23");
  });

  it("counts days between dates", () => {
    expect(daysBetween(parseDate("01/10/2026")!, parseDate("01/11/2026")!)).toBe(31);
  });
});
