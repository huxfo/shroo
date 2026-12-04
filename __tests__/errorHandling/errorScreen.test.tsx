import { fireEvent, render } from '@testing-library/react-native';

import { ErrorScreen } from '@/components/ErrorScreen';

/**
 * The branded error surface. The contract: friendly copy, working recovery
 * actions, and never a stack trace. (`__DEV__` is true under Jest, so the
 * dev-only detail panel is exercised here; `devErrorDetail` is separately tested
 * to return `null` in production.)
 */

describe('ErrorScreen', () => {
  it('shows the preset copy for a variant and a retry that fires', () => {
    const onRetry = jest.fn();
    const { getByText } = render(<ErrorScreen variant="offline" onRetry={onRetry} />);

    getByText('can’t load right now');
    fireEvent.press(getByText('try again'));
    expect(onRetry).toHaveBeenCalledTimes(1);
  });

  it('accepts custom title / message / labels and a home action', () => {
    const onHome = jest.fn();
    const { getByText, queryByText } = render(
      <ErrorScreen title="my title" message="my message" onHome={onHome} homeLabel="go home" />,
    );

    getByText('my title');
    getByText('my message');
    expect(queryByText('try again')).toBeNull(); // no onRetry → no retry button
    fireEvent.press(getByText('go home'));
    expect(onHome).toHaveBeenCalled();
  });

  it('renders a dev detail line — never a stack trace — and only when given an error', () => {
    const withErr = render(<ErrorScreen error={new RangeError('nope')} />);
    const detail = withErr.getByText('RangeError: nope');
    expect(detail.props.children).not.toMatch(/\n|\bat\s/); // no stack

    const withoutErr = render(<ErrorScreen />);
    expect(withoutErr.queryByText('dev detail')).toBeNull();
  });
});
