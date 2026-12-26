// A sign-in page (a client component): its own title, and kept out of search results.
import type { Metadata } from 'next';

export const metadata: Metadata = {
    title: 'Create an account | Fonzkart',
    robots: { index: false, follow: true },
};

export default function Layout({ children }: { children: React.ReactNode }) {
    return children;
}
