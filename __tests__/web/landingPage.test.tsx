import { render } from '@testing-library/react-native';

import { LandingPage } from '@/components/web/LandingPage';

/**
 * The pre-launch page must never ask for an email address it has nowhere to
 * send. Shroo has no backend yet (`BACKEND_BRIEF.md`), so the form only
 * appears once `EXPO_PUBLIC_SIGNUP_ENDPOINT` is configured — the switch
 * itself is tested in `signup.test.ts`; this pins down what the page shows.
 */

let mockConfigured = false;
jest.mock('@/constants/signup', () => ({
  ...jest.requireActual('@/constants/signup'),
  signupConfigured: () => mockConfigured,
}));
// The page chrome (logo bar, footer, router) isn't what's under test.
jest.mock('@/components/web/WebPageShell', () => ({
  WebPageShell: ({ children }: { children: React.ReactNode }) => children,
}));

describe('LandingPage sign-up', () => {
  it('shows no email form, and says so, when no sign-up endpoint is configured', () => {
    mockConfigured = false;
    const { queryByLabelText, getByText, queryByText } = render(<LandingPage />);
    expect(queryByLabelText('email address')).toBeNull();
    expect(queryByText('notify me')).toBeNull();
    getByText('sign-ups aren’t open yet.');
  });

  it('offers the form once an endpoint is configured — and never promises an unsubscribe link that doesn’t exist', () => {
    mockConfigured = true;
    const { getByLabelText, getByText, queryByText } = render(<LandingPage />);
    getByLabelText('email address');
    getByText('notify me');
    expect(queryByText(/unsubscribe/i)).toBeNull();
  });
});
