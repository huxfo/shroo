import { Jost_500Medium, Jost_600SemiBold, Jost_700Bold, useFonts } from '@expo-google-fonts/jost';
import { ClerkProvider } from '@clerk/expo';
import { tokenCache } from '@clerk/expo/token-cache';
import { Redirect, Stack, usePathname, useRouter } from 'expo-router';
import { StatusBar } from 'expo-status-bar';
import * as SplashScreen from 'expo-splash-screen';
import { ReactNode, useEffect, useState } from 'react';
import { Platform, StyleSheet, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { BootSplash } from '@/components/BootSplash';
import { Notice } from '@/components/Notice';
import { StorageNotice } from '@/components/StorageNotice';
import { AskPrompt } from '@/components/AskPrompt';
import { ConsentBanner } from '@/components/ConsentBanner';
import { WelcomePrompt } from '@/components/WelcomePrompt';
import { WardrobePickerProvider } from '@/components/WardrobePicker';
import { SiteHeader } from '@/components/web/SiteHeader';
import { trackVisit } from '@/constants/analytics';
import { webSafeTokenCache } from '@/constants/auth';
import { hydrateCatalog } from '@/constants/catalog';
import { createErrorWebhookSink } from '@/constants/errorWebhookSink';
import { reportError, setErrorSink } from '@/constants/errorReporting';
import { ClerkAccountProvider, LocalOnlyAccountProvider } from '@/contexts/AuthContext';
import { DepartmentProvider } from '@/contexts/DepartmentContext';
import { ProfileProvider } from '@/contexts/ProfileContext';
import { SearchProvider } from '@/contexts/SearchContext';
import { SearchHistoryProvider } from '@/contexts/SearchHistoryContext';
import { StylePreferencesProvider } from '@/contexts/StylePreferencesContext';
import { ThemeProvider, useTheme } from '@/contexts/ThemeContext';
import { WardrobeProvider } from '@/contexts/WardrobeContext';
import { isWebGateActive, isWebGateAllowedPath } from '@/constants/webGate';
import { SELF_TITLED_PREFIXES } from '@/constants/pageTitle';

/** Version tag for the `tab-icon-*` files (browser-tab icon, see below). */
const TAB_ICON_VERSION = '1';

/** Set from `EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY` — see `.env.example`. Read once at module scope. */
const CLERK_PUBLISHABLE_KEY = process.env.EXPO_PUBLIC_CLERK_PUBLISHABLE_KEY;

/**
 * Wraps the raw Clerk SDK provider only when a publishable key is configured
 * for this build — a passthrough otherwise. The app must never crash or
 * require a key just to run in its default, fully-offline, anonymous mode.
 *
 * `tokenCache` from `@clerk/expo/token-cache` is backed by `expo-secure-store`,
 * which has no web implementation (see `webSafeTokenCache` for the specifics) —
 * passing it in on web wouldn't degrade gracefully, it would throw the moment
 * Clerk tried to read or write a token. Native keeps the secure cache; web
 * falls back to Clerk's own browser session handling (cookies), which is what
 * `@clerk/expo` already uses under the hood when rendering for web.
 */
function ClerkGate({ children }: { children: ReactNode }) {
  if (!CLERK_PUBLISHABLE_KEY) return <>{children}</>;
  return (
    <ClerkProvider publishableKey={CLERK_PUBLISHABLE_KEY} tokenCache={webSafeTokenCache(tokenCache, Platform.OS)}>
      {children}
    </ClerkProvider>
  );
}

/**
 * `ClerkAccountProvider` calls `useWardrobe()` / `useStylePreferences()` /
 * `useProfile()` / `useSearchHistory()` internally to drive first-login merge
 * (see `contexts/AuthContext.tsx`), so this must be mounted *inside* every
 * data provider — never above them.
 */
function AccountLayer({ children }: { children: ReactNode }) {
  if (!CLERK_PUBLISHABLE_KEY) return <LocalOnlyAccountProvider>{children}</LocalOnlyAccountProvider>;
  return <ClerkAccountProvider>{children}</ClerkAccountProvider>;
}

/** Branded, production-safe error boundary — never shows users a stack trace. */
export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

SplashScreen.preventAutoHideAsync().catch(() => {});

// Noot — the face the Shroo logo is set in (SIL OFL, `public/fonts/Noot-OFL.txt`).
const NOOT = { Noot: require('../assets/fonts/Noot-Regular.ttf') };
const ANDROID_FONTS = { Jost_500Medium, Jost_600SemiBold, Jost_700Bold, ...NOOT };

export default function RootLayout() {
  // Futura for all text — see `Fonts` in `constants/theme.ts`. iOS uses its
  // built-in Futura and the website declares its own faces in `+html.tsx`, so
  // only Android loads Jost, the free Futura-style fallback. Noot, the logo's
  // face (`Fonts.logo`), is loaded by both apps; the website declares it too.
  const [loaded, error] = useFonts(Platform.OS === 'android' ? ANDROID_FONTS : Platform.OS === 'ios' ? NOOT : {});

  // A font that fails to load is not fatal — the OS falls back to a system face.
  // Report it and carry on rather than blanking the whole app.
  useEffect(() => {
    if (error) reportError(error, { scope: 'route', detail: { phase: 'font-load' } });
  }, [error]);

  // Native holds the OS splash until fonts load. The website never waits:
  // its pre-rendered HTML is already on screen, and blanking it for a font
  // swap would be a loading screen by another name — text renders in the
  // fallback face for a moment instead.
  const ready = Platform.OS === 'web' || loaded || !!error;

  // Load the persisted retailer cache and confirm each shop's currency once.
  // Never blocks the UI: products render unverified and fill in as the shops
  // answer (see `hooks/useLiveProducts`), so a failure here just means less is
  // cached, not that anything is shown as more certain than it is. Runs on
  // every platform, including web — the deployed website shows the real
  // catalog now (discover, search, wardrobe, profile all live there), so it
  // needs the same live retailer reads native does.
  useEffect(() => {
    void hydrateCatalog();
  }, []);

  // One anonymous "visit" for the stats page (shroo.uk only; see `constants/analytics.ts`).
  useEffect(() => {
    trackVisit();
  }, []);

  // A no-op unless `EXPO_PUBLIC_ERROR_WEBHOOK_URL` is set (see
  // `constants/errorWebhookSink.ts`) — the app reports nowhere by default.
  useEffect(() => {
    setErrorSink(createErrorWebhookSink());
  }, []);

  useEffect(() => {
    if (ready) SplashScreen.hideAsync().catch(() => {});
  }, [ready]);

  if (!ready) return null;

  return (
    <SafeAreaProvider>
      <ThemeProvider>
        <ClerkGate>
          <StylePreferencesProvider>
            <WardrobeProvider>
              <WardrobePickerProvider>
              <ProfileProvider>
                <SearchProvider>
                  <SearchHistoryProvider>
                    <DepartmentProvider>
                      <AccountLayer>
                        <ThemedNavigator />
                      </AccountLayer>
                    </DepartmentProvider>
                  </SearchHistoryProvider>
                </SearchProvider>
              </ProfileProvider>
              </WardrobePickerProvider>
            </WardrobeProvider>
          </StylePreferencesProvider>
        </ClerkGate>
      </ThemeProvider>
    </SafeAreaProvider>
  );
}

function ThemedNavigator() {
  const { c } = useTheme();
  // The animated boot splash is an app-only feature — someone opening the
  // website lands straight on the page they asked for.
  const [introDone, setIntroDone] = useState(Platform.OS === 'web');
  const pathname = usePathname();
  const router = useRouter();

  // The static export's own <title> (set per-route by
  // `scripts/injectRouteMetadata.js`, read by crawlers and a cold page
  // load) isn't reliably what sticks once the app hydrates and someone
  // navigates client-side — confirmed: Safari ended up showing the bare
  // URL in the tab instead of falling back to it. This sets
  // `document.title` explicitly on every route change rather than trusting
  // whatever the framework left behind. Deliberately simpler than the rich
  // per-route SEO titles that file sets: this is what a live session
  // actually needs in the tab, not what a search result shows.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    if (SELF_TITLED_PREFIXES.some((prefix) => pathname.startsWith(prefix))) return; // the page names itself (usePageTitle)
    const name = INFO_PAGES[pathname] ?? APP_PAGES[pathname];
    // A page that isn't one of ours (the not-found page) names itself.
    if (!name && pathname !== '/' && !pathname.startsWith('/wardrobe/')) return;
    // Lower case throughout, the way the site writes its own name (Sam, Dec 2026).
    document.title = (name ? `${name} · shroo` : pathname.startsWith('/wardrobe/') ? 'wardrobe · shroo' : 'shroo').toLowerCase();
  }, [pathname]);

  // Browser tab icon: red S on cream. The page's HTML links the cream-S-on-red
  // icons that Google, link previews and home screens use; Safari in dark mode
  // puts a white plate behind that red square in the tab, so once the app runs
  // in a browser every rel="icon" is pointed at the cream tab version instead.
  // Safari's tab uses the largest rel="icon", hence all of them. Bump
  // TAB_ICON_VERSION when the tab-icon-* artwork changes.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    document.querySelectorAll<HTMLLinkElement>('link[rel="icon"]').forEach((link) => {
      const big = parseInt(link.getAttribute('sizes') ?? '', 10) > 48;
      link.href = `/tab-icon-${big ? 192 : link.getAttribute('sizes')?.startsWith('16') ? 32 : 64}.png?v=${TAB_ICON_VERSION}`;
      link.type = 'image/png';
    });
  }, []);

  // Pre-launch gate — website only, see `constants/webGate.ts`. Checked
  // ahead of the boot splash/Stack entirely: a gated route should never
  // mount even briefly, not flash and then redirect.
  if (isWebGateActive() && !isWebGateAllowedPath(pathname)) {
    return <Redirect href="/" />;
  }

  return (
    <>
      <StatusBar style="dark" />
      <View style={styles.app}>
        {/* Pages outside the tabs (a product, a shop page, a wardrobe
            category) have no tab bar, so they get the same header here — on
            the website and in the app — plus a back arrow. The menu, search
            and wardrobe stay one click away wherever you are. */}
        {(isPageOutsideTabs(pathname) || isWebStandalonePage(pathname)) && (
          <SiteHeader
            // Always back to the main feed: unwinds to the existing home
            // screen (however many products deep) rather than stacking a
            // new one. The logo clears any search first.
            onHome={() => router.dismissTo('/')}
            onBack={() => (router.canGoBack() ? router.back() : router.replace('/'))}
            onWardrobe={() => router.dismissTo('/wardrobe')}
            onProfile={() => router.dismissTo('/profile')}
          />
        )}
        <Stack
          screenOptions={{
            headerShown: false,
            contentStyle: { backgroundColor: c.bg },
          }}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="search" options={{ presentation: 'modal' }} />
          <Stack.Screen name="style" options={{ presentation: 'modal' }} />
          <Stack.Screen name="profile-edit" options={{ presentation: 'modal' }} />
          <Stack.Screen name="profile-add" options={{ presentation: 'modal' }} />
          <Stack.Screen name="checkout" options={{ presentation: 'modal' }} />
          <Stack.Screen name="account" options={{ presentation: 'modal' }} />
          <Stack.Screen name="sign-in" options={{ presentation: 'modal' }} />
          <Stack.Screen name="sign-up" options={{ presentation: 'modal' }} />
          <Stack.Screen name="reset-password" options={{ presentation: 'modal' }} />
          <Stack.Screen name="listing/[id]" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="wardrobe/[category]" options={{ animation: 'slide_from_right' }} />
          <Stack.Screen name="story/[id]" options={{ animation: 'slide_from_right' }} />
        </Stack>
      </View>
      {introDone && <StorageNotice />}
      {introDone && <ConsentBanner />}
      {introDone && <AskPrompt />}
      {introDone && <WelcomePrompt />}
      <Notice />
      {!introDone && <BootSplash onDone={() => setIntroDone(true)} />}
    </>
  );
}

/** The housekeeping pages the footer links to (`components/web/InfoShell.tsx`), and what each is called in the browser tab. */
const INFO_PAGES: Record<string, string> = {
  '/about': 'About',
  '/how-it-works': 'How it works',
  '/faq': 'Questions',
  '/contact': 'Contact',
  '/list-your-shop': 'List your shop',
  '/join': 'Get the emails',
  '/privacy': 'Privacy',
  '/terms': 'Terms of use',
  '/cookies': 'Cookies',
};

/** The app's own pages, as named in the browser tab. */
const APP_PAGES: Record<string, string> = {
  '/search': 'Search',
  '/style': 'Your sizes',
  '/wardrobe': 'Wardrobe',
  '/profile': 'You',
  '/checkout': 'Shopping list',
  '/account': 'Account',
  '/sign-in': 'Sign in',
  '/sign-up': 'Sign up',
  '/shop/women': 'Shop women',
  '/shop/men': 'Shop men',
  '/shop/all': 'Shop everything',
  '/shops': 'The shops',
};

/** Routes rendered by the root Stack rather than inside the tab layout. */
function isPageOutsideTabs(pathname: string): boolean {
  return (
    ['/listing/', '/wardrobe/', '/shop/', '/shops/', '/story/'].some((prefix) => pathname.startsWith(prefix)) || pathname === '/shops' || pathname in INFO_PAGES
  );
}

/**
 * Pages the app slides up as sheets (the shopping list, your fit, the
 * account page…) are ordinary pages on the website, reachable by a link or a
 * refresh — so there they keep the site's header like every other page,
 * rather than leaving you on a page with no way home.
 */
function isWebStandalonePage(pathname: string): boolean {
  return Platform.OS === 'web' && ['/checkout', '/style', '/account', '/profile-add', '/profile-edit', '/sign-in', '/sign-up', '/reset-password'].includes(pathname);
}

const styles = StyleSheet.create({ app: { flex: 1 } });
