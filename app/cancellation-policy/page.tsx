import { PolicyPage } from '@/components/site/PolicyPage';

export const metadata = { title: 'Cancellation Policy - Fonzkart' };

export default function CancellationPolicyPage() {
    return (
        <PolicyPage href="/cancellation-policy" title="Cancellation Policy"
            intro={<>At Fonzkart, we strive to make the process of selling your old gadgets as seamless and hassle-free as possible. We understand that plans can change, and you may need to cancel your scheduled pickup. Below is our cancellation policy for sell requests.</>}
            sections={[
                {
                    title: 'Cancellation by the Customer', body: (
                        <p>
                            You can cancel your scheduled device pickup at any time before our pickup executive arrives at your doorstep.
                            <strong> There are absolutely no cancellation fees or penalties</strong> for canceling a sell request.
                        </p>
                    ),
                },
                {
                    title: 'How to Cancel Your Booking', body: (
                        <>
                            <p>You can cancel your booking through any of the following methods:</p>
                            <ul>
                                <li>Log in to your Fonzkart account, navigate to the dashboard, select your active order, and click &quot;Cancel Pickup&quot;.</li>
                                <li>Contact our customer support team directly at <strong>+91 90603 36060</strong> or email us at <strong>connect@fonzkart.in</strong>.</li>
                                <li>Inform our pickup executive when they call you to confirm their arrival details.</li>
                            </ul>
                        </>
                    ),
                },
                {
                    title: 'Automatic Cancellation (No-Show)', body: (
                        <p>
                            If our pickup executive arrives at your designated address at the scheduled time and is unable to contact you after multiple attempts (phone call and doorbell), they will wait for a maximum of 15 minutes.
                            After this period, the pickup booking will be marked as &quot;Unreachable&quot; and automatically canceled. You will need to reschedule the pickup from your dashboard.
                        </p>
                    ),
                },
                {
                    title: 'Cancellation by Fonzkart', body: (
                        <>
                            <p>Fonzkart reserves the right to cancel any sell request under the following circumstances:</p>
                            <ul>
                                <li>If the designated pickup address falls outside of our operational service area (pincode verification failure).</li>
                                <li>If we detect duplicate bookings, fraudulent accounts, or suspicion of stolen/unauthorized gadgets.</li>
                                <li>In the event of severe weather conditions, local emergencies, or force majeure events that prevent safe travel for our executives.</li>
                            </ul>
                            <p>If Fonzkart cancels your order, you will be notified immediately via SMS, WhatsApp, or email.</p>
                        </>
                    ),
                },
            ]} />
    );
}
