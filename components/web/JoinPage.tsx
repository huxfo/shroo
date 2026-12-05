import { EmailSignupCard } from '@/components/web/EmailSignupCard';
import { InfoLink, InfoSection, InfoShell, P } from '@/components/web/InfoShell';

/** /join — the shopper email list on a page of its own, for sharing a link to it. */
export function JoinPage() {
  return (
    <InfoShell title="get the emails" intro="new independent shops as they join, the odd find worth knowing about, and not much else.">
      <EmailSignupCard source="join page" title="sign up" />
      <InfoSection title="what you’ll get">
        <P>an email when there’s something worth telling you: new shops on shroo, Manchester first, and news about the site. not daily, not salesy.</P>
        <P>
          leave whenever you like with the link at the bottom of every email, and we delete your address. <InfoLink href="/privacy">the privacy page</InfoLink> has the details.
        </P>
      </InfoSection>
    </InfoShell>
  );
}
