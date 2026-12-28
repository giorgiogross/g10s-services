import { createHash, randomBytes } from "node:crypto";
import { isInvited, listName, type ConfirmStatus, type Drop, type JoinRequest, type Standing } from "./contract";

export const LINK_TTL_MS = 48 * 60 * 60 * 1000;
/** One confirmation email per address and minute, however often the form is sent. */
export const RESEND_AFTER_MS = 60 * 1000;
/** Path of the emailed link on the site that took the signup. */
export const CONFIRM_PATH = "/api/waitlist/confirm";

export type Subscriber = {
  id: string;
  confirmed: boolean;
  confirm_sent_at: string | null;
  confirm_expires_at: string | null;
};

/** What a site reads to decide about an address: is it confirmed, and what did we decide (`contract.decision`). */
export type Entry = { confirmed: boolean; decision: unknown };

export type PendingSignup = {
  campaign: string;
  email: string;
  marketing_consent: true;
  consent_at: string;
  confirm_token_hash: string;
  confirm_expires_at: string;
  /** Null once the mail could not be sent: the next try sends again instead of waiting out the minute. */
  confirm_sent_at: string | null;
};

export interface MailingListStore {
  find(campaign: string, email: string): Promise<Subscriber | null>;
  findByTokenHash(hash: string): Promise<Subscriber | null>;
  /** Reads the `decision` column, which the signup and confirm paths never touch. */
  findEntry(campaign: string, email: string): Promise<Entry | null>;
  /** Writes the signup's own columns only: a decision already made for the address stays. */
  savePending(signup: PendingSignup): Promise<void>;
  markConfirmed(id: string, at: string): Promise<void>;
}

export interface ConfirmMailer {
  sendConfirm(email: string, confirmUrl: string, drop?: Drop): Promise<void>;
}

export type Deps = {
  store: MailingListStore;
  mailer: ConfirmMailer;
  now?: () => Date;
  token?: () => string;
};

export const hashToken = (token: string) => createHash("sha256").update(token).digest("hex");
const newToken = () => randomBytes(32).toString("base64url");

/**
 * Stores the address unconfirmed on its list and emails a confirmation link (double opt-in). An address that is
 * already confirmed there, or was sent a link within the last minute, gets the same answer and no email.
 */
export async function joinWaitlist(input: JoinRequest, baseUrl: string, deps: Deps): Promise<void> {
  const now = (deps.now ?? (() => new Date()))();
  const campaign = listName(input.drop);
  const existing = await deps.store.find(campaign, input.email);
  if (existing?.confirmed) return;
  if (existing?.confirm_sent_at && now.getTime() - Date.parse(existing.confirm_sent_at) < RESEND_AFTER_MS) return;

  const token = (deps.token ?? newToken)();
  const pending: PendingSignup = {
    campaign,
    email: input.email,
    marketing_consent: true,
    consent_at: now.toISOString(),
    confirm_token_hash: hashToken(token),
    confirm_expires_at: new Date(now.getTime() + LINK_TTL_MS).toISOString(),
    confirm_sent_at: now.toISOString(),
  };
  await deps.store.savePending(pending);
  const url = new URL(CONFIRM_PATH, baseUrl);
  url.searchParams.set("token", token);
  try {
    await deps.mailer.sendConfirm(input.email, url.toString(), input.drop);
  } catch (error) {
    // No mail left. Without this the next try within the minute would be answered "sent" and send nothing.
    await deps.store.savePending({ ...pending, confirm_sent_at: null }).catch(() => undefined);
    throw error;
  }
}

/** Sets the confirmed flag for the address the token was sent to. A second click on a used link still says confirmed. */
export async function confirmEmail(token: string | null, deps: Pick<Deps, "store" | "now">): Promise<ConfirmStatus> {
  if (!token) return "invalid";
  const subscriber = await deps.store.findByTokenHash(hashToken(token));
  if (!subscriber) return "invalid";
  if (subscriber.confirmed) return "confirmed";
  const now = (deps.now ?? (() => new Date()))();
  if (!subscriber.confirm_expires_at || Date.parse(subscriber.confirm_expires_at) < now.getTime()) return "expired";
  await deps.store.markConfirmed(subscriber.id, now.toISOString());
  return "confirmed";
}

/** Where an address stands on one list (`contract.standing`); the address is compared as the signup stored it. */
export async function waitlistStanding(
  email: string,
  of: Drop | undefined,
  deps: Pick<Deps, "store">,
): Promise<Standing> {
  const entry = await deps.store.findEntry(listName(of), email.trim().toLowerCase());
  if (!entry) return "none";
  if (isInvited(entry.decision)) return "invited";
  return entry.confirmed ? "waiting" : "unconfirmed";
}
