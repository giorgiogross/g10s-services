import type { Drop, JoinResponse } from "./contract";

/** The form's four states; `sent` is the "open the link we emailed you" message. */
export type Phase =
  | { name: "idle" }
  | { name: "sending" }
  | { name: "sent"; email: string }
  | { name: "error"; message: string };

export const SUBMIT_FAILED = "Something went wrong. Please try again in a moment.";
export const JOIN_ENDPOINT = "/api/waitlist";

export type JoinInput = { email: string; consent: boolean; drop?: Drop };

/** Sends the form and says what to show next. It never throws: a network failure is an `error` phase. */
export async function submitJoin(
  input: JoinInput,
  endpoint: string = JOIN_ENDPOINT,
  fetcher: typeof fetch = fetch,
): Promise<Phase> {
  try {
    const response = await fetcher(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(input),
    });
    const body = (await response.json()) as JoinResponse;
    if (body.status === "pending") return { name: "sent", email: input.email.trim() };
    return { name: "error", message: body.message || SUBMIT_FAILED };
  } catch {
    return { name: "error", message: SUBMIT_FAILED };
  }
}
