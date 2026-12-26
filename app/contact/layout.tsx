// The contact page is a client component, so its title, description and canonical link are set here.
import type { Metadata } from 'next';

export const metadata: Metadata = {
    title: 'Contact Fonzkart: Phone, WhatsApp and Email',
    description: 'Talk to the Fonzkart team about selling your phone, selling in bulk or becoming a partner. Call, WhatsApp or email us, Monday to Saturday.',
    alternates: { canonical: '/contact' },
};

export default function Layout({ children }: { children: React.ReactNode }) {
    return children;
}
