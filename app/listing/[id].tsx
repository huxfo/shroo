import { useLocalSearchParams, useRouter } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { Image, Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { ErrorScreen } from '@/components/ErrorScreen';
import { Col, GUTTER, Row, sectionGap, WordLink, Words } from '@/components/grid/Grid';
import { Lightbox } from '@/components/product/Lightbox';
import { PieceRail } from '@/components/product/PieceRail';
import { ProductImage } from '@/components/ProductImage';
import { SiteFooter } from '@/components/SiteFooter';
import { Button } from '@/components/ui/Button';
import { Display } from '@/components/ui/Display';
import { useSaveToWardrobe } from '@/components/WardrobePicker';
import { track } from '@/constants/analytics';
import { preloadCatalogEntry, reportProductData, resolveProduct, retryCatalog, sizeOptions, unwrapId } from '@/constants/catalog';
import type { Listing } from '@/constants/catalog';
import { useAffiliateConsent } from '@/constants/consent';
import { fitCues } from '@/constants/fit/descriptionCues';
import { HONEST_NOTE } from '@/constants/fit/yourSize';
import { yourSizeFor } from '@/constants/fitFilter';
import { isValidHttpUrl, openExternal } from '@/constants/links';
import { Dur, Ease, transition, web } from '@/constants/motion';
import { usePageTitle } from '@/constants/pageTitle';
import { describeProduct, shortSize, sortSizes } from '@/constants/productDetails';
import { profileFor } from '@/constants/shopProfiles';
import { returnsFor } from '@/constants/shopReturns';
import { similarProducts } from '@/constants/similar';
import { Brand, Fonts, TextSize, type Palette } from '@/constants/theme';
import { tidyName, tidyPrice } from '@/constants/tidy';
import { useStylePreferences } from '@/contexts/StylePreferencesContext';
import { useThemedStyles } from '@/contexts/ThemeContext';
import { useWardrobe } from '@/contexts/WardrobeContext';
import { useCatalogLoadStatus, useCatalogPreviewVersion } from '@/hooks/useCatalogLoadStatus';
import { useLayoutWidth } from '@/hooks/useResponsive';
import { useLiveProducts } from '@/hooks/useLiveProducts';
import { usePageScroll } from '@/hooks/usePageScroll';

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

/** At or above this window width the page goes two-column: photos left, details right. */
const WIDE_LAYOUT_MIN = 900;
/** From this width a column stands empty between the photo and the details. */
const ROOMY = 1180;
/** Width ÷ height assumed for the photo until it has loaded. */
const DEFAULT_PHOTO_ASPECT = 690 / 900;
/** The box every photo after the first fills. */
const GRID_ASPECT = 690 / 900;

export default function ListingScreen() {
  const router = useRouter();
  const s = useThemedStyles(makeStyles);
  const width = useLayoutWidth();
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
  // Looked for again once every shop has arrived: the piece itself comes first, alone.
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const similar = useMemo(() => (known ? similarProducts(known, 10) : []), [known, catalogReady]);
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
  const [pickedSize, setPickedSizeRaw] = useState<string | null>(null);
  // Tapping "add to wardrobe" with no size picked asks for one first, so
  // everything in a wardrobe can be bought.
  const [sizeNudge, setSizeNudge] = useState(false);
  const setPickedSize = (x: string | null) => {
    setPickedSizeRaw(x);
    if (x) setSizeNudge(false);
  };
  const [photo, setPhoto] = useState(0);
  const [copied, setCopied] = useState(false);
  const saved = listing ? isSaved(listing.id) : false;
  const saveToWardrobe = useSaveToWardrobe();
  // Save the size the shopper picked, so "buy all" can put that exact variant
  // in the shop's cart. With no size picked it saves the piece alone.
  const needsSize = !saved && !pickedSize && buyable.length > 0;
  const toggleSave = () => {
    if (!listing) return;
    if (needsSize) {
      if (buyable.length === 1) {
        setPickedSize(buyable[0]);
        saveToWardrobe({ ...listing, size: buyable[0] });
        return;
      }
      setSizeNudge(true);
      return;
    }
    saveToWardrobe(pickedSize ? { ...listing, size: pickedSize } : listing);
  };
  const goBack = () => (router.canGoBack() ? router.back() : router.replace('/'));

  // Buy opens this piece on the shop's own site, in the size picked here when
  // there is one, and the shopper pays the shop there. Shroo takes no money.
  const returns = listing ? returnsFor(listing.storeId) : undefined;
  const pickedVariant = pickedSize ? listing?.variantIdsBySize?.[pickedSize] : undefined;
  const buyUrl = listing && isValidHttpUrl(listing.productUrl)
    ? pickedVariant
      ? `${listing.productUrl}${listing.productUrl.includes('?') ? '&' : '?'}variant=${pickedVariant}`
      : listing.productUrl
    : undefined;
  const buy = () =>
    listing &&
    openExternal(buyUrl, {
      label: listing.title,
      track: { kind: 'buy', shop: listing.brand, valueMinor: listing.priceMinor },
    });

  // The buy bar slides in once the buy button itself has scrolled away
  // (`buyEdge`: how far down the page that is, measured rather than guessed).
  const screen = useRef<View>(null);
  const buyEdge = useRef(800);
  const [lightbox, setLightbox] = useState(false);

  // Wide screens (desktop web, tablets): the first photo across three columns
  // and the details across the last two. Narrow screens stack, with buy and
  // save pinned to the bottom edge.
  const wide = width >= WIDE_LAYOUT_MIN;
  // Room to leave a column empty between the photo and the details.
  const roomy = width >= ROOMY;

  const missing = (
    <>
      <Words>it may have sold out or been pulled from the shops we track since it was saved or shared.</Words>
      <Button label={router.canGoBack() ? 'go back' : 'back to the home page'} onPress={goBack} variant="outline" style={s.after} />
    </>
  );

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

  // The shape of the page while the catalogue arrives: a photo's box and a rule.
  if (!listing && !catalogReady) {
    return (
      <View style={[s.screen, s.top]} accessibilityRole="progressbar" accessibilityLabel="loading this piece">
        <Row style={!wide && s.stacked}>
          <Col span={3}>
            <View style={s.blank} />
          </Col>
          {wide && <Col />}
          <Col span={2} rule>
            <Words>loading…</Words>
          </Col>
        </Row>
      </View>
    );
  }

  if (!listing) {
    return (
      <View style={[s.screen, s.top]}>
        <Row>
          <Col span={3} rule>
            <Display size={TextSize.large} color={Brand.ink} header={1} leading={60 / 56}>
              we can’t find this piece
            </Display>
          </Col>
          {wide && (
            <Col span={3} rule>
              {missing}
            </Col>
          )}
        </Row>
        {!wide && (
          <Row style={s.after}>
            <Col rule>{missing}</Col>
          </Row>
        )}
      </View>
    );
  }

  const gallery = listing.images && listing.images.length > 1 ? listing.images : [listing.image];
  // The first photo keeps its own shape, within reason; the rest fill the grid's box.
  const aspect = Math.max(0.7, Math.min(1, imgAspect ?? DEFAULT_PHOTO_ASPECT));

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
  const specs = [
    ...quickFacts,
    ...about.facts.filter((f) => !quickFacts.some((q) => q.label === f.label)),
  ].filter((f): f is { label: string; value: string } => !!f);
  const points = [...about.highlights, ...about.features.filter((f) => !about.highlights.includes(f))];
  const city = profileFor(listing.storeId ?? '').city;
  const buyLabel = `buy from ${listing.brand}`;
  const price = listing.price ? tidyPrice(listing.price) : undefined;
  const saveLabel = saved ? 'in your wardrobe' : 'add to wardrobe';
  const saveSpoken = saved ? 'in your wardrobes, tap to change' : 'add to wardrobe';
  const openPhoto = (i: number) => {
    setPhoto(i);
    setLightbox(true);
  };
  const picture = (i: number, shape: number) => (
    <Pressable key={gallery[i]} onPress={() => openPhoto(i)} accessibilityRole="button" accessibilityLabel={`photo ${i + 1} of ${gallery.length}, open it full screen`}>
      <ProductImage
        listing={{ image: gallery[i], tileColor: listing.tileColor, icon: listing.icon }}
        style={[s.photo, { aspectRatio: shape }]}
        iconSize={48}
        priority={i === 0 ? 'high' : 'normal'}
        maxWidth={1400}
        alt={`${listing.title}, photo ${i + 1} of ${gallery.length}`}
      />
    </Pressable>
  );

  // What it is and what it costs.
  const name = (
    <View style={s.head}>
      <Text style={s.title} accessibilityRole="header">
        {tidyName(listing.title)}
      </Text>
      <Text style={s.price}>{price ?? (checkFailure ? 'price not confirmed' : 'checking the shop…')}</Text>
      {!!listing.wasPrice && !!listing.price && <Words>was {tidyPrice(listing.wasPrice)}</Words>}
      <View style={s.after}>
        <WordLink onPress={() => listing.storeId && router.push({ pathname: '/shops/[id]', params: { id: listing.storeId } })}>{city ? `${listing.brand}, ${city}` : listing.brand}</WordLink>
        {!!listing.color && <Words>{listing.color.toLowerCase()}</Words>}
        {soldOut && (
          <Words bold red>
            sold out
          </Words>
        )}
        <WordLink role="button" onPress={share} label={copied ? 'link copied' : 'share this piece'}>
          {copied ? 'link copied' : 'share'}
        </WordLink>
      </View>
    </View>
  );

  // Every size as a word, one tap to choose.
  const size = (
    <Row flush>
      <Col rule>
        <Words bold header={2}>
          size
        </Words>
        {sizeNudge && (
          <Text style={s.nudge} accessibilityLiveRegion="assertive" accessibilityRole="alert">
            pick your size first
          </Text>
        )}
        {sizes.length > 0 ? (
          <View style={s.sizes} accessibilityRole="radiogroup" accessibilityLabel="pick a size">
            {sortedSizes.map(({ size: x, state }) => {
              // Only a size the shop confirmed is buyable can be picked;
              // `unknown` is its own state: not sold out, not offered either.
              const active = x === pickedSize;
              const open = state === 'in-stock';
              const isRec = !!suggestedSize && x.toUpperCase() === suggestedSize.toUpperCase();
              const note = state === 'sold-out' ? 'sold out' : state === 'unknown' ? 'not confirmed' : isRec ? 'your size' : '';
              return (
                <WordLink
                  key={x}
                  role="radio"
                  tall
                  on={active}
                  disabled={!open}
                  strike={state === 'sold-out'}
                  onPress={() => setPickedSize(active ? null : x)}
                  label={`size ${x}${note ? `, ${note}` : ''}`}
                  style={[s.size, state === 'unknown' && s.unsure]}>
                  {shortSize(x)}
                </WordLink>
              );
            })}
          </View>
        ) : (
          <Words>sizes aren’t listed here, check them on {listing.brand}.</Words>
        )}
        {guidance && (
          <Words>
            {guidance.why} {HONEST_NOTE}
          </Words>
        )}
        {sizes.length > 0 && <WordLink onPress={() => router.push('/style')}>{hasUsualSize ? 'change your sizes' : 'add your sizes'}</WordLink>}
      </Col>
    </Row>
  );

  // How buying works, in a line each, then what the shop says it's made of.
  const facts: { label: string; value: ReactNode }[] = [
    {
      label: 'price',
      value: checkFailure ? (
        <>
          <Words>couldn’t reach {listing.brand} just now, price and stock may have changed</Words>
          {checkFailure.reason === 'check-failed' && (
            <WordLink role="button" bold onPress={() => id && recheck(id)} label="check the shop again">
              try again
            </WordLink>
          )}
        </>
      ) : listing.price && listing.verifiedAt !== undefined ? (
        `live from ${listing.brand}`
      ) : (
        'checking the shop'
      ),
    },
    { label: 'payment', value: `you pay ${listing.brand} directly` },
    { label: 'delivery', value: 'cost shows at their checkout' },
    {
      label: 'returns',
      value: returns ? (
        <>
          <Words>{returns.line}</Words>
          <WordLink onPress={() => openExternal(returns.source, { label: `${listing.brand}’s returns policy` })} label={`${listing.brand}’s returns policy`}>
            their policy
          </WordLink>
        </>
      ) : (
        `under ${listing.brand}’s own policy`
      ),
    },
  ];
  const table = (rows: { label: string; value: ReactNode }[]) =>
    rows.map((f) => (
      <Row key={f.label} flush style={s.fact}>
        <Col>
          <Words bold>{f.label.toLowerCase()}</Words>
        </Col>
        <Col>{typeof f.value === 'string' ? <Words>{f.value}</Words> : f.value}</Col>
      </Row>
    ));

  const buying = (
    <View
      style={s.buying}
      onLayout={(e) => {
        // Measured from the page's top: the details column starts there.
        buyEdge.current = Math.max(400, e.nativeEvent.layout.y + 260);
      }}>
      {size}
      {wide && (
        <View>
          {buyUrl && <Button label={buyLabel} onPress={buy} size="lg" full accessibilityHint={`opens this piece on ${listing.brand}’s own site, where you pay`} />}
          <Button label={saveLabel} onPress={toggleSave} variant="outline" size="lg" full accessibilityLabel={saveSpoken} />
        </View>
      )}
      <View>
        {table(facts)}
        {affiliateOn && <Words dim>shroo may earn a small commission if you buy. you pay the same.</Words>}
      </View>
    </View>
  );

  const words = (
    <>
      {about.paragraphs.map((p) => (
        <Words key={p} style={s.paragraph}>
          {p}
        </Words>
      ))}
      {points.map((p) => (
        <Words key={p}>{p}</Words>
      ))}
    </>
  );
  const hasWords = about.paragraphs.length + points.length > 0;
  const rest = gallery.slice(1).map((_, i) => i + 1);

  return (
    <View ref={screen} style={s.screen}>
      <ScrollView showsVerticalScrollIndicator={false} bounces={false}>
        {wide ? (
          <View style={[s.top, s.photos]}>
            <Row>
              <Col span={3}>{picture(0, aspect)}</Col>
              {roomy && <Col />}
              <Col span={roomy ? 2 : 3} rule style={s.details}>
                {name}
                {buying}
              </Col>
            </Row>
            {rest
              .filter((i) => i % 2 === 1)
              .map((i) => (
                <Row key={gallery[i]}>
                  <Col span={3}>{picture(i, GRID_ASPECT)}</Col>
                  <Col span={3}>{i + 1 < gallery.length && picture(i + 1, GRID_ASPECT)}</Col>
                </Row>
              ))}
          </View>
        ) : (
          <View style={[s.top, s.photos]}>
            <Row>
              <Col>{picture(0, aspect)}</Col>
            </Row>
            <Row>
              <Col rule>{name}</Col>
            </Row>
            <Row style={s.after}>
              <Col>{buying}</Col>
            </Row>
            {rest.map((i) => (
              <Row key={gallery[i]}>
                <Col>{picture(i, GRID_ASPECT)}</Col>
              </Row>
            ))}
          </View>
        )}

        {/* What the shop says about it, in full. */}
        {(hasWords || specs.length > 0) && (
          <View style={[{ marginTop: sectionGap(wide) }, !wide && s.photos]}>
            {wide ? (
              <Row>
                <Col rule>
                  <Words bold header={2}>
                    about it
                  </Words>
                </Col>
                <Col span={2} rule>
                  {hasWords ? words : null}
                </Col>
                <Col />
                <Col span={2}>{table(specs)}</Col>
              </Row>
            ) : (
              <>
                {hasWords && (
                  <Row>
                    <Col rule>
                      <Words bold header={2}>
                        about it
                      </Words>
                      {words}
                    </Col>
                  </Row>
                )}
                <Row>
                  <Col>{table(specs)}</Col>
                </Row>
              </>
            )}
          </View>
        )}

        <View style={{ marginTop: sectionGap(wide) }}>
          <PieceRail
            title="you may also like"
            items={similar.map(resolve)}
            wide={wide}
            savedIds={savedIds}
            onOpen={(p) => router.push({ pathname: '/listing/[id]', params: { id: p.id } })}
            onToggleSave={(p) => saveToWardrobe(p)}
          />
        </View>

        <SiteFooter />
      </ScrollView>

      <Lightbox open={lightbox} onClose={() => setLightbox(false)} title={listing.title} photos={gallery} index={photo} onIndex={setPhoto} />

      {wide ? (
        <BuyBar scope={screen} edge={buyEdge} resetKey={listing.id}>
          <Row style={s.barRow}>
            <Col span={2} style={s.barCell}>
              <Words bold lines={1}>
                {tidyName(listing.title)}
              </Words>
            </Col>
            <Col style={s.barCell}>
              {sizeNudge ? (
                <Text style={s.nudge} numberOfLines={1}>
                  pick your size first
                </Text>
              ) : (
                <Words lines={1}>{pickedSize ? `${price ?? ''} size ${shortSize(pickedSize)}`.trim() : (price ?? '')}</Words>
              )}
            </Col>
            <Col span={3}>
              <View style={s.barButtons}>
                <Button label={saveLabel} onPress={toggleSave} variant="outline" accessibilityLabel={saveSpoken} style={s.half} />
                {buyUrl && <Button label={buyLabel} onPress={buy} style={s.half} />}
              </View>
            </Col>
          </Row>
        </BuyBar>
      ) : (
        <SafeAreaView style={s.footer} edges={['bottom']}>
          <Button label={saved ? 'saved' : 'save'} onPress={toggleSave} variant="outline" size="lg" accessibilityLabel={saveSpoken} />
          <View style={s.half}>
            {buyUrl ? (
              <Button label={buyLabel} onPress={buy} size="lg" full accessibilityHint={`opens this piece on ${listing.brand}’s own site, where you pay`} />
            ) : (
              <Words style={s.noBuy}>not for sale just now</Words>
            )}
          </View>
        </SafeAreaView>
      )}
    </View>
  );
}

/**
 * The piece and its buy button on a slim bar under the header: there once the
 * real button has scrolled away, gone again when it's back, so buying is
 * never more than one press from anywhere on the page. Website only, written
 * straight to the DOM by the page's scroll; `inert` while hidden.
 */
function BuyBar({ scope, edge, resetKey, children }: { scope: RefObject<View | null>; edge: RefObject<number>; resetKey: string; children: ReactNode }) {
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
      {children}
    </View>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: c.bg },
    nudge: { fontFamily: Fonts.sansBold, fontSize: TextSize.small, lineHeight: 20, color: Brand.red, marginBottom: 8 },
    top: { paddingTop: GUTTER },
    photos: { gap: GUTTER },
    photo: { width: '100%', backgroundColor: c.bgSunk, ...web({ cursor: 'zoom-in' }) },
    blank: { width: '100%', aspectRatio: DEFAULT_PHOTO_ASPECT, backgroundColor: c.bgSunk },
    stacked: { flexDirection: 'column' },
    after: { marginTop: GUTTER },

    // The name hangs from the top of the photo and buying stands on its foot, with the white between them.
    details: { justifyContent: 'space-between', gap: GUTTER * 3 },
    head: { paddingTop: 2 },
    title: { fontFamily: Fonts.sansBold, fontSize: TextSize.medium, lineHeight: 30, color: c.text },
    price: { fontFamily: Fonts.sans, fontSize: TextSize.medium, lineHeight: 30, color: c.text },

    buying: { gap: GUTTER },
    sizes: { flexDirection: 'row', flexWrap: 'wrap' },
    size: { minWidth: 56, paddingRight: 16, alignSelf: 'auto' },
    unsure: { opacity: 0.5 },
    fact: { borderTopWidth: 1, borderTopColor: c.text, paddingTop: 10, paddingBottom: 10 },
    paragraph: { marginBottom: GUTTER },

    // wide: the buy bar under the header
    bar: {
      position: 'absolute',
      left: 0,
      right: 0,
      top: 0,
      zIndex: 20,
      backgroundColor: c.bg,
      borderBottomWidth: 2,
      borderBottomColor: c.text,
      transform: [{ translateY: -90 }],
      ...transition('transform', Dur.slow, Ease.out),
      ...web({ willChange: 'transform' }),
    },
    barRow: { paddingVertical: 10 },
    barCell: { justifyContent: 'center' },
    barButtons: { flexDirection: 'row', gap: GUTTER },
    half: { flex: 1 },

    // narrow: buy and save, pinned to the bottom edge
    footer: { flexDirection: 'row', backgroundColor: c.bg, borderTopWidth: 2, borderTopColor: c.text },
    noBuy: { padding: GUTTER },
  });
