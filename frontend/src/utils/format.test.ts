import { describe, expect, it } from "vitest";
import { currency, initials, percent, relativeTime, titleCase } from "./format";

describe("format helpers", () => {
  it("formats euros without decimals", () => {
    expect(currency(123456)).toContain("123,456");
  });

  it("formats probabilities as percentages", () => {
    expect(percent(0.2375)).toBe("23.8%");
    expect(percent(0.2375, 2)).toBe("23.75%");
  });

  it("builds initials from a full name", () => {
    expect(initials("Asha Menon")).toBe("AM");
    expect(initials("Ravi")).toBe("R");
  });

  it("title-cases snake case labels", () => {
    expect(titleCase("high_churn_probability")).toBe("High Churn Probability");
  });

  it("handles missing values", () => {
    expect(currency(null)).toBe("—");
    expect(percent(undefined)).toBe("—");
    expect(relativeTime(null)).toBe("—");
  });
});
