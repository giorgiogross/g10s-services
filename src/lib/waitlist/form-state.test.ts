import { describe, expect, it } from "vitest";
import { SUBMIT_FAILED, submitJoin } from "./form-state";

const answer = (body: unknown, status = 200) => async () => Response.json(body, { status });

describe("submitJoin", () => {
  it("posts the form as JSON to the endpoint and says sent with the trimmed address", async () => {
    const calls: { url: string; init: RequestInit | undefined }[] = [];
    const fetcher: typeof fetch = async (url, init) => {
      calls.push({ url: String(url), init });
      return Response.json({ status: "pending" });
    };
    const phase = await submitJoin({ email: " ada@example.com ", consent: true, drop: "margat" }, "/api/waitlist", fetcher);
    expect(phase).toEqual({ name: "sent", email: "ada@example.com" });
    expect(calls).toHaveLength(1);
    expect(calls[0]?.url).toBe("/api/waitlist");
    expect(calls[0]?.init?.method).toBe("POST");
    expect(JSON.parse(String(calls[0]?.init?.body))).toEqual({ email: " ada@example.com ", consent: true, drop: "margat" });
  });

  it("shows the server's message for a refused signup", async () => {
    const phase = await submitJoin({ email: "x", consent: true }, "/api/waitlist", answer({ status: "error", message: "Invalid email" }, 400));
    expect(phase).toEqual({ name: "error", message: "Invalid email" });
  });

  it("says something went wrong when the request or its answer cannot be read", async () => {
    const down: typeof fetch = async () => {
      throw new TypeError("fetch failed");
    };
    const html: typeof fetch = async () => new Response("<html>", { status: 502 });
    for (const fetcher of [down, html, answer({ status: "error" }, 502)]) {
      expect(await submitJoin({ email: "ada@example.com", consent: true }, "/api/waitlist", fetcher)).toEqual({
        name: "error",
        message: SUBMIT_FAILED,
      });
    }
  });
});
