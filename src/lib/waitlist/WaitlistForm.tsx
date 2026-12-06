"use client";
import { useId, useState, type FormEvent } from "react";
import type { Drop } from "./contract";
import { JOIN_ENDPOINT, submitJoin, type Phase } from "./form-state";
import "./waitlist.css";

export type WaitlistFormProps = {
  /** The list this form signs up for; without one, the general g10s list. */
  drop?: Drop;
  endpoint?: string;
  submitLabel?: string;
  sendingLabel?: string;
  placeholder?: string;
  /** Absolute links on a site that has no legal pages of its own. */
  termsHref?: string;
  privacyHref?: string;
  defaultEmail?: string;
  /** The button under the field instead of beside it, for a narrow card. */
  stacked?: boolean;
  /**
   * A page with several forms shows the same "check your inbox" on all of them: pass the address the visitor
   * joined with and take it from `onSent`. Left out, each form keeps its own state.
   */
  sentTo?: string | null;
  onSent?: (email: string) => void;
  className?: string;
};

/**
 * The waitlist signup: an email field, the consent checkbox and a button; once sent, the line that asks to open
 * the emailed link. It carries no heading and no card, so each site frames it its own way. Colours, radius and
 * sizes are the custom properties at the top of `waitlist.css`.
 */
export function WaitlistForm({
  drop,
  endpoint = JOIN_ENDPOINT,
  submitLabel = "Join",
  sendingLabel = "Joining…",
  placeholder = "you@example.com",
  termsHref = "/terms",
  privacyHref = "/privacy",
  defaultEmail = "",
  stacked = false,
  sentTo,
  onSent,
  className,
}: WaitlistFormProps) {
  const id = useId();
  const [email, setEmail] = useState(defaultEmail);
  const [consent, setConsent] = useState(false);
  const [phase, setPhase] = useState<Phase>({ name: "idle" });
  const sent = sentTo ?? (phase.name === "sent" ? phase.email : null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (phase.name === "sending") return;
    setPhase({ name: "sending" });
    const next = await submitJoin({ email, consent, ...(drop ? { drop } : {}) }, endpoint);
    setPhase(next);
    if (next.name === "sent") onSent?.(next.email);
  }

  if (sent) {
    return (
      <p role="status" className={["wl-sent", className].filter(Boolean).join(" ")}>
        Almost there. Please confirm your email address: we sent a link to {sent}. It is valid for 48 hours.
      </p>
    );
  }

  return (
    <form onSubmit={submit} className={["wl-form", stacked && "wl-form--stacked", className].filter(Boolean).join(" ")}>
      <label htmlFor={`${id}-email`} className="wl-label">
        Email address
      </label>
      <div className="wl-row">
        <input
          id={`${id}-email`}
          type="email"
          required
          autoComplete="email"
          maxLength={254}
          placeholder={placeholder}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          className="wl-input"
        />
        <button type="submit" disabled={phase.name === "sending"} className="wl-submit">
          {phase.name === "sending" ? sendingLabel : submitLabel}
        </button>
      </div>
      <label className="wl-consent">
        <input type="checkbox" required checked={consent} onChange={(e) => setConsent(e.target.checked)} />
        <span>
          I agree to the <a href={termsHref}>terms</a> and the <a href={privacyHref}>privacy policy</a>, and to
          receive emails from g10s, including news and marketing. Unsubscribe anytime.
        </span>
      </label>
      {phase.name === "error" && (
        <p role="alert" className="wl-error">
          {phase.message}
        </p>
      )}
    </form>
  );
}
