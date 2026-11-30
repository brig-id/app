import { describe, expect, it } from "vitest";
import { HUES, hueAt, hueOf, hueOfIdentity, nextHue } from "./hues";

describe("hues", () => {
  it("go round the six colours in order", () => {
    expect(HUES.map((_, i) => hueAt(i))).toEqual([...HUES]);
    expect(hueAt(6)).toBe("amber");
    expect(hueAt(-1)).toBe("green");
  });
  it("follow an identity's place among the account's", () => {
    expect(hueOf(["a", "b", "c"], "c")).toBe("rose");
    expect(hueOf(["a"], "unknown")).toBe("amber");
  });

  it("draws an identity in its own colour, else the one of its position", () => {
    expect(hueOfIdentity({ color: "violet" }, 0)).toBe("violet");
    expect(hueOfIdentity({ color: "plaid" }, 1)).toBe("coral");
    expect(hueOfIdentity({}, 2)).toBe("rose");
    expect(nextHue(6)).toBe("amber");
  });
});
