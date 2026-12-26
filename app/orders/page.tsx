
import { getUserOrders } from '@/actions/orders';
import { getSession } from '@/lib/session';
import { redirect } from 'next/navigation';
import Link from 'next/link';
import OrderCard from '@/components/orders/OrderCard';
import { Piece3D } from '@/components/scene3d/Piece3D';
import { Tilt } from '@/components/scene3d/Tilt';
import { ShopOrders } from '@/components/shop/ShopOrders';
import { fetchMyShopOrders } from '@/actions/shop';
import { fetchMyRefurbishedOrders, fetchMyRepairBookings } from '@/actions/buyRepair';
import { BuyRepairOrders } from '@/components/buy/BuyRepairOrders';

export default async function OrdersPage() {
    const session = await getSession();
    if (!session) {
        redirect('/login');
    }

    const [orders, shopOrders, deviceOrders, repairBookings] = await Promise.all([getUserOrders(), fetchMyShopOrders(), fetchMyRefurbishedOrders(), fetchMyRepairBookings()]);
    const otherOrders = shopOrders.length + deviceOrders.length + repairBookings.length;

    return (
        <div className="page-x py-10">
            <Tilt className="mb-8 flex items-center justify-between gap-4 overflow-hidden rounded-[2rem] border bg-card px-6 py-2 sm:px-10">
                <div>
                    <p className="text-xs font-black uppercase tracking-[0.2em] text-primary">Track everything</p>
                    <h1 className="mt-1 text-3xl font-black tracking-tight md:text-4xl">My Orders</h1>
                    <p className="mt-1 text-sm text-muted-foreground">Every pickup, from booking to payment.</p>
                </div>
                <Piece3D name="parcel" eager className="h-32 w-32 shrink-0 sm:h-44 sm:w-44" />
            </Tilt>

            <BuyRepairOrders orders={deviceOrders} bookings={repairBookings} />
            <ShopOrders orders={shopOrders} />

            {orders.length === 0 && otherOrders > 0 ? null : orders.length === 0 ? (
                <div className="text-center pt-8 pb-16 bg-accent/20 rounded-2xl">
                    <Piece3D name="phone" eager className="mx-auto h-44 w-44" />
                    <p className="text-lg font-medium">No orders yet</p>
                    <p className="text-muted-foreground mb-6">Sell your old phones and get paid instantly, online.</p>
                    <Link href="/sell" className="inline-flex items-center justify-center px-6 py-3 bg-primary text-primary-foreground rounded-lg font-bold hover:bg-primary/90 transition-colors">
                        Sell Now
                    </Link>
                </div>
            ) : (
                <div className="grid gap-6">
                    {orders.map((order) => (
                        <OrderCard key={order.id} order={order} />
                    ))}
                </div>
            )}
        </div>
    );
}
