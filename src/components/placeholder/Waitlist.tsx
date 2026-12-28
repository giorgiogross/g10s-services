import { useId, useState } from "react";
import { WaitlistForm } from "../../lib/waitlist/WaitlistForm";

function WaitlistCard({ onClose }: { onClose?: () => void }) {
  const id = useId();
  // Once the confirmation mail is on its way the card says only that (the form's own words), so nobody overlooks it.
  const [sent, setSent] = useState(false);

  return (
    <section aria-labelledby={sent ? undefined : `${id}-title`} aria-label={sent ? "Waitlist" : undefined} className="ph-card">
      {onClose && (
        <button type="button" onClick={onClose} aria-label="Close" className="ph-card__close">
          ×
        </button>
      )}
      {!sent && (
        <>
          <h2 id={`${id}-title`} className="ph-card__title">
            We are still waking up
          </h2>
          <p className="ph-card__caption">Join the waitlist when we are ready</p>
        </>
      )}
      <WaitlistForm className="ph-card__body" onSent={() => setSent(true)} />
    </section>
  );
}

/**
 * Desktop: a half-transparent card in the lower right, fully visible on hover or focus, above the logo.
 * Mobile: an underlined "Join the waitlist" link near the bottom centre that fades the card in.
 */
export default function Waitlist() {
  const [open, setOpen] = useState(false);

  return (
    <>
      <div className="ph-waitlist-desktop">
        <WaitlistCard />
      </div>

      <div className="ph-waitlist-mobile">
        {open ? (
          <div className="ph-waitlist-mobile__card">
            <WaitlistCard onClose={() => setOpen(false)} />
          </div>
        ) : (
          <button type="button" onClick={() => setOpen(true)} className="ph-waitlist-mobile__open">
            Join the waitlist
          </button>
        )}
      </div>
    </>
  );
}
