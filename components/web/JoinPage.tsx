import { EmailSignupCard } from '@/components/web/EmailSignupCard';
import { InfoLink, InfoSection, InfoShell, P } from '@/components/web/InfoShell';

/** /join — the shopper email list on a page of its own, for sharing a link to it. */
export function JoinPage() {
  return (
    <InfoShell title="get the emails" intro="an email when new shops join. that’s about it.">
      <EmailSignupCard source="join page" title="sign up" />
      <InfoSection title="what you’ll get">
        <P>
          to stop, reply “stop” to any email and we’ll delete your address. <InfoLink href="/privacy">the privacy page</InfoLink> has the details.
        </P>
      </InfoSection>
    </InfoShell>
  );
}
