# Profiles (sign in, wardrobes on any device)

Shoppers sign in with an emailed 6-digit code (no passwords). Signed in, their
wardrobes are saved to their profile and appear on any device they sign in on.
Sign-in is run by Clerk (free up to 50,000 users); the wardrobes are kept in
the existing D1 database (`SIGNUPS_DB`, table `account_data`, made on first use).

## One-time setup (Sam)

1. Make a free account at clerk.com and create an application called **shroo**.
   Sign-in options: **Email** only, with **Email verification code** on and
   **Password** off. Leave names, usernames and phone off.
2. Clerk → Configure → **allow users to delete their accounts** (on).
3. To try it on a preview first: copy the **development** publishable key
   (`pk_test_…`). Cloudflare → Workers & Pages → shroo → Settings → Variables
   and Secrets → **Preview** → add `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` as plain
   text. Retry the preview deployment.
4. For shroo.uk: Clerk → switch to **Production**, domain `shroo.uk`. Clerk
   lists a few DNS records (CNAMEs). Add each in Cloudflare → shroo.uk → DNS,
   with the orange cloud **off** (DNS only). Wait for Clerk to show them verified.
5. Copy the **production** key (`pk_live_…`) into the same variable under
   **Production**, then redeploy.

No secret key is needed: the site's own function checks sign-ins with Clerk's
public keys, and works out which Clerk instance to trust from the publishable key.

## How it behaves

- First sign-in folds in whatever the device already saved.
- Changes save about 1.5 seconds later; other devices pick them up when the tab
  or app is opened again.
- Signing out saves, then clears the wardrobes from that device.
- Deleting the profile (account page) deletes the saved wardrobes and the Clerk sign-in.
- Only wardrobes are saved. Sizes, fit profile and searches stay on the device.
