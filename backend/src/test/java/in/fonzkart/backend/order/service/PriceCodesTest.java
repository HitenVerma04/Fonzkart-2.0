package in.fonzkart.backend.order.service;

import static org.assertj.core.api.Assertions.assertThat;

import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import in.fonzkart.backend.auth.config.AuthProperties;
import in.fonzkart.backend.order.entity.CustomerOrder;
import java.time.LocalDateTime;
import org.junit.jupiter.api.Test;

/** The customer's code for a changed price at pickup: bound to the order and the price, never readable from the order. */
class PriceCodesTest {

    private static final ObjectMapper JSON = new ObjectMapper();
    private final PriceCodes codes = new PriceCodes(null, null, null, null,
            new AuthProperties("test-secret", null, null, null, null));

    private static CustomerOrder order() {
        // No customer: nothing is emailed in these tests.
        return CustomerOrder.newOrder("o-1", null, "Oppo Find X9 Pro (16 GB/512 GB)", 59_860, "assigned", "Addr", "560001",
                null, null, "{}", "p-1", LocalDateTime.now());
    }

    @Test
    void theCodeSentForAPriceAcceptsOnlyThatOrderAndPrice() {
        ObjectNode confirm = codes.issue(order(), 55_000, 59_860, 1).confirm();
        assertThat(confirm.path("status").asText()).isEqualTo("pending");
        assertThat(confirm.path("price").asLong()).isEqualTo(55_000);
        assertThat(confirm.path("quotedPrice").asLong()).isEqualTo(59_860);
        assertThat(confirm.path("emailed").asBoolean()).isFalse();
        assertThat(PriceCodes.expired(confirm)).isFalse();

        // Put a known code in place of the random one.
        confirm.put("codeMac", codes.mac("o-1", 55_000, "123456"));
        assertThat(codes.matches("o-1", confirm, "123456")).isTrue();
        assertThat(codes.matches("o-1", confirm, " 123 456 ")).isTrue();
        assertThat(codes.matches("o-1", confirm, "123457")).isFalse();
        assertThat(codes.matches("o-2", confirm, "123456")).as("another order").isFalse();
        assertThat(codes.matches("o-1", confirm, "")).isFalse();
        confirm.put("price", 60_000);
        assertThat(codes.matches("o-1", confirm, "123456")).as("another price").isFalse();
    }

    @Test
    void thePartnersPaymentCodeAndTheCustomersPriceCodeNeverOpenEachOther() throws Exception {
        ObjectNode pay = JSON.createObjectNode().put("status", "pending").put("price", 20_000);
        pay.put("codeMac", codes.paymentMac("o-1", 20_000, "123456"));
        assertThat(codes.matchesPayment("o-1", pay, "123456")).isTrue();
        assertThat(codes.matchesPayment("o-1", pay, "654321")).isFalse();
        assertThat(codes.matchesPayment("o-2", pay, "123456")).as("another order").isFalse();
        assertThat(codes.matches("o-1", pay, "123456")).as("a payment code is no price code").isFalse();

        ObjectNode price = JSON.createObjectNode().put("status", "pending").put("price", 20_000);
        price.put("codeMac", codes.mac("o-1", 20_000, "123456"));
        assertThat(codes.matchesPayment("o-1", price, "123456")).as("a price code is no payment code").isFalse();

        ObjectNode answers = (ObjectNode) JSON.readTree("{\"paymentConfirm\":{\"status\":\"confirmed\",\"price\":20000}}");
        assertThat(PriceCodes.paymentApproved(answers, 20_000)).isTrue();
        assertThat(PriceCodes.paymentApproved(answers, 19_000)).as("approved for another amount").isFalse();
        assertThat(PriceCodes.pendingPayment(answers)).isNull();
    }

    @Test
    void thePartnersEmailShowsTheAmountWhoPaysAndWhere() {
        String html = PriceCodes.paymentHtml(order(), 20_000, "123456", "Ravi", "UPI cu***@okaxis");
        assertThat(html).contains("font-size: 44px").contains("₹20,000").contains("Ravi").contains("UPI cu***@okaxis")
                .contains("123456").contains("Approve the payment for order").doesNotContainIgnoringCase("cash");
    }

    @Test
    void anotherServerSecretMakesAnotherCode() {
        PriceCodes other = new PriceCodes(null, null, null, null, new AuthProperties("other-secret", null, null, null, null));
        assertThat(other.mac("o-1", 55_000, "123456")).isNotEqualTo(codes.mac("o-1", 55_000, "123456"));
    }

    @Test
    void anExpiredCodeIsExpired() {
        ObjectNode confirm = JSON.createObjectNode().put("expiresAt", "2020-01-01T00:00:00.000Z");
        assertThat(PriceCodes.expired(confirm)).isTrue();
        assertThat(PriceCodes.expired(JSON.createObjectNode())).isTrue();
    }

    @Test
    void onlyAPendingCodeIsPending() throws Exception {
        assertThat(PriceCodes.pending((ObjectNode) JSON.readTree("{\"priceConfirm\":{\"status\":\"pending\",\"price\":1}}"))).isNotNull();
        assertThat(PriceCodes.pending((ObjectNode) JSON.readTree("{\"priceConfirm\":{\"status\":\"confirmed\",\"price\":1}}"))).isNull();
        assertThat(PriceCodes.pending(JSON.createObjectNode())).isNull();
    }

    @Test
    void withoutTheGstBillTheDeviceAgeCountsAsOutOfWarranty() throws Exception {
        ObjectNode noBill = (ObjectNode) JSON.readTree("{\"accessories\":[\"charger\"],\"warranty\":\"0_3_months\"}");
        assertThat(PriceCodes.withBillRule(noBill).path("warranty").asText()).isEqualTo("no");
        assertThat(noBill.path("warranty").asText()).as("the answers are not changed").isEqualTo("0_3_months");
        ObjectNode bill = (ObjectNode) JSON.readTree("{\"accessories\":[\"bill\"],\"warranty\":\"0_3_months\"}");
        assertThat(PriceCodes.withBillRule(bill).path("warranty").asText()).isEqualTo("0_3_months");
        ObjectNode noAge = (ObjectNode) JSON.readTree("{\"accessories\":[]}");
        assertThat(PriceCodes.withBillRule(noAge).has("warranty")).isFalse();
    }

    @Test
    void theOrdersDeviceNameGivesItsModelAndVariant() {
        assertThat(PriceCodes.splitDevice("Oppo Find X9 Pro (16 GB/512 GB)")).containsExactly("Oppo Find X9 Pro", "16 GB/512 GB");
        assertThat(PriceCodes.splitDevice("Galaxy S24 (Snapdragon) (8 GB/256 GB)")).containsExactly("Galaxy S24 (Snapdragon)", "8 GB/256 GB");
        assertThat(PriceCodes.splitDevice("iPhone 13")).isNull();
        assertThat(PriceCodes.splitDevice(null)).isNull();
    }

    @Test
    void theEmailShowsThePriceLargeAndTheCode() {
        String html = PriceCodes.html(order(), 55_000, 59_860, "123456");
        assertThat(html).contains("font-size: 44px").contains("₹55,000").contains("Your quote was ₹59,860").contains("123456")
                .contains("Oppo Find X9 Pro").doesNotContain("16 GB/512 GB").doesNotContainIgnoringCase("cash");
        assertThat(PriceCodes.mask("harsh@gmail.com")).isEqualTo("h***@gmail.com");
    }
}
