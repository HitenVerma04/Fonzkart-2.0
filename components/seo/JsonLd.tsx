// Structured data for search engines: one <script type="application/ld+json"> per call, rendered on the server.
// Build the data with lib/seo/jsonld.ts; serializeJsonLd escapes "<" so page text can never break out of the tag.
import { serializeJsonLd, type JsonLdNode } from '@/lib/seo/jsonld';

export function JsonLd({ data }: { data: JsonLdNode | JsonLdNode[] }) {
    return <script type="application/ld+json" dangerouslySetInnerHTML={{ __html: serializeJsonLd(data) }} />;
}
