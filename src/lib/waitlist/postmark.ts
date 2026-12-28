import type { Drop } from "./contract";
import { serverEnv, type Env } from "./env";
import type { ConfirmMailer } from "./service";

/** The general list's template on the Postmark server "g10s"; the model takes `confirm_url` and `list_name`. */
export const CONFIRM_TEMPLATE_ALIAS = "g10s-waitlist-confirm";
/**
 * A drop has its own template on the same server, with its own subject and words: `g10s-waitlist-confirm-<drop>`
 * (margat: "Confirm your email for the margat waitlist"). The model is the same.
 */
export const confirmTemplateAlias = (drop?: Drop): string => (drop ? `${CONFIRM_TEMPLATE_ALIAS}-${drop}` : CONFIRM_TEMPLATE_ALIAS);

/**
 * The confirmation email, on every site from the g10s sender through the Postmark server "g10s" (g10s.xyz, with
 * its own DKIM and return path). A site that sends another brand's mail keeps its own Postmark values and names
 * g10s' beside them: `WAITLIST_SENDER_EMAIL` and `WAITLIST_POSTMARK_API_KEY`.
 */
export function postmarkMailer(env: Env = serverEnv(), fetcher: typeof fetch = fetch): ConfirmMailer {
  const token = env.WAITLIST_POSTMARK_API_KEY?.trim() || env.POSTMARK_TX_SMTP_API_KEY?.trim();
  const from = env.WAITLIST_SENDER_EMAIL?.trim() || env.POSTMARK_SENDER_EMAIL?.trim();
  if (!token || !from) throw new Error("POSTMARK_TX_SMTP_API_KEY and POSTMARK_SENDER_EMAIL are required");

  return {
    async sendConfirm(email, confirmUrl, drop) {
      const response = await fetcher("https://api.postmarkapp.com/email/withTemplate", {
        method: "POST",
        signal: AbortSignal.timeout(10_000),
        headers: { "Content-Type": "application/json", Accept: "application/json", "X-Postmark-Server-Token": token },
        body: JSON.stringify({
          From: from,
          To: email,
          TemplateAlias: env.POSTMARK_WAITLIST_TEMPLATE_ALIAS?.trim() || confirmTemplateAlias(drop),
          TemplateModel: { confirm_url: confirmUrl, list_name: drop ?? "g10s" },
          MessageStream: env.POSTMARK_MESSAGE_STREAM?.trim() || "outbound",
          Tag: "g10s-waitlist-confirm",
        }),
      });
      if (!response.ok) throw new Error(`Postmark ${response.status}: ${await response.text()}`);
    },
  };
}
