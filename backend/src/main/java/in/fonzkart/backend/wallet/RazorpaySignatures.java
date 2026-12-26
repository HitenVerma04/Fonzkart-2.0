package in.fonzkart.backend.wallet;

import java.nio.charset.StandardCharsets;
import java.security.InvalidKeyException;
import java.security.MessageDigest;
import java.security.NoSuchAlgorithmException;
import java.util.HexFormat;
import java.util.Locale;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;

/**
 * Razorpay's signatures: HMAC-SHA256, hex. Checkout signs {@code order_id + "|" + payment_id} with the key secret;
 * webhooks sign the raw request body with the webhook secret. Compared in constant time.
 */
public final class RazorpaySignatures {

    private RazorpaySignatures() {
    }

    public static String hmacSha256Hex(String secret, byte[] message) {
        try {
            Mac mac = Mac.getInstance("HmacSHA256");
            mac.init(new SecretKeySpec(secret.getBytes(StandardCharsets.UTF_8), "HmacSHA256"));
            return HexFormat.of().formatHex(mac.doFinal(message));
        } catch (NoSuchAlgorithmException | InvalidKeyException e) {
            throw new IllegalStateException("HmacSHA256 unavailable", e);
        }
    }

    /** The Checkout handler's razorpay_signature for this order and payment. */
    public static boolean checkoutValid(String keySecret, String orderId, String paymentId, String signature) {
        if (empty(keySecret) || empty(orderId) || empty(paymentId) || empty(signature)) {
            return false;
        }
        String expected = hmacSha256Hex(keySecret, (orderId + "|" + paymentId).getBytes(StandardCharsets.UTF_8));
        return same(expected, signature.trim());
    }

    /** X-Razorpay-Signature of a webhook delivery (over the raw body, exactly as received). */
    public static boolean webhookValid(String webhookSecret, byte[] rawBody, String signature) {
        if (empty(webhookSecret) || rawBody == null || empty(signature)) {
            return false;
        }
        return same(hmacSha256Hex(webhookSecret, rawBody), signature.trim());
    }

    /**
     * Constant time (MessageDigest.isEqual does not stop at the first different byte). Lower case with Locale.ROOT, so
     * the server's language can never change what matches.
     */
    private static boolean same(String expected, String given) {
        return MessageDigest.isEqual(expected.getBytes(StandardCharsets.UTF_8),
                given.toLowerCase(Locale.ROOT).getBytes(StandardCharsets.UTF_8));
    }

    private static boolean empty(String s) {
        return s == null || s.isBlank();
    }
}
