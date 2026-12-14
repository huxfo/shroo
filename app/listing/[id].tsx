import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type RefObject } from 'react';
import { Image, Platform, Pressable, ScrollView, Share, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BrandMark } from '@/components/BrandMark';
import { ErrorScreen } from '@/components/ErrorScreen';
import { BackIcon, BagIcon, CheckIcon, ExternalIcon, PinIcon, RulerIcon, ShareIcon, VerifiedIcon, WardrobeIcon } from '@/components/icons/ShrooIcons';
import { Skeleton } from '@/components/motion/Skeleton';
import { Gallery, SwipeGallery, thumbsWidth } from '@/components/product/Gallery';
import { PieceRail } from '@/components/product/PieceRail';
import { ProductImage } from '@/components/ProductImage';
import { SiteFooter } from '@/components/SiteFooter';
import { Accordion } from '@/components/ui/Accordion';
import { Button } from '@/components/ui/Button';
import { Display } from '@/components/ui/Display';
import { useSaveToWardrobe } from '@/components/WardrobePicker';
import { LOGO_BAR_H } from '@/components/web/LogoBar';
import { track } from '@/constants/analytics';
import { cartLinkFor, getRetailer, preloadCatalogEntry, reportProductData, resolveProduct, retryCatalog, sizeOptions, unwrapId } from '@/constants/catalog';
import type { Listing } from '@/constants/catalog';
import { fitCues } from '@/constants/fit/descriptionCues';
import { isValidHttpUrl, openExternal } from '@/constants/links';
import { tell } from '@/constants/notice';
import { openShopCheckout } from '@/constants/shopCheckout';
import { checksOutInShroo } from '@/constants/shopCheckoutShops';
import { Dur, Ease, enter, Moves, play, transition, web } from '@/constants/motion';
import { describeProduct, shortSize, sortSizes } from '@/constants/productDetails';
import { similarProducts } from '@/constants/similar';
import { HONEST_NOTE, YOUR_SIZE_LABEL } from '@/constants/fit/yourSize';
import { yourSizeFor } from '@/constants/fitFilter';
import { SizeDial } from '@/components/fit/SizeGauge';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, type Palette } from '@/constants/theme';
import { useStylePreferences } from '@/contexts/StylePreferencesContext';
import { useTheme, useThemedStyles } from '@/contexts/ThemeContext';
import { useWardrobe } from '@/contexts/WardrobeContext';
import { useCatalogLoadStatus, useCatalogPreviewVersion } from '@/hooks/useCatalogLoadStatus';
import { useLiveProducts } from '@/hooks/useLiveProducts';
import { usePageScroll } from '@/hooks/usePageScroll';
import { headingLevel } from '@/constants/a11y';
import { usePageTitle } from '@/constants/pageTitle';
import { useAffiliateConsent } from '@/constants/consent';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

/** At or above this window width the page goes two-column: photos left, details right. */
const WIDE_LAYOUT_MIN = 900;
/** The page never grows wider than this; past it, the margins do. */
const PAGE_MAX = 1360;
/** Width ÷ height assumed for the photo until it has loaded (a 4:5 product shot). */
const DEFAULT_PHOTO_ASPECT = 0.8;

/** Each line of the details column rises into place a beat after the one above. */
const rise = (order: number) => enter({ opacity: 0, transform: 'translate3d(0, 14px, 0)' }, Dur.slow, 80 + order * 70);

export default function ListingScreen() {
  const router = useRouter();
  const { c } = useTheme();
  const s = useThemedStyles(makeStyles);
  const { width, height } = useWindowDimensions();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const [imgAspect, setImgAspect] = useState<number | null>(null);

  const { isSaved, items, savedIds } = useWardrobe();

  // Resolve the product from its id alone — routes carry no payload, so this is
  // all a deep link or a cold reload has to go on. `items` is a dependency so it
  // re-resolves once the wardrobe hydrates (saved copies back the repository for
  // anything that has since left the browse feed).
  // On the website the catalogue loads just after the page, so a product link
  // opened cold must wait for it rather than report the piece as missing.
  const loadStatus = useCatalogLoadStatus();
  const catalogReady = loadStatus === 'ready';
  // Don't wait for every shop: fetch this piece's own shop first, so a shared
  // link opens as soon as that one small file arrives.
  const previewVersion = useCatalogPreviewVersion();
  useEffect(() => {
    void preloadCatalogEntry(id);
  }, [id]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const known = useMemo<Listing | null>(() => resolveProduct(id) ?? null, [id, items, catalogReady, previewVersion]);
  const knownNow = !!known;

  // Ask the shop about this exact product as the screen opens. Everything
  // trust-sensitive below — price, which sizes can be bought, the fabric — comes
  // from that answer, not from anything bundled.
  const { verify, recheck, resolve, failures } = useLiveProducts();
  // Only once the catalogue has loaded: asked any earlier (a product link
  // opened cold on the website), the lookup finds nothing, is recorded as a
  // failed check and is never asked again — "price not confirmed" forever.
  useEffect(() => {
    if (id && (catalogReady || knownNow)) verify([id]);
  }, [id, verify, catalogReady, knownNow]);

  // "You may also like" — similar pieces, checked with their shops too so the
  // prices shown are real ones.
  const similar = useMemo(() => (known ? similarProducts(known, 12) : []), [known]);
  useEffect(() => {
    if (similar.length) verify(similar.map((p) => p.id));
  }, [similar, verify]);

  const listing = known ? resolve(known) : null;
  usePageTitle(listing ? `${listing.title} by ${listing.brand}` : undefined);
  const checkFailure = id ? failures[id] : undefined;
  // The commission line only makes sense once someone has said yes to affiliate links.
  const affiliateOn = useAffiliateConsent() === 'yes';

  // One anonymous product view for the stats page, once the piece is known.
  const viewed = useRef<string | null>(null);
  const viewedShop = listing?.brand;
  useEffect(() => {
    if (!id || !viewedShop || viewed.current === id) return;
    viewed.current = id;
    track('view', { shop: viewedShop });
  }, [id, viewedShop]);

  // If a well-formed catalogue id doesn't resolve, let the provider know.
  useEffect(() => {
    if (listing || !id || !catalogReady) return;
    const base = unwrapId(id);
    if (base.startsWith('cur:')) {
      reportProductData({ productId: id, issue: 'unavailable', note: 'no longer resolves from a listing link' });
    }
  }, [listing, id, catalogReady]);

  const { sizes: fitSizes, hasUsualSize } = useStylePreferences();

  // The retailer's published size run — what the garment comes in. Separate from
  // what's buyable, which `availability` answers.
  const sizes = useMemo(() => (listing ? sizeOptions(listing.availability) : []), [listing]);

  // "Your size": the shop's live size list and stock against the sizes you gave.
  const guidance = useMemo(() => (listing ? yourSizeFor(listing, fitSizes) : null), [listing, fitSizes]);

  // Size the stage to the photo's real proportions so nothing is cropped or squashed.
  const heroImageUrl = listing?.images?.[0] ?? listing?.image ?? null;
  useEffect(() => {
    if (!heroImageUrl) return;
    let alive = true;
    Image.getSize(
      heroImageUrl,
      (w, h) => {
        if (alive && w > 0 && h > 0) setImgAspect(w / h);
      },
      () => {},
    );
    return () => {
      alive = false;
    };
  }, [heroImageUrl]);

  const buyable = sizes.filter((o) => o.state === 'in-stock').map((o) => o.size);
  // Only ever suggest a size the shop says can actually be bought.
  const suggestedSize = guidance?.size && guidance.level !== 'no'
    ? buyable.find((x) => x.toUpperCase() === guidance.size!.toUpperCase()) ?? null
    : null;
  const [pickedSize, setPickedSize] = useState<string | null>(null);
  const [photo, setPhoto] = useState(0);
  const [copied, setCopied] = useState(false);
  const saved = listing ? isSaved(listing.id) : false;
  const saveToWardrobe = useSaveToWardrobe();
  // Save the size the shopper picked, so "buy all" can put that exact variant
  // in the shop's cart. With no size picked it saves the piece alone.
  const toggleSave = () => listing && saveToWardrobe(pickedSize ? { ...listing, size: pickedSize } : listing);
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  // The buy bar slides in once the buy button itself has scrolled away
  // (`buyEdge`: how far down the page that is — measured, not guessed).
  const screen = useRef<View>(null);
  const buyEdge = useRef(640);

  // Wide screens (desktop web, tablets): the photos on the left, everything
  // else in a column on the right. Narrow screens stack, with buy and save
  // pinned to the bottom edge.
  const wide = width >= WIDE_LAYOUT_MIN;

  // The product list couldn't be downloaded: say so, with a real retry — not
  // an endless spinner, and not "we can't find this piece" (we never looked).
  if (!listing && loadStatus === 'failed') {
    return (
      <ErrorScreen
        variant="offline"
        title="can’t load this piece"
        message="shroo couldn’t pull the catalogue just now. check your connection and try again."
        onRetry={() => void retryCatalog()}
        onHome={goBack}
        homeLabel={router.canGoBack() ? 'go back' : 'back to discover'}
      />
    );
  }

  // The shape of the page while the catalogue arrives: a photo, a few lines.
  if (!listing && !catalogReady) {
    return (
      <View style={s.screen} accessibilityRole="progressbar" accessibilityLabel="loading this piece">
        <View style={[s.loading, wide ? s.loadingWide : null]}>
          <Skeleton width={wide ? 520 : '100%'} height={wide ? Math.min(650, height - 200) : Math.round(height * 0.5)} radius={wide ? 6 : 0} />
          <View style={[s.loadingLines, !wide && s.loadingLinesNarrow]}>
            <Skeleton width={110} height={14} radius={7} />
            <Skeleton width="92%" height={30} radius={8} />
            <Skeleton width="60%" height={30} radius={8} />
            <Skeleton width={96} height={24} radius={8} style={s.loadingGap} />
            <Skeleton width="100%" height={58} radius={29} style={s.loadingGap} />
          </View>
        </View>
      </View>
    );
  }

  if (!listing) {
    return (
      <SafeAreaView style={s.screen} edges={['bottom']}>
        <View style={s.notFound}>
          <View style={s.notFoundIcon}>
            <PinIcon size={26} color={Brand.red} />
          </View>
          <Display size={wide ? 44 : 30} color={c.text} align="center">
            we can’t find this piece
          </Display>
          <Text style={s.missingSub}>
            it may have sold out or been pulled from the shops we track since it was saved or shared.
          </Text>
          <Button
            label={router.canGoBack() ? 'go back' : 'back to discover'}
            onPress={goBack}
            variant="outline"
            icon={(color) => <BackIcon size={17} color={color} weight={2} />}
            style={s.centered}
          />
        </View>
      </SafeAreaView>
    );
  }

  const gallery = listing.images && listing.images.length > 1 ? listing.images : [listing.image];
  const aspect = Math.max(0.6, Math.min(1.25, imgAspect ?? DEFAULT_PHOTO_ASPECT));

  // Wide: the stage takes the photo's own shape — as tall as the window
  // allows under the bar, as wide as the photo then is — so there are no
  // empty bands beside it and the details start right where the photo ends.
  const pad = width >= 1200 ? 48 : 28;
  const inner = Math.min(width, PAGE_MAX) - pad * 2;
  const gap = width >= 1200 ? 64 : 36;
  const infoW = Math.round(Math.max(330, Math.min(460, inner * 0.36)));
  const stageMaxW = inner - infoW - gap - thumbsWidth(gallery.length);
  const stageMaxH = Math.max(420, Math.min(840, height - LOGO_BAR_H - 104));
  const stageH = Math.round(Math.min(stageMaxH, stageMaxW / aspect));
  const stageW = Math.round(Math.min(stageMaxW, stageH * aspect));
  // Narrow: the photo runs edge to edge, never so tall the name falls off the screen.
  const naturalH = imgAspect ? width / imgAspect : height * 0.56;
  const swipeH = Math.round(Math.min(height * 0.66, Math.max(height * 0.42, naturalH)));
  // The rail under the page lines up with the capped page above it.
  const railPad = pad + Math.max(0, (width - PAGE_MAX) / 2);

  // Shroo takes no payment — the CTA just opens the retailer's own page. If the
  // saved link is missing/broken, fall back to a search on the retailer's site.
  const buyFallback = getRetailer(listing.brand)?.search(listing.title);
  const canBuy = isValidHttpUrl(listing.productUrl) || isValidHttpUrl(buyFallback);
  // The screen-reader label says exactly where the button goes — the piece
  // itself, or a search on the shop's site.
  const buyLabel = isValidHttpUrl(listing.productUrl)
    ? `buy now at ${listing.brand}`
    : isValidHttpUrl(buyFallback)
      ? `buy now, opens a search on ${listing.brand}`
      : 'buy link unavailable';
  // For a shop that checks out on Shroo (`constants/shopCheckoutShops.ts`),
  // the piece in the picked size goes straight into the shop's own checkout,
  // opened over this page; the shopper pays the shop there. With no size
  // picked yet (or a size the shop can't match) it opens the shop's page.
  const inShroo = checksOutInShroo(listing.storeId);
  const checkoutLink =
    inShroo && listing.storeId ? cartLinkFor(listing.storeId, [{ product: pickedSize ? { ...listing, size: pickedSize } : listing, quantity: 1 }]) : undefined;
  const checkoutUrl = checkoutLink && checkoutLink.excluded.length === 0 ? checkoutLink.url : undefined;
  const buy = () => {
    if (inShroo && !pickedSize && buyable.length > 0) {
      tell('pick your size', `choose a size above, then ${listing.brand}’s checkout opens here with it in.`);
      return;
    }
    if (checkoutUrl) {
      openShopCheckout(checkoutUrl, {
        brand: listing.brand,
        kind: 'buy',
        items: 1,
        valueMinor: listing.priceMinor,
        fallbackUrl: isValidHttpUrl(listing.productUrl) ? listing.productUrl : checkoutUrl,
      });
      return;
    }
    openExternal(listing.productUrl, {
      fallbackUrl: buyFallback,
      label: listing.title,
      track: { kind: 'buy', shop: listing.brand, valueMinor: listing.priceMinor },
    });
  };
  const buyHint = checkoutUrl
    ? `opens ${listing.brand}'s checkout over shroo. sold by ${listing.brand}, you pay them directly.`
    : canBuy
      ? `opens ${listing.brand}'s site in your browser`
      : undefined;
  const soldOut = listing.availability.known && !listing.availability.inStock;

  // Pass the page on: the phone's own share sheet where there is one,
  // otherwise the link goes on the clipboard and the button says so.
  const share = () => {
    if (Platform.OS !== 'web') {
      Share.share({ message: `${listing.title} · ${listing.brand}\n${listing.productUrl}` }).catch(() => {});
      return;
    }
    const url = window.location.href;
    if (navigator.share && window.matchMedia?.('(pointer: coarse)').matches) {
      navigator.share({ title: listing.title, url }).catch(() => {});
      return;
    }
    navigator.clipboard
      ?.writeText(url)
      .then(() => {
        setCopied(true);
        setTimeout(() => setCopied(false), 2200);
      })
      .catch(() => {});
  };

  // The shop's copy, sorted into highlights / facts / prose (`constants/productDetails.ts`).
  const about = describeProduct(listing.description, { material: listing.material });
  const cues = fitCues(listing.description, listing.title);
  const fitWords = [
    cues.silhouette === 'oversized' ? 'oversized' : cues.silhouette === 'relaxed' ? 'relaxed' : cues.silhouette === 'fitted' ? 'fitted' : null,
    cues.stretch === 'stretch' ? 'stretchy' : cues.stretch === 'none' ? 'no stretch' : null,
    cues.shift > 0 ? 'runs small' : cues.shift < 0 ? 'runs large' : cues.trueToSize ? 'true to size' : null,
  ].filter(Boolean);
  // At a glance: colour, fabric, fit, and any measurement the shop gives (heel height, length…).
  const quickFacts = [
    listing.color ? { label: 'Colour', value: listing.color.toLowerCase() } : null,
    about.material ? { label: 'Fabric', value: about.material.replace(/^(material|fabric|composition)\s*:\s*/i, '') } : null,
    fitWords.length ? { label: 'Fit', value: fitWords.join(' · ') } : null,
    ...about.facts.filter((f) => /height|length|rise|inseam|lining|closure|strap/i.test(f.label)).slice(0, 2),
  ].filter((f): f is { label: string; value: string } => !!f);
  const sortedSizes = sortSizes(sizes, (o) => o.size);
  const moreFeatures = about.features.filter((f) => !about.highlights.includes(f));
  const specs = [
    ...quickFacts,
    ...about.facts.filter((f) => !quickFacts.some((q) => q.label === f.label)),
    sortedSizes.length
      ? { label: 'Sizes', value: sortedSizes.map((o) => (o.state === 'sold-out' ? `${shortSize(o.size)} (sold out)` : shortSize(o.size))).join(', ') }
      : null,
  ].filter((f): f is { label: string; value: string } => !!f);

  const buyButton = (compact: boolean) => (
    <Button
      label={!canBuy ? 'buy link unavailable' : compact || inShroo ? 'buy now' : `buy now at ${listing.brand}`}
      onPress={buy}
      size={compact ? 'md' : 'lg'}
      full
      disabled={!canBuy}
      trailing={inShroo ? undefined : (color) => <ExternalIcon size={compact ? 16 : 18} color={color} weight={2} />}
      accessibilityLabel={inShroo ? `buy now, sold by ${listing.brand}` : buyLabel}
      accessibilityHint={buyHint}
      style={compact ? s.grow : undefined}
    />
  );

  const info = (
    <>
      {/* 1. What it is and what it costs. */}
      <View style={[s.brandRow, rise(0)]}>
        <BrandMark brand={listing.brand} size={28} />
        <Text style={s.brand} numberOfLines={1} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
          {listing.brand}
        </Text>
        <Pressable
          onPress={share}
          hitSlop={8}
          accessibilityRole="button"
          accessibilityLabel={copied ? 'link copied' : 'share this piece'}
          style={({ hovered, pressed }) => [s.share, transition('background-color, transform', Dur.base, Ease.out), hovered && s.shareHover, pressed && s.pressed]}>
          {copied ? <CheckIcon size={16} color={Brand.red} weight={2.2} /> : <ShareIcon size={16} color={Brand.red} weight={2} />}
          <Text style={s.shareText} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
            {copied ? 'link copied' : 'share'}
          </Text>
        </Pressable>
      </View>
      <View style={rise(1)}>
        <Text style={[s.title, wide && s.titleWide]} accessibilityRole="header">
          {listing.title}
        </Text>
      </View>
      <View style={rise(2)}>
        <View style={s.priceRow}>
          {listing.price ? (
            <>
              <Text style={[s.price, wide && s.priceWide, !!listing.wasPrice && s.priceSale]}>{listing.price}</Text>
              {listing.wasPrice && <Text style={s.was}>{listing.wasPrice}</Text>}
            </>
          ) : (
            <Text style={s.priceUnknown}>{checkFailure ? 'price not confirmed' : 'checking the shop…'}</Text>
          )}
          {soldOut && (
            <View style={s.soldOut}>
              <Text style={s.soldOutText} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                sold out
              </Text>
            </View>
          )}
        </View>
        {listing.price && listing.verifiedAt !== undefined && !checkFailure && (
          <View style={s.checked}>
            <VerifiedIcon size={15} color={Brand.red} weight={2} />
            <Text style={s.checkedText}>price and sizes from {listing.brand}, just now</Text>
          </View>
        )}
        {checkFailure && (
          <View style={s.notice}>
            <Text style={s.noticeText}>
              couldn’t reach {listing.brand} just now, price and stock may have changed.{' '}
            </Text>
            {checkFailure.reason === 'check-failed' && (
              <Pressable onPress={() => id && recheck(id)} hitSlop={10} accessibilityRole="button" accessibilityLabel="check the shop again">
                <Text style={s.noticeLink}>try again</Text>
              </Pressable>
            )}
          </View>
        )}
      </View>

      {/* 2. Size — every size on show, one tap to choose. */}
      <View style={[s.sizeBlock, rise(3)]}>
        <View style={s.sizeHead}>
          <Text style={s.label} accessibilityRole="header" {...headingLevel(2)} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
            size
          </Text>
          {pickedSize && (
            <Text style={s.labelValue} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
              {shortSize(pickedSize)}
            </Text>
          )}
          <View style={s.grow} />
          {sizes.length > 0 && (
            <Pressable onPress={() => router.push('/style')} hitSlop={8} accessibilityRole="link" style={s.sizeLink}>
              {({ hovered }) => (
                <>
                  <RulerIcon size={16} color={Brand.red} weight={2} />
                  <Text style={[s.sizeLinkText, hovered && s.underline]}>{hasUsualSize ? 'your sizes' : 'add your sizes'}</Text>
                </>
              )}
            </Pressable>
          )}
        </View>
        {guidance && (
          <Pressable
            style={({ hovered }) => [s.recCard, transition('border-color', Dur.base), hovered && s.recCardHover]}
            onPress={() => router.push('/style')}
            accessibilityRole="button"
            accessibilityHint="change your sizes"
            accessibilityLabel={`${YOUR_SIZE_LABEL[guidance.level]}. ${guidance.why} ${HONEST_NOTE}`}>
            <View style={s.recIcon}>
              <SizeDial level={guidance.level} size={26} track="rgba(187,38,43,0.25)" />
            </View>
            <View style={s.recWords}>
              <Text style={s.recSize}>{YOUR_SIZE_LABEL[guidance.level]}</Text>
              <Text style={s.recReason}>
                {guidance.why} {HONEST_NOTE}
              </Text>
            </View>
          </Pressable>
        )}
        {sizes.length > 0 ? (
          <>
            <View style={s.chips} accessibilityRole="radiogroup" accessibilityLabel="pick a size">
              {sortedSizes.map(({ size: x, state }) => {
                // Only a size the shop confirmed is buyable can be picked;
                // `unknown` is its own state — not sold out, not offered either.
                const active = x === pickedSize;
                const open = state === 'in-stock';
                const isRec = !!suggestedSize && x.toUpperCase() === suggestedSize.toUpperCase();
                const note = state === 'sold-out' ? 'sold out' : state === 'unknown' ? 'not confirmed' : isRec ? 'your size' : '';
                return (
                  <Pressable
                    key={x}
                    disabled={!open}
                    onPress={() => setPickedSize(active ? null : x)}
                    accessibilityRole="radio"
                    accessibilityState={{ selected: active, disabled: !open }}
                    accessibilityLabel={`size ${x}${note ? `, ${note}` : ''}`}
                    style={({ hovered, pressed }) => [
                      s.chip,
                      transition('background-color, border-color, transform', Dur.fast, Ease.out),
                      !open && s.chipOff,
                      state === 'unknown' && s.chipUnknown,
                      hovered && open && s.chipHover,
                      active && s.chipOn,
                      pressed && open && s.pressed,
                    ]}>
                    <Text
                      style={[s.chipText, !open && s.chipTextOff, state === 'sold-out' && s.strike, active && s.chipTextOn]}
                      maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}
                      importantForAccessibility="no">
                      {shortSize(x)}
                    </Text>
                    {isRec && !active && <View style={s.chipDot} />}
                  </Pressable>
                );
              })}
            </View>
            <Text style={s.sizeNote}>
              {pickedSize
                ? checkoutUrl
                  ? `${shortSize(pickedSize)} goes straight into ${listing.brand}’s checkout when you buy.`
                  : `you’ll choose ${shortSize(pickedSize)} again on ${listing.brand}’s site, shroo takes you straight to the piece.`
                : suggestedSize
                  ? 'the red dot is your size. crossed-out sizes are sold out.'
                  : sortedSizes.some((o) => o.state === 'sold-out')
                    ? 'crossed-out sizes are sold out.'
                    : ''}
            </Text>
          </>
        ) : (
          <Text style={s.quiet}>sizes aren’t listed here, check them on {listing.brand}.</Text>
        )}
      </View>

      {/* 3. Buy / save (pinned to the bottom edge on phones). */}
      {wide && (
        <View
          style={[s.actions, rise(4)]}
          onLayout={(e) => {
            buyEdge.current = e.nativeEvent.layout.y + e.nativeEvent.layout.height + 90;
          }}>
          {buyButton(false)}
          <Button
            label={saved ? 'in your wardrobe' : 'save to wardrobe'}
            onPress={toggleSave}
            variant="outline"
            size="lg"
            full
            icon={(color) => (
              <View key={saved ? 'on' : 'off'} style={saved ? play(Moves.pop, Dur.slow, Ease.spring) : undefined}>
                <WardrobeIcon size={21} color={color} filled={saved} />
              </View>
            )}
            accessibilityLabel={saved ? 'in your wardrobes, tap to change' : 'add to wardrobe'}
          />
        </View>
      )}

      {/* 4. How buying works, in three plain lines. */}
      <View style={[s.promises, rise(5)]}>
        <View style={s.promise}>
          {inShroo ? <VerifiedIcon size={18} color={Brand.red} /> : <ExternalIcon size={18} color={Brand.red} />}
          <Text style={s.promiseText}>
            {inShroo ? `sold by ${listing.brand}, you pay them directly here on shroo` : `you pay on ${listing.brand}’s own site, not on shroo`}
          </Text>
        </View>
        <View style={s.promise}>
          <BagIcon size={18} color={Brand.red} />
          <Text style={s.promiseText}>delivery and returns are {listing.brand}’s, shown at their checkout</Text>
        </View>
        {affiliateOn && <Text style={s.promiseText}>shroo may earn a small commission if you buy. you pay the same.</Text>}
      </View>

      {/* 5. The key facts at a glance. */}
      {quickFacts.length > 0 && (
        <View style={[s.facts, rise(6)]}>
          {quickFacts.map((f) => (
            <View key={f.label} style={s.fact}>
              <Text style={s.factKey} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                {f.label}
              </Text>
              <Text style={s.factVal}>{f.value}</Text>
            </View>
          ))}
        </View>
      )}

      {/* 6. Everything the shop says about it, folded into sections. */}
      <View style={[s.folds, rise(7)]}>
        {about.highlights.length > 0 && (
          <Accordion title="highlights" defaultOpen>
            {about.highlights.map((p) => (
              <View key={p} style={s.pointRow}>
                <View style={s.pointDot} />
                <Text style={s.pointText}>{p}</Text>
              </View>
            ))}
          </Accordion>
        )}
        {(about.paragraphs.length > 0 || moreFeatures.length > 0) && (
          <Accordion title="the details" defaultOpen={about.highlights.length === 0}>
            {about.paragraphs.map((p) => (
              <Text key={p} style={s.paragraph}>
                {p}
              </Text>
            ))}
            {moreFeatures.map((p) => (
              <View key={p} style={s.pointRow}>
                <View style={s.pointDot} />
                <Text style={s.pointText}>{p}</Text>
              </View>
            ))}
          </Accordion>
        )}
        {specs.length > 0 && (
          <Accordion title="specifications">
            {specs.map((f) => (
              <View key={f.label} style={s.specRow}>
                <Text style={s.specKey}>{f.label.toLowerCase()}</Text>
                <Text style={s.specVal}>{f.value}</Text>
              </View>
            ))}
          </Accordion>
        )}
        <Accordion title="buying through shroo">
          <Text style={s.paragraph}>
            {inShroo
              ? `shroo searches the shops and shows you what they have. when you press buy, ${listing.brand}’s own checkout opens here with your size in. you pay ${listing.brand} directly, shroo never sees the payment. delivery, returns and your order all stay with ${listing.brand}.`
              : `shroo searches the shops and shows you what they have. when you press buy, we open this exact piece on ${listing.brand}’s own site, where you choose your size and pay. delivery, returns and your order all stay with ${listing.brand}.`}
          </Text>
        </Accordion>
        <View style={s.foldsEnd} />
      </View>
    </>
  );

  return (
    <View ref={screen} style={s.screen}>
      <ScrollView contentContainerStyle={!wide && s.contentNarrow} showsVerticalScrollIndicator={false} bounces={false}>
        {wide ? (
          <View style={[s.page, { paddingHorizontal: pad }]}>
            <View style={[s.crumbs, { width: thumbsWidth(gallery.length) + stageW + gap + infoW }]}>
              <View style={s.trail} accessibilityRole="none">
                <Crumb label="shop" onPress={() => router.push('/shop/all')} />
                {(listing.gender === 'women' || listing.gender === 'men') && <Crumb label={listing.gender} onPress={() => router.push(listing.gender === 'men' ? '/shop/men' : '/shop/women')} />}
                <Text style={s.trailHere} numberOfLines={1} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                  {listing.brand}
                </Text>
              </View>
            </View>
            <View style={[s.split, { gap }]}>
              {/* The photos stay put while the details scroll past them. */}
              <View style={s.pinned}>
                <Gallery listing={listing} photos={gallery} index={photo} onIndex={setPhoto} width={stageW} height={stageH} />
              </View>
              <View style={{ width: infoW }}>{info}</View>
            </View>
          </View>
        ) : (
          <>
            <SwipeGallery listing={listing} photos={gallery} index={photo} onIndex={setPhoto} width={width} height={swipeH} />
            <View style={s.bodyNarrow}>{info}</View>
          </>
        )}

        <View style={[s.more, wide && s.moreWide]}>
          <PieceRail
            kicker="more like this"
            title="you may also like"
            items={similar.map(resolve)}
            wide={wide}
            pad={wide ? railPad : 20}
            savedIds={savedIds}
            onOpen={(p) => router.push({ pathname: '/listing/[id]', params: { id: p.id } })}
            onToggleSave={(p) => saveToWardrobe(p)}
          />
        </View>

        {/* The site footer (about, contact, privacy…) at the bottom, as on every page. */}
        <SiteFooter />
      </ScrollView>

      {wide ? (
        <BuyBar scope={screen} edge={buyEdge} pad={pad} resetKey={listing.id}>
          <ProductImage listing={listing} style={s.barThumb} radius={4} iconSize={16} />
          <View style={s.barWords}>
            <Text style={s.barBrand} numberOfLines={1} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
              {listing.brand}
              {pickedSize ? `  ·  size ${shortSize(pickedSize)}` : ''}
            </Text>
            <Text style={s.barTitle} numberOfLines={1}>
              {listing.title}
            </Text>
          </View>
          {listing.price ? <Text style={[s.barPrice, !!listing.wasPrice && s.priceSale]}>{listing.price}</Text> : null}
          <SaveRound saved={saved} onPress={toggleSave} />
          <Button
            label={canBuy ? `buy now at ${listing.brand}` : 'buy link unavailable'}
            onPress={buy}
            disabled={!canBuy}
            trailing={(color) => <ExternalIcon size={16} color={color} weight={2} />}
            accessibilityLabel={buyLabel}
            accessibilityHint={buyHint}
            style={s.centered}
          />
        </BuyBar>
      ) : (
        <SafeAreaView style={s.footer} edges={['bottom']}>
          {listing.price ? (
            <View style={s.footerPrice}>
              <Text style={[s.footerPriceText, !!listing.wasPrice && s.priceSale]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                {listing.price}
              </Text>
              {pickedSize && (
                <Text style={s.footerSize} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                  size {shortSize(pickedSize)}
                </Text>
              )}
            </View>
          ) : null}
          <SaveRound saved={saved} onPress={toggleSave} />
          {buyButton(true)}
        </SafeAreaView>
      )}
    </View>
  );
}

/** One step of the "shop / women / brand" trail above the photos. */
function Crumb({ label, onPress }: { label: string; onPress: () => void }) {
  const s = useThemedStyles(makeStyles);
  return (
    <>
      <Pressable onPress={onPress} hitSlop={6} accessibilityRole="link" accessibilityLabel={label}>
        {({ hovered }) => (
          <Text style={[s.trailLink, transition('color', Dur.fast), hovered && s.trailLinkHover]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
            {label}
          </Text>
        )}
      </Pressable>
      <Text style={s.trailSlash} importantForAccessibility="no" maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
        /
      </Text>
    </>
  );
}

/** Save to wardrobe as a round button — the hanger fills in (and pops) once saved. */
function SaveRound({ saved, onPress }: { saved: boolean; onPress: () => void }) {
  const s = useThemedStyles(makeStyles);
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityState={{ selected: saved }}
      accessibilityLabel={saved ? 'in your wardrobes, tap to change' : 'add to wardrobe'}
      style={({ hovered, pressed }) => [s.saveRound, transition('background-color, transform', Dur.base, Ease.out), (hovered || saved) && s.saveRoundOn, pressed && s.pressed]}>
      <View key={saved ? 'on' : 'off'} style={saved ? play(Moves.pop, Dur.slow, Ease.spring) : undefined}>
        <WardrobeIcon size={22} color={Brand.red} filled={saved} />
      </View>
    </Pressable>
  );
}

/**
 * The piece and its buy button on a slim bar under the header — there once
 * the real button has scrolled away, gone again when it's back, so buying is
 * never more than one obvious press from anywhere on the page. Website only,
 * written straight to the DOM by the page's scroll; `inert` while hidden.
 */
function BuyBar({ scope, edge, pad, resetKey, children }: { scope: RefObject<View | null>; edge: RefObject<number>; pad: number; resetKey: string; children: React.ReactNode }) {
  const s = useThemedStyles(makeStyles);
  const bar = useRef<View>(null);
  const apply = useCallback(
    (top: number) => {
      const node = bar.current as unknown as HTMLElement | null;
      if (!node) return;
      const on = top > edge.current;
      node.style.transform = on ? 'translate3d(0, 0, 0)' : 'translate3d(0, -110%, 0)';
      node.inert = !on;
    },
    [edge],
  );
  usePageScroll(scope, apply, resetKey);
  if (Platform.OS !== 'web') return null;
  return (
    <View ref={bar} style={s.bar} role="region" accessibilityLabel="buy this piece">
      <View style={[s.barInner, { paddingHorizontal: pad }]}>{children}</View>
    </View>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: c.bg },
    grow: { flex: 1 },
    centered: { alignSelf: 'center' },
    pressed: { transform: [{ scale: 0.95 }] },
    underline: { textDecorationLine: 'underline' },
    strike: { textDecorationLine: 'line-through' },

    // wide: one capped page, photos pinned on the left
    page: { width: '100%', maxWidth: PAGE_MAX, alignSelf: 'center', paddingBottom: 40 },
    // As wide as the photos-and-details block beneath it, so the two share a left edge.
    crumbs: { flexDirection: 'row', alignItems: 'center', height: 60, maxWidth: '100%', alignSelf: 'center' },
    trail: { flexDirection: 'row', alignItems: 'center', gap: 9, flexShrink: 1 },
    trailLink: { fontFamily: Fonts.sansSemi, fontSize: 12, letterSpacing: 1.4, color: c.textDim, textTransform: 'uppercase' },
    trailLinkHover: { color: Brand.red },
    trailSlash: { fontFamily: Fonts.sans, fontSize: 12, color: c.textFaint },
    trailHere: { fontFamily: Fonts.sansBold, fontSize: 12, letterSpacing: 1.4, color: c.text, textTransform: 'uppercase', flexShrink: 1 },
    split: { flexDirection: 'row', alignItems: 'flex-start', justifyContent: 'center' },
    // Pinned just under where the buy bar sits, so the bar never covers the photo.
    pinned: web({ position: 'sticky', top: 84 }),

    // narrow: stacked, with room for the pinned footer
    contentNarrow: { paddingBottom: 8 },
    bodyNarrow: { paddingHorizontal: 20, paddingTop: 22 },

    // 1. what it is / what it costs
    brandRow: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    brand: { flex: 1, fontFamily: Fonts.sansBold, fontSize: 12, letterSpacing: 2.2, color: c.text, textTransform: 'uppercase' },
    share: { flexDirection: 'row', alignItems: 'center', gap: 6, height: 32, paddingHorizontal: 12, borderRadius: 999, ...web({ cursor: 'pointer' }) },
    shareHover: { backgroundColor: c.accentSoft },
    shareText: { fontFamily: Fonts.sansBold, fontSize: 11, letterSpacing: 1.4, color: Brand.red, textTransform: 'uppercase' },
    title: { fontFamily: Fonts.display, fontSize: 27, lineHeight: 31, letterSpacing: -0.3, color: c.text, marginTop: 14, ...web({ textWrap: 'balance' }) },
    titleWide: { fontSize: 36, lineHeight: 40, letterSpacing: -0.6 },
    priceRow: { flexDirection: 'row', alignItems: 'baseline', flexWrap: 'wrap', gap: 10, marginTop: 12 },
    price: { fontFamily: Fonts.display, fontSize: 24, color: c.text },
    priceWide: { fontSize: 28 },
    priceSale: { color: Brand.red },
    was: { fontFamily: Fonts.sansMedium, fontSize: 16, color: c.textFaint, textDecorationLine: 'line-through' },
    priceUnknown: { fontFamily: Fonts.sansMedium, fontSize: 16, color: c.textDim },
    soldOut: { alignSelf: 'center', borderWidth: 1.5, borderColor: Brand.red, borderRadius: 999, paddingHorizontal: 10, paddingVertical: 3 },
    soldOutText: { fontFamily: Fonts.sansBold, fontSize: 10.5, letterSpacing: 1.4, color: Brand.red, textTransform: 'uppercase' },
    checked: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
    checkedText: { fontFamily: Fonts.sansMedium, fontSize: 12.5, color: c.textDim },
    notice: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', marginTop: 8 },
    noticeText: { fontFamily: Fonts.sans, fontSize: 12.5, color: c.textDim, lineHeight: 18 },
    noticeLink: { fontFamily: Fonts.sansSemi, fontSize: 12.5, color: Brand.red, lineHeight: 18 },

    // 2. size
    sizeBlock: { marginTop: 26, paddingTop: 22, borderTopWidth: 1, borderTopColor: c.lineStrong },
    sizeHead: { flexDirection: 'row', alignItems: 'center', gap: 10, marginBottom: 14 },
    label: { fontFamily: Fonts.sansBold, fontSize: 13, letterSpacing: 1.8, color: c.text, textTransform: 'uppercase' },
    labelValue: { fontFamily: Fonts.sansBold, fontSize: 13, letterSpacing: 1.2, color: Brand.red, textTransform: 'uppercase' },
    sizeLink: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    sizeLinkText: { fontFamily: Fonts.sansSemi, fontSize: 13, color: Brand.red },
    recCard: { flexDirection: 'row', alignItems: 'center', gap: 12, marginBottom: 14, padding: 12, borderRadius: 14, backgroundColor: c.accentSoft, borderWidth: 1.5, borderColor: 'transparent' },
    recCardHover: { borderColor: Brand.red },
    recIcon: { width: 40, height: 40, borderRadius: 20, backgroundColor: c.card, alignItems: 'center', justifyContent: 'center' },
    recWords: { flex: 1 },
    recSize: { fontFamily: Fonts.sansBold, fontSize: 14.5, color: c.text },
    recReason: { fontFamily: Fonts.sans, fontSize: 12.5, color: c.textDim, lineHeight: 17, marginTop: 2 },
    chips: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
    chip: {
      minWidth: 58,
      height: 48,
      paddingHorizontal: 16,
      borderRadius: 999,
      borderWidth: 1.5,
      borderColor: c.lineStrong,
      backgroundColor: c.card,
      alignItems: 'center',
      justifyContent: 'center',
      ...web({ cursor: 'pointer' }),
    },
    chipHover: { borderColor: Brand.red, transform: [{ translateY: -2 }] },
    chipOn: { backgroundColor: Brand.red, borderColor: Brand.red },
    chipOff: { backgroundColor: 'transparent', borderColor: c.line, ...web({ cursor: 'not-allowed' }) },
    chipUnknown: { borderStyle: 'dashed', borderColor: c.lineStrong },
    chipText: { fontFamily: Fonts.sansBold, fontSize: 14, letterSpacing: 0.4, color: c.text },
    chipTextOff: { fontFamily: Fonts.sansMedium, color: c.textFaint },
    chipTextOn: { color: Brand.offWhite },
    chipDot: { position: 'absolute', top: 5, right: 7, width: 7, height: 7, borderRadius: 4, backgroundColor: Brand.red },
    sizeNote: { fontFamily: Fonts.sans, fontSize: 12.5, color: c.textDim, lineHeight: 18, marginTop: 12 },
    quiet: { fontFamily: Fonts.sans, fontSize: 13.5, color: c.textDim, lineHeight: 19 },

    // 3. buy / save
    actions: { gap: 10, marginTop: 24 },

    // 4. how buying works
    promises: { gap: 11, marginTop: 24 },
    promise: { flexDirection: 'row', alignItems: 'flex-start', gap: 11 },
    promiseText: { flex: 1, fontFamily: Fonts.sansMedium, fontSize: 13, color: c.textDim, lineHeight: 18 },

    // 5. key facts
    facts: { flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 26 },
    fact: { flexGrow: 1, flexBasis: '45%', backgroundColor: c.card, borderRadius: 10, paddingVertical: 13, paddingHorizontal: 15 },
    factKey: { fontFamily: Fonts.sansBold, fontSize: 10.5, letterSpacing: 1.8, color: Brand.red, textTransform: 'uppercase' },
    factVal: { fontFamily: Fonts.sansSemi, fontSize: 14.5, color: c.text, lineHeight: 20, marginTop: 4 },

    // 6. folded sections
    folds: { marginTop: 28 },
    foldsEnd: { borderTopWidth: 1, borderTopColor: c.lineStrong },
    pointRow: { flexDirection: 'row', alignItems: 'flex-start', gap: 11, marginBottom: 8 },
    pointDot: { width: 6, height: 6, borderRadius: 3, backgroundColor: Brand.red, marginTop: 8 },
    pointText: { flex: 1, fontFamily: Fonts.sans, fontSize: 14.5, color: c.text, lineHeight: 22 },
    paragraph: { fontFamily: Fonts.sans, fontSize: 14.5, color: c.textDim, lineHeight: 22, marginBottom: 10 },
    specRow: { flexDirection: 'row', justifyContent: 'space-between', gap: 16, paddingVertical: 11, borderBottomWidth: 1, borderBottomColor: c.line },
    specKey: { fontFamily: Fonts.sansMedium, fontSize: 13.5, color: c.textDim },
    specVal: { fontFamily: Fonts.sansSemi, fontSize: 13.5, color: c.text, flexShrink: 1, textAlign: 'right' },

    // you may also like
    more: { paddingTop: 44, paddingBottom: 48, marginTop: 28, borderTopWidth: 1.5, borderTopColor: Brand.red },
    moreWide: { paddingTop: 64, paddingBottom: 80, marginTop: 40 },

    // wide: the buy bar under the header
    bar: {
      position: 'absolute',
      left: 0,
      right: 0,
      top: 0,
      zIndex: 20,
      backgroundColor: 'rgba(247,243,236,0.9)',
      borderBottomWidth: 1,
      borderBottomColor: c.lineStrong,
      transform: [{ translateY: -90 }],
      ...transition('transform', Dur.slow, Ease.out),
      ...web({ backdropFilter: 'saturate(160%) blur(16px)', willChange: 'transform' }),
    },
    barInner: { width: '100%', maxWidth: PAGE_MAX, alignSelf: 'center', height: 70, flexDirection: 'row', alignItems: 'center', gap: 14 },
    barThumb: { width: 40, height: 50, backgroundColor: c.card },
    barWords: { flex: 1 },
    barBrand: { fontFamily: Fonts.sansBold, fontSize: 10.5, letterSpacing: 1.8, color: c.textDim, textTransform: 'uppercase' },
    barTitle: { fontFamily: Fonts.sansBold, fontSize: 15.5, color: c.text, marginTop: 2 },
    barPrice: { fontFamily: Fonts.display, fontSize: 18, color: c.text, marginRight: 4 },
    saveRound: { width: 48, height: 48, borderRadius: 24, borderWidth: 1.5, borderColor: Brand.red, alignItems: 'center', justifyContent: 'center', ...web({ cursor: 'pointer' }) },
    saveRoundOn: { backgroundColor: c.accentSoft },

    // narrow: buy and save, pinned to the bottom edge
    footer: { flexDirection: 'row', alignItems: 'center', gap: 10, paddingHorizontal: 16, paddingTop: 10, paddingBottom: 10, backgroundColor: c.bg, borderTopWidth: 1, borderTopColor: c.lineStrong },
    footerPrice: { marginRight: 2 },
    footerPriceText: { fontFamily: Fonts.display, fontSize: 17, color: c.text },
    footerSize: { fontFamily: Fonts.sansSemi, fontSize: 11, color: c.textDim, marginTop: 1 },

    loading: { padding: 0, gap: 22 },
    loadingWide: { flexDirection: 'row', justifyContent: 'center', gap: 64, paddingTop: 64, paddingHorizontal: 48 },
    loadingLines: { width: 420, maxWidth: '100%', gap: 14, paddingTop: 8 },
    loadingLinesNarrow: { width: '100%', paddingHorizontal: 20 },
    loadingGap: { marginTop: 14 },

    notFound: { flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, gap: 14 },
    notFoundIcon: { width: 64, height: 64, borderRadius: 32, backgroundColor: c.accentSoft, alignItems: 'center', justifyContent: 'center', marginBottom: 6 },
    missingSub: { fontFamily: Fonts.sans, fontSize: 14.5, color: c.textDim, textAlign: 'center', lineHeight: 21, maxWidth: 440, marginBottom: 8 },
  });
