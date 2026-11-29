import { PolicyPage } from '@/components/site/PolicyPage';

export const metadata = { title: 'Privacy Policy - Fonzkart' };

export default function PrivacyPage() {
    return (
        <PolicyPage href="/privacy" title="Privacy Policy" sections={[
            { title: 'Information We Collect', body: <p>We collect information you provide directly to us, such as your name, email address, phone number, and device details when you use our service.</p> },
            { title: 'How We Use Your Information', body: <p>We use your information to provide, maintain, and improve our services, process transactions, and communicate with you.</p> },
            { title: 'Data Security', body: <p>We implement appropriate security measures to protect your personal information.</p> },
            { title: 'Sharing of Information', body: <p>We do not sell your personal information. We may share information with service providers who help us run our business (e.g., logistics partners).</p> },
        ]} />
    );
}
