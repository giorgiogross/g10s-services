import { describe, expect, it, vi } from "vitest";
import { CONFIRM_TEMPLATE_ALIAS, postmarkMailer } from "./postmark";

const ok = () => vi.fn(async (_url: string | URL | Request, _init?: RequestInit) => new Response("{}", { status: 200 }));
const sentBy = (fetcher: ReturnType<typeof ok>) => {
  const init = fetcher.mock.calls[0]![1]!;
  return { headers: init.headers as Record<string, string>, body: JSON.parse(String(init.body)) };
};

describe("postmarkMailer", () => {
  it("sends the g10s template with the link and the name of the list", async () => {
    const fetcher = ok();
    const mailer = postmarkMailer({ POSTMARK_TX_SMTP_API_KEY: "site-token", POSTMARK_SENDER_EMAIL: "hello@g10s.example" }, fetcher);
    await mailer.sendConfirm("ada@example.com", "https://site.example/api/waitlist/confirm?token=t", "margat");
    expect(fetcher.mock.calls[0]![0]).toBe("https://api.postmarkapp.com/email/withTemplate");
    const { headers, body } = sentBy(fetcher);
    expect(headers["X-Postmark-Server-Token"]).toBe("site-token");
    expect(body).toMatchObject({
      From: "hello@g10s.example",
      To: "ada@example.com",
      TemplateAlias: CONFIRM_TEMPLATE_ALIAS,
      TemplateModel: { confirm_url: "https://site.example/api/waitlist/confirm?token=t", list_name: "margat" },
      MessageStream: "outbound",
    });
  });

  it("names the general list g10s", async () => {
    const fetcher = ok();
    await postmarkMailer({ POSTMARK_TX_SMTP_API_KEY: "t", POSTMARK_SENDER_EMAIL: "hello@g10s.example" }, fetcher).sendConfirm("ada@example.com", "https://x.example/c");
    expect(sentBy(fetcher).body.TemplateModel.list_name).toBe("g10s");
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
    const refused = vi.fn(async () => new Response('{"Message":"no such template"}', { status: 422 }));
    const mailer = postmarkMailer({ POSTMARK_TX_SMTP_API_KEY: "t", POSTMARK_SENDER_EMAIL: "hello@g10s.example" }, refused);
    await expect(mailer.sendConfirm("ada@example.com", "https://x.example/c")).rejects.toThrow("Postmark 422");
  });
});
