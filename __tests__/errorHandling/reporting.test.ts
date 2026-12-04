import { devErrorDetail, reportError, setErrorSink } from '@/constants/errorReporting';
import { captureConsole } from '../helpers/storage';

/** The non-blocking error-reporting abstraction. */

describe('reportError', () => {
  let con: ReturnType<typeof captureConsole>;
  beforeEach(() => (con = captureConsole()));
  afterEach(() => {
    setErrorSink(null);
    con.restore();
  });

  it('never throws, even on a nonsense value', () => {
    expect(() => reportError(undefined, { scope: 'unknown' })).not.toThrow();
    expect(() => reportError({ nested: { a: 1n } } as never, { scope: 'image' })).not.toThrow();
    expect(() => reportError('a string problem', { scope: 'catalog' })).not.toThrow();
  });

  it('forwards a normalised Error + context to the installed sink', () => {
    const sink = jest.fn();
    setErrorSink(sink);

    reportError('boom', { scope: 'video', detail: { kind: 'creator' } });

    expect(sink).toHaveBeenCalledTimes(1);
    const [err, ctx] = sink.mock.calls[0];
    expect(err).toBeInstanceOf(Error);
    expect(err.message).toBe('boom');
    expect(ctx).toEqual({ scope: 'video', detail: { kind: 'creator' } });
  });

  it('keeps working if the sink itself throws', () => {
    setErrorSink(() => {
      throw new Error('sink is broken');
    });
    expect(() => reportError(new Error('x'), { scope: 'route' })).not.toThrow();
  });

  it('logs a warning-severity report as a console warning, not an error, and still forwards it', () => {
    const sink = jest.fn();
    setErrorSink(sink);

    reportError('photo gone', { scope: 'image', severity: 'warning' });

    expect(con.warn).toHaveBeenCalledTimes(1);
    expect(con.error).not.toHaveBeenCalled();
    expect(sink).toHaveBeenCalledWith(expect.any(Error), { scope: 'image', severity: 'warning' });
  });

  it('logs an ordinary report as a console error', () => {
    reportError('boom', { scope: 'route' });
    expect(con.error).toHaveBeenCalledTimes(1);
    expect(con.warn).not.toHaveBeenCalled();
  });

  it('setErrorSink(null) detaches the sink', () => {
    const sink = jest.fn();
    setErrorSink(sink);
    setErrorSink(null);
    reportError('x', { scope: 'unknown' });
    expect(sink).not.toHaveBeenCalled();
  });
});

describe('devErrorDetail', () => {
  it('returns "Name: message" in development (no stack)', () => {
    // jest-expo sets __DEV__ = true
    const detail = devErrorDetail(new TypeError('bad thing'));
    expect(detail).toBe('TypeError: bad thing');
    expect(detail).not.toMatch(/\n|at /); // never a stack trace
  });

  it('normalises a non-Error', () => {
    expect(devErrorDetail('plain string')).toBe('Error: plain string');
  });
});
