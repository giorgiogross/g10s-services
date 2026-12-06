import type { APIRoute } from "astro";
import { handleJoin } from "../../../lib/waitlist/http";
import { waitlistHttp } from "../../../lib/waitlist/site";

export const prerender = false;

/** The waitlist form: stores the address unconfirmed and emails the confirm link. */
export const POST: APIRoute = ({ request }) => handleJoin(request, waitlistHttp);
