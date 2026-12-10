import { QueryClient, keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { isCompletePincode, type Answers } from '@fonzkart/core';
import { authApi } from './auth';
import { MIN_SEARCH_LENGTH, catalogApi, healthApi } from './catalog';
import { festiveApi } from './festive';
import { quoteApi } from './quote';
import { customerOrdersApi, executiveApi, notificationsApi, staffOrdersApi, type PlaceOrderInput } from './orders';
import { ridersApi } from './riders';
import { adminApi } from './admin';
import { pricingEngineApi } from './pricingEngine';
import { carouselApi, catalogAdminApi, emailApi } from './content';
import { shopAdminApi, shopApi, type PlaceShopOrderInput } from './shop';
import { buyAdminApi, buyApi, repairAdminApi, repairApi, type BookRepairInput, type PlaceRefurbishedOrderInput } from './buyRepair';

export function createQueryClient() {
  return new QueryClient({
    defaultOptions: {
      queries: { staleTime: 5 * 60_000, retry: 2 },
    },
  });
}

export const catalogKeys = {
  brands: (category?: string) => ['catalog', 'brands', category ?? null] as const,
  brand: (id: string) => ['catalog', 'brand', id] as const,
  models: (brandId: string, category?: string) => ['catalog', 'models', brandId, category ?? null] as const,
  search: (query: string) => ['catalog', 'search', query.trim().toLowerCase()] as const,
  variants: (modelId: string) => ['catalog', 'variants', modelId] as const,
};

/** Queries tied to the signed-in user; removed on sign-out. */
export const ACCOUNT_KEY = ['account'] as const;

export const festiveKeys = { theme: ['festive-theme'] as const };

/** The festive theme chosen in the Admin app ("none" when there is none). */
export function useFestiveTheme() {
  return useQuery({
    queryKey: festiveKeys.theme,
    queryFn: ({ signal }) => festiveApi.get(signal),
    staleTime: 60_000,
    refetchInterval: INBOX_REFRESH_MS,
  });
}

export function useBrands(category?: string) {
  return useQuery({
    queryKey: catalogKeys.brands(category),
    queryFn: ({ signal }) => catalogApi.brands(category, signal),
  });
}

export function useBrand(id: string | undefined) {
  return useQuery({
    queryKey: catalogKeys.brand(id ?? ''),
    queryFn: ({ signal }) => catalogApi.brand(id!, signal),
    enabled: !!id,
  });
}

export function useModels(brandId: string | undefined, category?: string) {
  return useQuery({
    queryKey: catalogKeys.models(brandId ?? '', category),
    queryFn: ({ signal }) => catalogApi.models(brandId!, category, signal),
    enabled: !!brandId,
  });
}

export function useModelSearch(query: string) {
  return useQuery({
    queryKey: catalogKeys.search(query),
    queryFn: ({ signal }) => catalogApi.searchModels(query, signal),
    enabled: query.trim().length >= MIN_SEARCH_LENGTH,
    placeholderData: keepPreviousData,
  });
}

export function useVariants(modelId: string | undefined) {
  return useQuery({
    queryKey: catalogKeys.variants(modelId ?? ''),
    queryFn: ({ signal }) => catalogApi.variants(modelId!, signal),
    enabled: !!modelId,
  });
}

export function useServerHealth() {
  return useQuery({
    queryKey: ['health'],
    queryFn: ({ signal }) => healthApi.status(signal),
    staleTime: 30_000,
    retry: 1,
  });
}

export function useQuestionnaire() {
  return useQuery({
    queryKey: ['catalog', 'questionnaire'],
    queryFn: ({ signal }) => quoteApi.questionnaire(signal),
  });
}

/** The final offer. Always fresh: an admin's rule change must show on the next quote. */
export function useOfferPrice(basePrice: number | undefined, answers: Answers | undefined, category: string) {
  return useQuery({
    queryKey: ['quote', 'price', basePrice ?? null, category, answers ?? null],
    queryFn: ({ signal }) => quoteApi.price(basePrice!, answers!, category, signal),
    enabled: basePrice !== undefined && answers !== undefined,
    staleTime: 0,
  });
}

export function usePincodeAvailability(pincode: string) {
  return useQuery({
    queryKey: ['quote', 'pincode', pincode],
    queryFn: ({ signal }) => quoteApi.pincodeAvailable(pincode, signal),
    enabled: isCompletePincode(pincode),
    staleTime: 60_000,
  });
}

/** The active cities' names (the home page's "across India" section). */
export function useActiveCities() {
  return useQuery({
    queryKey: ['cities', 'active-names'],
    queryFn: ({ signal }) => quoteApi.activeCities(signal),
    staleTime: 30 * 60_000,
  });
}

export function useProfile(enabled: boolean) {
  return useQuery({
    queryKey: [...ACCOUNT_KEY, 'profile'],
    queryFn: ({ signal }) => authApi.profile(signal),
    enabled,
  });
}

// ------------------------------------------------------------------------------------------------ orders

export const orderKeys = {
  mine: [...ACCOUNT_KEY, 'orders'] as const,
  one: (id: string) => [...ACCOUNT_KEY, 'orders', id] as const,
  notifications: [...ACCOUNT_KEY, 'notifications'] as const,
};

/** How often an open order screen asks for news (besides refreshing when the app comes back to the screen). */
export const LIVE_ORDER_REFRESH_MS = 20_000;

/** How often an inbox asks for news while the app is open (the in-app banner announces what is new). */
export const INBOX_REFRESH_MS = 30_000;

/** The final offer for a device: the server's price, exactly what the order will be booked at. Always fresh. */
export function useQuote(device: string | undefined, variant: string | undefined, answers: Record<string, unknown> | undefined) {
  return useQuery({
    queryKey: ['quote', 'final', device ?? null, variant ?? null, answers ?? null],
    queryFn: ({ signal }) => customerOrdersApi.quote(device!, variant!, answers!, signal),
    enabled: !!device && !!variant && answers !== undefined,
    staleTime: 0,
  });
}

/**
 * A device's price sheet: the live offer is worked out from it on the phone (priceFromSheet in @fonzkart/core) as
 * the customer answers. Kept a minute: an admin's change shows on the next device chosen.
 */
export function usePriceSheet(device: string | undefined, variant: string | undefined) {
  return useQuery({
    queryKey: ['quote', 'sheet', device ?? null, variant ?? null],
    queryFn: ({ signal }) => pricingEngineApi.sheet(device!, variant!, signal),
    enabled: !!device && !!variant,
    staleTime: 60_000,
    retry: 1,
  });
}

export function useMyOrders(enabled: boolean) {
  return useQuery({
    queryKey: orderKeys.mine,
    queryFn: ({ signal }) => customerOrdersApi.mine(signal),
    enabled,
    staleTime: 0,
    refetchInterval: LIVE_ORDER_REFRESH_MS,
  });
}

export function useMyOrder(id: string | undefined) {
  return useQuery({
    queryKey: orderKeys.one(id ?? ''),
    queryFn: ({ signal }) => customerOrdersApi.one(id!, signal),
    enabled: !!id,
    staleTime: 0,
    refetchInterval: LIVE_ORDER_REFRESH_MS,
  });
}

export function useNotifications(enabled: boolean) {
  return useQuery({
    queryKey: orderKeys.notifications,
    queryFn: ({ signal }) => notificationsApi.list(signal),
    enabled,
    staleTime: 0,
    refetchInterval: INBOX_REFRESH_MS,
  });
}

/** Places an order; the order lists and inbox are refreshed afterwards. */
export function usePlaceOrder() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: PlaceOrderInput) => customerOrdersApi.place(input),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: orderKeys.mine });
      void client.invalidateQueries({ queryKey: orderKeys.notifications });
    },
  });
}

// ------------------------------------------------------------------------------------------------ executives

export const executiveKeys = {
  orders: ['executive', 'orders'] as const,
  order: (id: string) => ['executive', 'orders', id] as const,
  inbox: ['executive', 'inbox'] as const,
};

export function useExecutiveOrders(enabled: boolean) {
  return useQuery({
    queryKey: executiveKeys.orders,
    queryFn: ({ signal }) => executiveApi.orders(signal),
    enabled,
    staleTime: 0,
    refetchInterval: LIVE_ORDER_REFRESH_MS,
  });
}

/** The IMEI check for a full 15-digit IMEI on the executive's order (nothing while fewer digits are typed). */
export function useImeiCheck(orderId: string | undefined, imei: string) {
  return useQuery({
    queryKey: ['executive', 'imei', orderId ?? '', imei] as const,
    queryFn: ({ signal }) => executiveApi.imeiCheck(orderId!, imei, signal),
    enabled: !!orderId && /^[0-9]{15}$/.test(imei),
    staleTime: 10 * 60 * 1000,
    retry: 1,
  });
}

export function useExecutiveOrder(id: string | undefined) {
  return useQuery({
    queryKey: executiveKeys.order(id ?? ''),
    queryFn: ({ signal }) => executiveApi.order(id!, signal),
    enabled: !!id,
    staleTime: 0,
    refetchInterval: LIVE_ORDER_REFRESH_MS,
  });
}

export function useExecutiveInbox(enabled: boolean) {
  return useQuery({
    queryKey: executiveKeys.inbox,
    queryFn: ({ signal }) => executiveApi.notifications(signal),
    enabled,
    staleTime: 0,
    refetchInterval: INBOX_REFRESH_MS,
  });
}

// ------------------------------------------------------------------------------------------------ staff

export const staffKeys = {
  orders: (riderId?: string) => ['staff', 'orders', riderId ?? null] as const,
  riders: ['staff', 'riders'] as const,
  inbox: ['staff', 'inbox'] as const,
  unassigned: ['staff', 'unassigned'] as const,
  alarms: ['staff', 'alarms'] as const,
};

/** The Orders page data for the signed-in staff member (orders in their scope, executives, partners, permissions). */
export function useStaffOrders(enabled: boolean, riderId?: string) {
  return useQuery({
    queryKey: staffKeys.orders(riderId),
    queryFn: ({ signal }) => staffOrdersApi.page(riderId, signal),
    enabled,
    staleTime: 0,
    refetchInterval: LIVE_ORDER_REFRESH_MS,
  });
}

export function useUnassignedCount(enabled: boolean) {
  return useQuery({
    queryKey: staffKeys.unassigned,
    queryFn: ({ signal }) => staffOrdersApi.unassignedCount(signal),
    enabled,
    staleTime: 0,
    refetchInterval: LIVE_ORDER_REFRESH_MS,
  });
}

export function useRidersOverview(enabled: boolean) {
  return useQuery({
    queryKey: staffKeys.riders,
    queryFn: ({ signal }) => ridersApi.overview(signal),
    enabled,
    staleTime: 0,
  });
}

export function useStaffInbox(enabled: boolean) {
  return useQuery({
    queryKey: staffKeys.inbox,
    queryFn: ({ signal }) => notificationsApi.list(signal),
    enabled,
    staleTime: 0,
    refetchInterval: INBOX_REFRESH_MS,
  });
}

// ------------------------------------------------------------------------------------------------ administration

export const adminKeys = {
  directory: ['staff', 'directory'] as const,
  partners: ['staff', 'partners'] as const,
  zonalHeads: ['staff', 'zonal-heads'] as const,
  cities: ['staff', 'cities'] as const,
  rmDashboard: ['staff', 'rm-dashboard'] as const,
  rules: (category: string) => ['staff', 'rules', category] as const,
  pricingSettings: (category: string) => ['staff', 'pricing-settings', category] as const,
};

export const useStaffDirectory = () => useQuery({ queryKey: adminKeys.directory, queryFn: ({ signal }) => adminApi.directory(signal), staleTime: 0 });
export const usePartnersOverview = () => useQuery({ queryKey: adminKeys.partners, queryFn: ({ signal }) => adminApi.partners(signal), staleTime: 0 });
export const useZonalHeads = () => useQuery({ queryKey: adminKeys.zonalHeads, queryFn: ({ signal }) => adminApi.zonalHeads(signal), staleTime: 0 });
export const useCitiesOverview = () => useQuery({ queryKey: adminKeys.cities, queryFn: ({ signal }) => adminApi.cities(signal), staleTime: 0 });
export const useRmDashboard = () => useQuery({
  queryKey: adminKeys.rmDashboard, queryFn: ({ signal }) => adminApi.rmDashboard(signal), staleTime: 0, refetchInterval: LIVE_ORDER_REFRESH_MS,
});
export const usePricingRules = (category: string) =>
  useQuery({ queryKey: adminKeys.rules(category), queryFn: ({ signal }) => adminApi.pricingRules(category, signal), staleTime: 0 });
export const usePricingSettings = (category: string) =>
  useQuery({ queryKey: adminKeys.pricingSettings(category), queryFn: ({ signal }) => adminApi.pricingSettings(category, signal), staleTime: 0 });

export const engineKeys = {
  all: ['staff', 'pricing-engine'] as const,
  overview: ['staff', 'pricing-engine', 'overview'] as const,
  suggestions: (status: string) => ['staff', 'pricing-engine', 'suggestions', status] as const,
  sales: ['staff', 'pricing-engine', 'sales'] as const,
  repairCosts: (category: string) => ['staff', 'pricing-engine', 'repair-costs', category] as const,
  variant: (id: string) => ['staff', 'pricing-engine', 'variant', id] as const,
};

export const useEngineOverview = () =>
  useQuery({ queryKey: engineKeys.overview, queryFn: ({ signal }) => pricingEngineApi.overview(signal), staleTime: 0 });
export const useEngineSuggestions = (status: string) =>
  useQuery({ queryKey: engineKeys.suggestions(status), queryFn: ({ signal }) => pricingEngineApi.suggestions(status, signal), staleTime: 0 });
export const useDeviceSales = () =>
  useQuery({ queryKey: engineKeys.sales, queryFn: ({ signal }) => pricingEngineApi.sales(signal), staleTime: 0 });
export const useRepairCosts = (category: string) =>
  useQuery({ queryKey: engineKeys.repairCosts(category), queryFn: ({ signal }) => pricingEngineApi.repairCosts(category || undefined, signal), staleTime: 0 });
export const useVariantPricing = (id: string | undefined) =>
  useQuery({ queryKey: engineKeys.variant(id ?? ''), queryFn: ({ signal }) => pricingEngineApi.variant(id!, signal), enabled: !!id, staleTime: 0 });

// ------------------------------------------------------------------------------------------------ content and email

export const contentKeys = {
  bannerPrices: ['staff', 'banner-prices'] as const,
  /** The customer home page's carousel (public). */
  carousel: ['content', 'carousel'] as const,
  /** Every carousel card, hidden ones too (Admin app). */
  carouselAdmin: ['staff', 'carousel'] as const,
  email: (account?: string) => ['staff', 'email', account ?? null] as const,
  emailMessage: (id: string) => ['staff', 'email-message', id] as const,
};

export const useBannerPrices = () =>
  useQuery({ queryKey: contentKeys.bannerPrices, queryFn: ({ signal }) => catalogAdminApi.bannerPrices(signal), staleTime: 0 });
/** At most a minute old; the home screen also reloads it when the app comes back on screen. */
export const useCarousel = () =>
  useQuery({ queryKey: contentKeys.carousel, queryFn: ({ signal }) => carouselApi.visible(signal), staleTime: 60_000 });
export const useCarouselAdmin = () =>
  useQuery({ queryKey: contentKeys.carouselAdmin, queryFn: ({ signal }) => carouselApi.all(signal), staleTime: 0 });
export const useHomepageCities = () =>
  useQuery({ queryKey: ['staff', 'homepage-cities'], queryFn: ({ signal }) => adminApi.homepageCities(signal), staleTime: 0 });
export const useEmailMessages = (account?: string) =>
  useQuery({ queryKey: contentKeys.email(account), queryFn: ({ signal }) => emailApi.messages(account, signal), staleTime: 0, refetchInterval: 60_000 });
export const useEmailMessage = (id: string | undefined) =>
  useQuery({ queryKey: contentKeys.emailMessage(id ?? ''), queryFn: ({ signal }) => emailApi.message(id!, signal), enabled: !!id });

// ------------------------------------------------------------------------------------------------ buy and repair

export const buyKeys = {
  store: ['buy', 'store'] as const,
  myOrders: [...ACCOUNT_KEY, 'buy-orders'] as const,
  admin: ['staff', 'buy', 'devices'] as const,
  adminOrders: ['staff', 'buy', 'orders'] as const,
};

export const useRefurbishedStore = () =>
  useQuery({ queryKey: buyKeys.store, queryFn: ({ signal }) => buyApi.store(signal), staleTime: 60_000 });
export const useMyRefurbishedOrders = (enabled: boolean) =>
  useQuery({ queryKey: buyKeys.myOrders, queryFn: ({ signal }) => buyApi.myOrders(signal), enabled, staleTime: 0 });
export function usePlaceRefurbishedOrder() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: PlaceRefurbishedOrderInput) => buyApi.placeOrder(input),
    onSuccess: () => {
      void client.invalidateQueries({ queryKey: buyKeys.myOrders });
      void client.invalidateQueries({ queryKey: buyKeys.store });
    },
  });
}
export const useBuyAdmin = () =>
  useQuery({ queryKey: buyKeys.admin, queryFn: ({ signal }) => buyAdminApi.overview(signal), staleTime: 0 });
export const useBuyAdminOrders = () =>
  useQuery({ queryKey: buyKeys.adminOrders, queryFn: ({ signal }) => buyAdminApi.orders(signal), staleTime: 0 });

export const repairKeys = {
  prices: ['repair', 'prices'] as const,
  myBookings: [...ACCOUNT_KEY, 'repair-bookings'] as const,
  admin: ['staff', 'repair', 'prices'] as const,
  adminBookings: ['staff', 'repair', 'bookings'] as const,
};

export const useRepairPrices = () =>
  useQuery({ queryKey: repairKeys.prices, queryFn: ({ signal }) => repairApi.prices(signal), staleTime: 60_000 });
export const useMyRepairBookings = (enabled: boolean) =>
  useQuery({ queryKey: repairKeys.myBookings, queryFn: ({ signal }) => repairApi.myBookings(signal), enabled, staleTime: 0 });
export function useBookRepair() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: BookRepairInput) => repairApi.book(input),
    onSuccess: () => void client.invalidateQueries({ queryKey: repairKeys.myBookings }),
  });
}
export const useRepairAdmin = () =>
  useQuery({ queryKey: repairKeys.admin, queryFn: ({ signal }) => repairAdminApi.overview(signal), staleTime: 0 });
export const useRepairAdminBookings = () =>
  useQuery({ queryKey: repairKeys.adminBookings, queryFn: ({ signal }) => repairAdminApi.bookings(signal), staleTime: 0 });

// ------------------------------------------------------------------------------------------------ screen guard shop

export const shopKeys = {
  /** Public store (switches + active guards). */
  store: ['shop', 'store'] as const,
  /** The signed-in customer's shop orders. */
  myOrders: [...ACCOUNT_KEY, 'shop-orders'] as const,
  admin: ['staff', 'shop', 'guards'] as const,
  adminOrders: ['staff', 'shop', 'orders'] as const,
};

export const useScreenGuardStore = () =>
  useQuery({ queryKey: shopKeys.store, queryFn: ({ signal }) => shopApi.store(signal), staleTime: 60_000 });
export const useMyShopOrders = (enabled: boolean) =>
  useQuery({ queryKey: shopKeys.myOrders, queryFn: ({ signal }) => shopApi.myOrders(signal), enabled, staleTime: 0 });
export function usePlaceShopOrder() {
  const client = useQueryClient();
  return useMutation({
    mutationFn: (input: PlaceShopOrderInput) => shopApi.placeOrder(input),
    onSuccess: () => void client.invalidateQueries({ queryKey: shopKeys.myOrders }),
  });
}
export const useShopAdmin = () =>
  useQuery({ queryKey: shopKeys.admin, queryFn: ({ signal }) => shopAdminApi.overview(signal), staleTime: 0 });
export const useShopAdminOrders = () =>
  useQuery({ queryKey: shopKeys.adminOrders, queryFn: ({ signal }) => shopAdminApi.orders(signal), staleTime: 0, refetchInterval: 30_000 });
