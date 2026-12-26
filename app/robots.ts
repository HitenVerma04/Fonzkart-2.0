// /robots.txt: crawl the public site, not the signed-in areas, staff tools, APIs or invoices; point to the sitemap.
import type { MetadataRoute } from 'next';
import { absoluteUrl } from '@/lib/seo/site';

export default function robots(): MetadataRoute.Robots {
    return {
        rules: [{
            userAgent: '*',
            allow: '/',
            disallow: ['/admin', '/api/', '/orders', '/profile', '/wallet', '/pickup', '/invoice', '/export-logo', '/screen-guard/cart'],
        }],
        sitemap: absoluteUrl('/sitemap.xml'),
    };
}
