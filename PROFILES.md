# Profiles (sign in, wardrobes on any device)

Shoppers sign in with just their email: a new address is signed straight in.
An address that already has a profile gets an emailed 6-digit code (no
passwords), so nobody opens someone else's wardrobes. A profile made without a
code is "unverified"; the first code used on it signs out every other device. Signed in, their
wardrobes are saved to their profile and appear on any device they sign in on.

Sign-in is Shroo's own (Dec 2026, replacing Clerk): profiles, codes and
sessions live in the existing D1 database (`SIGNUPS_DB`: tables `users`,
`sign_in_codes`, `sessions`, `account_data`, made on first use). Shroo designs
the code email itself (`functions/_lib/email.ts`, same look as the welcome
email). **Resend** only delivers it: free for 3,000 emails a month, 100 a day.

## One-time setup (Sam)

1. Make a free account at resend.com.
2. Resend → **Domains** → Add domain → `shroo.uk`, region **Ireland (eu-west-1)**.
   Resend lists a few DNS records (on a `send.` subdomain and a DKIM record).
   Add each in Cloudflare → shroo.uk → DNS, exactly as shown. They don't touch
   the existing contact@shroo.uk forwarding. Wait for Resend to say **Verified**.
3. Resend → **API Keys** → Create, permission **Sending access**, domain `shroo.uk`.
   Copy the key (starts `re_`).
4. Cloudflare → Workers & Pages → shroo → Settings → Variables and secrets →
   Add → **Secret**, name `RESEND_API_KEY`, paste the key. Production (and
   Preview, if you want to try it there first). Redeploy.
5. Move the old Clerk profiles across, so their saved wardrobes carry over:
   Clerk dashboard → Users → Export (CSV). Open
   `https://shroo.uk/api/admin/import-users` (admin password), paste the CSV,
   press the button. Safe to run more than once.
6. After that, Clerk can be closed: delete the Clerk application, remove the
   `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` variable in Pages, and the `clerk.`
   DNS records (CNAMEs) in Cloudflare.

Optional: `EMAIL_FROM` (text variable) changes the sender, default
`shroo <contact@shroo.uk>`. Replies go to contact@shroo.uk like any other mail.

Until `RESEND_API_KEY` is set, sign-in shows as switched off and wardrobes stay
in the browser, exactly as for a guest.

## How it behaves

- Codes last 10 minutes, 5 wrong tries kill one, 30 seconds between codes for
  one address, at most 5 codes an hour per address and 10 per hour per
  connection. Only hashes of codes and sessions are stored.
- Website sessions are an HttpOnly cookie (`__Host-shroo_session`, 180 days);
  the phone app keeps its token in the device's secure storage.
- First sign-in folds in whatever the device already saved.
- Changes save about 1.5 seconds later; other devices pick them up when the tab
  or app is opened again.
- Signing out saves, then clears the wardrobes from that device.
- Deleting the profile (account page) deletes the profile, every signed-in
  device and the saved wardrobes.
- Only wardrobes are saved. Sizes, fit profile and searches stay on the device.
