# Waitlist

The g10s waitlist: signups with double opt-in on `g10s_data.mailing_list` (Batchbrew Supabase project), the
confirmation email through the Postmark server "g10s", and the form. Every g10s site uses this code. **It is maintained here and
nowhere else.** Other repositories hold a checked-in copy that their own script refreshes from this folder
(margatsni: `tooling/sync-g10s-waitlist.mjs`, copy in `apps/web/src/vendor/g10s-waitlist/`).

## Lists and drops

One table row is one address on one list. `campaign` names the list:

- `g10s-waitlist`: the general list, a signup without a drop. Every g10s launch may write to it.
- a drop's name (`margat`, later a hoodie, a cohort, a release): people who asked for that one thing.

Drops are listed in `contract.ts` (`DROPS`). The table takes any name; the sites accept what the list holds.
To open a new drop, add its name there, create its confirmation template on the Postmark server "g10s"
(`g10s-waitlist-confirm-<drop>`, a copy of `g10s-waitlist-confirm` with the drop's subject and words) and sync
the copies. Without the template Postmark refuses the email and the signup answers "Something went wrong".

`decision` (jsonb, null until we decide) is what we decided about one address on one list. `invited: true` is the
key every list shares; a drop may store its own keys next to it. Inviting someone is one statement:

```sql
update g10s_data.mailing_list set decision = '{"invited": true}'
 where campaign = 'margat' and email = 'ada@example.com';
-- someone who never signed up:
insert into g10s_data.mailing_list (campaign, email, decision) values ('margat', 'ada@example.com', '{"invited": true}');
```

A signup never writes `decision`, so signing up again keeps it.

## Files

| File | Holds |
|---|---|
| `contract.ts` | drops, the signup request, the confirm outcomes, `decision`, an address's standing |
| `service.ts` | `joinWaitlist`, `confirmEmail`, `waitlistStanding`; the store and mailer interfaces |
| `store.ts` | the table through supabase-js and the service role |
| `postmark.ts` | the confirmation email: template `g10s-waitlist-confirm`, for a drop `g10s-waitlist-confirm-<drop>` (model `confirm_url`, `list_name`) |
| `http.ts` | `handleJoin`, `handleConfirm`: `Request` to `Response`, for any framework's route file |
| `form-state.ts`, `WaitlistForm.tsx`, `waitlist.css` | the form and what it shows once sent ("Confirm your email"); a site frames it and sets the `--wl-*` properties |
| `env.ts`, `site-url.ts` | server environment and the base of emailed links |
| `site.ts` | **not shared**: this site's wiring of the routes |

Everything except `site.ts` is copied as it is, tests included, so the copy's own test run proves it works under
that repository's compiler settings. Write the code for the strictest of them: no unchecked index access, no
`undefined` passed for an optional property.

## Using it on a site

1. Two route files call `handleJoin` and `handleConfirm` with the site's `WaitlistHttp` (see `site.ts`). A site
   for one drop sets `drop`, so every signup there joins that list. A general site takes signups for the
   general list only, unless it names drops in `open`.
2. A page shows the outcome of the emailed link at `confirmedPath?status=confirmed|expired|invalid|error`.
3. `<WaitlistForm drop="…" />` goes wherever the signup belongs.
4. Environment: `SUPABASE_URL` (or `NEXT_PUBLIC_SUPABASE_URL`), `SUPABASE_SERVICE_ROLE_KEY`,
   `POSTMARK_TX_SMTP_API_KEY` (the token of the Postmark server "g10s"), `POSTMARK_SENDER_EMAIL` (an address on
   g10s.xyz); on a site that sends another brand's mail, `WAITLIST_SENDER_EMAIL` and `WAITLIST_POSTMARK_API_KEY`
   hold those two beside its own; `SITE_URL` when links must not use the request's origin.

The table's migrations live in giorgiogross/margatsni (`supabase/migrations/*mailing_list*`).
