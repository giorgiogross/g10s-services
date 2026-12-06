import type { APIRoute } from "astro";
import { handleConfirm } from "../../../lib/waitlist/http";
import { waitlistHttp } from "../../../lib/waitlist/site";

export const prerender = false;

/** The link in the confirmation email: verifies the token, sets the confirmed flag, then shows /confirmed. */
export const GET: APIRoute = ({ request }) => handleConfirm(request, waitlistHttp);
