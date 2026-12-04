import { migrateProfileV1toV2, migrateProfileV2toV3, validateProfile } from '@/contexts/ProfileContext';

/**
 * Profile store: the v1 → v2 → v3 migration chain and the validator's
 * repair/reject rules. v2 still carries `settings.mode` ("professional" mode,
 * since removed) because that's exactly the shape real v1 users' data landed
 * in historically — rewriting that step would untest the chain an existing
 * install actually walks. v2→v3 is the step that drops it.
 */

describe('migrateProfileV1toV2', () => {
  it('lifts the flat v1 shape into { settings, profile, posts }', () => {
    const v1 = {
      mode: 'professional',
      handle: '@olive',
      name: 'Olive',
      bio: 'knitwear',
      posts: [{ id: 'p1', sourceId: 's1', image: 'file:///a.jpg' }],
    };
    const v2 = migrateProfileV1toV2(v1);
    expect(v2.settings.mode).toBe('professional');
    expect(v2.profile).toMatchObject({ handle: 'olive', name: 'Olive', bio: 'knitwear' });
    // sync metadata (see constants/sync) is defaulted for data that predates it
    expect(v2.profile.rev).toBe(0);
    expect(typeof v2.profile.updatedAt).toBe('number');
    expect(v2.profile.deviceId).toBe('legacy');
    expect(v2.postTombstones).toEqual({});
    expect(v2.posts).toHaveLength(1);
  });

  it('strips a leading @ from the handle and defaults missing fields', () => {
    const v2 = migrateProfileV1toV2({ handle: '@@weird' });
    expect(v2.profile.handle).toBe('weird');
    expect(v2.settings.mode).toBe('personal');
    expect(v2.posts).toEqual([]);
  });

  it('coerces an unknown mode to personal', () => {
    expect(migrateProfileV1toV2({ mode: 'admin' }).settings.mode).toBe('personal');
  });

  it('survives complete garbage', () => {
    expect(migrateProfileV1toV2(null).posts).toEqual([]);
    expect(migrateProfileV1toV2('nope').profile.handle).toBe('you');
  });
});

describe('migrateProfileV2toV3', () => {
  it('drops settings (the removed "professional" mode) and keeps everything else', () => {
    const v2 = {
      settings: { mode: 'professional' },
      profile: { handle: 'olive', name: 'Olive', bio: 'knitwear', rev: 2, updatedAt: 100, deviceId: 'd1' },
      posts: [{ id: 'p1', sourceId: 's1', image: 'file:///a.jpg' }],
      postTombstones: {},
    };
    const v3 = migrateProfileV2toV3(v2);
    expect(v3).not.toHaveProperty('settings');
    expect(v3.profile).toMatchObject({ handle: 'olive', name: 'Olive', bio: 'knitwear' });
    expect(v3.posts).toHaveLength(1);
  });

  it('survives complete garbage', () => {
    expect(migrateProfileV2toV3(null).posts).toEqual([]);
    expect(migrateProfileV2toV3('nope').profile.handle).toBe('you');
    expect(migrateProfileV2toV3(undefined)).not.toHaveProperty('settings');
  });
});

describe('validateProfile', () => {
  it('rejects a non-object outright', () => {
    expect(validateProfile(null)).toBeNull();
    expect(validateProfile('nope')).toBeNull();
    expect(validateProfile(42)).toBeNull();
  });

  it('accepts a clean v3 object', () => {
    const res = validateProfile({
      profile: { handle: 'you', name: 'You', bio: '' },
      posts: [],
    });
    expect(res).not.toBeNull();
    expect(res!.clean).toBe(true);
    expect(res!.data.profile.handle).toBe('you');
    expect(res!.data).not.toHaveProperty('settings');
  });

  it('drops unrenderable posts and reports clean:false, ignoring any leftover settings blob', () => {
    const res = validateProfile({
      settings: { mode: 'professional' }, // legacy junk from before settings was removed — tolerated, not read
      profile: { handle: 'me', name: 'Me', bio: 'hi' },
      posts: [
        { id: 'ok', sourceId: 's', image: 'file:///ok.jpg' },
        { id: 'missing-image', sourceId: 's2' },
        'garbage',
        null,
      ],
    });
    expect(res).not.toBeNull();
    expect(res!.data.posts).toHaveLength(1);
    expect(res!.data.posts[0].id).toBe('ok');
    expect(res!.clean).toBe(false);
  });

  it('fills defaults for a missing profile', () => {
    const res = validateProfile({ posts: [] });
    expect(res!.data.profile.handle).toBe('you');
  });

  it('repairs partial posts, leaving an unknown price unset', () => {
    const res = validateProfile({
      profile: { handle: 'x', name: 'X', bio: '' },
      posts: [{ id: 'p', sourceId: 's', image: 'file:///p.jpg' }],
    });
    const post = res!.data.posts[0];
    expect(post.brand).toBe('shop');
    // Not '' / 0: a post with no recorded price has no price, and the UI says so
    // rather than displaying a confident-looking zero.
    expect(post.price).toBeUndefined();
    expect(post.priceMinor).toBeUndefined();
    expect(post.currency).toBeUndefined();
    expect(typeof post.createdAt).toBe('number');
  });
});
