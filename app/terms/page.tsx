import { PolicyPage } from '@/components/site/PolicyPage';

export const metadata = { title: 'Terms of Service - Fonzkart' };

export default function TermsPage() {
    return (
        <PolicyPage href="/terms" title="Terms of Service" sections={[
            { title: 'Acceptance of Terms', body: <p>By accessing or using Fonzkart, you agree to be bound by these Terms of Service.</p> },
            { title: 'Services', body: <p>Fonzkart provides a platform for users to sell used electronic gadgets. We offer instant quotes and doorstep pickup services.</p> },
            { title: 'Valuation', body: <p>The price quote provided on the website is based on the details you provide. The final price is subject to physical inspection by our agent. If the condition differs, a re-quote may be offered.</p> },
            { title: 'User Obligations', body: <p>You warrant that you are the legal owner of the device you are selling and that it is free from any liens or encumbrances.</p> },
            { title: 'Data Privacy', body: <p>You agree that you are responsible for wiping all personal data from your device before handing it over. While we perform data wiping, we are not liable for any data loss.</p> },
        ]} />
    );
}
