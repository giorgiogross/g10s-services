import { useId, useState } from "react";
import { WaitlistForm } from "../../lib/waitlist/WaitlistForm";

type CardProps = { sentTo: string | null; onSent: (email: string) => void; onClose?: () => void };

function WaitlistCard({ sentTo, onSent, onClose }: CardProps) {
  const id = useId();
  // Once the confirmation mail is on its way the card says only that (the form's own words), so nobody overlooks it.
  const sent = sentTo !== null;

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
      <WaitlistForm className="ph-card__body" sentTo={sentTo} onSent={onSent} />
    </section>
  );
}

/**
 * Desktop: a half-transparent card in the lower right, fully visible on hover or focus, above the logo.
 * Mobile: an underlined "Join the waitlist" link near the bottom centre that fades the card in.
 */
export default function Waitlist() {
  const [open, setOpen] = useState(false);
  // Held here, above both cards: the phone's card is taken away when it is closed and must come back as it was left.
  const [sentTo, setSentTo] = useState<string | null>(null);

  return (
    <>
      <div className="ph-waitlist-desktop">
        <WaitlistCard sentTo={sentTo} onSent={setSentTo} />
      </div>

      <div className="ph-waitlist-mobile">
        {open ? (
          <div className="ph-waitlist-mobile__card">
            <WaitlistCard sentTo={sentTo} onSent={setSentTo} onClose={() => setOpen(false)} />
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
