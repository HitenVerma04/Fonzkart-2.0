import { PolicyPage } from '@/components/site/PolicyPage';

export const metadata = { title: 'Refund & Transaction Reversal Policy - Fonzkart' };

export default function RefundPolicyPage() {
    return (
        <PolicyPage href="/refund-policy" title="Refund & Transaction Reversal Policy"
            intro={<>At Fonzkart, we operate as a recommerce platform buying old and used gadgets from customers. Since we buy devices from you rather than selling them to you, our &quot;Refund Policy&quot; governs transaction reversals, payment clearances, and doorstep price evaluations.</>}
            sections={[
                {
                    title: 'Finality of Transaction', body: (
                        <p>
                            Once our pickup executive has inspected your device, verified its condition, and processed your payment at your doorstep, the transaction is marked as complete.
                            <strong> Completed transactions are final, and the device cannot be returned to you, nor can the payout be refunded to Fonzkart.</strong>
                        </p>
                    ),
                },
                {
                    title: 'Re-Quotes and Rejected Quotes', body: (
                        <>
                            <p>The initial quote provided on our website is based on the details you input regarding the gadget&apos;s condition. If the doorstep physical evaluation reveals discrepancies (e.g. scratches, internal screen issues, battery degradation, missing parts, or incorrect model details), our executive will offer an adjusted quote (a &quot;Re-Quote&quot;).</p>
                            <ul>
                                <li>If you accept the Re-Quote, we will disburse the adjusted amount immediately.</li>
                                <li>If you reject the Re-Quote, the transaction will be canceled on the spot, and our executive will return your device to you immediately. There are no fees for this.</li>
                            </ul>
                        </>
                    ),
                },
                {
                    title: 'Delayed or Failed Electronic Payouts', body: (
                        <>
                            <p>We initiate payments instantly at the doorstep via UPI or Bank Transfer (IMPS). In rare cases of technical or banking network failures:</p>
                            <ul>
                                <li>If a payment fails or gets stuck in a &quot;pending&quot; status, our executive will wait for a short duration while we verify with our payment gateway.</li>
                                <li>If the transaction does not clear within 10 minutes, the executive will return your device, and the order will be rescheduled or cancelled until the banking issue is resolved.</li>
                                <li>If you receive a notification of a successful payment but it is not credited to your bank account, please contact our support desk immediately at <strong>connect@fonzkart.in</strong> with the reference ID. We will resolve it with our bank within 24 to 48 hours.</li>
                            </ul>
                        </>
                    ),
                },
                {
                    title: 'Reversal Requests post-Pickup', body: (
                        <p>Once the device is loaded into our transportation system and our executive departs, it undergoes a secure data wiping and factory reset process. For security, privacy, and data protection reasons, we cannot reverse a transaction or retrieve a device once it has left your premises.</p>
                    ),
                },
            ]} />
    );
}
