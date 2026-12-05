import { render } from '@testing-library/react-native';

import { LandingPage } from '@/components/web/LandingPage';
import { SUBSCRIBER_CONSENT } from '@/functions/_lib/forms';

/**
 * The pre-launch page's sign-up is the shared `EmailSignupCard`. It must ask
 * for consent with an unticked box (UK GDPR: consent is something the person
 * gives, never pre-given), and say plainly how to leave the list.
 */
jest.mock('@/components/web/WebPageShell', () => ({
  WebPageShell: ({ children }: { children: React.ReactNode }) => children,
}));
jest.mock('expo-router', () => ({ useRouter: () => ({ push: jest.fn() }) }));

describe('LandingPage sign-up', () => {
  it('offers the email form with optional name and city', () => {
    const { getByLabelText, getByText } = render(<LandingPage />);
    getByLabelText('email address');
    getByLabelText('first name, optional');
    getByLabelText('town or city, optional');
    getByText('sign me up');
  });

  it('asks for consent with an unticked box, in the exact words the server stores', () => {
    const { getByRole } = render(<LandingPage />);
    const box = getByRole('checkbox');
    expect(box.props.accessibilityLabel).toBe(SUBSCRIBER_CONSENT);
    expect(box.props.accessibilityState).toEqual({ checked: false });
    expect(SUBSCRIBER_CONSENT).toMatch(/unsubscribe/i);
  });
});
