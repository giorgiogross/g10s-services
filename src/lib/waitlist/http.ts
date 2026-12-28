import { joinRequest, type ConfirmStatus, type Drop, type JoinResponse } from "./contract";
import { confirmEmail, joinWaitlist, type ConfirmMailer, type MailingListStore } from "./service";

/**
 * The two waitlist routes as plain `Request` to `Response` functions, so an Astro endpoint and a Next route handler
 * are both one line around them. `store` and `mailer` are built per request: they read the environment.
 */
export type WaitlistHttp = {
  store: () => MailingListStore;
  mailer: () => ConfirmMailer;
  /** Base of the emailed link and of the page it ends on. */
  baseUrl: (request: Request) => string;
  /** The page that shows the outcome, as `<confirmedPath>?status=…`. */
  confirmedPath: string;
  /** A site that takes signups for one drop only: a request without a drop joins it, one for another is refused. */
  drop?: Drop;
  /**
   * On a site without `drop`: the drops it takes signups for beside the general list. None unless named here, so
   * a drop's list is written only through the sites that offer it (each with its own limits).
   */
  open?: readonly Drop[];
  log?: (message: string, error: unknown) => void;
};

export const JOIN_FAILED = "Something went wrong. Please try again in a moment.";
const json = (body: JoinResponse, status = 200) =>
  Response.json(body, { status, headers: { "Cache-Control": "no-store" } });
const report = (deps: Pick<WaitlistHttp, "log">, message: string, error: unknown) =>
  (deps.log ?? ((text, cause) => console.error(text, cause)))(message, error);

/** POST: stores the address unconfirmed and emails the confirm link. The answer never says whether it was known. */
export async function handleJoin(request: Request, deps: WaitlistHttp): Promise<Response> {
  const parsed = joinRequest.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return json({ status: "error", message: parsed.error.issues[0]?.message ?? "Please check your email address." }, 400);
  }
  const { drop: asked, ...rest } = parsed.data;
  if (asked && (deps.drop ? asked !== deps.drop : !deps.open?.includes(asked))) {
    return json({ status: "error", message: "This list is not open here." }, 400);
  }
  const list = deps.drop ?? asked;
  try {
    await joinWaitlist({ ...rest, ...(list ? { drop: list } : {}) }, deps.baseUrl(request), {
      store: deps.store(),
      mailer: deps.mailer(),
    });
    return json({ status: "pending" });
  } catch (error) {
    report(deps, "waitlist signup failed", error);
    return json({ status: "error", message: JOIN_FAILED }, 502);
  }
}

/** GET, the link in the confirmation email: verifies the token, sets the confirmed flag, then shows the outcome. */
export async function handleConfirm(request: Request, deps: Pick<WaitlistHttp, "store" | "baseUrl" | "confirmedPath" | "log">): Promise<Response> {
  let status: ConfirmStatus;
  try {
    status = await confirmEmail(new URL(request.url).searchParams.get("token"), { store: deps.store() });
  } catch (error) {
    report(deps, "waitlist confirm failed", error);
    status = "error";
  }
  const target = new URL(deps.confirmedPath, deps.baseUrl(request));
  target.searchParams.set("status", status);
  return Response.redirect(target, 303);
}
