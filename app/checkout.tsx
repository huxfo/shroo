import { useLocalSearchParams, useRouter } from 'expo-router';
import { useEffect, useMemo, useState } from 'react';
import { Platform, Pressable, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { Col, Row, sectionGap, WordLink, Words } from '@/components/grid/Grid';
import { PageHead, Section } from '@/components/grid/Page';
import { ProductImage } from '@/components/ProductImage';
import { SiteFooter } from '@/components/SiteFooter';
import { DeliveryDetails } from '@/components/checkout/DeliveryDetails';
import { Button } from '@/components/ui/Button';
import { WardrobeUndoBar } from '@/components/WardrobeUndoBar';
import { track } from '@/constants/analytics';
import { EMPTY_BUYER, loadBuyer, saveBuyer, type BuyerDetails } from '@/constants/buyerDetails';
import { cartLinkFor, reportProductData, sizeOptions } from '@/constants/catalog';
import { checkSavedItem, type SavedItemStatus } from '@/constants/catalogDrift';
import { isValidHttpUrl, openExternal } from '@/constants/links';
import { openShopCheckout } from '@/constants/shopCheckout';
import { checksOutInShroo } from '@/constants/shopCheckoutShops';
import { linesFromCartLink, openUniversalCheckout, prepareUniversalCheckout } from '@/constants/universalCheckout';
import { Dur, transition, web } from '@/constants/motion';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, TextSize, type Palette } from '@/constants/theme';
import { isCheckoutDisabled } from '@/constants/webGate';
import { useAccount } from '@/contexts/AuthContext';
import { useThemedStyles } from '@/contexts/ThemeContext';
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
 * Laid out as a receipt: a ruled list per shop on the left and, on a desktop,
 * the total and the one buy button staying beside it as you scroll. Under
 * both, three plain steps say that the paying happens at each shop.
 */

type Line = { item: WardrobeItem; checkFailed: boolean } & SavedItemStatus;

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
  const s = useThemedStyles(makeStyles);
  const wide = useIsWideWeb();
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
    const byBrand = new Map<string, Line[]>();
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
  // Delivery details typed here once, filled in on every shop's checkout
  // (see constants/buyerDetails.ts). Kept on the device only if asked to.
  const [buyer, setBuyer] = useState<BuyerDetails>(EMPTY_BUYER);
  const [remember, setRemember] = useState(false);
  // Shops whose greyed "buy all" was tapped before every size was picked.
  const [sizeNudge, setSizeNudge] = useState<string[]>([]);
  useEffect(() => {
    let alive = true;
    loadBuyer().then((saved) => {
      if (!alive) return;
      if (saved) {
        setBuyer(saved);
        setRemember(true);
      } else if (account.email) setBuyer((b) => (b.email ? b : { ...b, email: account.email ?? '' }));
    });
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => {
    void saveBuyer(remember ? buyer : null);
  }, [buyer, remember]);

  const buyCart = (cart: { brand: string; storeId?: string; url: string; count: number; valueMinor: number }) => {
    if (checksOutInShroo(cart.storeId)) {
      openShopCheckout(cart.url, {
        brand: cart.brand,
        kind: 'cart',
        items: cart.count,
        valueMinor: cart.valueMinor,
        fallbackUrl: cart.url,
        email: account.email,
        buyer,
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
    ? `re-checking, ${answered} of ${list.length}`
    : unreached
      ? `${list.length - unreached} of ${list.length} live, ${unreached} couldn’t be checked`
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
      {!!nextCart && <DeliveryDetails value={buyer} onChange={setBuyer} remember={remember} onRemember={setRemember} />}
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
        size="lg"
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
              <Text style={[s.wholeNum, next && s.wholeNumNext]}>{i + 1}</Text>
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
          label="bought it, delete it"
          onPress={() => {
            removeCategory(category as string, { withPieces: true });
            router.replace('/wardrobe');
          }}
          variant="outline"
          full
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
    <View style={wide && s.summaryWide}>
      <Words bold>at the prices you saved</Words>
      <Text style={s.total} accessibilityLabel={describeTotal(total)} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
        {formatTotal(total)}
      </Text>
      <Text style={s.summaryMeta}>
        {count}, {shops}
      </Text>
      {buyWhole}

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
          size="lg"
          accessibilityLabel="share this list as text"
        />
        <Button label="keep shopping" onPress={() => router.push('/shop/all')} variant="quiet" full role="link" />
      </View>
    </View>
  );

  const steps = STEPS.map((st, i) => (
    <Col key={st.title} span={2} rule>
      <Words bold>{`${i + 1}. ${st.title}`}</Words>
      <Words>{st.body}</Words>
    </Col>
  ));

  return (
    <SafeAreaView style={s.screen} edges={Platform.OS === 'web' ? [] : ['top', 'bottom']}>
      <ScrollView style={s.screen} showsVerticalScrollIndicator={false}>
        <PageHead
          title={scoped ? (category as string).toLowerCase() : 'shopping list'}
          intro={scoped ? 'your shopping list for this wardrobe.' : 'everything you’ve saved.'}
          aside={
            // In the app this is a sheet, with no browser button to leave by.
            Platform.OS !== 'web' && (
              <WordLink role="button" bold tall onPress={close}>
                close
              </WordLink>
            )
          }
        />

        {list.length === 0 ? (
          <Section title="nothing saved here yet">
            <Words>tap save on anything you like, it lands here, sorted by shop.</Words>
            <Button label="start shopping" onPress={() => router.push('/shop/all')} role="link" size="lg" full />
          </Section>
        ) : (
          <View style={wide ? undefined : s.stack}>
            {!wide && (
              <Row>
                <Col rule>{summary}</Col>
              </Row>
            )}
            <Row>
              <Col span={3}>
              <View style={s.groups}>
                {groups.map((g) => {
                  const excludedIds = new Set((g.cartLink?.excluded ?? []).map((p) => p.id));
                  const includedRows = g.rows.filter((r) => !excludedIds.has(r.item.id));
                  const includedTotal = wardrobeTotal(includedRows.map((r) => r.item));
                  const inShroo = checksOutInShroo(g.rows[0]?.item.storeId);
                  const n = `${includedRows.length} ${includedRows.length === 1 ? 'item' : 'items'}`;
                  return (
                    <View key={g.brand} style={s.group}>
                      <View style={s.groupHead}>
                        <Text style={s.groupName} numberOfLines={1} accessibilityRole="header" {...headingLevel(3)}>
                          {g.brand}
                        </Text>
                        <Text style={s.groupMeta} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                          {wide ? `${g.rows.length} ${g.rows.length === 1 ? 'item' : 'items'}, ` : ''}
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
                              style={({ pressed }) => [
                                s.row,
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
                                    <ProductImage listing={r.item} style={s.thumb} iconSize={18} />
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
                                        </View>
                                      ) : (
                                        <Text style={s.noLink}>no link</Text>
                                      )}
                                    </View>
                                  </View>
                                  {/* What the shop says now — under the row, so it never squeezes the name. */}
                                  {flagged && (
                                    <View style={s.flags}>
                                      {!r.linkOk && (
                                        <Text style={[s.flag, s.flagWarn]}>{isValidHttpUrl(r.fallbackUrl) ? 'link broken, opens shop search' : 'link unavailable'}</Text>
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
                              style={s.bin}
                            >
                              <Words>remove</Words>
                            </Pressable>
                          </View>
                          {sizes.length > 0 && (
                            <View style={s.sizePick} accessibilityRole="radiogroup" accessibilityLabel={`pick your size for ${r.item.title}`}>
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
                                    style={[s.sizeChip, gone && s.sizeChipGone]}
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
                                ? `paid ${g.brand}, buy again`
                                : `buy all ${includedRows.length}, ${formatTotal(includedTotal)}`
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
                        <View style={s.buyAll}>
                          <Button
                            label={`buy all ${g.rows.length}`}
                            onPress={() => setSizeNudge((b) => (b.includes(g.brand) ? b : [...b, g.brand]))}
                            full
                            style={s.buyGrey}
                            accessibilityHint="pick a size first"
                          />
                        </View>
                      )}
                      {!g.cartLink && g.rows.some((r) => !r.item.size) && (
                        <Text style={[s.buyAllNote, sizeNudge.includes(g.brand) && s.buyNudge]} accessibilityLiveRegion="polite">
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
                    </View>
                  );
                })}

                <View style={s.honest} accessible accessibilityRole="text">
                  <Text style={s.honestText}>
                    {checkoutDisabled
                      ? 'you pay each shop on their own site. open each piece to buy it.'
                      : '“buy all” fills that shop’s checkout with your pieces and details. you only pay there.'}
                  </Text>
                </View>
              </View>

              </Col>
              {/* A column of white, then the total, which stays in sight as the list goes by. */}
              {wide && <Col />}
              {wide && (
                <Col span={2}>
                  <View style={s.aside}>{summary}</View>
                </Col>
              )}
            </Row>
          </View>
        )}

        {/* How buying works here, in three plain steps. */}
        <View style={[s.steps, { marginTop: sectionGap(wide) }]}>{wide ? <Row>{steps}</Row> : steps.map((x) => <Row key={x.key}>{x}</Row>)}</View>
        {Platform.OS === 'web' && <SiteFooter />}
      </ScrollView>
      <WardrobeUndoBar raised />
    </SafeAreaView>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    screen: { flex: 1, backgroundColor: c.bg },
    stack: { gap: 40 },
    steps: { gap: 20 },
    groups: { gap: 60 },
    aside: { ...web({ position: 'sticky', top: 20 }) },

    summaryWide: { borderTopWidth: 2, borderTopColor: c.text, paddingTop: 10 },
    // Prices are in Futura: the logo's face has no pound sign.
    total: { fontFamily: Fonts.display, fontSize: TextSize.large, lineHeight: 60, letterSpacing: -1.2, color: c.text },
    summaryMeta: { fontFamily: Fonts.sans, fontSize: TextSize.small, lineHeight: 20, color: c.text },
    check: { marginTop: 20, paddingTop: 10, borderTopWidth: 1, borderColor: c.text, gap: 10 },
    checkHead: { flexDirection: 'row' },
    checkText: { fontFamily: Fonts.sansBold, fontSize: TextSize.small, lineHeight: 20, color: c.text },
    track: { height: 2, backgroundColor: c.line, overflow: 'hidden' },
    trackFill: { height: 2, backgroundColor: c.text },
    savedNote: { fontFamily: Fonts.sans, fontSize: TextSize.small, lineHeight: 20, color: c.text, marginTop: 10 },
    summaryActions: { marginTop: 20 },

    whole: { marginTop: 20, gap: 20 },
    wholeShops: { borderBottomWidth: 1, borderBottomColor: c.text },
    wholeShop: { flexDirection: 'row', gap: 20, borderTopWidth: 1, borderTopColor: c.text, paddingVertical: 10 },
    wholeNum: { width: 20, fontFamily: Fonts.sans, fontSize: TextSize.small, lineHeight: 20, color: c.text },
    wholeNumNext: { fontFamily: Fonts.sansBold },
    wholeName: { flex: 1, fontFamily: Fonts.sans, fontSize: TextSize.small, lineHeight: 20, color: c.text },
    wholeNameNext: { fontFamily: Fonts.sansBold },
    wholeNameDone: { textDecorationLine: 'line-through' },
    wholeCount: { fontFamily: Fonts.sans, fontSize: TextSize.small, lineHeight: 20, color: c.text },
    wholeNote: { fontFamily: Fonts.sans, fontSize: TextSize.small, lineHeight: 20, color: c.text },
    wholeAgain: { alignSelf: 'flex-start', ...web({ cursor: 'pointer' }) },
    wholeAgainText: { fontFamily: Fonts.sansBold, fontSize: TextSize.small, lineHeight: 20, color: c.text },

    group: { borderTopWidth: 2, borderTopColor: c.text, paddingTop: 10 },
    groupHead: { flexDirection: 'row', justifyContent: 'space-between', gap: 20, paddingBottom: 20 },
    groupName: { flex: 1, fontFamily: Fonts.sansBold, fontSize: TextSize.small, lineHeight: 20, color: c.text },
    groupMeta: { fontFamily: Fonts.sans, fontSize: TextSize.small, lineHeight: 20, color: c.text },

    rowWrap: { borderTopWidth: 1, borderTopColor: c.text, paddingVertical: 10 },
    row: { gap: 10, ...web({ cursor: 'pointer' }) },
    rowPressed: { opacity: 0.8 },
    rowMain: { flexDirection: 'row', alignItems: 'flex-start', gap: 20 },
    thumb: { width: 92, height: 120 },
    rowText: { flex: 1, minWidth: 0 },
    rowTitle: { fontFamily: Fonts.sansBold, fontSize: TextSize.small, lineHeight: 20, color: c.text },
    rowTitleHover: { color: Brand.red },
    rowMeta: { fontFamily: Fonts.sans, fontSize: TextSize.small, lineHeight: 20, color: c.text },
    rowRight: { alignItems: 'flex-end' },
    rowPrice: { fontFamily: Fonts.sansBold, fontSize: TextSize.small, lineHeight: 20, color: c.text },
    openTag: { flexDirection: 'row' },
    openTagText: { fontFamily: Fonts.sans, fontSize: TextSize.small, lineHeight: 20, color: c.text },
    noLink: { fontFamily: Fonts.sans, fontSize: TextSize.small, lineHeight: 20, color: c.textDim },
    // Everything under a piece lines up beneath its name, past the photo.
    flags: { marginLeft: 112 },
    flag: { fontFamily: Fonts.sans, fontSize: TextSize.small, lineHeight: 20, color: c.text },
    flagWarn: { fontFamily: Fonts.sansBold },
    bin: { marginLeft: 112, marginTop: -30, minHeight: 30, alignSelf: 'flex-start', justifyContent: 'flex-end', ...web({ cursor: 'pointer' }) },

    sizePick: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', columnGap: 20, marginLeft: 112, paddingBottom: 10 },
    sizePickLabel: { fontFamily: Fonts.sansBold, fontSize: TextSize.small, lineHeight: 20, color: c.text },
    sizeChip: { minHeight: 44, justifyContent: 'center', ...web({ cursor: 'pointer' }) },
    sizeChipGone: { opacity: 0.4, ...web({ cursor: 'default' }) },
    sizeChipText: { fontFamily: Fonts.sans, fontSize: TextSize.small, lineHeight: 20, color: c.text },
    sizeChipTextOn: { fontFamily: Fonts.sansBold, color: Brand.red },
    sizeChipTextGone: { textDecorationLine: 'line-through' },

    buyAll: { borderTopWidth: 1, borderTopColor: c.text, paddingTop: 20 },
    buyAllNote: { fontFamily: Fonts.sans, fontSize: TextSize.small, lineHeight: 20, color: c.text, marginTop: 10 },
    buyGrey: { backgroundColor: '#BDB6AC', borderColor: '#BDB6AC' },
    buyNudge: { fontFamily: Fonts.sansBold, color: Brand.red },
    honest: { borderTopWidth: 1, borderTopColor: c.text, paddingTop: 10 },
    honestText: { fontFamily: Fonts.sans, fontSize: TextSize.small, lineHeight: 20, color: c.text },
  });
