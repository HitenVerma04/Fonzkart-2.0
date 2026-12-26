/**
 * @jest-environment jsdom
 */
// The screen guard cart and its checkout (components/shop/cart.ts + CartCheckout.tsx). The cart page is not on the
// site yet (/screen-guard/cart redirects until launch), so it is tested here as a component: adding, removing and
// changing quantities, the empty cart, totals and savings, the delivery fields, and placing the order (the server
// action is replaced by a stub; nothing is sent anywhere).
import { act, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import '@testing-library/jest-dom';
import { CartCheckout } from '@/components/shop/CartCheckout';
import { MAX_QUANTITY, useCart } from '@/components/shop/cart';
import { discountPercent, guardsByModel, type ScreenGuard, type ScreenGuardStore } from '@/lib/shop';
import { placeShopOrder } from '@/actions/shop';

jest.mock('@/actions/shop', () => ({ placeShopOrder: jest.fn() }));
const placeOrder = placeShopOrder as jest.MockedFunction<typeof placeShopOrder>;

const guard = (id: string, price: number, mrp: number, extra: Partial<ScreenGuard> = {}): ScreenGuard => ({
    id, name: `Guard ${id}`, guardType: 'tempered', brand: 'Apple', model: 'iPhone 15', imageUrl: null, mrp, price, isActive: true, displayOrder: 0, ...extra,
});
const store: ScreenGuardStore = {
    storeEnabled: true, discountsEnabled: true,
    items: [guard('a', 299, 499), guard('b', 599, 599, { guardType: 'privacy' }), guard('c', 199, 399, { model: 'Galaxy S24', brand: 'Samsung' })],
};

const KEY = 'fonzkart-shop-cart';
const setCart = (lines: { screenGuardId: string; quantity: number }[]) => localStorage.setItem(KEY, JSON.stringify(lines));
const cartInStorage = () => JSON.parse(localStorage.getItem(KEY) ?? '[]');

/** A tiny "Add to cart" button using the same hook as the store page. */
function AddButton({ id }: { id: string }) {
    const { lines, setQuantity } = useCart();
    const current = lines.find(l => l.screenGuardId === id)?.quantity ?? 0;
    return <button onClick={() => setQuantity(id, current + 1)}>Add {id}</button>;
}

const row = (name: string) => screen.getByText(name).closest('div.rounded-2xl') as HTMLElement;
const summary = () => screen.getByRole('heading', { name: 'Delivery details' }).parentElement as HTMLElement;

beforeEach(() => {
    localStorage.clear();
    placeOrder.mockReset();
});

describe('cart', () => {
    it('empty: says so and links back to the store', () => {
        render(<CartCheckout store={store} signedIn defaultName="Asha" />);
        expect(screen.getByRole('heading', { name: 'Your cart is empty' })).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Browse screen guards' })).toHaveAttribute('href', '/screen-guard');
    });

    it('adding from the store shows up in the cart at once, and adding again raises the quantity', async () => {
        const user = userEvent.setup();
        render(<><AddButton id="a" /><CartCheckout store={store} signedIn defaultName="Asha" /></>);
        await user.click(screen.getByRole('button', { name: 'Add a' }));
        expect(screen.getByText('Guard a')).toBeInTheDocument();
        await user.click(screen.getByRole('button', { name: 'Add a' }));
        expect(within(row('Guard a')).getByText('2')).toBeInTheDocument();
        expect(cartInStorage()).toEqual([{ screenGuardId: 'a', quantity: 2 }]);
    });

    it('totals, MRP and savings follow the quantities', async () => {
        const user = userEvent.setup();
        setCart([{ screenGuardId: 'a', quantity: 2 }, { screenGuardId: 'b', quantity: 1 }]);
        render(<CartCheckout store={store} signedIn defaultName="Asha" />);
        // 2 × 299 + 599 = 1,197; MRP 2 × 499 + 599 = 1,597; saved 400.
        expect(within(summary()).getByText('₹1,597')).toBeInTheDocument();
        expect(within(summary()).getByText('₹400')).toBeInTheDocument();
        expect(within(summary()).getByText('₹1,197')).toBeInTheDocument();
        // A line shows its own total, and the struck-out MRP only when discounted.
        expect(within(row('Guard a')).getByText('₹998')).toHaveClass('line-through');
        expect(row('Guard b').querySelector('.line-through')).toBeNull();

        await user.click(within(row('Guard a')).getByRole('button', { name: 'One more' }));
        expect(within(summary()).getByText('₹1,496')).toBeInTheDocument(); // 3 × 299 + 599
        await user.click(within(row('Guard a')).getByRole('button', { name: 'One less' }));
        await user.click(within(row('Guard a')).getByRole('button', { name: 'One less' }));
        expect(within(summary()).getByText('₹898')).toBeInTheDocument(); // 299 + 599
    });

    it('no discount: no "You save" line', () => {
        setCart([{ screenGuardId: 'b', quantity: 2 }]);
        render(<CartCheckout store={store} signedIn defaultName="Asha" />);
        expect(screen.queryByText('You save')).toBeNull();
        expect(within(summary()).getAllByText('₹1,198')).toHaveLength(2); // MRP and to pay
    });

    it(`quantity stops at ${MAX_QUANTITY}, and the store cannot push it past that`, async () => {
        const user = userEvent.setup();
        setCart([{ screenGuardId: 'a', quantity: MAX_QUANTITY - 1 }]);
        render(<><AddButton id="a" /><CartCheckout store={store} signedIn defaultName="Asha" /></>);
        await user.click(within(row('Guard a')).getByRole('button', { name: 'One more' }));
        expect(within(row('Guard a')).getByRole('button', { name: 'One more' })).toBeDisabled();
        await user.click(screen.getByRole('button', { name: 'Add a' }));
        expect(cartInStorage()).toEqual([{ screenGuardId: 'a', quantity: MAX_QUANTITY }]);
    });

    it('one less at 1, or the bin, removes the line; the last removal empties the cart', async () => {
        const user = userEvent.setup();
        setCart([{ screenGuardId: 'a', quantity: 1 }, { screenGuardId: 'c', quantity: 3 }]);
        render(<CartCheckout store={store} signedIn defaultName="Asha" />);
        await user.click(within(row('Guard a')).getByRole('button', { name: 'One less' }));
        expect(screen.queryByText('Guard a')).toBeNull();
        await user.click(screen.getByRole('button', { name: 'Remove Guard c' }));
        expect(screen.getByRole('heading', { name: 'Your cart is empty' })).toBeInTheDocument();
        expect(cartInStorage()).toEqual([]);
    });

    it('drops lines for guards no longer in the store, and survives a broken saved cart', () => {
        setCart([{ screenGuardId: 'gone', quantity: 2 }, { screenGuardId: 'c', quantity: 1 }]);
        const { unmount } = render(<CartCheckout store={store} signedIn defaultName="Asha" />);
        expect(screen.queryByText('Guard gone')).toBeNull();
        expect(within(summary()).getAllByText('₹199').length).toBeGreaterThan(0);
        unmount();
        localStorage.setItem(KEY, '{not json');
        render(<CartCheckout store={store} signedIn defaultName="Asha" />);
        expect(screen.getByRole('heading', { name: 'Your cart is empty' })).toBeInTheDocument();
    });

    it('another tab changing the cart updates this one', () => {
        render(<CartCheckout store={store} signedIn defaultName="Asha" />);
        act(() => {
            setCart([{ screenGuardId: 'b', quantity: 1 }]);
            window.dispatchEvent(new StorageEvent('storage', { key: KEY }));
        });
        expect(screen.getByText('Guard b')).toBeInTheDocument();
    });
});

describe('cart checkout', () => {
    const fill = async (user: ReturnType<typeof userEvent.setup>, v: { name?: string; phone?: string; address?: string; pincode?: string }) => {
        if (v.name !== undefined) { await user.clear(screen.getByPlaceholderText('Full name')); if (v.name) await user.type(screen.getByPlaceholderText('Full name'), v.name); }
        if (v.phone) await user.type(screen.getByPlaceholderText('10-digit phone'), v.phone);
        if (v.address) await user.type(screen.getByPlaceholderText('Full address'), v.address);
        if (v.pincode) await user.type(screen.getByPlaceholderText('6-digit pincode'), v.pincode);
    };
    const placeButton = () => screen.getByRole('button', { name: 'Place order · cash on delivery' });

    it('signed out: asks to sign in and keeps the cart', () => {
        setCart([{ screenGuardId: 'a', quantity: 1 }]);
        render(<CartCheckout store={store} signedIn={false} defaultName="" />);
        expect(screen.getByText('Sign in to place your order. Your cart stays here.')).toBeInTheDocument();
        expect(screen.getByRole('link', { name: 'Sign in to continue' })).toHaveAttribute('href', '/login');
        expect(screen.queryByPlaceholderText('Full name')).toBeNull();
    });

    it('the order button waits for every field, and the fields only take what fits', async () => {
        const user = userEvent.setup();
        setCart([{ screenGuardId: 'a', quantity: 1 }]);
        render(<CartCheckout store={store} signedIn defaultName="Asha" />);
        expect(placeButton()).toBeDisabled();
        await fill(user, { phone: '98a76-54321099', address: '12, 4th Cross', pincode: '56o0034' });
        expect(screen.getByPlaceholderText('10-digit phone')).toHaveValue('9876543210');
        expect(screen.getByPlaceholderText('6-digit pincode')).toHaveValue('560034');
        expect(placeButton()).toBeEnabled();
        await fill(user, { name: 'A' });
        expect(placeButton()).toBeDisabled(); // a name needs 2 letters
    });

    it('places the order with the cart lines and empties the cart', async () => {
        const user = userEvent.setup();
        placeOrder.mockResolvedValue({ ok: true, data: { id: 'o1', orderNumber: 1, status: 'placed', items: [], total: 1197, name: 'Asha', phone: '9876543210', address: 'x', pincode: '560034', paymentMethod: 'cod', createdAt: '' } });
        setCart([{ screenGuardId: 'a', quantity: 2 }, { screenGuardId: 'b', quantity: 1 }]);
        render(<CartCheckout store={store} signedIn defaultName="Asha Tester" />);
        await fill(user, { phone: '9876543210', address: '  12, 4th Cross, Koramangala  ', pincode: '560034' });
        await user.click(placeButton());
        expect(placeOrder).toHaveBeenCalledWith({
            items: [{ screenGuardId: 'a', quantity: 2 }, { screenGuardId: 'b', quantity: 1 }],
            name: 'Asha Tester', phone: '9876543210', address: '12, 4th Cross, Koramangala', pincode: '560034',
        });
        expect(await screen.findByRole('heading', { name: 'Order placed' })).toBeInTheDocument();
        expect(screen.getByText('₹1,197 · cash on delivery')).toBeInTheDocument();
        expect(cartInStorage()).toEqual([]);
    });

    it('a refused order keeps the cart and shows why', async () => {
        const user = userEvent.setup();
        placeOrder.mockResolvedValue({ ok: false, error: 'Guard a is out of stock.' });
        setCart([{ screenGuardId: 'a', quantity: 1 }]);
        render(<CartCheckout store={store} signedIn defaultName="Asha" />);
        await fill(user, { phone: '9876543210', address: '12, 4th Cross, Koramangala', pincode: '560034' });
        await user.click(placeButton());
        expect(await screen.findByText('Guard a is out of stock.')).toBeInTheDocument();
        expect(cartInStorage()).toEqual([{ screenGuardId: 'a', quantity: 1 }]);
        expect(placeButton()).toBeEnabled();
    });
});

describe('shop helpers', () => {
    it('discountPercent rounds down and is 0 without a discount', () => {
        expect(discountPercent(499, 299)).toBe(40);
        expect(discountPercent(49900, 32999)).toBe(33);
        expect(discountPercent(599, 599)).toBe(0);
        expect(discountPercent(599, 699)).toBe(0);
        expect(discountPercent(0, 100)).toBe(0);
    });
    it('guardsByModel groups by phone, ignoring case, kinds in the shop order', () => {
        const grouped = guardsByModel([
            guard('p', 1, 1, { guardType: 'privacy' }), guard('t', 1, 1, { guardType: 'tempered', model: 'IPHONE 15', imageUrl: '/x.png' }),
            guard('z', 1, 1, { guardType: 'unknown-kind' }), guard('s', 1, 1, { brand: 'Samsung', model: 'Galaxy S24' }),
        ]);
        expect(grouped.map(m => m.model)).toEqual(['iPhone 15', 'Galaxy S24']);
        expect(grouped[0].guards.map(g => g.id)).toEqual(['t', 'p', 'z']);
        expect(grouped[0].imageUrl).toBe('/x.png');
        expect(grouped[1].imageUrl).toBeNull();
    });
});
