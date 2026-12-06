import { describe, expect, it } from "vitest";
import type { Drop } from "./contract";
import { JOIN_FAILED, handleConfirm, handleJoin, type WaitlistHttp } from "./http";
import { hashToken, type MailingListStore, type PendingSignup, type Subscriber } from "./service";

function site(options: { drop?: Drop; open?: Drop[]; rows?: (Subscriber & { hash: string })[]; failing?: boolean } = {}) {
  const saved: PendingSignup[] = [];
  const sent: { email: string; url: string; drop?: Drop }[] = [];
  const confirmed: string[] = [];
  const logged: string[] = [];
  const store: MailingListStore = {
    find: async () => null,
    findByTokenHash: async (hash) => (options.rows ?? []).find((row) => row.hash === hash) ?? null,
    findEntry: async () => null,
    savePending: async (signup) => {
      if (options.failing) throw new Error("database is down");
      saved.push(signup);
    },
    markConfirmed: async (id) => void confirmed.push(id),
  };
  const deps: WaitlistHttp = {
    store: () => store,
    mailer: () => ({
      sendConfirm: async (email, url, drop) => void sent.push({ email, url, ...(drop ? { drop } : {}) }),
    }),
    baseUrl: () => "https://site.example",
    confirmedPath: "/confirmed",
    log: (message) => void logged.push(message),
    ...(options.drop ? { drop: options.drop } : {}),
    ...(options.open ? { open: options.open } : {}),
  };
  return { deps, saved, sent, confirmed, logged };
}

const post = (body: unknown) =>
  new Request("https://site.example/api/waitlist", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: typeof body === "string" ? body : JSON.stringify(body),
  });

describe("handleJoin", () => {
  it("stores the signup, emails the link on the site's own address and answers pending", async () => {
    const s = site();
    const response = await handleJoin(post({ email: "Ada@Example.com", consent: true }), s.deps);
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ status: "pending" });
    expect(response.headers.get("cache-control")).toBe("no-store");
    expect(s.saved.map((row) => [row.campaign, row.email])).toEqual([["g10s-waitlist", "ada@example.com"]]);
    expect(s.sent).toHaveLength(1);
    expect(s.sent[0]?.url.startsWith("https://site.example/api/waitlist/confirm?token=")).toBe(true);
  });

  it("refuses a body that is not a valid signup, with the reason", async () => {
    const s = site();
    for (const body of ["not json", { email: "nope", consent: true }, { email: "ada@example.com", consent: false }]) {
      const response = await handleJoin(post(body), s.deps);
      expect(response.status).toBe(400);
      expect((await response.json()).status).toBe("error");
    }
    expect(s.saved).toEqual([]);
  });

  it("takes a drop on a general site only when the site opened it", async () => {
    const s = site({ open: ["margat"] });
    await handleJoin(post({ email: "ada@example.com", consent: true, drop: "margat" }), s.deps);
    await handleJoin(post({ email: "bob@example.com", consent: true }), s.deps);
    expect(s.saved.map((row) => row.campaign)).toEqual(["margat", "g10s-waitlist"]);
    expect(s.sent[0]?.drop).toBe("margat");
    // A general site that names no drop writes the general list alone: a drop's list is not reachable through it.
    const closed = site();
    const response = await handleJoin(post({ email: "ada@example.com", consent: true, drop: "margat" }), closed.deps);
    expect(response.status).toBe(400);
    expect(closed.saved).toEqual([]);
    expect(closed.sent).toEqual([]);
  });

  it("puts every signup of a one-drop site on its drop and refuses another list", async () => {
    const s = site({ drop: "margat" });
    await handleJoin(post({ email: "ada@example.com", consent: true }), s.deps);
    await handleJoin(post({ email: "bob@example.com", consent: true, drop: "margat" }), s.deps);
    expect(s.saved.map((row) => row.campaign)).toEqual(["margat", "margat"]);
    // The contract knows one drop today, so "another list" is checked through a widened drop.
    const other = site({ drop: "other" as Drop });
    const response = await handleJoin(post({ email: "ada@example.com", consent: true, drop: "margat" }), other.deps);
    expect(response.status).toBe(400);
    expect(other.saved).toEqual([]);
  });

  it("answers 502 without the cause when the store or the mailer fails, and logs it", async () => {
    const s = site({ failing: true });
    const response = await handleJoin(post({ email: "ada@example.com", consent: true }), s.deps);
    expect(response.status).toBe(502);
    expect(await response.json()).toEqual({ status: "error", message: JOIN_FAILED });
    expect(s.logged).toEqual(["waitlist signup failed"]);
  });
});

describe("handleConfirm", () => {
  const row = { id: "7", hash: hashToken("tok"), confirmed: false, confirm_sent_at: null, confirm_expires_at: "2999-01-01T00:00:00Z" };
  const get = (query: string) => new Request(`https://internal.example/api/waitlist/confirm${query}`);

  it("confirms a valid link and sends the browser to the outcome page on the site's address", async () => {
    const s = site({ rows: [row] });
    const response = await handleConfirm(get("?token=tok"), s.deps);
    expect(response.status).toBe(303);
    expect(response.headers.get("location")).toBe("https://site.example/confirmed?status=confirmed");
    expect(s.confirmed).toEqual(["7"]);
  });

  it("says invalid for an unknown or missing token and error when the store fails", async () => {
    const s = site({ rows: [row] });
    expect((await handleConfirm(get("?token=other"), s.deps)).headers.get("location")).toBe("https://site.example/confirmed?status=invalid");
    expect((await handleConfirm(get(""), s.deps)).headers.get("location")).toBe("https://site.example/confirmed?status=invalid");
    const broken: WaitlistHttp = { ...s.deps, store: () => { throw new Error("no environment"); } };
    expect((await handleConfirm(get("?token=tok"), broken)).headers.get("location")).toBe("https://site.example/confirmed?status=error");
    expect(s.logged).toEqual(["waitlist confirm failed"]);
  });
});
