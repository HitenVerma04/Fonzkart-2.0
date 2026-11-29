package in.fonzkart.backend.wallet;

import static org.assertj.core.api.Assertions.assertThat;

import java.nio.charset.StandardCharsets;
import org.junit.jupiter.api.Test;

class RazorpaySignaturesTest {

    @Test
    void checkoutSignatureIsHmacOfOrderAndPayment() {
        String sig = RazorpaySignatures.hmacSha256Hex("secret", "order_1|pay_1".getBytes(StandardCharsets.UTF_8));
        assertThat(RazorpaySignatures.checkoutValid("secret", "order_1", "pay_1", sig)).isTrue();
        assertThat(RazorpaySignatures.checkoutValid("secret", "order_1", "pay_1", sig.toUpperCase())).isTrue();
        // Another payment, another order, another secret, or nothing at all: refused.
        assertThat(RazorpaySignatures.checkoutValid("secret", "order_1", "pay_2", sig)).isFalse();
        assertThat(RazorpaySignatures.checkoutValid("secret", "order_2", "pay_1", sig)).isFalse();
        assertThat(RazorpaySignatures.checkoutValid("other", "order_1", "pay_1", sig)).isFalse();
        assertThat(RazorpaySignatures.checkoutValid("", "order_1", "pay_1", sig)).isFalse();
        assertThat(RazorpaySignatures.checkoutValid("secret", "order_1", "pay_1", null)).isFalse();
    }

    @Test
    void knownVector() {
        // HMAC-SHA256("key", "The quick brown fox jumps over the lazy dog")
        assertThat(RazorpaySignatures.hmacSha256Hex("key",
                "The quick brown fox jumps over the lazy dog".getBytes(StandardCharsets.UTF_8)))
                .isEqualTo("f7bc83f430538424b13298e6aa6fb143ef4d59a14946175997479dbc2d1a3cd8");
    }

    @Test
    void webhookSignatureCoversTheExactBody() {
        byte[] body = "{\"event\":\"payment.captured\"}".getBytes(StandardCharsets.UTF_8);
        String sig = RazorpaySignatures.hmacSha256Hex("whsec", body);
        assertThat(RazorpaySignatures.webhookValid("whsec", body, sig)).isTrue();
        byte[] spaced = "{\"event\": \"payment.captured\"}".getBytes(StandardCharsets.UTF_8);
        assertThat(RazorpaySignatures.webhookValid("whsec", spaced, sig)).isFalse();
        assertThat(RazorpaySignatures.webhookValid("", body, sig)).isFalse();
    }

    @Test
    void destinationsAreMasked() {
        assertThat(new CustomerPayoutService.Destination("upi", "rahul.k@okhdfcbank", null, null, null).masked())
                .isEqualTo("UPI ra***@okhdfcbank");
        assertThat(new CustomerPayoutService.Destination("bank_transfer", null, "1234 5678 9012", "HDFC0001234", "R K").masked())
                .isEqualTo("A/c ••••9012 · HDFC0001234");
        assertThat(CustomerPayoutService.contactName("R@", "Rahul Kumar!")).isEqualTo("Rahul Kumar");
        assertThat(CustomerPayoutService.contactName(null, null)).isEqualTo("Fonzkart Customer");
    }

    @Test
    void rupeesUseIndianGrouping() {
        assertThat(WalletLedger.rupees(123456700)).isEqualTo("₹12,34,567");
        assertThat(WalletLedger.rupees(100050)).isEqualTo("₹1,000.50");
        assertThat(WalletLedger.rupees(-50000)).isEqualTo("-₹500");
    }
}
