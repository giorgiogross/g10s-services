"use client";
import { useEffect, useId, useRef, useState, type FormEvent } from "react";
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
   * A page with several forms shows the same "Confirm your email" on all of them: pass the address the visitor
   * joined with and take it from `onSent`. Left out, each form keeps its own state.
   */
  sentTo?: string | null;
  onSent?: (email: string) => void;
  className?: string;
};

/**
 * The waitlist signup: an email field, the consent checkbox and a button. Once sent it is one block in the button's
 * colours, "Confirm your email" over the address the mail went to, and nothing else: a signup counts only after
 * the emailed link is opened, so this must not be overlooked. The site's card drops its own heading then (`onSent`)
 * and lets the block reach its edges (waitlist.css). The form carries no heading and no card of its own. Colours,
 * radius and sizes are the custom properties at the top of `waitlist.css`.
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
  // The form that was sent hands its focus to the block: the button that held it is gone, and a screen reader reads
  // the block when it is focused. A form that only mirrors another one (`sentTo`) leaves the focus where it is.
  const block = useRef<HTMLDivElement>(null);
  const own = phase.name === "sent";
  useEffect(() => {
    if (own) block.current?.focus();
  }, [own]);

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
      <div ref={block} tabIndex={-1} role="status" className={["wl-sent", className].filter(Boolean).join(" ")}>
        <p className="wl-sent-title">Confirm your email</p>
        <p className="wl-sent-text">
          We sent a confirmation mail to <span className="wl-sent-email">{sent}</span>
        </p>
      </div>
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
