import type { WaitlistHttp } from "./http";
import { postmarkMailer } from "./postmark";
import { siteUrl } from "./site-url";
import { supabaseStore } from "./store";

/**
 * g10s.xyz's own wiring of the two routes: the general list. A drop is signed up for on its own site until a page
 * here offers it (then it is named in `open`). This file is the site's; the rest of the folder is shared with the
 * other g10s sites (README.md).
 */
export const waitlistHttp: WaitlistHttp = {
  store: () => supabaseStore(),
  mailer: () => postmarkMailer(),
  baseUrl: (request) => siteUrl(request),
  confirmedPath: "/confirmed",
};
