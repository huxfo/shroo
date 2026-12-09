# Sign-ups: the email list and shop applications

Two forms on shroo.uk, both saved in Cloudflare and both emailed to contact@shroo.uk:

| Form | Page | Saved to | Code |
| --- | --- | --- | --- |
| Shoppers join the email list | `/join`, the end of the home page | D1 table `subscribers` | `functions/api/subscribe.ts` |
| Independent shops apply to be listed | `/list-your-shop` | D1 table `shop_applications` | `functions/api/apply.ts` |
| Shoppers answer the one-off question pop-up | any page (bottom corner) | D1 table `survey_answers` | `functions/api/answer.ts` |

The question pop-up (`components/AskPrompt.tsx`) asks three short questions now and then, at random:
at most one a visit, never on the first page, 3–7 days apart, and a question closed with the cross waits
7 days, then 14, 28… before it comes back. Answered questions never return. The "how's shroo doing?" comment only shows once someone's been on
the site about 5 minutes. Never on forms or legal pages,
nor while the cookie banner is up. Timing is in `constants/survey.ts`; the questions are in
`functions/_lib/survey.ts`. Answers are anonymous and don't trigger an email.

What each form asks, and the consent wording saved with every record, is in
`functions/_lib/forms.ts` (the website's forms import the same text, so what
people tick is exactly what's stored).

## How it fits together

```
browser ──POST /api/subscribe or /api/apply──▶ Pages Function ──▶ D1 (SIGNUPS_DB)
                                                     │
                                                     └─service binding NOTIFY─▶ shroo-notify Worker ──send_email──▶ contact@shroo.uk
```

Pages Functions can't send email themselves (Cloudflare only gives the send-email
binding to Workers), so `workers/notify/` is a tiny Worker with no public address
that does only that. If it isn't set up, sign-ups are still saved; you just don't
get the email.

All of this is on Cloudflare's free plan: D1's free tier is far more than a
sign-up list needs, and sending to your own verified address is free.

## One-time setup (Cloudflare dashboard)

1. **Create the database.** Storage & Databases → D1 → Create → name it `shroo-signups`.
   The tables create themselves on the first sign-up (`functions/_lib/schema.sql` has the SQL if you'd rather run it).
2. **Bind it to the site.** Workers & Pages → `shroo` → Settings → Bindings → Add → D1 database.
   Variable name `SIGNUPS_DB`, database `shroo-signups`. Do it for Production (and Preview if you want previews to work).
3. **Set the export password.** Same project → Settings → Variables and Secrets → Add → type *Secret*,
   name `ADMIN_TOKEN`, value: a long random password (16+ characters).
4. **Create the notify Worker.** The dashboard can't add a *Send email* binding, so deploy it from a terminal:
   `cd workers/notify && npx wrangler login && npx wrangler deploy`. Then in the dashboard, `shroo-notify` →
   Settings → Variables and Secrets → add text variable `NOTIFY_TO` = the verified address contact@shroo.uk forwards to.
5. **Connect the site to it.** `shroo` → Settings → Bindings → Add → Service binding, variable name `NOTIFY`, service `shroo-notify`.
6. **Redeploy** the latest `shroo` deployment so the new bindings take effect, then sign up once yourself on `/join` to check.

If the notification email doesn't arrive: on the free plan Cloudflare only sends to
addresses verified in Email Routing → Destination addresses. Set the Worker's
`NOTIFY_TO` variable to the address contact@shroo.uk forwards to.

## Seeing who signed up

- **Download a spreadsheet:** open `https://shroo.uk/api/admin/export?list=subscribers` (or `?list=shops`, or `?list=answers` for the pop-up's answers).
  Your browser asks for a username (anything) and password (`ADMIN_TOKEN`). Each subscriber row
  includes their personal unsubscribe link, ready for a mail merge.
- **Look in the dashboard:** D1 → `shroo-signups` → Console, e.g. `SELECT * FROM shop_applications WHERE status = 'new'`.
- **Mark a shop as reviewed:** `UPDATE shop_applications SET status = 'accepted' WHERE id = 3` (or `'declined'`).

## Sending emails to the list

Every email to the list must include that person's unsubscribe link (the export has it), and
should only go to people on the list. Unsubscribing deletes the address at once. If you later
move to a mailing tool (Buttondown, Mailchimp…), import the CSV; the consent wording and date
travel with each address.

## UK GDPR notes (not legal advice)

- Shoppers: lawful basis is consent; the box starts unticked and the exact wording plus the date are saved.
- Shops: legitimate interests; the listing permission is a separate required tick box.
- Retention: subscribers until they unsubscribe; declined shop applications deleted within 12 months
  (the privacy page promises this, so do a yearly tidy-up: `DELETE FROM shop_applications WHERE status = 'declined' AND created_at < date('now','-12 months')`).
- IP addresses are never stored; the rate limit keeps a salted hash for under a day.
- The privacy page (`components/web/PrivacyPage.tsx`) describes all of this. Keep it in step if the forms change.
- Collecting emails for marketing usually means paying the ICO data protection fee. Once registered,
  add the number to `OPERATOR.icoNumber` in `constants/legal.ts` and it shows on the privacy page.
