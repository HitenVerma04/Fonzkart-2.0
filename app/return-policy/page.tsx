import { PolicyPage } from '@/components/site/PolicyPage';

export const metadata = { title: 'Return & Exchange Policy - Fonzkart' };

export default function ReturnPolicyPage() {
    return (
        <PolicyPage href="/return-policy" title="Return & Exchange Policy"
            intro={<>Fonzkart operates as a recommerce platform buying pre-owned smartphones, tablets, laptops, consoles, and smart TVs from consumers. Because our business model is focused on purchasing devices, our Return and Exchange Policy outlines the ownership transfer and return limitations of gadgets sold to us.</>}
            sections={[
                {
                    title: 'Transfer of Ownership', body: (
                        <p>Upon the receipt of payment at the doorstep, the ownership of the device transfers completely to Fonzkart. The seller agrees that they no longer hold any claims, rights, or interest in the device, its components, or any accessories handed over during pickup.</p>
                    ),
                },
                {
                    title: 'Device Return Policy', body: (
                        <>
                            <p>Once a transaction is finalized (device picked up and payment received):</p>
                            <ul>
                                <li><strong>No returns are allowed:</strong> You cannot request the return of your sold device once the pickup is complete.</li>
                                <li><strong>No exchanges are allowed:</strong> You cannot exchange a sold device for another gadget or buy it back from our executives at the doorstep.</li>
                            </ul>
                        </>
                    ),
                },
                {
                    title: 'Permanent Data Deletion Warning', body: (
                        <p>
                            To protect your privacy, Fonzkart initiates a military-grade data erasure and factory reset on all purchased devices.
                            <strong> This process is irreversible.</strong> We are not responsible for any personal data, photos, accounts, or configurations left on the device, and we cannot retrieve or recover any data for you once the device is handed over.
                            Please ensure you have backed up all your data and removed your SIM card, memory cards, and cloud accounts (like iCloud, Google Account, or Samsung Account) before the pickup.
                        </p>
                    ),
                },
                {
                    title: 'Exceptional Disputes', body: (
                        <p>In very rare cases where a dispute arises before the device reaches our regional testing facility (e.g. if the payment was reversed or failed post-departure), you must contact our dispute resolution desk within 24 hours at <strong>connect@fonzkart.in</strong> or call <strong>+91 90603 36060</strong>. We will investigate the transaction and, if verified, coordinate the resolution or return details.</p>
                    ),
                },
            ]} />
    );
}
