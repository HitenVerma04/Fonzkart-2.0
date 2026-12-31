// Home, laid out like Blinkit's: a header (white, or near-black in dark mode) with the animated Fonzkart "F", the name,
// "Buy • Sell • Repair • Refurbish", the bell, profile and the search bar; then "Pick up where you left off" (when a valuation was left part-way), the
// carousel, "Sell this phone" (Cashify's), the animated sell categories, how selling works in four 3D cards, Repair & Protect, a row of top phone brands,
// the Fonzkart promise in a dark card (CRED's style), and at the very bottom the brand sign-off (Bengaluru live, the
// other cities coming soon). While the Winter theme is on, snow falls over the page and the cards, the search bar and
// the brand tiles wear snow; at New Year gold paper drifts over the page and little lights hang on the cards.
import { useCallback, useState } from 'react';
import { Platform, ScrollView, Text, useWindowDimensions, View } from 'react-native';
import Animated, {
  runOnUI, useAnimatedReaction, useAnimatedScrollHandler, useSharedValue, withDelay, withTiming,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect, useNavigation, useRouter } from 'expo-router';
import { setStatusBarStyle } from 'expo-status-bar';
import { useBrands, useNotifications, useRepairPrices, useSession } from '@fonzkart/api';
import { SELL_CATEGORIES } from '@fonzkart/core';
import { CITY_ROOM, makeStyles, radius, useColors, useTheme } from '@fonzkart/ui';
import { CategoryCard } from '../../src/categoryArt/CategoryCard';
import { CardTrim } from '../../src/festive/CardTrim';
import { FestiveDecor } from '../../src/festive/FestiveDecor';
import { NewYearPaper } from '../../src/festive/NewYear';
import { SnowCapped, WinterSnowfall } from '../../src/festive/Winter';
import { ArtActivity, MotionActivity } from '../../src/categoryArt/motion';
import {
  Appear, ErrorState, festiveGreeting, IconButton, MAX_CONTENT, ProductImage, radii, SearchBar, SectionHeader, Tap, type, useDesign,
  useTabBarSpace,
} from '../../src/design';
import { HomeCarousel } from '../../src/HomeCarousel';
import { FactoryBackground } from '../../src/home/FactoryBackground';
import { HeroLogo } from '../../src/home/HeroLogo';
import { HowItWorks } from '../../src/home/HowItWorks';
import { BrandSignOff } from '../../src/home/BrandSignOff';
import { ResumeCard } from '../../src/home/ResumeCard';
import { PromiseCard } from '../../src/home/sections';
import { SellThisDevice } from '../../src/home/SellThisDevice';
import { GRID_GAP, PAGE_PADDING, useTileWidth } from '../../src/grid';
import { launchCovering, launchTarget } from '../../src/launchTargets';
import { COMING_SOON } from '../../src/navigation/ComingSoon';

const TOP_BRANDS = 8;
const SUGGESTIONS = ['iPhone 13', 'Galaxy S23', 'OnePlus 11', 'iPad Air', 'MacBook Air', 'Apple Watch'];

export default function Home() {
  const styles = useStyles();
  const d = useDesign();
  const router = useRouter();
  const insets = useSafeAreaInsets();
  const bottom = useTabBarSpace();
  const categoryWidth = useTileWidth(3);
  const carouselWidth = useTileWidth(1);
  const brandWidth = useTileWidth(5);
  const brands = useBrands('smartphone');
  // Repair reads "coming soon" while the app holds it back (COMING_SOON), or until the admin's Show Repair switch is on
  // and a repair is listed (as the Repair tab checks).
  const repairPrices = useRepairPrices();
  const repairsOpen = !COMING_SOON.repair && !!repairPrices.data?.enabled && (repairPrices.data?.items ?? []).some(i => i.isActive);
  const { session } = useSession();
  const signedIn = session.status === 'signedIn';
  const inbox = useNotifications(signedIn);
  const unread = inbox.data?.some(n => !n.isRead) ?? false;
  const firstName = signedIn ? session.user.name.trim().split(/\s+/)[0] : '';
  const greeting = festiveGreeting(d.festive);
  const colors = useColors();
  const dark = useTheme().scheme === 'dark';
  const festive = d.festive !== 'none';
  const winter = d.festive === 'winter';
  const newYear = d.festive === 'newyear';
  const onDark = festive || dark;
  const [heroHeight, setHeroHeight] = useState(0);

  // The status bar over the header: white on the festive (coloured) and dark headers, black on the plain light one.
  // Other screens get the theme's style back when this one loses focus.
  const navigation = useNavigation();
  useFocusEffect(useCallback(() => {
    const here = onDark ? 'light' : 'dark';
    const theme = dark ? 'light' : 'dark';
    const apply = (style: 'light' | 'dark') => {
      if (Platform.OS === 'ios') navigation.getParent()?.setOptions({ statusBarStyle: style });
      else setStatusBarStyle(style);
    };
    apply(here);
    return () => apply(theme);
  }, [navigation, onDark, dark]));

  // The category cards (drawn by Skia on the GPU, see categoryArt/skiaSvg) and the other drawings animate while the
  // page is still. They hold still while it scrolls (a finger on it, or the fling after), so every frame goes to moving
  // the page, and pick up again where they stopped once it rests. They also pause while nobody can see them: another
  // screen or the launch animation covers this one, or the cards are scrolled completely off screen.
  const { height: viewport } = useWindowDimensions();
  const artActive = useSharedValue(!launchCovering.value);
  const focused = useSharedValue(true);
  const factoryActive = useSharedValue(!launchCovering.value);
  const scrolling = useSharedValue(false);
  const flinging = useSharedValue(false);
  const restTimer = useSharedValue(0);
  const contentHeight = useSharedValue(0);
  const scrollY = useSharedValue(0);
  const bodyTop = useSharedValue(0);
  const cardsTop = useSharedValue(0);
  const cardsBottom = useSharedValue(Number.MAX_SAFE_INTEGER);
  const settle = () => {
    'worklet';
    const top = bodyTop.value + cardsTop.value;
    const bottom = bodyTop.value + cardsBottom.value;
    const shown = focused.value && !launchCovering.value;
    const still = shown && !scrolling.value;
    const visible = still && scrollY.value + viewport > top && scrollY.value < bottom;
    if (artActive.value !== visible) artActive.value = visible;
    if (factoryActive.value !== still) factoryActive.value = still;
  };
  const setScrolling = (on: boolean) => {
    'worklet';
    if (scrolling.value === on) return;
    scrolling.value = on;
    settle();
  };
  useFocusEffect(useCallback(() => {
    focused.value = true;
    runOnUI(settle)();
    return () => {
      focused.value = false;
      artActive.value = false;
      factoryActive.value = false;
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [artActive, factoryActive, focused]));
  useAnimatedReaction(() => launchCovering.value, (covering, previous) => {
    if (previous !== null && covering !== previous) settle();
  });
  const onScroll = useAnimatedScrollHandler({
    onScroll: e => {
      scrollY.value = e.contentOffset.y;
      if (!scrolling.value) settle();
    },
    onBeginDrag: () => {
      flinging.value = false;
      setScrolling(true);
    },
    onMomentumBegin: () => {
      flinging.value = true;
      setScrolling(true);
    },
    // A slow release has no fling after it, so the page rests already. Otherwise the fling's end resumes them; if no
    // fling starts after all (a release at the end of the page), they resume shortly anyway.
    onEndDrag: e => {
      if (Math.abs(e.velocity?.y ?? 0) < 0.05) setScrolling(false);
      else {
        restTimer.value = 0;
        restTimer.value = withDelay(400, withTiming(1, { duration: 0 }, done => {
          if (done && !flinging.value) setScrolling(false);
        }));
      }
    },
    onMomentumEnd: () => {
      flinging.value = false;
      setScrolling(false);
    },
  });

  return (
    <View style={styles.screen}>
    <ArtActivity.Provider value={factoryActive}>
      <FactoryBackground scrollY={scrollY} contentHeight={contentHeight} />
    </ArtActivity.Provider>
    <ArtActivity.Provider value={artActive}>
    <MotionActivity.Provider value={artActive}>
    <Animated.ScrollView automaticallyAdjustKeyboardInsets style={styles.scroll} contentContainerStyle={{ paddingBottom: bottom }} showsVerticalScrollIndicator={false}
      keyboardShouldPersistTaps="handled" onScroll={onScroll} scrollEventThrottle={16}
      onContentSizeChange={(_, h) => { contentHeight.value = h; }}>
      <View style={[styles.hero, festive ? styles.heroFestive : dark ? styles.heroDark : styles.heroLight,
        festive && { backgroundImage: d.heroGradient }, winter && styles.heroWinter, newYear && styles.heroNewYear, { paddingTop: insets.top + 12 }]}
        onLayout={e => setHeroHeight(e.nativeEvent.layout.height)}>
        <FestiveDecor />
        <View style={styles.heroInner}>
          {greeting || firstName ? (
            <Text style={[styles.kicker, { color: onDark ? d.heroAccent : colors.greenDark }]} numberOfLines={1}>{greeting || `Hi ${firstName}`}</Text>
          ) : null}
          <View style={styles.topRow}>
            <HeroLogo onDark={onDark} accent={festive ? d.heroAccent : '#22c55e'} />
            <View style={styles.actions}>
              <IconButton icon="bell" label="Notifications" tint={festive ? 'onGreen' : 'outline'} badge={signedIn && unread}
                onPress={() => router.push('/notifications')} />
              <IconButton icon="profile" label="Profile" tint={festive ? 'onGreen' : 'outline'} onPress={() => router.navigate('/profile')} />
            </View>
          </View>
          <SnowCapped seed={4} radius={22} glints={1}>
            <SearchBar glass={festive} placeholder="Search for devices, brands or services" suggestions={SUGGESTIONS}
              onPress={() => router.push('/search')} />
          </SnowCapped>
        </View>
      </View>

      <View style={styles.body} onLayout={e => { bodyTop.value = e.nativeEvent.layout.y; }}>
        <ResumeCard />
        <Appear index={0}>
          <SnowCapped seed={1}><HomeCarousel width={carouselWidth} /></SnowCapped>
        </Appear>
        <Appear index={1}>
          <CardTrim seed={2} radius={radii.xl}><SellThisDevice /></CardTrim>
        </Appear>

        <View style={styles.cards} onLayout={e => {
          const { y, height } = e.nativeEvent.layout;
          cardsTop.value = y;
          cardsBottom.value = y + height;
        }}>
        <Appear index={1} style={styles.block}>
          <SectionHeader big title="Sell Your Device" subtitle="Choose a category to see your price" />
          <View style={styles.grid}>
            {SELL_CATEGORIES.map((category, index) => (
              <CardTrim key={category.id} seed={10 + index} radius={radius.lg} glints={index % 2 ? 0 : 1} flat>
                <CategoryCard
                  id={category.id}
                  name={category.name}
                  width={categoryWidth}
                  index={index}
                  onPress={() => router.push({ pathname: '/category/[id]', params: { id: category.id } })}
                />
              </CardTrim>
            ))}
          </View>
        </Appear>

        <Appear index={2}><HowItWorks winter={winter} /></Appear>

        <Appear index={2} style={styles.block}>
          <SectionHeader big title="Bulk Orders" subtitle="For businesses: sell your company's devices in bulk" />
          <View style={styles.grid}>
            <CardTrim seed={20} radius={radius.lg} glints={1} flat>
              <CategoryCard id="bulk" name="Bulk Orders" width={categoryWidth} index={0} onPress={() => router.push('/bulk')} />
            </CardTrim>
          </View>
        </Appear>

        <Appear index={2} style={styles.block}>
          <SectionHeader big title="Repair & Protect" subtitle="Fix, guard or extend your device life"
            action={{ label: 'See all', onPress: () => router.navigate('/repair') }} />
          <View style={styles.grid}>
            <SnowCapped seed={21} radius={radius.lg} glints={1}>
              <CategoryCard id="repair" name="Repair" width={categoryWidth} index={0} onPress={() => router.navigate('/repair')}
                {...(repairsOpen ? {} : { badge: 'SOON', caption: 'Doorstep repairs · coming soon' })} />
            </SnowCapped>
            <View ref={launchTarget('screenguard')} collapsable={false}>
              <SnowCapped seed={22} radius={radius.lg} glints={0}>
                <CategoryCard id="screenguard" name="Screen Guard" badge="SOON" width={categoryWidth} index={1} onPress={() => router.push('/screen-guard')} />
              </SnowCapped>
            </View>
          </View>
        </Appear>
        </View>

        <Appear index={3} style={styles.block}>
          <SectionHeader big title="Top Phone Brands" subtitle="Pick your brand to get a price"
            action={{ label: 'See all', onPress: () => router.push({ pathname: '/category/[id]', params: { id: 'smartphone' } }) }} />
          {brands.isPending ? (
            <View style={styles.brandRow}>
              {Array.from({ length: 5 }, (_, i) => <View key={i} style={[styles.brandTile, styles.brandSkeleton, { width: brandWidth, height: brandWidth }]} />)}
            </View>
          ) : brands.isError ? (
            <ErrorState error={brands.error} onRetry={() => brands.refetch()} />
          ) : (
            <ScrollView horizontal showsHorizontalScrollIndicator={false} style={styles.brandScroll} contentContainerStyle={[styles.brandRow, winter && styles.brandRowWinter]}>
              {brands.data.slice(0, TOP_BRANDS).map((brand, index) => (
                <SnowCapped key={brand.id} seed={30 + index} radius={radii.md} glints={0}>
                <Tap scaleTo={0.92} accessibilityRole="button" accessibilityLabel={brand.name}
                  onPress={() => router.push({ pathname: '/brand/[id]', params: { id: brand.id, category: 'smartphone', name: brand.name } })}
                  style={[styles.brandTile, { width: brandWidth, height: brandWidth, boxShadow: d.shadow.sm }]}>
                  <ProductImage uri={brand.logo} label={brand.name} size={Math.round(brandWidth * 0.6)} kind="logo" />
                </Tap>
                </SnowCapped>
              ))}
            </ScrollView>
          )}
        </Appear>

        <Appear index={4}>
          <CardTrim seed={3} radius={radii.xl}><PromiseCard /></CardTrim>
        </Appear>

        <Appear index={5}>
          <BrandSignOff />
        </Appear>
      </View>
    </Animated.ScrollView>
    </MotionActivity.Provider>
    </ArtActivity.Provider>
    {winter || newYear ? (
      <ArtActivity.Provider value={factoryActive}>
        {winter ? <WinterSnowfall /> : <NewYearPaper />}
      </ArtActivity.Provider>
    ) : null}
    {/* Behind the clock and the Dynamic Island: the header's colour stays there while the page scrolls under it. A
        festive gradient is laid out at the header's full height and cut to the strip, so the two line up exactly. */}
    <View pointerEvents="none" style={[styles.topInset, { height: insets.top },
      festive ? styles.topInsetCut : { backgroundColor: dark ? '#050a07' : '#ffffff' }]}>
      {festive ? <View style={{ height: Math.max(heroHeight, insets.top), backgroundImage: d.heroGradient }} /> : null}
    </View>
    </View>
  );
}

const useStyles = makeStyles(colors => ({
  screen: { flex: 1, backgroundColor: colors.background },
  scroll: { flex: 1 },
  hero: { borderBottomLeftRadius: radii.xl, borderBottomRightRadius: radii.xl, paddingBottom: 20 },
  heroInner: { paddingHorizontal: PAGE_PADDING, gap: 14, width: '100%', maxWidth: MAX_CONTENT, alignSelf: 'center' },
  // the header: white with a hint of green in light mode, near-black with a hint of green in dark mode, the festive
  // theme's gradient while one is on
  heroLight: { backgroundImage: 'linear-gradient(180deg, #ffffff 0%, #f1faf4 100%)', borderBottomWidth: 1, borderColor: colors.border },
  heroDark: { backgroundImage: 'linear-gradient(180deg, #050a07 0%, #0b1610 100%)', borderBottomWidth: 1, borderColor: 'rgba(74,222,128,0.14)' },
  heroFestive: {},
  // room under the search bar for the snowy landscape
  heroWinter: { paddingBottom: 46 },
  // and for the city
  heroNewYear: { paddingBottom: CITY_ROOM },
  topInset: { position: 'absolute', top: 0, left: 0, right: 0 },
  topInsetCut: { overflow: 'hidden' },
  topRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  kicker: { ...type.small, fontSize: 13, fontWeight: '700', marginBottom: -6 },
  actions: { flexDirection: 'row', gap: 8, flexShrink: 0 },
  body: { padding: PAGE_PADDING, gap: 24, width: '100%', maxWidth: MAX_CONTENT, alignSelf: 'center' },
  block: { gap: 12 },
  cards: { gap: 24 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: GRID_GAP },
  brandScroll: { marginHorizontal: -PAGE_PADDING },
  brandRow: { flexDirection: 'row', gap: GRID_GAP, paddingHorizontal: PAGE_PADDING, paddingVertical: 2 },
  brandTile: {
    borderRadius: radii.md, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.border,
    alignItems: 'center', justifyContent: 'center', overflow: 'hidden',
  },
  brandSkeleton: { backgroundColor: colors.placeholder, borderWidth: 0 },
  // room above the tiles for their snow (the row scrolls, so it would be cut off)
  brandRowWinter: { paddingTop: 11 },
}));
