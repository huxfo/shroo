import { useRouter } from 'expo-router';
import { useState } from 'react';
import { Platform, Share, StyleSheet, View } from 'react-native';

import { WordLink, Words } from '@/components/grid/Grid';
import { Section } from '@/components/grid/Page';
import { Button } from '@/components/ui/Button';
import { SheetPage } from '@/components/ui/SheetPage';
import { reportError } from '@/constants/errorReporting';
import { syncInfo } from '@/constants/sync';
import { Brand } from '@/constants/theme';
import { useAccount } from '@/contexts/AuthContext';
import { useProfile } from '@/contexts/ProfileContext';
import { useSearchHistory } from '@/contexts/SearchHistoryContext';
import { useStylePreferences } from '@/contexts/StylePreferencesContext';
import { useWardrobe, UNSORTED } from '@/contexts/WardrobeContext';

const SIGNED_OUT_NOTE = 'sign in to keep your wardrobes on any device. no password, just a sign-in code by email.';

const SYNC_CAPTION: Record<'off' | 'syncing' | 'saved' | 'error', string> = {
  off: 'wardrobes saved to your profile',
  syncing: 'saving your wardrobes…',
  saved: 'wardrobes saved to your profile',
  error: 'couldn’t reach your profile just now. your wardrobes are safe here and will save next time.',
};

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

/**
 * Account & sync. What's here: sign in/out, export, delete — the four things
 * `constants/sync/README.md` calls out as the user-facing side of account
 * sync.
 *
 * Nothing here implies data is currently syncing anywhere — this reads
 * `syncInfo()` (the active sync provider's own disclaimer) rather than
 * writing its own claim, so the copy can't drift out of sync with what the
 * provider actually does: signed in, that's the account provider, which keeps
 * wardrobes on Shroo's own server (see `constants/sync/README.md`).
 *
 * The page opens with a count of what's actually on this device, so "export"
 * and "erase" are about something you can see. The two things that can't be
 * undone ask again right where the button was — in the page, not in a
 * system alert, which the website doesn't have.
 */
export default function AccountScreen() {
  const router = useRouter();
  const account = useAccount();
  const sync = syncInfo();
  const { items, categories } = useWardrobe();
  // The built-in "unsorted" pile isn't a wardrobe someone made.
  const wardrobeCount = categories.filter((c) => c !== UNSORTED).length;
  const { posts } = useProfile();
  const { entries } = useSearchHistory();
  const { hasFit } = useStylePreferences();

  const [busy, setBusy] = useState<'export' | 'signOut' | 'delete' | 'erase' | null>(null);
  // Which of the can't-be-undone actions is asking "are you sure?".
  const [asking, setAsking] = useState<'erase' | 'delete' | null>(null);
  // What the last action came to, said under its own card.
  const [said, setSaid] = useState<{ about: 'export' | 'erase' | 'delete'; text: string; bad?: boolean } | null>(null);

  const exportData = async () => {
    setBusy('export');
    setSaid(null);
    try {
      const json = await account.exportData();
      if (Platform.OS === 'web') {
        // A browser can't "share" a document, but it can hand you the file.
        const name = `shroo-export-${new Date().toISOString().slice(0, 10)}.json`;
        const url = URL.createObjectURL(new Blob([json], { type: 'application/json' }));
        const link = document.createElement('a');
        link.href = url;
        link.download = name;
        document.body.appendChild(link);
        link.click();
        link.remove();
        URL.revokeObjectURL(url);
        setSaid({ about: 'export', text: `done, look for ${name} in your downloads.` });
      } else {
        await Share.share({ message: json });
      }
    } catch (e) {
      reportError(e, { scope: 'auth', detail: { op: 'exportData' } });
      setSaid({ about: 'export', text: 'couldn’t export your data, something went wrong putting it together. try again.', bad: true });
    } finally {
      setBusy(null);
    }
  };

  const signOut = async () => {
    setBusy('signOut');
    try {
      await account.signOut();
    } finally {
      setBusy(null);
    }
  };

  const deleteAccount = async () => {
    setBusy('delete');
    setSaid(null);
    const res = await account.deleteAccount();
    setBusy(null);
    setAsking(null);
    if (!res.ok) setSaid({ about: 'delete', text: `couldn’t delete your account, ${res.error ?? 'please try again.'}`, bad: true });
  };

  const eraseLocal = async () => {
    setBusy('erase');
    setSaid(null);
    try {
      await account.eraseLocalData();
      setSaid({ about: 'erase', text: 'erased. this device is back to a clean start.' });
    } catch (e) {
      reportError(e, { scope: 'auth', detail: { op: 'eraseLocalData' } });
      setSaid({ about: 'erase', text: 'couldn’t erase everything, try again.', bad: true });
    } finally {
      setBusy(null);
      setAsking(null);
    }
  };

  const signedIn = account.status === 'authenticated';
  const note = (about: 'export' | 'erase' | 'delete') =>
    said?.about === about && (
      <View accessibilityLiveRegion="polite">
        <Words bold red={said.bad}>
          {said.text}
        </Words>
      </View>
    );
  const counts: [string, string][] = [
    [items.length === 1 ? 'saved piece' : 'saved pieces', String(items.length)],
    [wardrobeCount === 1 ? 'wardrobe' : 'wardrobes', String(wardrobeCount)],
    [posts.length === 1 ? 'piece you own' : 'pieces you own', String(posts.length)],
    [entries.length === 1 ? 'recent search' : 'recent searches', String(entries.length)],
    ['your sizes', hasFit ? 'saved' : 'not yet'],
  ];

  return (
    // Signed in: the account provider's own line on what it keeps.
    // Signed out: what signing in would add.
    <SheetPage title="account" intro={!account.configured ? 'everything here is saved in this browser.' : signedIn ? sync.disclaimer : SIGNED_OUT_NOTE}>
      {account.configured && (
        <Section title={signedIn ? 'signed in' : 'not signed in'}>
          {signedIn ? (
            <>
              <View>
                <Words bold>{account.email ?? account.userId}</Words>
                <Words>{SYNC_CAPTION[account.wardrobeSync]}</Words>
              </View>
              <Button
                label={busy === 'signOut' ? 'signing out…' : 'sign out'}
                onPress={signOut}
                variant="outline"
                size="lg"
                full
                disabled={busy === 'signOut'}
                accessibilityLabel="sign out"
                accessibilityHint="your wardrobes stay in your account and come back when you sign in"
              />
            </>
          ) : (
            <>
              <Words>your wardrobes are on this device only</Words>
              <Button label="sign in" onPress={() => router.push('/sign-in')} size="lg" full accessibilityHint="we email you a code, no password" />
            </>
          )}
        </Section>
      )}

      <Section title="on this device">
        <View>
          {counts.map(([label, value], i) => (
            <View key={label} style={[s.count, i > 0 && s.countRule]} accessible accessibilityLabel={`${label}: ${value}`}>
              <Words style={s.half}>{label}</Words>
              <Words bold style={s.half}>
                {value}
              </Words>
            </View>
          ))}
        </View>
      </Section>

      <Section title="export my data">
        <Words>{Platform.OS === 'web' ? 'everything saved on this device, as one file you can keep.' : 'everything saved on this device, as text you can send yourself and keep.'}</Words>
        <Button
          label={busy === 'export' ? 'preparing export…' : 'export'}
          onPress={exportData}
          variant="outline"
          size="lg"
          full
          disabled={busy === 'export'}
          accessibilityLabel="export my data"
          accessibilityHint="shares everything saved on this device as a text file you can keep"
        />
        {note('export')}
      </Section>

      <Section title="erase everything from this device">
        <Words>resets your wardrobe, sizes, tagged pieces and search history here. this can’t be undone.</Words>
        {asking === 'erase' ? (
          <Confirm question="erase everything?" yes={busy === 'erase' ? 'erasing…' : 'yes, erase everything'} busy={busy === 'erase'} onYes={eraseLocal} onNo={() => setAsking(null)} />
        ) : (
          <Button label="erase…" onPress={() => setAsking('erase')} variant="outline" size="lg" full accessibilityLabel="erase everything from this device" accessibilityHint="asks you to confirm first" />
        )}
        {note('erase')}
      </Section>

      {signedIn && (
        <Section title="delete account">
          <Words>deletes your profile and the wardrobes saved in it, for good. what’s on this device stays unless you also erase it.</Words>
          {asking === 'delete' ? (
            <Confirm question="delete your account?" yes={busy === 'delete' ? 'deleting…' : 'yes, delete my account'} busy={busy === 'delete'} onYes={deleteAccount} onNo={() => setAsking(null)} />
          ) : (
            <Button label="delete…" onPress={() => setAsking('delete')} variant="outline" size="lg" full disabled={busy === 'delete'} accessibilityLabel="delete account" accessibilityHint="asks you to confirm first" />
          )}
          {note('delete')}
        </Section>
      )}

      {account.configured && (
        <Section title="signing out">
          <Words>
            signed in, your wardrobes are saved to your profile. signing out takes them off this device; they come back when you sign in again. your sizes and searches always stay on this device only.
          </Words>
        </Section>
      )}
    </SheetPage>
  );
}

/** "Are you sure?", in the place of the button that asked for it. */
function Confirm({ question, yes, busy, onYes, onNo }: { question: string; yes: string; busy: boolean; onYes: () => void; onNo: () => void }) {
  return (
    <View accessibilityRole="alert">
      <Words bold style={s.question}>
        {question}
      </Words>
      <Button label={yes} onPress={onYes} size="lg" full disabled={busy} />
      <WordLink role="button" bold tall disabled={busy} onPress={onNo}>
        cancel
      </WordLink>
    </View>
  );
}

const s = StyleSheet.create({
  count: { flexDirection: 'row', gap: 20, paddingBottom: 10 },
  countRule: { borderTopWidth: 1, borderTopColor: Brand.ink, paddingTop: 10 },
  half: { flex: 1, minWidth: 0 },
  question: { marginBottom: 10 },
});
