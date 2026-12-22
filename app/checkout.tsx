import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { BrandMark } from '@/components/BrandMark';
import { BagIcon, CheckIcon, CloseIcon, ExternalIcon, InfoIcon, ShareIcon, TrashIcon, VerifiedIcon, WardrobeIcon } from '@/components/icons/ShrooIcons';
import { Reveal } from '@/components/motion/Reveal';
import { ProductImage } from '@/components/ProductImage';
import { SiteFooter } from '@/components/SiteFooter';
import { Button } from '@/components/ui/Button';
import { Display } from '@/components/ui/Display';
import { Kicker } from '@/components/ui/Kicker';
import { WardrobeUndoBar } from '@/components/WardrobeUndoBar';
import { track } from '@/constants/analytics';
import { cartLinkFor, reportProductData, sizeOptions } from '@/constants/catalog';
import { checkSavedItem, type SavedItemStatus } from '@/constants/catalogDrift';
import { isValidHttpUrl, openExternal } from '@/constants/links';
import { openShopCheckout } from '@/constants/shopCheckout';
import { checksOutInShroo } from '@/constants/shopCheckoutShops';
import { linesFromCartLink, openUniversalCheckout, prepareUniversalCheckout } from '@/constants/universalCheckout';
import { Dur, Ease, enter, stagger, transition, web } from '@/constants/motion';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, TextSize, type Palette } from '@/constants/theme';
import { isCheckoutDisabled } from '@/constants/webGate';
import { useAccount } from '@/contexts/AuthContext';
import { useTheme, useThemedStyles } from '@/contexts/ThemeContext';
import { describeTotal, formatTotal, UNSORTED, useWardrobe, wardrobeTotal, type WardrobeItem } from '@/contexts/WardrobeContext';
import { useLiveProducts } from '@/hooks/useLiveProducts';
import { useIsWideWeb } from '@/hooks/useResponsive';
import { headingLevel } from '@/constants/a11y';

/**
 * The "shopping list". Shroo never takes payment: it groups saved items by
 * shop and hands each shop's cart to that shop. For shops that check out on
 * Shroo (`constants/shopCheckoutShops.ts`) the shop's own Shopify checkout
 * opens over this page; for the rest, the cart opens on the shop's own site.
 * Either way the shopper pays the shop directly.
 *
 * This is the screen where being out of date costs the most, so every item on it
 * is re-read from its shop as the screen opens. The prices in the left column
 * are the ones you saved; anything the shop now says differs — a moved price, a
 * sold-out size, a pulled listing, a dead link — is flagged on the row (see
 * `constants/catalogDrift.ts`), and a row we could not check says that instead
 * of implying the saved price still stands.
 *
 * Laid out as a receipt: one card per shop on the left, and on a desktop a
 * summary that stays beside them as you scroll — the total at the prices you
 * saved, how far the re-check has got, and the three-step "how buying works"
 * that says in plain words that the paying happens at each shop.
 */

type Row = { item: WardrobeItem; checkFailed: boolean } & SavedItemStatus;

const PAGE_MAX = 1240;

const STEPS = [
  {
    title: 'shroo re-checks',
    body: 'every price and size is read from its shop again as this list opens.',
  },
  {
    title: 'you buy it all',
    body: 'each shop’s checkout opens in turn, with your pieces and sizes in.',
  },
  {
    title: 'you pay each shop',
    body: 'shroo never takes payment, the money goes straight to the shop.',
  },
];

export { RouteErrorBoundary as ErrorBoundary } from '@/components/RouteErrorBoundary';

export default function ShoppingListScreen() {
  const router = useRouter();
  const { c } = useTheme();
  const s = useThemedStyles(makeStyles);
  const wide = useIsWideWeb();
  const pad = wide ? 48 : 20;
  const { category } = useLocalSearchParams<{ category?: string }>();
  const { items, itemsIn, remove, removeCategory, setSize } = useWardrobe();
  const checkoutDisabled = isCheckoutDisabled();
  // Filled in on each shop's checkout so a signed-in shopper doesn't type it again.
  const account = useAccount();

  const scoped = !!category && category !== UNSORTED;
  const list = useMemo<WardrobeItem[]>(() => (scoped ? itemsIn(category as string) : items), [scoped, category, items, itemsIn]);

  // Re-read every saved item from its shop when the list opens.
  const { verify, verified, failures } = useLiveProducts();
  const listIds = useMemo(() => list.map((it) => it.id).join(','), [list]);
  useEffect(() => {
    if (listIds) verify(listIds.split(','));
  }, [listIds, verify]);

  const groups = useMemo(() => {
    const byBrand = new Map<string, Row[]>();
    for (const it of list) {
      const arr = byBrand.get(it.brand) ?? [];
      arr.push({
        item: it,
        ...checkSavedItem(it),
        checkFailed: !!failures[it.id],
      });
      byBrand.set(it.brand, arr);
    }
    return [...byBrand.entries()]
      .map(([brand, rows]) => {
        const storeId = rows[0]?.item.storeId;
        // The *live, verified* product where we have one — that's what
        // carries the real variant id a cart link needs (see
        // `constants/catalog/live/shopify.ts`, `variantIdForProduct`). A
        // saved item that hasn't finished re-checking yet, or whose size the
        // shop no longer carries, naturally falls out via `excluded` below —
        // never silently assumed to still be buyable.
        const lines = rows.map((r) => ({
          // The live product carries the variant ids; the saved item carries
          // the size the shopper chose. The cart link needs both.
          product: verified[r.item.id] ? { ...verified[r.item.id], size: r.item.size } : r.item,
          quantity: 1,
        }));
        return {
          brand,
          rows,
          subtotal: wardrobeTotal(rows.map((r) => r.item)),
          cartLink: storeId ? cartLinkFor(storeId, lines) : undefined,
        };
      })
      .sort((a, b) => a.brand.localeCompare(b.brand));
  }, [list, failures, verified]);

  const total = wardrobeTotal(list);

  // "Buy whole wardrobe": every shop that can take a pre-filled cart, opened
  // one after another from a single button. Browsers only let one tap open
  // one new tab, so the button walks through the shops — each cart opens on
  // that shop's own site and is paid there; shroo never takes the money.
  const carts = useMemo(
    () =>
      checkoutDisabled
        ? []
        : groups.flatMap((g) => {
            const excluded = new Set((g.cartLink?.excluded ?? []).map((p) => p.id));
            const rows = g.rows.filter((r) => !excluded.has(r.item.id));
            const valueMinor = rows.reduce((sum, r) => sum + (r.item.priceMinor ?? 0), 0);
            return g.cartLink && rows.length
              ? [{ brand: g.brand, storeId: g.rows[0]?.item.storeId, url: g.cartLink.url, count: rows.length, valueMinor }]
              : [];
          }),
    [groups, checkoutDisabled],
  );
  const inCarts = carts.reduce((n, c) => n + c.count, 0);
  const [opened, setOpened] = useState<string[]>([]);
  // Pieces given a size on this screen keep their size buttons, so a slip can be changed.
  const [pickedHere, setPickedHere] = useState<string[]>([]);
  // Shops whose checkout over Shroo finished with an order (see `constants/shopCheckoutShops.ts`).
  const [paid, setPaid] = useState<string[]>([]);
  const nextCart = carts.find((c) => !opened.includes(c.brand));
  // One shop's cart: for a shop that checks out on Shroo, its own checkout
  // opens over this page and the shopper pays the shop there; for every other
  // shop, its cart opens on its own site. Either way the shop takes the money.
  const buyCart = (cart: { brand: string; storeId?: string; url: string; count: number; valueMinor: number }) => {
    if (checksOutInShroo(cart.storeId)) {
      openShopCheckout(cart.url, {
        brand: cart.brand,
        kind: 'cart',
        items: cart.count,
        valueMinor: cart.valueMinor,
        fallbackUrl: cart.url,
        email: account.email,
        onComplete: () => setPaid((p) => (p.includes(cart.brand) ? p : [...p, cart.brand])),
      });
      return;
    }
    openExternal(cart.url, {
      label: `${cart.brand} cart`,
      track: { kind: 'cart', shop: cart.brand, items: cart.count, valueMinor: cart.valueMinor },
    });
  };

  // How far the re-check has got: a shop has either answered or failed to.
  const answered = list.filter((it) => verified[it.id] || failures[it.id]).length;
  const unreached = list.filter((it) => !verified[it.id] && failures[it.id]).length;
  const checking = answered < list.length;

  // One checkout for every shop (Shopify Universal Checkout), made ready as
  // soon as the list has been re-checked so the tap can open it straight
  // away. Null until it's ready, and whenever it isn't switched on: then the
  // button walks through the shops one checkout at a time, as before.
  const [session, setSession] = useState<{ key: string; url: string | null }>({ key: '', url: null });
  const [sessionKey, setSessionKey] = useState(0);
  const cartsKey = `${carts.map((c) => c.url).join('|')}#${sessionKey}`;
  // Only a session made for exactly these carts counts.
  const universal = session.key === cartsKey ? session.url : null;
  useEffect(() => {
    if (checking || carts.length < 2 || opened.length) return;
    const shops = carts.map((c) => linesFromCartLink(c.url)).filter((x): x is NonNullable<typeof x> => !!x);
    if (shops.length !== carts.length) return;
    let alive = true;
    prepareUniversalCheckout(shops).then((url) => alive && setSession({ key: cartsKey, url }));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [cartsKey, checking]);

  // `shopByShop`: the shopper chose to skip Shop Pay and buy as a guest, one shop's checkout at a time.
  const openNext = (shopByShop = false) => {
    if (!nextCart) return;
    // The first press is one "buy whole wardrobe"; each shop's cart is counted as it opens.
    if (!opened.length) track('wardrobe_buy', { items: inCarts });
    if (universal && !opened.length && !shopByShop) {
      const url = universal;
      // A session is used once; a fresh one is made if the shopper comes back.
      setSession({ key: '', url: null });
      openUniversalCheckout(url, {
        shopCount: carts.length,
        items: inCarts,
        valueMinor: carts.reduce((sum, c) => sum + c.valueMinor, 0),
        onClose: (done) => {
          if (done >= carts.length) {
            setOpened(carts.map((c) => c.brand));
            setPaid(carts.map((c) => c.brand));
          } else setSessionKey((k) => k + 1);
        },
        onUnavailable: () => {
          buyCart(nextCart);
          setOpened((o) => [...o, nextCart.brand]);
        },
      });
      return;
    }
    buyCart(nextCart);
    setOpened((o) => [...o, nextCart.brand]);
  };
  // Never "all re-checked" when a shop didn't answer — say how many did.
  const checkLine = checking
    ? `re-checking · ${answered} of ${list.length}`
    : unreached
      ? `${list.length - unreached} of ${list.length} live · ${unreached} couldn’t be checked`
      : list.length === 1
        ? 'checked just now'
        : `all ${list.length} checked just now`;

  // Pass anything we can tell has drifted back to the catalog provider.
  useEffect(() => {
    for (const g of groups) {
      for (const r of g.rows) {
        if (!r.linkOk)
          reportProductData({
            productId: r.item.id,
            issue: 'link-broken',
            seen: { url: r.item.productUrl },
          });
        else if (r.notListed) reportProductData({ productId: r.item.id, issue: 'unavailable' });
        else if (r.currentPrice)
          reportProductData({
            productId: r.item.id,
            issue: 'price-changed',
            seen: { price: r.item.price },
            note: `catalogue now shows ${r.currentPrice}`,
          });
      }
    }
  }, [groups]);

  const shareList = () => {
    const lines = list.filter((it) => isValidHttpUrl(it.productUrl)).map((it) => `${it.title} · ${it.brand}\n${it.productUrl}`);
    if (!lines.length) return;
    Share.share({ message: `my shroo list\n\n${lines.join('\n\n')}` }).catch(() => {});
  };
  const close = () => (router.canGoBack() ? router.back() : router.replace('/wardrobe'));

  const count = `${list.length} ${list.length === 1 ? 'item' : 'items'}`;

  const doneCount = carts.filter((c) => opened.includes(c.brand)).length;
  const buyWhole = carts.length > 0 && (
    <View style={s.whole} accessibilityRole="summary">
      <Button
        label={
          !nextCart
            ? `all ${carts.length} ${carts.length === 1 ? 'cart' : 'carts'} opened`
            : doneCount === 0
              ? `buy whole ${scoped ? 'wardrobe' : 'list'}`
              : `open cart ${doneCount + 1} of ${carts.length}`
        }
        onPress={() => openNext()}
        disabled={!nextCart || checking}
        full
        size={wide ? 'lg' : 'md'}
        icon={(color) => (nextCart ? <BagIcon size={18} color={color} weight={2} /> : <CheckIcon size={18} color={color} weight={2.4} />)}
        trailing={nextCart ? (color) => <ExternalIcon size={15} color={color} weight={2.2} /> : undefined}
        accessibilityLabel={
          nextCart
            ? `open ${nextCart.brand}’s cart with ${nextCart.count} ${nextCart.count === 1 ? 'piece' : 'pieces'} in it, shop ${doneCount + 1} of ${carts.length}. you pay ${nextCart.brand} directly.`
            : 'every cart has been opened'
        }
      />
      {universal && !opened.length && nextCart && (
        // One checkout needs a Shop Pay sign-in; this is the no-account way.
        <Button
          label="or shop by shop, no account"
          onPress={() => openNext(true)}
          disabled={checking}
          variant="outline"
          full
          accessibilityLabel={`buy as a guest: ${nextCart.brand}’s checkout opens first, then each shop in turn. you pay each shop directly.`}
        />
      )}
      <View style={s.wholeShops}>
        {carts.map((c, i) => {
          const done = opened.includes(c.brand);
          const next = c.brand === nextCart?.brand;
          return (
            <View key={c.brand} style={s.wholeShop}>
              <View style={[s.wholeDot, next && s.wholeDotNext, done && s.wholeDotDone]}>
                {done ? <CheckIcon size={11} color={Brand.offWhite} weight={2.8} /> : <Text style={[s.wholeNum, next && s.wholeNumNext]}>{i + 1}</Text>}
              </View>
              <Text style={[s.wholeName, next && s.wholeNameNext, done && s.wholeNameDone]} numberOfLines={1}>
                {c.brand}
              </Text>
              <Text style={s.wholeCount}>
                {paid.includes(c.brand) ? 'paid' : `${c.count} ${c.count === 1 ? 'piece' : 'pieces'}`}
              </Text>
            </View>
          );
        })}
      </View>
      <Text style={s.wholeNote}>
        {checking
          ? 'checking each shop first…'
          : universal && !opened.length
            ? `one checkout for all ${carts.length} shops, paid once with shop pay (sign in with a code). no account? go shop by shop as a guest. shroo never takes the money.`
            : `${
              carts.some((c) => checksOutInShroo(c.storeId))
                ? 'each shop’s checkout opens in turn with your pieces and sizes already in'
                : 'each shop’s cart opens on its own site with your pieces and sizes already in'
            }, you pay each shop directly.${
              list.length > inCarts
                ? ` ${list.length - inCarts} ${list.length - inCarts === 1 ? 'piece needs' : 'pieces need'} buying on its own, see below.`
                : ''
            }`}
      </Text>
      {!nextCart && scoped && (
        // Once it's bought, the wardrobe has done its job — clear it away so the list of wardrobes stays short.
        <Button
          label="bought it · delete"
          onPress={() => {
            removeCategory(category as string, { withPieces: true });
            router.replace('/wardrobe');
          }}
          variant="outline"
          full
          icon={(color) => <TrashIcon size={16} color={color} weight={2} />}
          accessibilityLabel={`bought it? delete ${category} and the pieces only in it. you can undo straight after.`}
        />
      )}
      {!nextCart && (
        <Pressable onPress={() => setOpened([])} accessibilityRole="button" style={s.wholeAgain}>
          <Text style={s.wholeAgainText}>start again</Text>
        </Pressable>
      )}
    </View>
  );
  const shops = `${groups.length} ${groups.length === 1 ? 'shop' : 'shops'}`;

  const summary = (
    <View style={[s.summary, wide && s.summaryWide, enter({ opacity: 0, transform: 'translate3d(0, 18px, 0)' }, Dur.reveal, 160)]}>
      {buyWhole}
      <Kicker>at the prices you saved</Kicker>
      <Text style={s.total} accessibilityLabel={describeTotal(total)} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
        {formatTotal(total)}
      </Text>
      <Text style={s.summaryMeta}>
        {count} · {shops}
      </Text>

      <View
        style={s.check}
        accessible
        accessibilityRole="text"
        accessibilityLabel={
          checking
            ? `re-checking with the shops, ${answered} of ${list.length} done`
            : unreached
              ? `${list.length - unreached} of ${list.length} re-checked with their shops. ${unreached} could not be reached just now`
              : `all ${list.length} re-checked with their shops`
        }
      >
        <View style={s.checkHead}>
          <VerifiedIcon size={16} color={Brand.red} weight={2} />
          <Text style={s.checkText} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
            {checkLine}
          </Text>
        </View>
        <View style={s.track}>
          <View
            style={[
              s.trackFill,
              {
                width: `${list.length ? Math.round(((answered - unreached) / list.length) * 100) : 0}%`,
              },
              transition('width', Dur.reveal),
            ]}
          />
        </View>
      </View>

      <Text style={s.savedNote}>
        {describeTotal(total)} when you saved {list.length === 1 ? 'it' : 'them'}. checking each shop again now; anything that has changed is flagged {wide ? 'on the left' : 'below'}.
      </Text>

      <View style={s.summaryActions}>
        <Button
          label="share list"
          onPress={shareList}
          variant="outline"
          full
          icon={(color) => <ShareIcon size={17} color={color} weight={2} />}
          accessibilityLabel="share this list as text"
        />
        <Button label="keep shopping" onPress={() => router.push('/shop/all')} variant="quiet" full arrow role="link" />
      </View>
    </View>
  );

  return (
    <SafeAreaView style={s.screen} edges={Platform.OS === 'web' ? [] : ['top', 'bottom']}>
      <ScrollView style={s.screen} showsVerticalScrollIndicator={false}>
        <View style={[s.page, { paddingHorizontal: pad, paddingTop: wide ? 48 : 24 }]}>
          {/* The page's name, and (in the app, where this is a sheet) the way out. */}
          <View style={s.head}>
            <View style={[s.headWords, enter({ opacity: 0, transform: 'translate3d(0, 18px, 0)' }, Dur.reveal)]}>
              <View style={s.crumb}>
                <BagIcon size={15} color={Brand.red} weight={2} />
                <Text style={s.crumbText} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                  {scoped ? 'shopping list for' : 'everything you’ve saved'}
                </Text>
              </View>
              <Display size={TextSize.large} color={Brand.red} lines={2} style={s.title}>
                {scoped ? (category as string).toLowerCase() : 'shopping list'}
              </Display>
            </View>
            {Platform.OS !== 'web' && (
              <Pressable onPress={close} hitSlop={12} style={s.close} accessibilityRole="button" accessibilityLabel="close">
                <CloseIcon size={20} color={c.text} weight={2} />
              </Pressable>
            )}
          </View>

          {/* How buying works here — in three plain steps. */}
          <View style={[s.steps, wide && s.stepsWide]} accessible accessibilityRole="text">
            {STEPS.map((st, i) => (
              <View
                key={st.title}
                style={[
                  s.step,
                  wide && s.stepWide,
                  i > 0 && (wide ? s.stepRuleLeft : s.stepRuleTop),
                  enter({ opacity: 0, transform: 'translate3d(0, 14px, 0)' }, Dur.slow, 120 + stagger(i, 90)),
                ]}
              >
                <Text style={s.stepNum}>{String(i + 1)}</Text>
                <View style={s.stepWords}>
                  <Text style={s.stepTitle}>{st.title}</Text>
                  <Text style={s.stepBody}>{st.body}</Text>
                </View>
              </View>
            ))}
          </View>

          {list.length === 0 ? (
            <View style={[s.empty, enter({ opacity: 0, transform: 'translate3d(0, 14px, 0)' }, Dur.slow, 200)]}>
              <View style={s.emptyMark}>
                <WardrobeIcon size={28} color={Brand.red} />
              </View>
              <Text style={s.emptyText}>nothing saved here yet.</Text>
              <Text style={s.emptyHint}>tap the hanger on anything you like, it lands here, sorted by shop.</Text>
              <Button label="start shopping" onPress={() => router.push('/shop/all')} arrow role="link" />
            </View>
          ) : (
            <View style={[s.columns, wide && s.columnsWide]}>
              {!wide && summary}

              <View style={s.groups}>
                {groups.map((g, gi) => {
                  const excludedIds = new Set((g.cartLink?.excluded ?? []).map((p) => p.id));
                  const includedRows = g.rows.filter((r) => !excludedIds.has(r.item.id));
                  const includedTotal = wardrobeTotal(includedRows.map((r) => r.item));
                  const inShroo = checksOutInShroo(g.rows[0]?.item.storeId);
                  const n = `${includedRows.length} ${includedRows.length === 1 ? 'item' : 'items'}`;
                  return (
                    <Reveal key={g.brand} delay={stagger(gi, 70)} style={s.group}>
                      <View style={s.groupHead}>
                        <BrandMark brand={g.brand} size={32} />
                        <Text style={s.groupName} numberOfLines={1} accessibilityRole="header" {...headingLevel(3)}>
                          {g.brand}
                        </Text>
                        <Text style={s.groupMeta} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                          {wide ? `${g.rows.length} ${g.rows.length === 1 ? 'item' : 'items'} · ` : ''}
                          {formatTotal(g.subtotal)}
                        </Text>
                      </View>

                      {g.rows.map((r) => {
                        const openable = r.linkOk || isValidHttpUrl(r.fallbackUrl);
                        const flagged = !r.linkOk || r.notListed || !!r.currentPrice || r.sizeGone || r.soldOut || r.checkFailed;
                        const flagText = [
                          !r.linkOk && (isValidHttpUrl(r.fallbackUrl) ? 'link broken' : 'no link'),
                          r.currentPrice && `price now ${r.currentPrice}`,
                          r.notListed && 'no longer listed',
                          r.soldOut && 'sold out',
                          r.sizeGone && `size ${r.item.size} is sold out`,
                          r.checkFailed && 'could not be checked',
                        ]
                          .filter(Boolean)
                          .join(', ');
                        const meta = r.item.size ? `size ${r.item.size}` : (r.item.color ?? '');
                        // Saved without a size: pick it here, so "buy all" can put it in the cart.
                        const live = verified[r.item.id];
                        const sizes = (!r.item.size || pickedHere.includes(r.item.id)) && live ? sizeOptions(live.availability) : [];
                        return (
                          <View key={r.item.id}>
                          <View style={s.rowWrap}>
                            <Pressable
                              style={({ hovered, pressed }) => [
                                s.row,
                                transition('background-color', Dur.fast),
                                hovered && openable && s.rowHover,
                                pressed && s.rowPressed,
                              ]}
                              disabled={!openable}
                              onPress={() =>
                                openExternal(r.item.productUrl, {
                                  fallbackUrl: r.fallbackUrl,
                                  label: r.item.title,
                                  track: { kind: 'buy', shop: g.brand, valueMinor: r.item.priceMinor },
                                })
                              }
                              accessible
                              accessibilityRole="button"
                              accessibilityState={{ disabled: !openable }}
                              accessibilityLabel={`${r.item.title}, ${g.brand}, ${r.item.price ?? 'no saved price'}${r.item.size ? `, size ${r.item.size}` : ''}${flagText ? `. ${flagText}` : ''}`}
                              accessibilityHint={openable ? 'opens the shop in your browser' : undefined}
                            >
                              {({ hovered }) => (
                                <>
                                  <View style={s.rowMain}>
                                    <ProductImage listing={r.item} style={s.thumb} radius={6} iconSize={18} />
                                    <View style={s.rowText}>
                                      <Text style={[s.rowTitle, transition('color', Dur.fast), hovered && openable && s.rowTitleHover]} numberOfLines={2}>
                                        {r.item.title}
                                      </Text>
                                      {!!meta && <Text style={s.rowMeta}>{meta}</Text>}
                                    </View>
                                    <View style={s.rowRight}>
                                      <Text style={s.rowPrice} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                                        {r.item.price ?? '—'}
                                      </Text>
                                      {openable ? (
                                        <View style={s.openTag}>
                                          <Text style={s.openTagText} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                                            open
                                          </Text>
                                          <View style={[transition('transform', Dur.base, Ease.out), hovered && s.openGo]}>
                                            <ExternalIcon size={13} color={Brand.red} weight={2.2} />
                                          </View>
                                        </View>
                                      ) : (
                                        <Text style={s.noLink}>no link</Text>
                                      )}
                                    </View>
                                  </View>
                                  {/* What the shop says now — under the row, so it never squeezes the name. */}
                                  {flagged && (
                                    <View style={[s.flags, wide && s.flagsWide]}>
                                      {!r.linkOk && (
                                        <Text style={[s.flag, s.flagWarn]}>{isValidHttpUrl(r.fallbackUrl) ? 'link broken · opens shop search' : 'link unavailable'}</Text>
                                      )}
                                      {r.currentPrice && (
                                        <Text style={[s.flag, s.flagWarn]}>
                                          now {r.currentPrice} at {g.brand}
                                        </Text>
                                      )}
                                      {r.notListed && <Text style={[s.flag, s.flagWarn]}>{g.brand} no longer lists this</Text>}
                                      {r.soldOut && <Text style={[s.flag, s.flagWarn]}>sold out at {g.brand}</Text>}
                                      {r.sizeGone && <Text style={[s.flag, s.flagWarn]}>size {r.item.size} is sold out</Text>}
                                      {r.checkFailed && <Text style={s.flag}>{g.brand} didn’t answer just now. open it to see the price at the shop.</Text>}
                                    </View>
                                  )}
                                </>
                              )}
                            </Pressable>
                            {/* Beside the row, not inside it — a button can't hold a button on the web. */}
                            <Pressable
                              onPress={() => remove(r.item.id)}
                              hitSlop={6}
                              accessibilityRole="button"
                              accessibilityLabel={`remove ${r.item.title} from everything you’ve saved`}
                              style={({ hovered, pressed }) => [
                                s.bin,
                                transition('background-color, transform', Dur.fast),
                                hovered && s.binHover,
                                pressed && s.binPressed,
                              ]}
                            >
                              {({ hovered }) => <TrashIcon size={17} color={hovered ? Brand.red : c.textDim} />}
                            </Pressable>
                          </View>
                          {sizes.length > 0 && (
                            <View style={[s.sizePick, wide && s.flagsWide]} accessibilityRole="radiogroup" accessibilityLabel={`pick your size for ${r.item.title}`}>
                              <Text style={s.sizePickLabel}>{r.item.size ? 'your size' : 'pick your size'}</Text>
                              {sizes.map(({ size, state }) => {
                                const gone = state === 'sold-out';
                                const on = r.item.size === size;
                                return (
                                  <Pressable
                                    key={size}
                                    onPress={() => {
                                      setSize(r.item.id, size);
                                      setPickedHere((p) => (p.includes(r.item.id) ? p : [...p, r.item.id]));
                                    }}
                                    disabled={gone}
                                    accessibilityRole="radio"
                                    accessibilityState={{ disabled: gone, checked: on }}
                                    accessibilityLabel={gone ? `size ${size}, sold out` : `size ${size}`}
                                    style={({ hovered }) => [s.sizeChip, gone && s.sizeChipGone, hovered && !gone && s.sizeChipHover, on && s.sizeChipOn]}
                                  >
                                    <Text style={[s.sizeChipText, gone && s.sizeChipTextGone, on && s.sizeChipTextOn]}>{size}</Text>
                                  </Pressable>
                                );
                              })}
                            </View>
                          )}
                          </View>
                        );
                      })}

                      {g.cartLink && includedRows.length > 0 && (
                        <View style={s.buyAll}>
                          <Button
                            label={
                              paid.includes(g.brand)
                                ? `paid ${g.brand} · buy again`
                                : `buy all ${includedRows.length} · ${formatTotal(includedTotal)}`
                            }
                            onPress={() =>
                              buyCart({
                                brand: g.brand,
                                storeId: g.rows[0]?.item.storeId,
                                url: g.cartLink!.url,
                                count: includedRows.length,
                                valueMinor: includedRows.reduce((sum, r) => sum + (r.item.priceMinor ?? 0), 0),
                              })
                            }
                            disabled={checkoutDisabled}
                            full
                            icon={(color) => <BagIcon size={17} color={color} weight={2} />}
                            trailing={
                              checkoutDisabled || inShroo ? undefined : (color) => <ExternalIcon size={15} color={color} weight={2.2} />
                            }
                            accessibilityLabel={
                              checkoutDisabled
                                ? `buy all ${n} at ${g.brand}, ${formatTotal(includedTotal)}. coming soon, not available in this preview.`
                                : `buy all ${n} at ${g.brand}, ${formatTotal(includedTotal)}. opens ${g.brand}’s own checkout, shroo does not process this payment.`
                            }
                            accessibilityHint={
                              checkoutDisabled ? undefined : inShroo ? `opens ${g.brand}’s checkout over shroo` : "opens the shop's cart in your browser"
                            }
                          />
                          <Text style={s.buyAllNote}>
                            {checkoutDisabled
                              ? `“buy all” isn’t connected yet in this preview, coming soon. for now, open each piece above to buy it at ${g.brand}.`
                              : inShroo
                                ? `sold by ${g.brand}. their checkout opens here, you pay ${g.brand} directly and they post it to you.`
                                : `adds everything to ${g.brand}’s own cart at once, you still pay ${g.brand} directly, with whatever payment methods they offer.`}
                          </Text>
                        </View>
                      )}
                      {!g.cartLink && g.rows.some((r) => !r.item.size) && (
                        <Text style={s.buyAllNote}>
                          {g.rows.some((r) => !r.item.size && verified[r.item.id] && sizeOptions(verified[r.item.id].availability).length)
                            ? `pick a size for ${g.rows.length === 1 ? 'the piece' : 'each piece'} above to use “buy all” at ${g.brand}.`
                            : `to use “buy all” at ${g.brand}, open ${g.rows.length === 1 ? 'the piece' : 'each piece'} above and pick your size.`}
                        </Text>
                      )}
                      {g.cartLink && g.cartLink.excluded.length > 0 && (
                        <Text style={s.buyAllNote}>
                          {g.cartLink.excluded.length} {g.cartLink.excluded.length === 1 ? 'item' : 'items'} couldn’t be added automatically, open{' '}
                          {g.cartLink.excluded.length === 1 ? 'it' : 'them'} above instead.
                        </Text>
                      )}
                    </Reveal>
                  );
                })}

                <View style={s.honest} accessible accessibilityRole="text">
                  <InfoIcon size={17} color={Brand.red} />
                  <Text style={s.honestText}>
                    {checkoutDisabled
                      ? 'you pay each shop on their own site. open each piece to buy it.'
                      : 'you pay each shop on their own site. “buy all” fills that shop’s basket for you.'}
                  </Text>
                </View>
              </View>

              {wide && <View style={s.aside}>{summary}</View>}
            </View>
          )}
        </View>
        {Platform.OS === 'web' && <SiteFooter />}
      </ScrollView>
      <WardrobeUndoBar raised />
    </SafeAreaView>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: c.bg },
    page: {
      width: '100%',
      maxWidth: PAGE_MAX,
      alignSelf: 'center',
      paddingBottom: 72,
    },

    head: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      justifyContent: 'space-between',
      gap: 16,
    },
    headWords: { flexShrink: 1 },
    crumb: { flexDirection: 'row', alignItems: 'center', gap: 7 },
    crumbText: {
      fontFamily: Fonts.sansMedium,
      fontSize: TextSize.small,
      letterSpacing: 1,
      color: Brand.red,
      textTransform: 'uppercase',
    },
    title: { marginTop: 10 },
    close: {
      width: 40,
      height: 40,
      borderRadius: 20,
      borderWidth: 1.5,
      borderColor: c.lineStrong,
      alignItems: 'center',
      justifyContent: 'center',
    },

    // 1 · 2 · 3 — between two red rules, like the home page's numbers.
    steps: {
      marginTop: 28,
      borderTopWidth: 1.5,
      borderBottomWidth: 1.5,
      borderColor: Brand.red,
    },
    stepsWide: { flexDirection: 'row', marginTop: 36 },
    step: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 16,
      paddingVertical: 14,
    },
    stepWide: { flex: 1, paddingVertical: 22, paddingHorizontal: 22 },
    stepRuleLeft: { borderLeftWidth: 1, borderColor: c.lineStrong },
    stepRuleTop: { borderTopWidth: 1, borderColor: c.line },
    stepWords: { flex: 1, gap: 3 },
    stepNum: { fontFamily: Fonts.sansBold, fontSize: TextSize.medium, lineHeight: 32, color: Brand.red },
    stepTitle: { fontFamily: Fonts.display, fontSize: TextSize.small, color: c.text },
    stepBody: {
      fontFamily: Fonts.sansMedium,
      fontSize: TextSize.small,
      lineHeight: 19,
      color: c.textDim,
    },

    empty: {
      alignItems: 'center',
      gap: 12,
      marginTop: 40,
      paddingVertical: 56,
      paddingHorizontal: 24,
      borderRadius: 22,
      borderWidth: 1.5,
      borderStyle: 'dashed',
      borderColor: c.lineStrong,
    },
    emptyMark: {
      width: 64,
      height: 64,
      borderRadius: 32,
      backgroundColor: c.accentSoft,
      alignItems: 'center',
      justifyContent: 'center',
    },
    emptyText: {
      fontFamily: Fonts.display,
      fontSize: TextSize.small,
      color: c.text,
      textAlign: 'center',
    },
    emptyHint: {
      fontFamily: Fonts.sansMedium,
      fontSize: TextSize.small,
      lineHeight: 20,
      color: c.textDim,
      textAlign: 'center',
      maxWidth: 380,
      marginBottom: 8,
    },

    columns: { marginTop: 28, gap: 20 },
    columnsWide: {
      flexDirection: 'row',
      alignItems: 'flex-start',
      marginTop: 40,
      gap: 40,
    },
    groups: { flex: 1, gap: 20, minWidth: 0 },
    aside: { width: 380, ...web({ position: 'sticky', top: 24 }) },

    summary: {
      backgroundColor: c.card,
      borderRadius: 22,
      padding: 22,
      boxShadow: '0 1px 2px rgba(30,27,24,0.05)',
    },
    summaryWide: { padding: 28, boxShadow: '0 18px 44px rgba(30,27,24,0.08)' },
    // Prices are in Futura — the logo's face has no pound sign.
    total: {
      fontFamily: Fonts.display,
      fontSize: TextSize.large,
      lineHeight: 60,
      letterSpacing: -1.2,
      color: c.text,
      marginTop: 8,
    },
    summaryMeta: {
      fontFamily: Fonts.sansMedium,
      fontSize: TextSize.small,
      color: c.textDim,
      marginTop: 2,
    },
    check: {
      marginTop: 20,
      paddingTop: 18,
      borderTopWidth: 1,
      borderColor: c.line,
      gap: 10,
    },
    checkHead: { flexDirection: 'row', alignItems: 'center', gap: 8 },
    checkText: {
      fontFamily: Fonts.sansMedium,
      fontSize: TextSize.small,
      letterSpacing: 0.7,
      color: c.text,
      textTransform: 'uppercase',
    },
    track: {
      height: 4,
      borderRadius: 2,
      backgroundColor: c.bgSunk,
      overflow: 'hidden',
    },
    trackFill: { height: 4, backgroundColor: Brand.red, borderRadius: 2 },
    savedNote: {
      fontFamily: Fonts.sansMedium,
      fontSize: TextSize.small,
      color: c.textDim,
      lineHeight: 20,
      marginTop: 16,
    },
    noteTight: { marginTop: 10 },
    summaryActions: { marginTop: 22, gap: 6 },
    whole: { marginBottom: 26, paddingBottom: 22, borderBottomWidth: 1, borderBottomColor: c.line, gap: 12 },
    wholeShops: { gap: 6 },
    wholeShop: { flexDirection: 'row', alignItems: 'center', gap: 10 },
    wholeDot: { width: 20, height: 20, borderRadius: 10, borderWidth: 1.5, borderColor: c.lineStrong, alignItems: 'center', justifyContent: 'center' },
    wholeDotNext: { borderColor: Brand.red },
    wholeDotDone: { backgroundColor: Brand.red, borderColor: Brand.red },
    wholeNumNext: { color: Brand.red },
    wholeNameNext: { fontFamily: Fonts.sansBold },
    wholeNum: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.textDim },
    wholeName: { flex: 1, fontFamily: Fonts.sansBold, fontSize: TextSize.small, color: c.text },
    wholeNameDone: { color: c.textDim, textDecorationLine: 'line-through' },
    wholeCount: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.textDim },
    wholeNote: { fontFamily: Fonts.sans, fontSize: TextSize.small, lineHeight: 20, color: c.textDim },
    wholeAgain: { alignSelf: 'flex-start', ...web({ cursor: 'pointer' }) },
    wholeAgainText: { fontFamily: Fonts.sansBold, fontSize: TextSize.small, color: Brand.red, textDecorationLine: 'underline' },

    group: {
      backgroundColor: c.card,
      borderRadius: 22,
      padding: 8,
      paddingBottom: 14,
      boxShadow: '0 1px 2px rgba(30,27,24,0.05)',
    },
    groupHead: {
      flexDirection: 'row',
      alignItems: 'center',
      gap: 12,
      paddingHorizontal: 14,
      paddingTop: 12,
      paddingBottom: 12,
      borderBottomWidth: 1.5,
      borderColor: Brand.red,
      marginBottom: 4,
    },
    groupName: {
      flex: 1,
      fontFamily: Fonts.display,
      fontSize: TextSize.small,
      color: c.text,
    },
    groupMeta: {
      fontFamily: Fonts.sansMedium,
      fontSize: TextSize.small,
      letterSpacing: 0.6,
      color: c.textDim,
      textTransform: 'uppercase',
    },

    rowWrap: { flexDirection: 'row', alignItems: 'center', gap: 4 },
    row: {
      flex: 1,
      gap: 8,
      padding: 10,
      paddingLeft: 14,
      borderRadius: 14,
      ...web({ cursor: 'pointer' }),
    },
    rowMain: { flexDirection: 'row', alignItems: 'center', gap: 14 },
    rowHover: { backgroundColor: c.bg },
    rowPressed: { opacity: 0.8 },
    thumb: { width: 62, height: 80, borderRadius: 6 },
    rowText: { flex: 1, gap: 4 },
    rowTitle: {
      fontFamily: Fonts.sansBold,
      fontSize: TextSize.small,
      lineHeight: 18,
      color: c.text,
    },
    rowTitleHover: { color: Brand.red },
    rowMeta: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.textDim },
    flags: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
    // Lined up under the name, past the photo.
    flagsWide: { marginLeft: 76, marginTop: -16 },
    flag: {
      fontFamily: Fonts.sansMedium,
      fontSize: TextSize.small,
      color: c.textDim,
      backgroundColor: c.bgSunk,
      paddingHorizontal: 9,
      paddingVertical: 3,
      borderRadius: 999,
      overflow: 'hidden',
    },
    flagWarn: { color: c.primary, backgroundColor: c.accentSoft },
    rowRight: { alignItems: 'flex-end', gap: 6 },
    rowPrice: { fontFamily: Fonts.display, fontSize: TextSize.small, color: c.text },
    openTag: { flexDirection: 'row', alignItems: 'center', gap: 5 },
    openTagText: {
      fontFamily: Fonts.sansMedium,
      fontSize: TextSize.small,
      letterSpacing: 0.6,
      color: Brand.red,
      textTransform: 'uppercase',
    },
    openGo: { transform: [{ translateX: 2 }, { translateY: -2 }] },
    noLink: {
      fontFamily: Fonts.sansMedium,
      fontSize: TextSize.small,
      color: c.textFaint,
    },
    bin: {
      width: 38,
      height: 38,
      borderRadius: 19,
      alignItems: 'center',
      justifyContent: 'center',
      marginRight: 4,
      ...web({ cursor: 'pointer' }),
    },
    binHover: { backgroundColor: c.accentSoft },
    binPressed: { transform: [{ scale: 0.9 }] },

    buyAll: { paddingHorizontal: 14, marginTop: 10 },
    sizePick: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 6, paddingHorizontal: 14, paddingBottom: 10 },
    sizePickLabel: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, letterSpacing: 0.6, textTransform: 'uppercase', color: Brand.red, marginRight: 4 },
    sizeChip: {
      minWidth: 40,
      alignItems: 'center',
      paddingHorizontal: 11,
      paddingVertical: 6,
      borderRadius: 999,
      borderWidth: 1.5,
      borderColor: c.lineStrong,
      ...web({ cursor: 'pointer' }),
    },
    sizeChipHover: { borderColor: Brand.red },
    sizeChipOn: { borderColor: Brand.red, backgroundColor: Brand.red },
    sizeChipTextOn: { fontFamily: Fonts.sansBold, color: Brand.offWhite },
    sizeChipGone: { opacity: 0.4, ...web({ cursor: 'default' }) },
    sizeChipText: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.text },
    sizeChipTextGone: { textDecorationLine: 'line-through' },
    buyAllNote: {
      fontFamily: Fonts.sansMedium,
      fontSize: TextSize.small,
      color: c.textDim,
      marginTop: 8,
      lineHeight: 20,
      paddingHorizontal: 14,
    },

    honest: {
      flexDirection: 'row',
      gap: 10,
      padding: 16,
      borderRadius: 16,
      backgroundColor: c.accentSoft,
    },
    honestText: {
      flex: 1,
      fontFamily: Fonts.sansMedium,
      fontSize: TextSize.small,
      color: c.text,
      lineHeight: 20,
    },
  });
