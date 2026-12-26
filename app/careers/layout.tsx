// The careers page is a client component, so its title, description and canonical link are set here.
import type { Metadata } from 'next';

export const metadata: Metadata = {
    title: 'Careers at Fonzkart',
    description: 'Open roles at Fonzkart: field executives, operations and more. See the jobs and apply.',
    alternates: { canonical: '/careers' },
};

export default function Layout({ children }: { children: React.ReactNode }) {
    return children;
}
