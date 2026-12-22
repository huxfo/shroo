import { usePathname, useRouter, type Href } from 'expo-router';
import { useEffect, useState, type ComponentType, type ReactNode } from 'react';
import { Modal, Platform, Pressable, ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { ArrowIcon, BagIcon, CloseIcon, DefineYourStyleLettering, GridIcon, MenuIcon, PinIcon, ProfileIcon, RulerIcon, SearchIcon, WardrobeIcon } from '@/components/icons/ShrooIcons';
import { SearchBody } from '@/components/search/SearchBody';
import { LOGO_BAR_H, LogoBar } from '@/components/web/LogoBar';
import { Dur, Ease, enter, Moves, play, stagger, transition, web } from '@/constants/motion';
import { kindGroupsFor } from '@/constants/shopping';
import { Brand, Fonts, MAX_CHROME_FONT_SCALE, TextSize, type Palette } from '@/constants/theme';
import { useSearch } from '@/contexts/SearchContext';
import { useTheme, useThemedStyles } from '@/contexts/ThemeContext';
import { useWardrobe } from '@/contexts/WardrobeContext';
import { useIsWideWeb } from '@/hooks/useResponsive';
import { headingLevel } from '@/constants/a11y';

export type MainTab = 'index' | 'wardrobe' | 'profile';
type Department = 'women' | 'men';

const DEPARTMENTS: Department[] = ['women', 'men'];
const shopHref = (d: Department): Href => (d === 'women' ? '/shop/women' : '/shop/men');
/** Wide enough for the women / men links beside the icons, and the menu's promo card. */
const ROOMY = 1180;

/**
 * The one header of the whole site — the same bar on the home feed, a shop
 * page, a product, the wardrobe. The menu and the two shops on the left, the
 * Shroo logo in the middle (it always goes home), search, wardrobe and
 * profile on the right. Pages you've opened also get a back arrow at the far
 * left. Every control is a plain symbol with its name beside it when there's
 * room, so nothing has to be guessed at.
 *
 *   - The **menu** drops from under the bar: women and men, each split into
 *     families (tops, layers, bottoms…) rather than one long list, plus the
 *     ways around the rest of the site.
 *   - **Search** is a field you click (or press "/"); it opens a sheet from
 *     the top (`SearchBody`): recent and trending searches before you type,
 *     sections, shops and pieces as you do. Results always show on the home
 *     feed, wherever the search started. While a search is showing, the field
 *     holds what it's for, with a way out of it.
 *   - The wardrobe button carries a count of what you've saved; it pops each
 *     time the number changes.
 *
 * A phone has room for two controls either side of the logo, so on opened
 * pages the back arrow and menu sit on the left, search and wardrobe on the
 * right — the profile is in the menu.
 */
export function SiteHeader({
  active,
  onHome,
  onBack,
  onWardrobe,
  onProfile,
}: {
  /** Which main screen is showing, if one is — its button is marked. */
  active?: MainTab;
  /** Go to the home feed. The search is left as it is (the logo clears it first). */
  onHome: () => void;
  onBack?: () => void;
  onWardrobe: () => void;
  onProfile: () => void;
}) {
  const { c } = useTheme();
  const s = useThemedStyles(makeStyles);
  const insets = useSafeAreaInsets();
  const pathname = usePathname();
  const compact = !useIsWideWeb();
  const { width: windowW, height: windowH } = useWindowDimensions();
  const roomy = !compact && windowW >= ROOMY;
  const { query, submitted, clear } = useSearch();
  const { items } = useWardrobe();
  const saved = items.length;

  const [menuOpen, setMenuOpen] = useState(false);
  const [searchOpen, setSearchOpen] = useState(false);
  const barBottom = insets.top + LOGO_BAR_H;

  // "/" opens search from anywhere on the website, the way it does on most
  // sites people search a lot — unless you're already typing somewhere.
  useEffect(() => {
    if (Platform.OS !== 'web') return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== '/' || e.metaKey || e.ctrlKey || e.altKey) return;
      const el = document.activeElement;
      if (el instanceof HTMLElement && (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.isContentEditable)) return;
      e.preventDefault();
      setSearchOpen(true);
    };
    document.addEventListener('keydown', onKey);
    return () => document.removeEventListener('keydown', onKey);
  }, []);

  const menuButton = (
    <BarButton compact={compact} on={menuOpen} onPress={() => setMenuOpen(true)} label="menu" text={roomy ? 'menu' : undefined} expanded={menuOpen} move={Moves.hop}>
      {(tint) => (menuOpen ? <CloseIcon size={24} color={tint} /> : <MenuIcon size={24} color={tint} />)}
    </BarButton>
  );
  const searchLabel = submitted ? `search, showing ${query}` : 'search';
  // Wide: a field to click on, in words — nobody has to know what a magnifying glass means.
  const searchButton = compact ? (
    <BarButton compact onPress={() => setSearchOpen(true)} label={searchLabel} hint="search every shop at once" move={Moves.peek}>
      {(tint) => (
        <>
          <SearchIcon size={24} color={tint} />
          {submitted && <View style={s.dot} />}
        </>
      )}
    </BarButton>
  ) : (
    <View style={[s.field, roomy && s.fieldRoomy]}>
      <Pressable
        style={({ hovered, pressed }) => [s.fieldMain, hovered && s.fieldHover, submitted && s.fieldOn, pressed && s.fieldPressed]}
        onPress={() => setSearchOpen(true)}
        accessibilityRole="button"
        accessibilityLabel={submitted ? `change the search, ${query}` : 'search'}
        accessibilityHint="search every shop at once">
        {({ hovered }) => (
          <>
            <View style={hovered && play(Moves.peek, 520)}>
              <SearchIcon size={19} color={submitted || hovered ? Brand.red : c.text} weight={2} />
            </View>
            <Text style={[s.fieldText, submitted && s.fieldTextOn]} numberOfLines={1} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
              {submitted ? query.toLowerCase() : roomy ? 'search every shop' : 'search'}
            </Text>
            {!submitted && roomy && (
              <Text style={s.key} maxFontSizeMultiplier={1} aria-hidden importantForAccessibility="no">
                /
              </Text>
            )}
          </>
        )}
      </Pressable>
      {submitted && (
        <Pressable
          onPress={clear}
          hitSlop={6}
          style={({ hovered }) => [s.fieldClear, hovered && s.fieldClearHover]}
          accessibilityRole="button"
          accessibilityLabel="clear search">
          <CloseIcon size={14} color={Brand.red} weight={2.4} />
        </Pressable>
      )}
    </View>
  );
  const wardrobeButton = (
    <BarButton
      compact={compact}
      link
      on={active === 'wardrobe'}
      onPress={onWardrobe}
      label={saved > 0 ? `wardrobe, ${saved} saved` : 'wardrobe'}
      text={roomy ? 'wardrobe' : undefined}
      move={Moves.swing}
      origin="50% 15%">
      {(tint) => (
        <>
          <WardrobeIcon size={24} color={tint} filled={active === 'wardrobe'} />
          {saved > 0 && (
            // Re-keyed on the count, so it pops again whenever something is saved or removed.
            <View key={saved} style={[s.badge, enter({ transform: 'scale(0.2)' }, Dur.slow, 0, Ease.spring)]}>
              <Text style={s.badgeText} maxFontSizeMultiplier={1}>
                {saved > 99 ? '99+' : saved}
              </Text>
            </View>
          )}
        </>
      )}
    </BarButton>
  );
  const profileButton = (
    <BarButton compact={compact} link on={active === 'profile'} onPress={onProfile} label="profile" text={roomy ? 'profile' : undefined} move={Moves.hop}>
      {(tint) => <ProfileIcon size={24} color={tint} />}
    </BarButton>
  );

  // Beside the menu on a wide window: the two shops, always one click away.
  const beside = !compact && (
    <View style={s.deptLinks}>
      {DEPARTMENTS.map((d) => (
        <BarLink key={d} label={d} on={pathname === `/shop/${d}`} href={shopHref(d)} />
      ))}
    </View>
  );

  const phoneOnPage = compact && !!onBack;
  const closeMenu = () => setMenuOpen(false);
  const closeSearch = () => setSearchOpen(false);

  return (
    <>
      <LogoBar
        onPress={() => {
          clear();
          onHome();
        }}
        onBack={onBack}
        left={
          <>
            {menuButton}
            {compact && !phoneOnPage && searchButton}
            {beside}
          </>
        }
        right={
          <>
            {(!compact || phoneOnPage) && searchButton}
            {wardrobeButton}
            {!phoneOnPage && profileButton}
          </>
        }
      />

      {/* The menu: a panel the full width of the window, hanging off the bar. */}
      <Modal visible={menuOpen} transparent animationType="fade" onRequestClose={closeMenu}>
        <Pressable style={StyleSheet.absoluteFill} onPress={closeMenu} accessibilityRole="button" accessibilityLabel="close menu" />
        <View style={[s.scrim, { top: barBottom }]} />
        <View style={[s.menu, { top: barBottom, maxHeight: windowH - barBottom - (compact ? 0 : 36) }, enter({ opacity: 0, transform: 'translateY(-14px)' })]}>
          <ScrollView showsVerticalScrollIndicator={false}>
            <MenuBody
              compact={compact}
              roomy={roomy}
              saved={saved}
              close={closeMenu}
              onWardrobe={onWardrobe}
              onProfile={onProfile}
            />
          </ScrollView>
        </View>
      </Modal>

      {/* Search: a sheet from the top — the whole screen on a phone. */}
      <Modal visible={searchOpen} transparent animationType="fade" onRequestClose={closeSearch}>
        <Pressable style={[StyleSheet.absoluteFill, s.searchScrim]} onPress={closeSearch} accessibilityRole="button" accessibilityLabel="close search" />
        <View
          style={[
            s.sheet,
            compact ? s.sheetCompact : { height: Math.min(windowH - 48, 660) },
            { paddingTop: insets.top, paddingBottom: compact ? insets.bottom : 0 },
            enter({ opacity: 0, transform: 'translateY(-18px)' }),
          ]}>
          <View style={[s.sheetInner, !compact && s.sheetInnerWide]}>
            <SearchBody
              wide={!compact}
              onClose={closeSearch}
              onRan={() => {
                setSearchOpen(false);
                onHome();
              }}
            />
          </View>
        </View>
      </Modal>
    </>
  );
}

/**
 * One of the bar's controls: a symbol — with its name beside it when there's
 * room — on a soft round pad that fills in on hover. The symbol makes its own
 * small gesture when pointed at (`move`: the hanger swings, the magnifier
 * peeks), and turns red on the screen you're on.
 */
function BarButton({
  children,
  label,
  text,
  hint,
  onPress,
  compact,
  on = false,
  link = false,
  expanded,
  move,
  origin,
}: {
  /** The symbol, given the colour to draw in. */
  children: (tint: string) => ReactNode;
  label: string;
  /** The word shown beside the symbol, on windows with room for it. */
  text?: string;
  hint?: string;
  onPress: () => void;
  compact: boolean;
  on?: boolean;
  link?: boolean;
  expanded?: boolean;
  move: Record<string, Record<string, string | number>>;
  /** Where the gesture pivots — a hanger swings from its hook. */
  origin?: string;
}) {
  const { c } = useTheme();
  const s = useThemedStyles(makeStyles);
  return (
    <Pressable
      style={({ hovered, pressed }) => [s.iconBtn, compact && s.iconBtnCompact, !!text && s.iconBtnText, (hovered || on) && s.iconBtnHover, pressed && s.iconBtnPressed]}
      onPress={onPress}
      accessibilityRole={link ? 'link' : 'button'}
      accessibilityLabel={label}
      accessibilityHint={hint}
      accessibilityState={expanded === undefined ? (link ? { selected: on } : undefined) : { expanded }}>
      {({ hovered }) => {
        const tint = on || hovered ? Brand.red : c.text;
        return (
          <>
            <View style={[hovered && play(move, 560), origin ? web({ transformOrigin: origin }) : null]}>{children(tint)}</View>
            {!!text && (
              <Text style={[s.iconBtnLabel, { color: tint }]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                {text}
              </Text>
            )}
          </>
        );
      }}
    </Pressable>
  );
}

/** A shop link in the bar ("women", "men"), underlined in red on hover and when you're there. */
function BarLink({ label, href, on }: { label: string; href: Href; on: boolean }) {
  const s = useThemedStyles(makeStyles);
  const router = useRouter();
  return (
    <Pressable style={s.barLink} onPress={() => router.push(href)} accessibilityRole="link" accessibilityLabel={`shop ${label}`} accessibilityState={{ selected: on }}>
      {({ hovered }) => (
        <>
          <Text style={[s.barLinkText, (on || hovered) && s.barLinkTextOn]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
            {label}
          </Text>
          <View style={[s.barLinkRule, (on || hovered) && s.barLinkRuleOn]} />
        </>
      )}
    </Pressable>
  );
}

/**
 * What's in the menu. Wide: the two departments down the left (point at one
 * to see its sections), its sections family by family in the middle, and the
 * "define your style" card on the right when there's room. Phone: women / men
 * as two tabs over the same families, then the rest of the site.
 */
function MenuBody({
  compact,
  roomy,
  saved,
  close,
  onWardrobe,
  onProfile,
}: {
  compact: boolean;
  roomy: boolean;
  saved: number;
  close: () => void;
  onWardrobe: () => void;
  onProfile: () => void;
}) {
  const s = useThemedStyles(makeStyles);
  const router = useRouter();
  const pathname = usePathname();
  const [dept, setDept] = useState<Department>(pathname === '/shop/men' ? 'men' : 'women');
  const groups = kindGroupsFor(dept);

  const go = (href: Href) => () => {
    close();
    router.push(href);
  };
  const then = (action: () => void) => () => {
    close();
    action();
  };
  const kindHref = (kind: string): Href => ({ pathname: dept === 'women' ? '/shop/women' : '/shop/men', params: { kind } });

  const around = (
    <>
      <QuickLink Icon={GridIcon} label="shop everything" onPress={go('/shop/all')} />
      <QuickLink Icon={PinIcon} label="the shops" onPress={go('/shops')} />
      <QuickLink Icon={WardrobeIcon} label="your wardrobe" note={saved > 0 ? String(saved) : undefined} onPress={then(onWardrobe)} />
      <QuickLink Icon={BagIcon} label="shopping list" onPress={go('/checkout')} />
      <QuickLink Icon={ProfileIcon} label="your profile" onPress={then(onProfile)} />
      <QuickLink Icon={RulerIcon} label="your sizes" onPress={go('/style')} />
    </>
  );

  // Re-keyed on the department, so switching replays the stagger.
  const families = (
    <View key={dept} style={[s.groups, compact && s.groupsCompact]}>
      {groups.map((g, i) => (
        <View key={g.key} style={[s.group, compact && s.groupCompact, enter({ opacity: 0, transform: 'translateY(10px)' }, Dur.slow, stagger(i, 45))]}>
          <Text style={s.groupLabel} accessibilityRole="header" {...headingLevel(2)} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
            {g.label}
          </Text>
          <View style={compact && s.kindsCompact}>
            {g.kinds.map((k) => (
              <Pressable
                key={k.key}
                style={[s.kind, compact && s.kindCompact]}
                onPress={go(kindHref(k.key))}
                accessibilityRole="link"
                accessibilityLabel={`${dept}’s ${k.label}`}>
                {({ hovered }) => (
                  <Text style={[s.kindText, hovered && s.kindTextHover]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                    {k.label}
                  </Text>
                )}
              </Pressable>
            ))}
          </View>
        </View>
      ))}
    </View>
  );

  const shopAll = (
    <Pressable style={s.shopAll} onPress={go(shopHref(dept))} accessibilityRole="link" accessibilityLabel={`shop all ${dept}`}>
      {({ hovered }) => (
        <>
          <Text style={s.shopAllText} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
            shop all {dept}
          </Text>
          <View style={[s.nudge, hovered && s.nudgeOn]}>
            <ArrowIcon size={17} color={Brand.red} weight={2} />
          </View>
        </>
      )}
    </Pressable>
  );

  if (compact) {
    return (
      <View style={s.menuPhone}>
        <View style={s.tabs} accessibilityRole="tablist">
          {DEPARTMENTS.map((d) => (
            <Pressable
              key={d}
              style={s.tab}
              onPress={() => setDept(d)}
              accessibilityRole="tab"
              accessibilityState={{ selected: dept === d }}
              accessibilityLabel={d}>
              <Text style={[s.tabText, dept === d && s.tabTextOn]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                {d.toUpperCase()}
              </Text>
              <View style={[s.tabRule, dept === d && s.tabRuleOn]} />
            </Pressable>
          ))}
        </View>
        {shopAll}
        {families}
        <View style={s.aroundPhone}>{around}</View>
      </View>
    );
  }

  return (
    <View style={s.menuWide}>
      <View style={s.rail}>
        <Text style={s.eyebrow} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
          shop
        </Text>
        {DEPARTMENTS.map((d) => (
          <Pressable
            key={d}
            style={s.dept}
            onHoverIn={() => setDept(d)}
            onFocus={() => setDept(d)}
            // A tap picks the department first (there's no hover on a touch
            // screen); pressing the one already showing opens its shop.
            onPress={dept === d ? go(shopHref(d)) : () => setDept(d)}
            accessibilityRole="link"
            accessibilityLabel={`shop all ${d}`}>
            <Text style={[s.deptText, dept === d && s.deptTextOn]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
              {d.toUpperCase()}
            </Text>
            <View style={[s.deptArrow, dept === d && s.deptArrowOn]}>
              <ArrowIcon size={30} color={Brand.red} weight={2.2} />
            </View>
          </Pressable>
        ))}
        <View style={s.railRule} />
        {around}
      </View>

      <View style={s.middle}>
        <View style={s.middleHead}>
          <Text style={s.eyebrow} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
            {dept}
          </Text>
          {shopAll}
        </View>
        {families}
      </View>

      {roomy && (
        <Pressable style={({ hovered }) => [s.promo, hovered && s.promoHover]} onPress={go('/style')} accessibilityRole="link" accessibilityLabel="define your style">
          {({ hovered }) => (
            <>
              <DefineYourStyleLettering height={30} color={Brand.offWhite} />
              <Text style={s.promoText}>add your sizes once. every piece shows if yours is in stock.</Text>
              <View style={s.promoCta}>
                <Text style={s.promoCtaText} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
                  set it up
                </Text>
                <View style={[s.nudge, hovered && s.nudgeOn]}>
                  <ArrowIcon size={16} color={Brand.red} weight={2} />
                </View>
              </View>
            </>
          )}
        </Pressable>
      )}
    </View>
  );
}

/** A way to somewhere else on the site, from the menu. */
function QuickLink({ Icon, label, note, onPress }: { Icon: ComponentType<{ size?: number; color: string }>; label: string; note?: string; onPress: () => void }) {
  const { c } = useTheme();
  const s = useThemedStyles(makeStyles);
  return (
    <Pressable style={({ hovered }) => [s.quick, hovered && s.quickHover]} onPress={onPress} accessibilityRole="link" accessibilityLabel={note ? `${label}, ${note} saved` : label}>
      {({ hovered }) => (
        <>
          <Icon size={19} color={hovered ? Brand.red : c.textDim} />
          <Text style={[s.quickText, hovered && s.quickTextHover]} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
            {label}
          </Text>
          {!!note && (
            <Text style={s.quickNote} maxFontSizeMultiplier={MAX_CHROME_FONT_SCALE}>
              {note}
            </Text>
          )}
        </>
      )}
    </Pressable>
  );
}

const makeStyles = (c: Palette) =>
  StyleSheet.create({
    // The bar's controls: a symbol on a round pad that fills in under the pointer.
    iconBtn: { height: 44, minWidth: 44, paddingHorizontal: 10, marginHorizontal: 2, borderRadius: 22, flexDirection: 'row', gap: 9, alignItems: 'center', justifyContent: 'center', ...transition('background-color, transform', Dur.base) },
    // Phones: a little tighter, so the logo keeps its room in the middle.
    iconBtnCompact: { minWidth: 40, paddingHorizontal: 8, marginHorizontal: 0 },
    iconBtnText: { paddingLeft: 13, paddingRight: 16 },
    iconBtnHover: { backgroundColor: c.accentSoft },
    iconBtnPressed: { transform: [{ scale: 0.94 }] },
    iconBtnLabel: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, letterSpacing: 0.2, ...transition('color') },
    // "A search is showing" — on the magnifier.
    dot: { position: 'absolute', top: -2, right: -4, width: 10, height: 10, borderRadius: 5, backgroundColor: Brand.red, borderWidth: 2, borderColor: c.bg },
    badge: {
      position: 'absolute',
      top: -11,
      right: -14,
      minWidth: 23,
      height: 23,
      paddingHorizontal: 5,
      borderRadius: 12,
      backgroundColor: Brand.red,
      borderWidth: 2,
      borderColor: c.bg,
      alignItems: 'center',
      justifyContent: 'center',
    },
    badgeText: { fontFamily: Fonts.sansBold, fontSize: TextSize.small, lineHeight: 18, color: Brand.offWhite },

    deptLinks: { flexDirection: 'row', alignItems: 'center', gap: 24, marginLeft: 16 },
    barLink: { height: 44, justifyContent: 'center' },
    barLinkText: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, letterSpacing: 0.2, color: c.text, ...transition('color') },
    barLinkTextOn: { fontFamily: Fonts.sansBold, color: Brand.red },
    barLinkRule: { position: 'absolute', left: 0, right: 0, bottom: 7, height: 2, backgroundColor: Brand.red, transform: [{ scaleX: 0 }], transformOrigin: 'left', ...transition('transform', Dur.slow) },
    barLinkRuleOn: { transform: [{ scaleX: 1 }] },

    // The search field in the bar (wide windows): looks like what it is.
    field: { flexShrink: 1, width: 132, height: 42, marginRight: 8, justifyContent: 'center' },
    fieldRoomy: { width: 232 },
    fieldMain: {
      flex: 1,
      flexDirection: 'row',
      alignItems: 'center',
      gap: 10,
      paddingLeft: 15,
      paddingRight: 12,
      borderRadius: 999,
      borderWidth: 1.5,
      borderColor: c.lineStrong,
      ...transition('border-color, background-color, box-shadow, transform', Dur.base),
    },
    fieldHover: { borderColor: Brand.red, backgroundColor: c.card, boxShadow: '0 0 0 4px rgba(200, 36, 43, 0.10)' },
    fieldOn: { borderColor: Brand.red, backgroundColor: c.accentSoft, paddingRight: 38 },
    fieldPressed: { transform: [{ scale: 0.98 }] },
    fieldText: { flex: 1, fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.textDim },
    fieldTextOn: { fontFamily: Fonts.sansBold, color: Brand.red },
    // The "/" keycap: the shortcut, shown where it works.
    key: { width: 22, height: 22, borderRadius: 6, borderWidth: 1, borderColor: c.lineStrong, textAlign: 'center', fontFamily: Fonts.sansMedium, fontSize: TextSize.small, lineHeight: 21, color: c.textFaint },
    fieldClear: { position: 'absolute', right: 8, width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center', ...transition('background-color') },
    fieldClearHover: { backgroundColor: c.card },

    scrim: { position: 'absolute', left: 0, right: 0, bottom: 0, backgroundColor: c.scrim, pointerEvents: 'none' },
    menu: {
      position: 'absolute',
      left: 0,
      right: 0,
      backgroundColor: c.bg,
      borderBottomWidth: 3,
      borderBottomColor: Brand.red,
      boxShadow: '0 24px 48px rgba(30, 27, 24, 0.18)',
      overflow: 'hidden',
    },

    menuWide: { width: '100%', maxWidth: 1240, alignSelf: 'center', flexDirection: 'row', gap: 44, paddingHorizontal: 32, paddingTop: 30, paddingBottom: 34 },
    rail: { width: 250 },
    eyebrow: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, letterSpacing: 0.7, textTransform: 'uppercase', color: c.textFaint },
    dept: { flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 6 },
    deptText: { fontFamily: Fonts.logo, fontSize: TextSize.large, lineHeight: 60, letterSpacing: -2.5, paddingTop: 6, color: c.lineStrong, ...transition('color') },
    deptTextOn: { color: Brand.red },
    deptArrow: { opacity: 0, transform: [{ translateX: -12 }], ...transition('opacity, transform') },
    deptArrowOn: { opacity: 1, transform: [{ translateX: 0 }] },
    railRule: { height: StyleSheet.hairlineWidth, backgroundColor: c.lineStrong, marginTop: 18, marginBottom: 8 },

    quick: { flexDirection: 'row', alignItems: 'center', gap: 12, height: 38, paddingHorizontal: 10, marginHorizontal: -10, borderRadius: 10, ...transition('background-color', Dur.fast) },
    quickHover: { backgroundColor: c.accentSoft },
    quickText: { flex: 1, fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.text, ...transition('color, transform') },
    quickTextHover: { color: Brand.red, transform: [{ translateX: 3 }] },
    quickNote: { minWidth: 22, paddingHorizontal: 6, textAlign: 'center', fontFamily: Fonts.sansMedium, fontSize: TextSize.small, lineHeight: 21, borderRadius: 10, overflow: 'hidden', color: Brand.red, backgroundColor: c.accentSoft },

    middle: { flex: 1, minWidth: 0 },
    middleHead: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingBottom: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.lineStrong },
    shopAll: { flexDirection: 'row', alignItems: 'center', gap: 6 },
    shopAllText: { fontFamily: Fonts.sansBold, fontSize: TextSize.small, color: Brand.red },
    // An arrow that leans forward when its link is hovered.
    nudge: { ...transition('transform') },
    nudgeOn: { transform: [{ translateX: 5 }] },

    groups: { flexDirection: 'row', flexWrap: 'wrap', rowGap: 22, paddingTop: 18 },
    groupsCompact: { flexDirection: 'column', flexWrap: 'nowrap', rowGap: 18, paddingTop: 16 },
    group: { width: '33.33%', paddingRight: 16 },
    groupCompact: { width: '100%', paddingRight: 0 },
    groupLabel: { fontFamily: Fonts.display, fontSize: TextSize.small, letterSpacing: -0.2, color: Brand.ink, marginBottom: 6 },
    kind: { paddingVertical: 5, alignSelf: 'flex-start' },
    kindsCompact: { flexDirection: 'row', flexWrap: 'wrap' },
    // Phones: two columns of sections, so the list stays short.
    kindCompact: { width: '50%', paddingVertical: 7 },
    kindText: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, color: c.textDim, ...transition('color, transform') },
    kindTextHover: { color: Brand.red, transform: [{ translateX: 4 }] },

    promo: { width: 270, alignSelf: 'stretch', justifyContent: 'center', gap: 14, padding: 22, borderRadius: 16, backgroundColor: Brand.red, overflow: 'hidden', ...transition('transform', Dur.slow) },
    promoHover: { transform: [{ translateY: -3 }] },
    promoText: { fontFamily: Fonts.sansMedium, fontSize: TextSize.small, lineHeight: 20, color: Brand.offWhite },
    promoCta: { flexDirection: 'row', alignItems: 'center', gap: 8, alignSelf: 'flex-start', height: 38, paddingHorizontal: 16, borderRadius: 999, backgroundColor: Brand.offWhite, marginTop: 4 },
    promoCtaText: { fontFamily: Fonts.sansBold, fontSize: TextSize.small, color: Brand.red },

    menuPhone: { paddingHorizontal: 18, paddingBottom: 18 },
    tabs: { flexDirection: 'row', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: c.lineStrong, marginBottom: 14 },
    tab: { flex: 1, alignItems: 'center', paddingTop: 16, paddingBottom: 12 },
    tabText: { fontFamily: Fonts.logo, fontSize: TextSize.medium, lineHeight: 30, letterSpacing: -1, paddingTop: 4, color: c.lineStrong, ...transition('color') },
    tabTextOn: { color: Brand.red },
    tabRule: { position: 'absolute', left: 0, right: 0, bottom: -1, height: 3, backgroundColor: Brand.red, transform: [{ scaleX: 0 }], ...transition('transform', Dur.slow) },
    tabRuleOn: { transform: [{ scaleX: 1 }] },
    aroundPhone: { marginTop: 18, paddingTop: 10, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: c.lineStrong },

    searchScrim: { backgroundColor: c.scrim },
    sheet: { position: 'absolute', top: 0, left: 0, right: 0, backgroundColor: c.bg, borderBottomWidth: 3, borderBottomColor: Brand.red, boxShadow: '0 24px 48px rgba(30, 27, 24, 0.2)' },
    sheetCompact: { bottom: 0, borderBottomWidth: 0 },
    sheetInner: { flex: 1, minHeight: 0, width: '100%', paddingHorizontal: 16 },
    sheetInnerWide: { maxWidth: 1080, alignSelf: 'center', paddingHorizontal: 32 },
  });
