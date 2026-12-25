import { CONTACT_EMAIL, InfoLink, InfoSection, InfoShell, P } from '@/components/web/InfoShell';
import { OPERATOR } from '@/constants/legal';

/**
 * Plain-English, and specific rather than boilerplate: every claim here is
 * checked against what the app's code actually does (same discipline as
 * `LandingPage.tsx`), not written as generic privacy-policy filler. It is not
 * legal advice, and says so. There's no public phone app, so the page only
 * describes the website.
 */
const LAST_UPDATED = '25 December 2026';

/** Whether live price checks go through Shroo's own server (see `catalogApi.ts`) or straight to each shop. */
// The website always checks prices through Shroo's own price checker (`functions/api/live`), or the catalogue server when one is set.
const VIA_SERVER = true;

export function PrivacyPage() {

  return (
    <InfoShell
      title="privacy"
      intro="your wardrobe and sizes stay in your browser. we only collect what you give us: your email if you sign up, or your shop’s details if you apply to be listed."
      note={`last updated ${LAST_UPDATED}`}>
      <InfoSection title="what stays with you">
        <P>
          your wardrobe, fit profile and search history are saved in your browser and nowhere else. we never see them linked to you (see “how we count visits” below).
        </P>
        <P>
          if you make a profile, your wardrobes are also saved to it so they follow you to other devices. see “if you make a profile” below.
        </P>
      </InfoSection>

      <InfoSection title="when you check out">
        <P>
          the delivery details you type on our checkout page go straight from your browser to each shop’s own checkout, to fill it in for you. they never reach shroo. if you tick “remember on this device”, they’re kept in
          this browser only, and you can untick it to remove them. you pay each shop directly: we never see your card or handle your parcel.
        </P>
      </InfoSection>

      <InfoSection title="on this website">
        <P>
          {VIA_SERVER
            ? 'on this website, prices, sizes and stock are checked by shroo’s own price checker, which asks each shop on your behalf, so the shops don’t see your IP address from that. product photos and some story pictures load straight from the shops’ own sites and Shopify, so, as with any site that shows their pictures, they can see your IP address when those load. like any website, the server’s hosting provider keeps basic request logs (IP address, time and page) for a short time to keep the service secure.'
            : 'on this website, your browser reads prices, sizes and stock straight from each shop’s own site while you browse, the same as visiting their site directly, so each shop can see your IP address. nothing about that passes through us.'}
        </P>
        <P>
          tapping “buy” takes you to the shop’s own page to finish there; this site doesn’t process payments. some of those links go through an affiliate network (such as Sovrn, Awin or Rakuten
          Advertising) so that shroo can earn a commission if you buy, but only if you’ve said yes to affiliate links on the cookie banner. the network records that you followed the link, usually with a cookie on its own site, under its own privacy policy. it doesn’t cost you anything.
        </P>
        <P>
          links to shops carry a small tag (utm_source=shroo) so the shop can see in its own reports that the visit came from shroo. it says nothing about you.
        </P>
        <P>
          apart from the two forms below, our occasional questions and the anonymous counts below, this site collects nothing from you. there are no advertising trackers.
        </P>
      </InfoSection>

      <InfoSection title="how we count visits">
        <P>
          to see whether shroo is working for shoppers and shops, this website counts, anonymously, how many times each day it’s opened, searched, a piece is viewed or saved, and someone clicks through to a
          shop, with the shop’s name and the price shown. the words typed into search are counted too, on their own. each of these just adds one to a daily total.
        </P>
        <P>
          unless you say yes to the counting cookie (below), no cookie or id is used, nothing is stored on your device for it, and no IP address, account or other detail about you is kept with the
          counts, so they can’t be traced back to anyone. to stop the same browser inflating the numbers, the server briefly keeps a scrambled (hashed) form of the IP address, deleted within a day. our
          lawful basis is legitimate interests: knowing how well the site works, in a way that doesn’t affect your privacy.
        </P>
      </InfoSection>

      <InfoSection title="the counting cookie, only if you agree">
        <P>
          if you say yes on the cookie banner, shroo sets one cookie, shroo_count, holding a random number made in your browser. it’s sent with the counts above so we can see how many different browsers
          visit, how many come back, and whether each one searched, viewed, saved or clicked through to a shop, on any visit. for each browser we keep the first and last day it was seen and, for each day,
          how many visits and which of those steps happened. nothing else is kept with it: not your IP address, profile, email, searches or the pieces you looked at.
        </P>
        <P>
          the number doesn’t say who you are, but in law it can still count as personal data, so our lawful basis is your consent. the cookie lasts a year and the records are deleted after about 13 months.
          say no, or change your mind on the <InfoLink href="/cookies">cookies page</InfoLink>, and the cookie is deleted. to have the records for your number deleted, email us.
        </P>
      </InfoSection>

      <InfoSection title="if you make a profile">
        <P>
          we run sign-in ourselves. we keep your email address and email you a code each time you sign in (there are no passwords). we also keep when you made your profile and last signed in, and a
          record of each device that’s signed in, to keep your profile safe. the code emails are delivered for us by Resend, an email delivery service.
        </P>
        <P>
          while you’re signed in, your wardrobes (the pieces you’ve saved, the sizes you picked and the names of your wardrobes) are saved to your profile, so you can see them on any device. they’re kept
          against a random id for your profile. your sizes, fit profile and search history are not saved to your profile; they stay on your device.
        </P>
        <P>
          we use this only to give you your wardrobes wherever you sign in. our lawful basis is that you’ve asked us to (keeping your profile is the service you signed up for). we don’t use your profile to
          send you marketing; that’s only the separate email list, if you join it.
        </P>
        <P>
          we keep your profile until you delete it. you can do that at any time from <InfoLink href="/account">the account page</InfoLink>: it deletes your profile, your sign-ins and the wardrobes saved to your
          profile straight away. what’s on your device stays until you erase it there too.
        </P>
      </InfoSection>

      <InfoSection title="if you sign up for emails">
        <P>
          on <InfoLink href="/join">the sign-up form</InfoLink> we ask for your email address, and, if you want to give them, your first name and town or city. we also save the wording you agreed to, when you
          signed up, and which page you signed up from.
        </P>
        <P>
          we use it only to email you about shroo, such as new shops as they join, and to greet you by name or tell you about shops near you. our reason for using it (the “lawful basis”) is your consent: you
          tick the box yourself, and you can take that back at any time by replying “stop” to any email, or by writing to us. we then delete your details from the list straight away.
        </P>
      </InfoSection>

      <InfoSection title="if you apply to list your shop">
        <P>
          on <InfoLink href="/list-your-shop">the list-your-shop form</InfoLink> we ask for your shop’s details and your name and work email. we use them to review your application, reply to you, and, if your
          shop is listed, to stay in touch about the listing. our lawful basis is our legitimate interest in running shroo and the steps you’ve asked us to take. the permission you give to list your shop can be
          withdrawn at any time, and we’ll take your shop off.
        </P>
        <P>if we don’t list your shop, we delete the application within 12 months. if we do, we keep your details for as long as you’re listed.</P>
      </InfoSection>

      <InfoSection title="if you answer one of our quick questions">
        <P>
          now and then, a small box in the corner may ask you one short question, like which shop you’d like to see on shroo. answering is up to you. we save only your answer, the question and the page you
          were on, with no name, email or other way to tell who wrote it, and use the answers to decide what to add to shroo. this browser keeps a note of which questions you’ve answered or closed, so we don’t
          keep asking. it stays on your device.
        </P>
      </InfoSection>

      <InfoSection title="where your details are kept">
        <P>
          your profile’s wardrobes, both forms, and answers to our questions save to a database run for us by Cloudflare, which also hosts this website, and a copy of each sign-up is emailed to our own inbox so we see it. Cloudflare may handle data outside the UK;
          when it does, it uses the safeguards UK data protection law requires. Resend, which delivers our sign-in code emails, is based in the USA and handles your email address there to deliver them, under the same kind of safeguards. we never sell your details or share them with the shops or anyone else.
        </P>
        <P>
          to stop spam, the forms briefly keep a scrambled code made from your IP address (never the address itself), and delete it within a day.
        </P>
      </InfoSection>

      <InfoSection title="who is responsible">
        <P>
          {OPERATOR.name ? `${OPERATOR.name},` : 'shroo'} is responsible for the information described here.{OPERATOR.address ? ` postal address: ${OPERATOR.address}.` : ''}
          {OPERATOR.icoNumber ? ` ICO registration number: ${OPERATOR.icoNumber}.` : ''} you can ask what we hold about you, to correct it, or for it to be deleted, at any time,
          and you can complain to the ICO (ico.org.uk) if you’re unhappy with how we handle it.
        </P>
      </InfoSection>

      <InfoSection title="your choices">
        <P>
          have a question about any of this? email <InfoLink email={CONTACT_EMAIL}>{CONTACT_EMAIL}</InfoLink> and we’ll sort it out.
        </P>
      </InfoSection>

      <InfoSection title="changes">
        <P>if this changes, for example a new third party gets added, we’ll update this page and the date at the top.</P>
      </InfoSection>

      <InfoSection title="about this page">
        <P>this is a plain description of what the app and this site do.</P>
      </InfoSection>
    </InfoShell>
  );
}
