package in.fonzkart.backend.wallet;

import static org.assertj.core.api.Assertions.assertThat;
import static org.assertj.core.api.Assertions.assertThatThrownBy;

import com.fasterxml.jackson.databind.ObjectMapper;
import in.fonzkart.backend.shared.web.ActionException;
import java.nio.charset.StandardCharsets;
import java.util.Arrays;
import org.junit.jupiter.api.Test;

/**
 * The webhook's front door without a database: everything here is refused before anything is read or written (the
 * service has no database to write to, so getting past the checks would fail the test with a NullPointerException).
 */
class RazorpayWebhookSignatureTest {

    private static final byte[] BODY = "{\"event\":\"payment.captured\",\"payload\":{}}".getBytes(StandardCharsets.UTF_8);

    private static RazorpayWebhookService service(String webhookSecret, String payoutWebhookSecret) {
        WalletProperties props = new WalletProperties(null, null, null, "rzp_test_x", "key_secret", webhookSecret, null,
                "", null, null, payoutWebhookSecret);
        return new RazorpayWebhookService(props, new ObjectMapper(), null, null, null, null, null);
    }

    private static int status(Runnable r) {
        try {
            r.run();
            return 200;
        } catch (ActionException e) {
            return e.status().value();
        }
    }

    @Test
    void missingEmptyOrWrongSignaturesAreRefused() {
        RazorpayWebhookService s = service("whsec", null);
        String good = RazorpaySignatures.hmacSha256Hex("whsec", BODY);
        assertThat(status(() -> s.handle(BODY, null, "evt_1"))).isEqualTo(400);
        assertThat(status(() -> s.handle(BODY, "", "evt_1"))).isEqualTo(400);
        assertThat(status(() -> s.handle(BODY, "   ", "evt_1"))).isEqualTo(400);
        assertThat(status(() -> s.handle(BODY, RazorpaySignatures.hmacSha256Hex("other", BODY), "evt_1"))).isEqualTo(400);
        assertThat(status(() -> s.handle(BODY, good.substring(0, 32), "evt_1"))).isEqualTo(400);
        assertThat(status(() -> s.handle(BODY, good + "00", "evt_1"))).isEqualTo(400);
        // One byte of the body changed (the signature is over the raw bytes, not the parsed JSON).
        byte[] tampered = Arrays.copyOf(BODY, BODY.length);
        tampered[tampered.length - 2] = ' ';
        assertThat(status(() -> s.handle(tampered, good, "evt_1"))).isEqualTo(400);
        assertThatThrownBy(() -> s.handle(BODY, "deadbeef", "evt_1")).hasMessage("Invalid signature");
    }

    @Test
    void withoutAnySecretNothingIsAccepted() {
        RazorpayWebhookService s = service("", "");
        String signedWithEmpty = RazorpaySignatures.hmacSha256Hex("x", BODY);
        assertThat(status(() -> s.handle(BODY, signedWithEmpty, "evt_1"))).isEqualTo(503);
    }

    @Test
    void aGoodSignatureWithABodyThatIsNotAnEventIsRefused() {
        RazorpayWebhookService s = service("whsec", null);
        byte[] notJson = "not json".getBytes(StandardCharsets.UTF_8);
        assertThat(status(() -> s.handle(notJson, RazorpaySignatures.hmacSha256Hex("whsec", notJson), "e"))).isEqualTo(400);
        byte[] array = "[1,2]".getBytes(StandardCharsets.UTF_8);
        assertThat(status(() -> s.handle(array, RazorpaySignatures.hmacSha256Hex("whsec", array), "e"))).isEqualTo(400);
        byte[] empty = new byte[0];
        assertThat(status(() -> s.handle(empty, RazorpaySignatures.hmacSha256Hex("whsec", empty), "e"))).isEqualTo(400);
        byte[] huge = new byte[RazorpayWebhookService.MAX_BODY_BYTES + 1];
        assertThat(status(() -> s.handle(huge, RazorpaySignatures.hmacSha256Hex("whsec", huge), "e"))).isEqualTo(400);
    }

    @Test
    void theRazorpayXSecretIsAcceptedToo() {
        RazorpayWebhookService s = service("whsec", "xsec");
        // Past the signature check it needs the database this test does not have: "could not even record it" (503,
        // so Razorpay would send it again), not 400.
        assertThat(status(() -> s.handle(BODY, RazorpaySignatures.hmacSha256Hex("xsec", BODY), "evt_1"))).isEqualTo(503);
        assertThat(status(() -> s.handle(BODY, RazorpaySignatures.hmacSha256Hex("whsec", BODY).toUpperCase(), "evt_1")))
                .isEqualTo(503);
        assertThatThrownBy(() -> s.handle(BODY, RazorpaySignatures.hmacSha256Hex("xsec", BODY), "evt_1"))
                .hasMessage("Try again later"); // nothing internal in the answer
    }

    @Test
    void eventIdsComeFromTheHeaderOrTheBody() {
        assertThat(RazorpayWebhookService.eventId(" evt_9 ", BODY)).isEqualTo("evt_9");
        String hashed = RazorpayWebhookService.eventId(null, BODY);
        assertThat(hashed).startsWith("sha256:").isEqualTo(RazorpayWebhookService.eventId("", BODY));
        assertThat(RazorpayWebhookService.eventId("x".repeat(500), BODY)).isEqualTo(hashed);
    }
}
