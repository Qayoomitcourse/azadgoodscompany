import { describe, expect, it } from "vitest";
import { addDays, bucketOf, periodsBetween, quickRanges, weekStart } from "../lib/periods";

describe("periods", () => {
  it("weeks run Monday to Sunday", () => {
    expect(weekStart("2026-12-05")).toBe("2026-11-30"); // a Saturday
    expect(weekStart("2026-11-30")).toBe("2026-11-30"); // a Monday
    expect(weekStart("2026-12-06")).toBe("2026-11-30"); // the Sunday
    expect(weekStart("2026-12-07")).toBe("2026-12-07");
  });
  it("labels a week, also across a year end", () => {
    expect(bucketOf("2026-11-04", "week").label).toBe("Week: 02 Nov - 08 Nov 2026");
    expect(bucketOf("2026-12-30", "week").label).toBe("Week: 28 Dec 2026 - 03 Jan 2027");
  });
  it("buckets by day and month", () => {
    expect(bucketOf("2026-11-04", "day").key).toBe("2026-11-04");
    expect(bucketOf("2026-11-04", "month")).toEqual({ key: "2026-11", label: "November 2026" });
  });
  it("lists empty weeks and months too", () => {
    expect(periodsBetween("2026-11-04", "2026-11-20", "week").map((p) => p.key)).toEqual(["2026-11-02", "2026-11-09", "2026-11-16"]);
    expect(periodsBetween("2026-11-20", "2027-01-02", "month").map((p) => p.key)).toEqual(["2026-11", "2026-12", "2027-01"]);
  });
  it("quick ranges", () => {
    const r = quickRanges("2026-12-05");
    expect(r.find((x) => x.label === "Last month")).toMatchObject({ from: "2026-11-01", to: "2026-11-30" });
    expect(quickRanges("2026-01-10").find((x) => x.label === "Last month")).toMatchObject({ from: "2025-12-01", to: "2025-12-31" });
    expect(addDays("2026-03-01", -1)).toBe("2026-02-28");
  });
});
