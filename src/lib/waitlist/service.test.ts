import { describe, expect, it } from "vitest";
import { GENERAL_LIST, type Drop } from "./contract";
import {
  LINK_TTL_MS,
  confirmEmail,
  hashToken,
  joinWaitlist,
  waitlistStanding,
  type MailingListStore,
  type PendingSignup,
  type Subscriber,
} from "./service";

type Row = Subscriber & { email: string; hash?: string; campaign?: string; decision?: unknown };

function fakes(rows: Row[] = []) {
  const saved: PendingSignup[] = [];
  const sent: { email: string; url: string; drop?: Drop }[] = [];
  const confirmed: string[] = [];
  const on = (campaign: string, email: string) =>
    rows.find((r) => (r.campaign ?? GENERAL_LIST) === campaign && r.email === email) ?? null;
  const store: MailingListStore = {
    find: async (campaign, email) => on(campaign, email),
    findByTokenHash: async (hash) => rows.find((r) => r.hash === hash) ?? null,
    findEntry: async (campaign, email) => {
      const row = on(campaign, email);
      return row ? { confirmed: row.confirmed, decision: row.decision ?? null } : null;
    },
    savePending: async (signup) => void saved.push(signup),
    markConfirmed: async (id) => void confirmed.push(id),
  };
  const mailer = {
    sendConfirm: async (email: string, url: string, drop?: Drop) =>
      void sent.push({ email, url, ...(drop ? { drop } : {}) }),
  };
  return { store, mailer, saved, sent, confirmed };
}

const now = new Date("2026-11-08T12:00:00Z");
const input = { email: "ada@example.com", consent: true as const };

describe("joinWaitlist", () => {
  it("sends again on the next try when the mail could not be sent, instead of holding the address for a minute", async () => {
    const rows: Row[] = [];
    const f = fakes(rows);
    let fail = true;
    const mailer = {
      sendConfirm: async (email: string, url: string) => {
        if (fail) throw new Error("Postmark 422");
        f.sent.push({ email, url });
      },
    };
    const store: MailingListStore = {
      ...f.store,
      savePending: async (signup) => {
        rows.splice(0, rows.length, { id: "1", confirmed: false, email: signup.email, confirm_sent_at: signup.confirm_sent_at, confirm_expires_at: signup.confirm_expires_at });
      },
    };
    const deps = { store, mailer, now: () => now, token: () => "tok" };
    await expect(joinWaitlist(input, "https://g10s.xyz", deps)).rejects.toThrow("Postmark 422");
    expect(rows[0]?.confirm_sent_at).toBeNull();
    fail = false;
    await joinWaitlist(input, "https://g10s.xyz", deps);
    expect(f.sent).toHaveLength(1);
    expect(rows[0]?.confirm_sent_at).toBe(now.toISOString());
  });

  it("stores the address unconfirmed with a hashed 48-hour token and emails the link", async () => {
    const f = fakes();
    await joinWaitlist(input, "https://g10s.xyz", { ...f, now: () => now, token: () => "tok" });
    expect(f.saved).toEqual([
      {
        campaign: GENERAL_LIST,
        email: "ada@example.com",
        marketing_consent: true,
        consent_at: now.toISOString(),
        confirm_token_hash: hashToken("tok"),
        confirm_expires_at: new Date(now.getTime() + LINK_TTL_MS).toISOString(),
        confirm_sent_at: now.toISOString(),
      },
    ]);
    expect(f.saved[0]?.confirm_token_hash).not.toBe("tok");
    expect(f.sent).toEqual([{ email: "ada@example.com", url: "https://g10s.xyz/api/waitlist/confirm?token=tok" }]);
  });

  it("sends nothing to an address that is already confirmed", async () => {
    const f = fakes([
      { id: "1", email: "ada@example.com", confirmed: true, confirm_sent_at: null, confirm_expires_at: null },
    ]);
    await joinWaitlist(input, "https://g10s.xyz", { ...f, now: () => now });
    expect(f.saved).toEqual([]);
    expect(f.sent).toEqual([]);
  });

  it("sends at most one link a minute", async () => {
    const recent = new Date(now.getTime() - 30_000).toISOString();
    const f = fakes([
      { id: "1", email: "ada@example.com", confirmed: false, confirm_sent_at: recent, confirm_expires_at: null },
    ]);
    await joinWaitlist(input, "https://g10s.xyz", { ...f, now: () => now });
    expect(f.sent).toEqual([]);
  });

  it("sends a fresh link after the minute is over", async () => {
    const old = new Date(now.getTime() - 120_000).toISOString();
    const f = fakes([
      { id: "1", email: "ada@example.com", confirmed: false, confirm_sent_at: old, confirm_expires_at: old },
    ]);
    await joinWaitlist(input, "https://g10s.xyz", { ...f, now: () => now, token: () => "new" });
    expect(f.sent.map((s) => s.url)).toEqual(["https://g10s.xyz/api/waitlist/confirm?token=new"]);
  });

  it("puts a signup for a drop on that drop's list and tells the mailer which", async () => {
    const f = fakes();
    await joinWaitlist({ ...input, drop: "margat" }, "https://margat.g10s.xyz", { ...f, now: () => now, token: () => "tok" });
    expect(f.saved.map((s) => s.campaign)).toEqual(["margat"]);
    expect(f.sent).toEqual([
      { email: "ada@example.com", url: "https://margat.g10s.xyz/api/waitlist/confirm?token=tok", drop: "margat" },
    ]);
  });

  it("keeps the lists apart: confirmed on the general list still gets a link for a drop", async () => {
    const f = fakes([
      { id: "1", email: "ada@example.com", confirmed: true, confirm_sent_at: null, confirm_expires_at: null },
    ]);
    await joinWaitlist({ ...input, drop: "margat" }, "https://margat.g10s.xyz", { ...f, now: () => now });
    expect(f.saved.map((s) => s.campaign)).toEqual(["margat"]);
    expect(f.sent).toHaveLength(1);
  });
});

describe("waitlistStanding", () => {
  const row = (extra: Partial<Row>): Row => ({
    id: "1",
    email: "ada@example.com",
    campaign: "margat",
    confirmed: false,
    confirm_sent_at: null,
    confirm_expires_at: null,
    ...extra,
  });
  const standing = (rows: Row[], email = "ada@example.com") =>
    waitlistStanding(email, "margat", { store: fakes(rows).store });

  it("says none for an address that is not on the list", async () => {
    expect(await standing([])).toBe("none");
    expect(await standing([row({ campaign: GENERAL_LIST })])).toBe("none");
  });

  it("says unconfirmed until the link is opened, then waiting", async () => {
    expect(await standing([row({})])).toBe("unconfirmed");
    expect(await standing([row({ confirmed: true })])).toBe("waiting");
  });

  it("says invited only for a decision that invites, confirmed or not", async () => {
    expect(await standing([row({ decision: { invited: true, cohort: "first-ten" } })])).toBe("invited");
    expect(await standing([row({ confirmed: true, decision: { invited: true } })])).toBe("invited");
    expect(await standing([row({ confirmed: true, decision: { invited: false } })])).toBe("waiting");
    expect(await standing([row({ confirmed: true, decision: { note: "later" } })])).toBe("waiting");
    expect(await standing([row({ confirmed: true, decision: "yes" })])).toBe("waiting");
  });

  it("compares the address as the signup stored it and reads the general list without a drop", async () => {
    expect(await standing([row({ confirmed: true })], "  Ada@Example.COM ")).toBe("waiting");
    const general = fakes([row({ campaign: GENERAL_LIST, confirmed: true })]).store;
    expect(await waitlistStanding("ada@example.com", undefined, { store: general })).toBe("waiting");
  });
});

describe("confirmEmail", () => {
  const pending = (expires: string) => ({
    id: "7",
    email: "ada@example.com",
    hash: hashToken("tok"),
    confirmed: false,
    confirm_sent_at: now.toISOString(),
    confirm_expires_at: expires,
  });

  it("sets the confirmed flag for a valid link", async () => {
    const f = fakes([pending(new Date(now.getTime() + 1000).toISOString())]);
    expect(await confirmEmail("tok", { store: f.store, now: () => now })).toBe("confirmed");
    expect(f.confirmed).toEqual(["7"]);
  });

  it("refuses an expired link", async () => {
    const f = fakes([pending(new Date(now.getTime() - 1000).toISOString())]);
    expect(await confirmEmail("tok", { store: f.store, now: () => now })).toBe("expired");
    expect(f.confirmed).toEqual([]);
  });

  it("refuses an unknown or missing token", async () => {
    const f = fakes([pending(new Date(now.getTime() + 1000).toISOString())]);
    expect(await confirmEmail("other", { store: f.store, now: () => now })).toBe("invalid");
    expect(await confirmEmail(null, { store: f.store, now: () => now })).toBe("invalid");
  });

  it("still says confirmed when a used link is opened again", async () => {
    const f = fakes([{ ...pending(new Date(now.getTime() - 1000).toISOString()), confirmed: true }]);
    expect(await confirmEmail("tok", { store: f.store, now: () => now })).toBe("confirmed");
    expect(f.confirmed).toEqual([]);
  });
});
