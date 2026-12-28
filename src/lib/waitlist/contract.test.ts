import { describe, expect, it } from "vitest";
import { GENERAL_LIST, isInvited, joinRequest, listName } from "./contract";

describe("joinRequest", () => {
  it("normalises the address", () => {
    expect(joinRequest.parse({ email: "  Ada@Example.COM ", consent: true })).toEqual({
      email: "ada@example.com",
      consent: true,
    });
  });

  it("requires consent and a valid address", () => {
    expect(joinRequest.safeParse({ email: "ada@example.com", consent: false }).success).toBe(false);
    expect(joinRequest.safeParse({ email: "ada@example.com" }).success).toBe(false);
    expect(joinRequest.safeParse({ email: "not-an-email", consent: true }).success).toBe(false);
  });

  it("takes a known drop and refuses an unknown one", () => {
    expect(joinRequest.parse({ email: "ada@example.com", consent: true, drop: "margat" }).drop).toBe("margat");
    expect(joinRequest.safeParse({ email: "ada@example.com", consent: true, drop: "nope" }).success).toBe(false);
  });
});

describe("listName", () => {
  it("is the drop's name, or the general list without one", () => {
    expect(listName("margat")).toBe("margat");
    expect(listName()).toBe(GENERAL_LIST);
    expect(GENERAL_LIST).toBe("g10s-waitlist");
  });
});

describe("isInvited", () => {
  it("is true only for a decision whose invited key is true", () => {
    expect(isInvited({ invited: true })).toBe(true);
    expect(isInvited({ invited: true, cohort: "first-ten" })).toBe(true);
    for (const value of [null, undefined, {}, { invited: false }, { invited: "true" }, "invited", true, []]) {
      expect(isInvited(value)).toBe(false);
    }
  });
});
