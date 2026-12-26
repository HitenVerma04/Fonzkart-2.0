import React from 'react';
import Link from 'next/link';
import { listSellModels } from '@/lib/seo/catalog';
import { sellBrandPath } from '@/lib/seo/site';

export const dynamic = 'force-dynamic';

export const metadata = { title: 'Sitemap | Fonzkart', alternates: { canonical: '/sitemap' } };

export default async function SitemapPage() {
    // Every brand with a priced phone, linking to its list of models to sell (each model has its own page there).
    const brands = new Map<string, string>();
    for (const { brand } of await listSellModels()) brands.set(sellBrandPath(brand.name), brand.name);
    return (
        <div className="page-x py-16 md:py-24 space-y-12">
            <h1 className="text-3xl font-bold mb-8 text-green-700 dark:text-green-500">Sitemap</h1>

            <div className="grid md:grid-cols-2 lg:grid-cols-3 gap-12">
                <div className="space-y-4">
                    <h2 className="text-xl font-semibold border-b pb-2">Buyback Categories</h2>
                    <ul className="space-y-2 text-muted-foreground">
                        <li><Link href="/sell?category=smartphone" className="hover:text-green-600">Sell Mobile Phone</Link></li>
                        <li><Link href="/sell?category=tablet" className="hover:text-green-600">Sell Tablet</Link></li>
                        <li><Link href="/sell?category=laptop" className="hover:text-green-600">Sell Laptop</Link></li>
                        <li><Link href="/sell?category=watch" className="hover:text-green-600">Sell Smartwatch</Link></li>
                        <li><Link href="/sell?category=console" className="hover:text-green-600">Sell Gaming Console</Link></li>
                        <li><Link href="/sell?category=smarttv" className="hover:text-green-600">Sell Smart TV</Link></li>
                    </ul>
                </div>

                {brands.size > 0 && (
                    <div className="space-y-4">
                        <h2 className="text-xl font-semibold border-b pb-2">Sell Your Phone by Brand</h2>
                        <ul className="space-y-2 text-muted-foreground">
                            {[...brands].map(([path, name]) => (
                                <li key={path}><Link href={path} className="hover:text-green-600">Sell {name} Phone</Link></li>
                            ))}
                        </ul>
                    </div>
                )}

                <div className="space-y-4">
                    <h2 className="text-xl font-semibold border-b pb-2">Company</h2>
                    <ul className="space-y-2 text-muted-foreground">
                        <li><Link href="/about" className="hover:text-green-600">About Us</Link></li>
                        <li><Link href="/how-it-works" className="hover:text-green-600">How It Works</Link></li>
                        <li><Link href="/careers" className="hover:text-green-600">Careers</Link></li>
                        <li><Link href="/contact" className="hover:text-green-600">Contact Us</Link></li>
                    </ul>
                </div>

                <div className="space-y-4">
                    <h2 className="text-xl font-semibold border-b pb-2">Legal & Support</h2>
                    <ul className="space-y-2 text-muted-foreground">
                        <li><Link href="/privacy" className="hover:text-green-600">Privacy Policy</Link></li>
                        <li><Link href="/terms" className="hover:text-green-600">Terms of Service</Link></li>
                        <li><Link href="/contact" className="hover:text-green-600">Help Center</Link></li>
                    </ul>
                </div>
            </div>
        </div>
    );
}
