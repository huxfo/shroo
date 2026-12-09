/** When the occasional question pop-up may show (`constants/survey.ts`). */
import {
  CLOSED_WAIT_DAYS,
  dueQuestion,
  goodMoment,
  isQuietPage,
  markAnswered,
  markClosed,
  markShown,
  readAskState,
  resetAskState,
  visitDelay,
} from '@/constants/survey';
import { SURVEY_QUESTIONS } from '@/functions/_lib/survey';

const DAY = 86_400_000;
const T0 = Date.UTC(2026, 11, 9);
const moment = { platform: 'web', shownThisVisit: false, pathname: '/search', pagesSeen: 2, msOnSite: 60_000, delayMs: 60_000, otherBannerShowing: false };

beforeEach(() => resetAskState());

describe('goodMoment', () => {
  it('is fine once someone has looked round for a bit', () => {
    expect(goodMoment(moment)).toBe(true);
  });

  it('never on a first page, too soon, twice a visit, or in the app', () => {
    expect(goodMoment({ ...moment, pagesSeen: 1 })).toBe(false);
    expect(goodMoment({ ...moment, msOnSite: 59_999 })).toBe(false);
    expect(goodMoment({ ...moment, shownThisVisit: true })).toBe(false);
    expect(goodMoment({ ...moment, platform: 'ios' })).toBe(false);
  });

  it('stays out of the cookie banner’s way and off forms and legal pages', () => {
    expect(goodMoment({ ...moment, otherBannerShowing: true })).toBe(false);
    for (const p of ['/checkout', '/join', '/list-your-shop', '/privacy', '/cookies']) expect(isQuietPage(p)).toBe(true);
    expect(isQuietPage('/shops/oi-polloi')).toBe(false);
  });

  it('waits about a minute (a random 50 to 70 seconds) each visit', () => {
    expect(visitDelay(() => 0)).toBe(50_000);
    expect(visitDelay(() => 1)).toBe(70_000);
  });
});

describe('dueQuestion', () => {
  it('asks for comments first', () => {
    expect(dueQuestion(readAskState(), T0, () => 0.99)?.id).toBe('thoughts');
  });

  it('keeps quiet for 3 to 7 days after any question shows', () => {
    markShown('shop-wish', T0, () => 0); // 3 days
    expect(dueQuestion(readAskState(), T0 + 3 * DAY - 1)).toBeNull();
    expect(dueQuestion(readAskState(), T0 + 3 * DAY)).not.toBeNull();
  });

  it('doubles a question’s wait each time it’s closed', () => {
    const waitAfterClose = (n: number) => {
      markClosed('shop-wish', T0);
      return (readAskState().questions['shop-wish'].waitUntil! - T0) / DAY;
    };
    expect(waitAfterClose(1)).toBe(CLOSED_WAIT_DAYS);
    expect(waitAfterClose(2)).toBe(CLOSED_WAIT_DAYS * 2);
    expect(waitAfterClose(3)).toBe(CLOSED_WAIT_DAYS * 4);
    // While it waits, another question may come up instead.
    expect(dueQuestion(readAskState(), T0 + DAY, () => 0)?.id).not.toBe('shop-wish');
  });

  it('asks for comments once someone’s been on the site about a minute', () => {
    for (const id of ['shop-wish', 'cant-find']) markAnswered(id);
    expect(dueQuestion(readAskState(), T0, () => 0, 40_000)).toBeNull();
    expect(dueQuestion(readAskState(), T0, () => 0, 60_000)?.id).toBe('thoughts');
    // Before that, a short question that's due can show instead.
    resetAskState();
    markAnswered('shop-wish');
    expect(dueQuestion(readAskState(), T0, () => 0, 40_000)?.id).toBe('cant-find');
  });

  it('never asks an answered question again, and stops once all are answered', () => {
    markAnswered('shop-wish');
    expect(dueQuestion(readAskState(), T0 + 100 * DAY, () => 0)?.id).not.toBe('shop-wish');
    for (const q of SURVEY_QUESTIONS) markAnswered(q.id);
    expect(dueQuestion(readAskState(), T0 + 1000 * DAY)).toBeNull();
  });

});
