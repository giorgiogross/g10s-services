import { describe, expect, it, vi } from "vitest";
import { CONFIRM_TEMPLATE_ALIAS, postmarkMailer } from "./postmark";

const ok = () => vi.fn<typeof fetch>(async () => new Response("{}", { status: 200 }));
const sentBy = (fetcher: ReturnType<typeof ok>) => {
  const init = fetcher.mock.calls[0]![1]!;
  return { headers: init.headers as Record<string, string>, body: JSON.parse(String(init.body)) };
};

describe("postmarkMailer", () => {
  it("sends a drop its own template with the link and the name of the list", async () => {
    const fetcher = ok();
    const mailer = postmarkMailer({ POSTMARK_TX_SMTP_API_KEY: "site-token", POSTMARK_SENDER_EMAIL: "hello@g10s.example" }, fetcher);
    await mailer.sendConfirm("ada@example.com", "https://site.example/api/waitlist/confirm?token=t", "margat");
    expect(fetcher.mock.calls[0]![0]).toBe("https://api.postmarkapp.com/email/withTemplate");
    const { headers, body } = sentBy(fetcher);
    expect(headers["X-Postmark-Server-Token"]).toBe("site-token");
    expect(body).toMatchObject({
      From: "hello@g10s.example",
      To: "ada@example.com",
      TemplateAlias: "g10s-waitlist-confirm-margat",
      TemplateModel: { confirm_url: "https://site.example/api/waitlist/confirm?token=t", list_name: "margat" },
      MessageStream: "outbound",
    });
  });

  it("sends the general list the g10s template and names the list g10s", async () => {
    const fetcher = ok();
    await postmarkMailer({ POSTMARK_TX_SMTP_API_KEY: "t", POSTMARK_SENDER_EMAIL: "hello@g10s.example" }, fetcher).sendConfirm("ada@example.com", "https://x.example/c");
    expect(sentBy(fetcher).body).toMatchObject({ TemplateAlias: CONFIRM_TEMPLATE_ALIAS, TemplateModel: { list_name: "g10s" } });
  });

  it("uses the template a site names, for every list", async () => {
    const fetcher = ok();
    const env = { POSTMARK_TX_SMTP_API_KEY: "t", POSTMARK_SENDER_EMAIL: "hello@g10s.example", POSTMARK_WAITLIST_TEMPLATE_ALIAS: "another-template" };
    await postmarkMailer(env, fetcher).sendConfirm("ada@example.com", "https://x.example/c", "margat");
    expect(sentBy(fetcher).body.TemplateAlias).toBe("another-template");
  });

  it("on a site that sends another brand's mail, uses the g10s sender and the g10s Postmark server named beside its own", async () => {
    const fetcher = ok();
    const mailer = postmarkMailer(
      {
        POSTMARK_TX_SMTP_API_KEY: "other-brand-token",
        POSTMARK_SENDER_EMAIL: "hello@other-brand.example",
        WAITLIST_POSTMARK_API_KEY: "g10s-token",
        WAITLIST_SENDER_EMAIL: "hello@g10s.example",
      },
      fetcher,
    );
    await mailer.sendConfirm("ada@example.com", "https://x.example/c", "margat");
    const { headers, body } = sentBy(fetcher);
    expect(headers["X-Postmark-Server-Token"]).toBe("g10s-token");
    expect(body.From).toBe("hello@g10s.example");
  });

  it("refuses to start without a token or a sender, and fails on Postmark's refusal", async () => {
    expect(() => postmarkMailer({ POSTMARK_SENDER_EMAIL: "hello@g10s.example" })).toThrow(/required/);
    expect(() => postmarkMailer({ POSTMARK_TX_SMTP_API_KEY: "t" })).toThrow(/required/);
    const refused = vi.fn<typeof fetch>(async () => new Response('{"Message":"no such template"}', { status: 422 }));
    const mailer = postmarkMailer({ POSTMARK_TX_SMTP_API_KEY: "t", POSTMARK_SENDER_EMAIL: "hello@g10s.example" }, refused);
    await expect(mailer.sendConfirm("ada@example.com", "https://x.example/c")).rejects.toThrow("Postmark 422");
  });
});
