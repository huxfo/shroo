import { useRouter } from 'expo-router';
import { useState, type ReactNode } from 'react';
import { Platform, Pressable, Share, StyleSheet, Text, View } from 'react-native';

import { AlertIcon, CheckIcon, DownloadIcon, InfoIcon, OfflineIcon, ProfileIcon, TrashIcon } from '@/components/icons/ShrooIcons';
import { CountUp } from '@/components/motion/CountUp';
import { Reveal } from '@/components/motion/Reveal';
import { Button } from '@/components/ui/Button';
import { Kicker } from '@/components/ui/Kicker';
import { SheetPage } from '@/components/ui/SheetPage';
import { reportError } from '@/constants/errorReporting';
import { Dur, Ease, enter, web } from '@/constants/motion';
import { syncInfo } from '@/constants/sync';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, type Palette } from '@/constants/theme';
import { useAccount } from '@/contexts/AuthContext';
import { useProfile } from '@/contexts/ProfileContext';
import { useSearchHistory } from '@/contexts/SearchHistoryContext';
import { useStylePreferences } from '@/contexts/StylePreferencesContext';
import { useThemedStyles } from '@/contexts/ThemeContext';
import { useWardrobe, UNSORTED } from '@/contexts/WardrobeContext';
import { useIsWideWeb } from '@/hooks/useResponsive';
import { headingLevel } from '@/constants/a11y';

type Styles = ReturnType<typeof makeStyles>;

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
 * provider actually does. Today that's `localOnlyProvider`: signing in with
 * Clerk identifies you, full stop — it does not back your data up or make it
 * available on another device. Wiring in a real backend later is exactly the
 * `setSyncProvider` swap described in `constants/sync/README.md`, and this
 * screen's copy updates with it automatically.
 *
 * The page opens with a count of what's actually on this device, so "export"
 * and "erase" are about something you can see. The two things that can't be
 * undone ask again right where the button was — in the page, not in a
 * system alert, which the website doesn't have.
 */
export default function AccountScreen() {
  const router = useRouter();
  const s = useThemedStyles(makeStyles);
  const wide = useIsWideWeb();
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
        setSaid({ about: 'export', text: `done — look for ${name} in your downloads.` });
      } else {
        await Share.share({ message: json });
      }
    } catch (e) {
      reportError(e, { scope: 'auth', detail: { op: 'exportData' } });
      setSaid({ about: 'export', text: 'couldn’t export your data — something went wrong putting it together. try again.', bad: true });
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
    if (!res.ok) setSaid({ about: 'delete', text: `couldn’t delete your account — ${res.error ?? 'please try again.'}`, bad: true });
  };

  const eraseLocal = async () => {
    setBusy('erase');
    setSaid(null);
    try {
      await account.eraseLocalData();
      setSaid({ about: 'erase', text: 'erased. this device is back to a clean start.' });
    } catch (e) {
      reportError(e, { scope: 'auth', detail: { op: 'eraseLocalData' } });
      setSaid({ about: 'erase', text: 'couldn’t erase everything — try again.', bad: true });
    } finally {
      setBusy(null);
      setAsking(null);
    }
  };

  const signedIn = account.status === 'authenticated';
  const note = (about: 'export' | 'erase' | 'delete') =>
    said?.about === about && (
      <View style={[s.said, enter({ opacity: 0, transform: 'translate3d(0, 6px, 0)' }, Dur.base)]} accessibilityLiveRegion="polite">
        {said.bad ? <AlertIcon size={16} color={Brand.red} /> : <CheckIcon size={16} color={Brand.red} weight={2.4} />}
        <Text style={[s.saidText, said.bad && s.saidBad]}>{said.text}</Text>
      </View>
    );

  return (
    <SheetPage kicker="your profile" title="account" width={980}>
      {!account.configured ? (
        <View style={s.notice}>
          <InfoIcon size={18} color={Brand.red} />
          <Text style={s.noticeText}>everything here is saved in this browser.</Text>
        </View>
      ) : (
        // Signed in: the account provider's own line on what it keeps.
        // Signed out: what signing in would add.
        <View style={s.notice} accessible accessibilityRole="text" accessibilityLabel={signedIn ? sync.disclaimer : SIGNED_OUT_NOTE}>
          <OfflineIcon size={18} color={Brand.red} />
          <Text style={s.noticeText}>{signedIn ? sync.disclaimer : SIGNED_OUT_NOTE}</Text>
        </View>
      )}

      {account.configured && (
        <Reveal style={[s.card, s.identity, !wide && s.cardPhone]}>
          <View style={[s.avatar, !signedIn && s.avatarOff]}>
            <ProfileIcon size={24} color={signedIn ? Brand.offWhite : Brand.red} />
          </View>
          <View style={s.identityText}>
            <Text style={s.label} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
              {signedIn ? 'signed in' : 'not signed in'}
            </Text>
            {signedIn ? (
              <>
                <Text style={s.identityValue} numberOfLines={1}>
                  {account.email ?? account.userId}
                </Text>
                <Text style={s.identityCaption}>{SYNC_CAPTION[account.wardrobeSync]}</Text>
              </>
            ) : (
              <Text style={s.identityValue}>your wardrobes are on this device only</Text>
            )}
          </View>
          <View style={[s.identityActions, !wide && s.identityActionsPhone]}>
            {signedIn ? (
              <Button
                label={busy === 'signOut' ? 'signing out…' : 'sign out'}
                onPress={signOut}
                variant="outline"
                disabled={busy === 'signOut'}
                full={!wide}
                accessibilityLabel="sign out"
                accessibilityHint="your wardrobes stay in your account and come back when you sign in"
              />
            ) : (
              <>
                <Button label="sign in" onPress={() => router.push('/sign-in')} full={!wide} accessibilityHint="we email you a code, no password" />
              </>
            )}
          </View>
        </Reveal>
      )}

      <View style={s.sectionHead}>
        <Kicker>on this device</Kicker>
        <Text style={s.sectionTitle} accessibilityRole="header" {...headingLevel(2)}>
          your data
        </Text>
      </View>

      <View style={s.stats}>
        <Stat s={s} value={items.length} label={items.length === 1 ? 'saved piece' : 'saved pieces'} />
        <Stat s={s} value={wardrobeCount} label={wardrobeCount === 1 ? 'wardrobe' : 'wardrobes'} />
        <Stat s={s} value={posts.length} label={posts.length === 1 ? 'piece you own' : 'pieces you own'} />
        <Stat s={s} value={entries.length} label={entries.length === 1 ? 'recent search' : 'recent searches'} />
        <View style={s.stat} accessible accessibilityLabel={hasFit ? 'fit profile saved' : 'no fit profile yet'}>
          <Text style={[s.statWord, !hasFit && s.statWordOff]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
            {hasFit ? 'saved' : 'not yet'}
          </Text>
          <Text style={s.statLabel}>fit profile</Text>
        </View>
      </View>

      <View style={s.actions}>
        <Action
          s={s}
          wide={wide}
          order={0}
          icon={<DownloadIcon size={22} color={Brand.red} />}
          title="export my data"
          text={Platform.OS === 'web' ? 'everything saved on this device, as one file you can keep.' : 'everything saved on this device, as text you can send yourself and keep.'}
          after={note('export')}>
          <Button
            label={busy === 'export' ? 'preparing export…' : 'export'}
            onPress={exportData}
            variant="outline"
            disabled={busy === 'export'}
            icon={(color) => <DownloadIcon size={17} color={color} />}
            accessibilityLabel="export my data"
            accessibilityHint="shares everything saved on this device as a text file you can keep"
          />
        </Action>

        <Action
          s={s}
          wide={wide}
          order={1}
          icon={<TrashIcon size={22} color={Brand.red} />}
          title="erase everything from this device"
          text="resets your wardrobe, fit profile, tagged pieces and search history here. this can’t be undone."
          after={note('erase')}
          confirm={
            asking === 'erase' && (
              <Confirm
                s={s}
                title="erase everything from this device?"
                text="your wardrobe, fit profile, tagged pieces and search history on this device will be reset. this can’t be undone."
                yes={busy === 'erase' ? 'erasing…' : 'erase'}
                yesLabel="yes, erase everything"
                busy={busy === 'erase'}
                onYes={eraseLocal}
                onNo={() => setAsking(null)}
              />
            )
          }>
          <Button label="erase…" onPress={() => setAsking('erase')} variant="outline" accessibilityLabel="erase everything from this device" accessibilityHint="asks you to confirm first" />
        </Action>

        {signedIn && (
          <Action
            s={s}
            wide={wide}
            order={2}
            icon={<ProfileIcon size={22} color={Brand.red} />}
            title="delete account"
            text="deletes your profile and the wardrobes saved in it. what’s on this device stays unless you also erase it."
            after={note('delete')}
            confirm={
              asking === 'delete' && (
                <Confirm
                  s={s}
                  title="delete your account?"
                  text="this deletes your profile and the wardrobes saved to it, for good. what’s on this device stays unless you also erase it."
                  yes={busy === 'delete' ? 'deleting…' : 'delete account'}
                  yesLabel="yes, delete my account"
                  busy={busy === 'delete'}
                  onYes={deleteAccount}
                  onNo={() => setAsking(null)}
                />
              )
            }>
            <Button label="delete…" onPress={() => setAsking('delete')} variant="outline" disabled={busy === 'delete'} accessibilityLabel="delete account" accessibilityHint="asks you to confirm first" />
          </Action>
        )}
      </View>

      {account.configured && (
      <Text style={s.footnote}>
        signed in, your wardrobes are saved to your profile. signing out takes them off this device; they come back when you sign in again. your sizes, fit profile and searches always stay on
        this device only.
      </Text>
      )}
    </SheetPage>
  );
}

/** One count of what's on this device, in the logo's numerals. */
function Stat({ s, value, label }: { s: Styles; value: number; label: string }) {
  return (
    <View style={s.stat} accessible accessibilityLabel={`${value} ${label}`}>
      <CountUp value={value} style={s.statNumber} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE} />
      <Text style={s.statLabel}>{label}</Text>
    </View>
  );
}

/** One thing you can do with your data: what it is, the button, and — when it can't be undone — the "are you sure?" that takes the card over. */
function Action({ s, wide, order, icon, title, text, confirm, after, children }: { s: Styles; wide: boolean; order: number; icon: ReactNode; title: string; text: string; confirm?: ReactNode; after?: ReactNode; children: ReactNode }) {
  return (
    <Reveal delay={order * 70} style={[s.card, !wide && s.cardPhone]}>
      <View style={[s.action, !wide && s.actionPhone]}>
        <View style={s.actionIcon}>{icon}</View>
        <View style={s.actionText}>
          <Text style={s.actionTitle}>{title}</Text>
          <Text style={s.actionSub}>{text}</Text>
        </View>
        {!confirm && children}
      </View>
      {confirm}
      {after}
    </Reveal>
  );
}

function Confirm({ s, title, text, yes, yesLabel, busy, onYes, onNo }: { s: Styles; title: string; text: string; yes: string; yesLabel: string; busy: boolean; onYes: () => void; onNo: () => void }) {
  return (
    <View style={[s.confirm, enter({ opacity: 0, transform: 'translate3d(0, 10px, 0)' }, Dur.base, 0, Ease.out)]} accessibilityRole="alert">
      <Text style={s.confirmTitle}>{title}</Text>
      <Text style={s.confirmText}>{text}</Text>
      <View style={s.confirmRow}>
        <Button label={yes} onPress={onYes} variant="onRed" disabled={busy} accessibilityLabel={yesLabel} />
        <Pressable onPress={onNo} disabled={busy} hitSlop={8} style={({ hovered }) => [s.cancel, hovered && s.cancelHover]} accessibilityRole="button" accessibilityLabel="cancel">
          <Text style={s.cancelText} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
            cancel
          </Text>
        </Pressable>
      </View>
    </View>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    notice: { flexDirection: 'row', alignItems: 'flex-start', gap: 12, marginTop: 24, padding: 18, borderRadius: 18, backgroundColor: c.accentSoft },
    noticeText: { flex: 1, fontFamily: Fonts.sansMedium, fontSize: 14.5, lineHeight: 21, color: c.text },

    card: { backgroundColor: c.card, borderRadius: 22, padding: 28, boxShadow: '0 1px 2px rgba(30,27,24,0.05)' },
    cardPhone: { padding: 18 },
    label: { fontFamily: Fonts.sansBold, fontSize: 11.5, letterSpacing: 2, textTransform: 'uppercase', color: Brand.red },

    identity: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 18, marginTop: 20 },
    avatar: { width: 56, height: 56, borderRadius: 28, backgroundColor: Brand.red, alignItems: 'center', justifyContent: 'center' },
    avatarOff: { backgroundColor: c.accentSoft },
    identityText: { flex: 1, minWidth: 180, gap: 4 },
    identityValue: { fontFamily: Fonts.sansSemi, fontSize: 17, color: c.text },
    identityCaption: { fontFamily: Fonts.sans, fontSize: 13, color: c.textFaint },
    identityActions: { flexDirection: 'row', gap: 10 },
    identityActionsPhone: { flexDirection: 'column', width: '100%' },

    sectionHead: { marginTop: 56 },
    sectionTitle: { fontFamily: Fonts.logo, fontSize: 46, lineHeight: 46, color: c.text, textTransform: 'uppercase', marginTop: 10 },

    // What's on this device, counted — so export and erase are about something you can see.
    stats: { flexDirection: 'row', flexWrap: 'wrap', marginTop: 20, borderTopWidth: 1.5, borderTopColor: Brand.red },
    stat: { flexGrow: 1, flexBasis: 140, paddingTop: 18, paddingBottom: 6, paddingRight: 12 },
    statNumber: { fontFamily: Fonts.logo, fontSize: 52, lineHeight: 56, color: Brand.red },
    statWord: { fontFamily: Fonts.logo, fontSize: 30, lineHeight: 56, color: Brand.red, textTransform: 'uppercase' },
    statWordOff: { color: c.textFaint },
    statLabel: { fontFamily: Fonts.sansMedium, fontSize: 13.5, color: c.textDim, marginTop: 2 },

    actions: { gap: 14, marginTop: 28 },
    action: { flexDirection: 'row', alignItems: 'center', gap: 18 },
    actionPhone: { flexWrap: 'wrap', gap: 14 },
    actionIcon: { width: 52, height: 52, borderRadius: 26, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center' },
    actionText: { flex: 1, minWidth: 200, gap: 4 },
    actionTitle: { fontFamily: Fonts.display, fontSize: 19, color: c.text },
    actionSub: { fontFamily: Fonts.sans, fontSize: 14, lineHeight: 20, color: c.textDim },

    said: { flexDirection: 'row', alignItems: 'center', gap: 8, marginTop: 16, paddingTop: 16, borderTopWidth: 1, borderTopColor: c.line },
    saidText: { flex: 1, fontFamily: Fonts.sansMedium, fontSize: 14, lineHeight: 20, color: c.text },
    saidBad: { color: Brand.red },

    confirm: { marginTop: 18, padding: 22, borderRadius: 18, backgroundColor: Brand.red },
    confirmTitle: { fontFamily: Fonts.display, fontSize: 20, color: Brand.offWhite },
    confirmText: { fontFamily: Fonts.sans, fontSize: 14.5, lineHeight: 21, color: Brand.offWhite, opacity: 0.92, marginTop: 6, maxWidth: 560 },
    confirmRow: { flexDirection: 'row', alignItems: 'center', gap: 20, marginTop: 18 },
    cancel: { height: 48, justifyContent: 'center', ...web({ cursor: 'pointer' }) },
    cancelHover: { opacity: 0.75 },
    cancelText: { fontFamily: Fonts.sansBold, fontSize: 13.5, letterSpacing: 1, textTransform: 'uppercase', color: Brand.offWhite, textDecorationLine: 'underline' },

    footnote: { fontFamily: Fonts.sans, fontSize: 13, lineHeight: 20, color: c.textFaint, marginTop: 28, maxWidth: 760 },
  });
