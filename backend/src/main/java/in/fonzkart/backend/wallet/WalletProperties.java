package in.fonzkart.backend.wallet;

import org.springframework.boot.context.properties.ConfigurationProperties;

/**
 * Partner wallet and Razorpay settings (application.yml → fonzkart.wallet). Keys and secrets come only from environment
 * variables set in Coolify; nothing secret is in the code or the repository.
 *
 * @param minTopUp           smallest top-up in rupees (WALLET_MIN_TOPUP, 1000)
 * @param maxTopUp           largest top-up in rupees (WALLET_MAX_TOPUP)
 * @param checkoutUrl        the page the Partner app opens to pay a top-up; the top-up id is appended
 * @param razorpayKeyId      RAZORPAY_KEY_ID (public; rzp_test_… in test mode)
 * @param razorpayKeySecret  RAZORPAY_KEY_SECRET
 * @param webhookSecret      RAZORPAY_WEBHOOK_SECRET (Razorpay dashboard → Webhooks)
 * @param razorpayBaseUrl    https://api.razorpay.com (tests point it at a stub)
 * @param payoutAccount      RAZORPAYX_ACCOUNT_NUMBER: when set, customers are paid instantly through RazorpayX;
 *                           when empty, payouts are recorded for an admin to transfer by hand
 * @param payoutKeyId        RAZORPAYX_KEY_ID (defaults to the Razorpay key)
 * @param payoutKeySecret    RAZORPAYX_KEY_SECRET (defaults to the Razorpay secret)
 * @param payoutWebhookSecret RAZORPAYX_WEBHOOK_SECRET (defaults to the Razorpay webhook secret)
 */
@ConfigurationProperties(prefix = "fonzkart.wallet")
public record WalletProperties(Integer minTopUp, Integer maxTopUp, String checkoutUrl, String razorpayKeyId,
                               String razorpayKeySecret, String webhookSecret, String razorpayBaseUrl,
                               String payoutAccount, String payoutKeyId, String payoutKeySecret,
                               String payoutWebhookSecret) {

    public WalletProperties {
        minTopUp = minTopUp == null || minTopUp < 1 ? 1000 : minTopUp;
        maxTopUp = maxTopUp == null || maxTopUp < minTopUp ? Math.max(200000, minTopUp) : maxTopUp;
        checkoutUrl = blank(checkoutUrl) ? "https://www.fonzkart.in/wallet/pay/" : checkoutUrl.trim();
        razorpayKeyId = trim(razorpayKeyId);
        razorpayKeySecret = trim(razorpayKeySecret);
        webhookSecret = trim(webhookSecret);
        razorpayBaseUrl = blank(razorpayBaseUrl) ? "https://api.razorpay.com" : razorpayBaseUrl.trim().replaceAll("/+$", "");
        payoutAccount = trim(payoutAccount);
        payoutKeyId = blank(payoutKeyId) ? razorpayKeyId : payoutKeyId.trim();
        payoutKeySecret = blank(payoutKeySecret) ? razorpayKeySecret : payoutKeySecret.trim();
        payoutWebhookSecret = blank(payoutWebhookSecret) ? webhookSecret : payoutWebhookSecret.trim();
    }

    /** Top-ups can be paid online: the Razorpay keys are set. */
    public boolean topUpsOn() {
        return !razorpayKeyId.isEmpty() && !razorpayKeySecret.isEmpty();
    }

    /** Customers are paid through RazorpayX (otherwise an admin transfers by hand). */
    public boolean razorpayXOn() {
        return !payoutAccount.isEmpty() && !payoutKeyId.isEmpty() && !payoutKeySecret.isEmpty();
    }

    /** Razorpay test keys (rzp_test_…): no real money moves. */
    public boolean testMode() {
        return razorpayKeyId.startsWith("rzp_test_");
    }

    public long minTopUpPaise() {
        return minTopUp * 100L;
    }

    public long maxTopUpPaise() {
        return maxTopUp * 100L;
    }

    private static boolean blank(String s) {
        return s == null || s.isBlank();
    }

    private static String trim(String s) {
        return s == null ? "" : s.trim();
    }
}
