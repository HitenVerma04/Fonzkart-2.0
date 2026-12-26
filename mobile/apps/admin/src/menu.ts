// The Admin app's sections by role: the same as the website's admin sidebar (components/admin/AdminSidebar.tsx),
// plus "Edit carousel view", the festive theme and the screen guard store, which only the Customer app has.
import type { Icon3DName } from '@fonzkart/ui';

export type Section = {
  href: '/orders' | '/leads' | '/wallets' | '/partners' | '/partner-applications' | '/pincode-requests' | '/category-requests' | '/riders' | '/cities' | '/zonal-heads' | '/users' | '/rm' | '/pricing' | '/pricing-engine' | '/catalog' | '/homepage'
    | '/carousel' | '/festive-theme' | '/screen-guards' | '/shop-orders' | '/refurbished' | '/buy-orders' | '/repair-prices' | '/repair-bookings' | '/email';
  /** The 3D icon beside it. */
  icon: Icon3DName;
  title: string;
  detail: string;
  roles: string[];
  group: Group;
};

/** The dashboard shows the sections under these headings, in this order. */
export const GROUPS = ['Orders', 'People & places', 'Sell: prices & catalog', 'Store, Buy & Repair', 'Customer app', 'Mail'] as const;
export type Group = typeof GROUPS[number];

const ADMINS = ['SUPER_ADMIN', 'ADMIN'];
const ZH = 'ZONAL_HEAD';
const RM = 'RELATIONSHIP_MANAGER';

export const SECTIONS: Section[] = [
  { href: '/orders', icon: 'parcel', title: 'Orders', detail: 'Route, assign, approve prices, payouts, hub', roles: [...ADMINS, ZH, RM], group: 'Orders' },
  { href: '/leads', icon: 'mail', title: 'Leads', detail: 'Quick bookings without slot or address: call and complete', roles: ['SUPER_ADMIN', 'ACCOUNTANT'], group: 'Orders' },
  { href: '/wallets', icon: 'wallet', title: 'Partner wallets', detail: 'Balances, instant pay and customer payouts', roles: ADMINS, group: 'Orders' },
  { href: '/rm', icon: 'control', title: 'RM dashboard', detail: 'Your partners and delayed orders', roles: [RM], group: 'Orders' },
  { href: '/partners', icon: 'people', title: 'Partners', detail: 'Register, assign RM and zonal head, pincodes', roles: [...ADMINS, ZH, RM], group: 'People & places' },
  { href: '/partner-applications', icon: 'inspect', title: 'Partner applications', detail: 'New partners and their documents: approve or reject, onboard', roles: [...ADMINS, ZH, 'ACCOUNTANT'], group: 'People & places' },
  { href: '/pincode-requests', icon: 'pin', title: 'Pincode requests', detail: 'Partners asking to serve more pincodes', roles: [...ADMINS, ZH], group: 'People & places' },
  { href: '/category-requests', icon: 'phone', title: 'Category requests', detail: 'Partners asking to buy more device categories', roles: [...ADMINS, ZH], group: 'People & places' },
  { href: '/riders', icon: 'scooter', title: 'Field executives', detail: 'Add and remove executives', roles: [...ADMINS, ZH, RM], group: 'People & places' },
  { href: '/cities', icon: 'pin', title: 'Cities', detail: 'Hubs, pincodes, live and featured cities', roles: [...ADMINS, ZH], group: 'People & places' },
  { href: '/zonal-heads', icon: 'hub', title: 'Zonal heads', detail: 'Create and assign cities', roles: ADMINS, group: 'People & places' },
  { href: '/users', icon: 'people', title: 'Users & roles', detail: 'Admins, relationship managers, directory', roles: ADMINS, group: 'People & places' },
  { href: '/pricing-engine', icon: 'prices', title: 'Pricing engine', detail: 'Suggestions, resales, repair costs, automation', roles: ADMINS, group: 'Sell: prices & catalog' },
  { href: '/pricing', icon: 'invoice', title: 'Pricing rules', detail: 'Deductions per answer and category', roles: ADMINS, group: 'Sell: prices & catalog' },
  { href: '/catalog', icon: 'phone', title: 'Catalog', detail: 'Brands, models, variants and pictures', roles: ADMINS, group: 'Sell: prices & catalog' },
  { href: '/homepage', icon: 'shop', title: 'Landing page', detail: 'Banner prices and featured cities', roles: ADMINS, group: 'Customer app' },
  { href: '/carousel', icon: 'control', title: 'Edit carousel view', detail: 'Cards on the Customer app home screen', roles: ADMINS, group: 'Customer app' },
  { href: '/festive-theme', icon: 'calendar', title: 'Festive theme', detail: 'Republic Day, Independence Day, Eid, Diwali, Christmas', roles: ADMINS, group: 'Customer app' },
  { href: '/screen-guards', icon: 'shield', title: 'Screen guard store', detail: 'Guards, prices, discounts and store switch', roles: ADMINS, group: 'Store, Buy & Repair' },
  { href: '/shop-orders', icon: 'cart', title: 'Shop orders', detail: 'Screen guard orders, cash on delivery', roles: ADMINS, group: 'Store, Buy & Repair' },
  { href: '/refurbished', icon: 'phone', title: 'Refurbished devices', detail: 'Devices for sale, grades, prices and stock', roles: ADMINS, group: 'Store, Buy & Repair' },
  { href: '/buy-orders', icon: 'cart', title: 'Device orders', detail: 'Refurbished devices ordered, cash on delivery', roles: ADMINS, group: 'Store, Buy & Repair' },
  { href: '/repair-prices', icon: 'gears', title: 'Repair prices', detail: 'Price or price range per phone and repair', roles: ADMINS, group: 'Store, Buy & Repair' },
  { href: '/repair-bookings', icon: 'repair', title: 'Repair bookings', detail: 'Doorstep repair visits', roles: ADMINS, group: 'Store, Buy & Repair' },
  { href: '/email', icon: 'mail', title: 'Email', detail: 'The Fonzkart mailboxes', roles: [...ADMINS, ZH, RM], group: 'Mail' },
];

/** Roles that use this app; partners and field executives use the Partner app. */
export const ADMIN_APP_ROLES = [...ADMINS, ZH, RM, 'ACCOUNTANT'];

export const sectionsFor = (role: string) => SECTIONS.filter(s => s.roles.includes(role));
