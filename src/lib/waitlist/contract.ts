import { z } from "zod";

/**
 * A drop is one thing people can queue for on its own: an app cohort, a product, a release. A signup without a drop
 * joins the general g10s list. Add a drop here first; the table takes any name, this list is what the sites accept.
 */
export const DROPS = ["margat"] as const;
export const drop = z.enum(DROPS);
export type Drop = z.infer<typeof drop>;

/** `mailing_list.campaign` of the general g10s list, the signups without a drop. */
export const GENERAL_LIST = "g10s-waitlist";
/** `mailing_list.campaign` of a signup: the drop's name, or the general list. */
export const listName = (of?: Drop): string => of ?? GENERAL_LIST;

/** POST /api/waitlist */
export const joinRequest = z.object({
  email: z.string().trim().toLowerCase().email().max(254),
  consent: z.literal(true, { errorMap: () => ({ message: "Please agree to the terms to join." }) }),
  drop: drop.optional(),
});
export type JoinRequest = z.infer<typeof joinRequest>;

export type JoinResponse = { status: "pending" } | { status: "error"; message: string };

/** Where GET /api/waitlist/confirm sends the browser: `<confirmed page>?status=…` */
export const confirmStatus = z.enum(["confirmed", "expired", "invalid", "error"]);
export type ConfirmStatus = z.infer<typeof confirmStatus>;

/**
 * `mailing_list.decision`: what we decided about one address on one list. Null until we decide. `invited` is the one
 * key every list shares (the address may have what the list is for); a drop adds its own keys next to it.
 */
export const decision = z.object({ invited: z.boolean() }).passthrough();
export type Decision = z.infer<typeof decision>;
export function isInvited(value: unknown): boolean {
  const parsed = decision.safeParse(value);
  return parsed.success && parsed.data.invited;
}

/**
 * Where an address stands on one list: not on it, on it with the emailed link still unopened, on it and waiting, or
 * invited. An invitation counts whether or not the link was opened, so an address can be put on a list by hand.
 */
export const standing = z.enum(["none", "unconfirmed", "waiting", "invited"]);
export type Standing = z.infer<typeof standing>;
