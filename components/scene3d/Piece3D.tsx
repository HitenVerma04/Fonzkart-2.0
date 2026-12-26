// The site's moving 3D pictures: Fonzkart's own models (lib/scene3d), filmed by scripts/scene3d into /public/icons3d.
// Each is an animated AVIF with a see-through background; a browser that cannot play it, and people who asked for less
// motion, get the still. Decoration only: the text beside it says what it means.
export type PieceName =
    | 'phone' | 'parcel' | 'scooter' | 'wallet' | 'shop' | 'shield' | 'control' | 'pin' | 'gears' | 'prices' | 'mail' | 'hub'
    | 'cart' | 'people' | 'calendar' | 'bell' | 'invoice' | 'inspect' | 'repair';

/** `still` shows the first picture only (long lists). `className` sizes it in CSS instead of `size`. */
export function Piece3D({ name, size = 128, still = false, eager = false, className = '' }: {
    name: PieceName; size?: number; still?: boolean; eager?: boolean; className?: string;
}) {
    return (
        <picture className="contents">
            {!still && <source media="(prefers-reduced-motion: no-preference)" type="image/avif" srcSet={`/icons3d/${name}.avif`} />}
            {/* eslint-disable-next-line @next/next/no-img-element -- next/image would drop the animation */}
            <img src={`/icons3d/${name}.webp`} width={size} height={size} alt="" aria-hidden draggable={false}
                loading={eager ? 'eager' : 'lazy'} decoding="async" className={`fz-piece pointer-events-none select-none object-contain ${className}`} />
        </picture>
    );
}

/** The wide scene: a phone gets its price, is picked up, scanned and checked, and becomes money in the wallet. */
export function JourneyScene({ className = '' }: { className?: string }) {
    return (
        <picture className="contents">
            <source media="(prefers-reduced-motion: no-preference)" type="image/avif" srcSet="/icons3d/journey.avif" />
            {/* eslint-disable-next-line @next/next/no-img-element -- next/image would drop the animation */}
            <img src="/icons3d/journey.webp" width={1600} height={480} draggable={false} loading="lazy" decoding="async"
                alt="A phone rides along a belt: it gets its price, a Fonzkart rider picks it up, it is checked, and the money lands in a wallet"
                className={`fz-scene pointer-events-none h-auto w-full select-none ${className}`} />
        </picture>
    );
}
