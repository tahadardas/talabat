import { describe, expect, it } from "vitest";
import { filterSmartOptions } from "./filterSmartOptions";

const options = [
  { id: "1", label: "شركة الجزيرة للمقاولات" },
  { id: "2", label: "شركة الجزيرة للتجارة والمقاولات" },
  { id: "3", label: "مؤسسة النور" }
];

describe("filterSmartOptions", () => {
  it("returns the first options when the query is empty", () => {
    expect(filterSmartOptions(options, "")).toEqual(options);
  });

  it("matches Arabic text regardless of alef and teh marbuta shapes", () => {
    expect(filterSmartOptions(options, "شركه الجزيره").map((option) => option.id)).toEqual(["1", "2"]);
  });

  it("limits suggestions to fifty rows", () => {
    const many = Array.from({ length: 80 }, (_, index) => ({ id: String(index), label: `زبون ${index}` }));
    expect(filterSmartOptions(many, "زبون")).toHaveLength(50);
  });
});
