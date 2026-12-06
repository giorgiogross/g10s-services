import type { WaitlistHttp } from "./http";
import { postmarkMailer } from "./postmark";
import { siteUrl } from "./site-url";
import { supabaseStore } from "./store";

/**
 * g10s.xyz's own wiring of the two routes: every list is open here, the general one and each drop. This file is
 * the site's; the rest of the folder is shared with the other g10s sites (README.md).
 */
export const waitlistHttp: WaitlistHttp = {
  store: () => supabaseStore(),
  mailer: () => postmarkMailer(),
  baseUrl: (request) => siteUrl(request),
  confirmedPath: "/confirmed",
};
