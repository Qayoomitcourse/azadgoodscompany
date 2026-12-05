import { describe, expect, it } from "vitest";
import { rtlRuns, urduNumber, urduWords } from "../lib/urdu";

describe("Urdu amount in words", () => {
  it("reads common amounts", () => {
    expect(urduNumber(5000)).toBe("پانچ ہزار");
    expect(urduNumber(125000)).toBe("ایک لاکھ پچیس ہزار");
    expect(urduNumber(2500)).toBe("دو ہزار پانچ سو");
    expect(urduNumber(10000000)).toBe("ایک کروڑ");
    expect(urduNumber(99)).toBe("ننانوے");
    expect(urduNumber(0)).toBe("صفر");
  });
  it("adds the closing words", () => expect(urduWords(500000)).toBe("پانچ ہزار روپے صرف"));
});

describe("right-to-left runs", () => {
  it("reverses the words of an Urdu run and keeps Latin text as it is", () => {
    expect(rtlRuns("ادائیگی کی رسید")).toEqual([{ ur: true, text: "رسید کی ادائیگی" }]);
    expect(rtlRuns("Sana Ahmed · کرایہ دار")).toEqual([{ ur: false, text: "Sana Ahmed" }, { ur: false, text: "·" }, { ur: true, text: "دار کرایہ" }]);
    expect(rtlRuns("رسید نمبر 0000012").map((r) => r.ur)).toEqual([true, false]);
  });
});
