package in.fonzkart.backend.order.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import com.fasterxml.jackson.databind.node.ObjectNode;
import in.fonzkart.backend.auth.config.AuthProperties;
import in.fonzkart.backend.auth.rules.OneTimePasswords;
import in.fonzkart.backend.catalog.dto.VariantWithModelDto;
import in.fonzkart.backend.order.entity.CustomerOrder;
import in.fonzkart.backend.pricing.service.PricingService;
import in.fonzkart.backend.shared.mail.MailService;
import in.fonzkart.backend.shared.time.JsDates;
import in.fonzkart.backend.user.entity.User;
import in.fonzkart.backend.user.repository.UserRepository;
import in.fonzkart.backend.user.service.AccountDeletionService;
import java.nio.charset.StandardCharsets;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.Duration;
import java.time.Instant;
import java.util.Base64;
import java.util.Optional;
import java.util.OptionalLong;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.stereotype.Service;
import org.springframework.web.util.HtmlUtils;

/**
 * The customer's code that accepts a changed price at pickup. When the device check ends at a price other than the
 * quote (the system's price for the checked answers, or a price a partner or admin approved), the customer gets an
 * email with the new price in large bold type and a 6-digit code. Sharing the code with the executive accepts the
 * price: the executive types it in the Partner app and the pickup completes. Without the code the device stays with
 * the customer.
 * <p>
 * Kept in the order's answers under {@link #KEY}: the price, the quote, when it was sent and a keyed hash of the code
 * bound to the order and the price ({@code codeMac}). Staff who can read the order cannot work the code out from it,
 * and a code sent for one price does not accept another.
 * <p>
 * The partner's payment code works the same way ({@link #PAYMENT_KEY}): when the partner wallet pays the customer, the
 * partner (the wallet's owner) gets the amount and a code by email; the executive enters it and only then is the wallet
 * debited and the customer paid. Its hash is kept apart from the customer's ("pay|"), so one code never opens the other.
 */
@Service
public class PriceCodes {

    public static final String KEY = "priceConfirm";
    /** The partner's code that lets the wallet pay the customer. */
    public static final String PAYMENT_KEY = "paymentConfirm";
    /** How long a code works; the executive can send a new one. */
    static final Duration VALIDITY = Duration.ofMinutes(30);
    static final int MAX_ATTEMPTS = 5;
    static final int MAX_SENDS = 5;

    private static final Logger log = LoggerFactory.getLogger(PriceCodes.class);
    private static final JsonNodeFactory F = JsonNodeFactory.instance;

    private final CustomerOrderService catalog;
    private final PricingService pricing;
    private final UserRepository users;
    private final MailService mail;
    private final byte[] key;

    public PriceCodes(CustomerOrderService catalog, PricingService pricing, UserRepository users, MailService mail,
                      AuthProperties auth) {
        this.catalog = catalog;
        this.pricing = pricing;
        this.users = users;
        this.mail = mail;
        this.key = keyFrom(auth == null ? null : auth.secret());
    }

    /** A code made by {@link #issue}: what the order keeps, and whether the customer's email went out. */
    public record Issued(ObjectNode confirm, boolean emailed) {
    }

    // ------------------------------------------------------------------------------------------ the system's price

    /**
     * The system's price at pickup for these answers: the device's price sheet, with the warranty value taken off
     * when the original GST bill is not ticked (as the Partner app's check shows it). Empty for a device the catalog
     * does not know; such a changed price then needs approval.
     */
    public OptionalLong systemPrice(CustomerOrder order, ObjectNode answers) {
        String[] device = splitDevice(order.getDevice());
        if (device == null) {
            return OptionalLong.empty();
        }
        try {
            Optional<VariantWithModelDto> variant = catalog.findDevice(device[0], device[1]);
            return variant.isEmpty() ? OptionalLong.empty()
                    : OptionalLong.of(pricing.quote(variant.get(), withBillRule(answers)).price());
        } catch (RuntimeException e) {
            log.warn("[price code] no system price for order {}: {}", order.getId(), e.getMessage());
            return OptionalLong.empty();
        }
    }

    /** "Oppo Find X9 Pro (16 GB/512 GB)" → ["Oppo Find X9 Pro", "16 GB/512 GB"]; null without a variant. */
    static String[] splitDevice(String device) {
        if (device == null) {
            return null;
        }
        String d = device.trim();
        int open = d.lastIndexOf(" (");
        if (open <= 0 || !d.endsWith(")")) {
            return null;
        }
        String model = d.substring(0, open).trim();
        String variant = d.substring(open + 2, d.length() - 1).trim();
        return model.isEmpty() || variant.isEmpty() ? null : new String[] {model, variant};
    }

    /** No original GST bill ticked under accessories: the device age counts as out of warranty (core withBillRule). */
    static ObjectNode withBillRule(ObjectNode answers) {
        JsonNode owned = answers.get("accessories");
        boolean bill = false;
        if (owned != null && owned.isArray()) {
            for (JsonNode item : owned) {
                bill |= item.isTextual() && "bill".equals(item.asText());
            }
        }
        if (bill || !answers.has("warranty")) {
            return answers;
        }
        ObjectNode copy = answers.deepCopy();
        copy.put("warranty", "no");
        return copy;
    }

    // ------------------------------------------------------------------------------------------ the code

    /** Whether the customer of this order can be emailed a code. */
    public boolean canEmail(CustomerOrder order) {
        return emailOf(order).isPresent();
    }

    /** A new code for {@code price}: emailed to the customer now. {@code sends} counts the codes sent for this check. */
    public Issued issue(CustomerOrder order, long price, long quoted, int sends) {
        String code = OneTimePasswords.generate();
        ObjectNode confirm = pendingNode(price, sends, mac(order.getId(), price, code));
        confirm.put("quotedPrice", quoted);
        Optional<String> email = emailOf(order);
        email.ifPresent(e -> confirm.put("sentTo", mask(e)));
        boolean emailed = email.isPresent()
                && mail.sendSystemEmail(email.get(), subject(order, price), html(order, price, quoted, code));
        confirm.put("emailed", emailed);
        return new Issued(confirm, emailed);
    }

    /** Whether the partner of this order (the wallet's owner) can be emailed a payment code. */
    public boolean canEmailPartner(CustomerOrder order) {
        return partnerEmailOf(order).isPresent();
    }

    /**
     * A new payment code for paying the customer {@code price} from the partner's wallet: emailed to the partner now.
     *
     * @param executive   who is paying (named in the email)
     * @param destination where the money goes, masked ("UPI cu***@okaxis")
     */
    public Issued issuePayment(CustomerOrder order, long price, int sends, String executive, String destination) {
        String code = OneTimePasswords.generate();
        ObjectNode confirm = pendingNode(price, sends, paymentMac(order.getId(), price, code));
        Optional<String> email = partnerEmailOf(order);
        email.ifPresent(e -> confirm.put("sentTo", mask(e)));
        boolean emailed = email.isPresent() && mail.sendSystemEmail(email.get(), paymentSubject(order, price),
                paymentHtml(order, price, code, executive, destination));
        confirm.put("emailed", emailed);
        return new Issued(confirm, emailed);
    }

    private static ObjectNode pendingNode(long price, int sends, String codeMac) {
        Instant now = Instant.now();
        ObjectNode confirm = F.objectNode();
        confirm.put("status", "pending");
        confirm.put("price", price);
        confirm.put("sentAt", JsDates.toIsoString(now));
        confirm.put("expiresAt", JsDates.toIsoString(now.plus(VALIDITY)));
        confirm.put("attempts", 0);
        confirm.put("sends", sends);
        confirm.put("codeMac", codeMac);
        return confirm;
    }

    /** The pending code of these answers, or null. */
    public static ObjectNode pending(ObjectNode answers) {
        return pending(answers, KEY);
    }

    /** The pending payment code of these answers, or null. */
    public static ObjectNode pendingPayment(ObjectNode answers) {
        return pending(answers, PAYMENT_KEY);
    }

    /** Whether the partner approved paying exactly {@code price} (their code was entered for it). */
    public static boolean paymentApproved(ObjectNode answers, long price) {
        JsonNode c = answers.get(PAYMENT_KEY);
        return c != null && c.isObject() && "confirmed".equals(c.path("status").asText()) && c.path("price").asLong() == price;
    }

    private static ObjectNode pending(ObjectNode answers, String key) {
        JsonNode c = answers.get(key);
        return c != null && c.isObject() && "pending".equals(c.path("status").asText()) ? (ObjectNode) c.deepCopy() : null;
    }

    public static boolean expired(ObjectNode confirm) {
        try {
            return Instant.now().isAfter(Instant.parse(confirm.path("expiresAt").asText("")));
        } catch (RuntimeException e) {
            return true;
        }
    }

    /** Whether {@code code} is the one sent for this order and price. */
    public boolean matches(String orderId, ObjectNode confirm, String code) {
        String digits = code == null ? "" : code.replaceAll("\\D", "");
        if (digits.length() != 6) {
            return false;
        }
        byte[] expected = confirm.path("codeMac").asText("").getBytes(StandardCharsets.US_ASCII);
        byte[] given = mac(orderId, confirm.path("price").asLong(), digits).getBytes(StandardCharsets.US_ASCII);
        return expected.length > 0 && MessageDigest.isEqual(expected, given);
    }

    /** Whether {@code code} is the partner's payment code sent for this order and price. */
    public boolean matchesPayment(String orderId, ObjectNode confirm, String code) {
        String digits = code == null ? "" : code.replaceAll("\\D", "");
        if (digits.length() != 6) {
            return false;
        }
        byte[] expected = confirm.path("codeMac").asText("").getBytes(StandardCharsets.US_ASCII);
        byte[] given = paymentMac(orderId, confirm.path("price").asLong(), digits).getBytes(StandardCharsets.US_ASCII);
        return expected.length > 0 && MessageDigest.isEqual(expected, given);
    }

    String mac(String orderId, long price, String code) {
        return hmac(orderId + "|" + price + "|" + code);
    }

    String paymentMac(String orderId, long price, String code) {
        return hmac("pay|" + orderId + "|" + price + "|" + code);
    }

    private String hmac(String message) {
        try {
            Mac h = Mac.getInstance("HmacSHA256");
            h.init(new SecretKeySpec(key, "HmacSHA256"));
            byte[] out = h.doFinal(message.getBytes(StandardCharsets.UTF_8));
            return Base64.getUrlEncoder().withoutPadding().encodeToString(out);
        } catch (Exception e) {
            throw new IllegalStateException("HmacSHA256 unavailable", e);
        }
    }

    /** The server's secret, hashed for this use; without one (local runs) a random key, so codes end at a restart. */
    private static byte[] keyFrom(String secret) {
        try {
            if (secret == null || secret.isBlank()) {
                byte[] random = new byte[32];
                new SecureRandom().nextBytes(random);
                return random;
            }
            return MessageDigest.getInstance("SHA-256").digest(("price-code:" + secret).getBytes(StandardCharsets.UTF_8));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    // ------------------------------------------------------------------------------------------ the email

    private Optional<String> emailOf(CustomerOrder order) {
        if (order.getUserId() == null) {
            return Optional.empty();
        }
        return users.findById(order.getUserId()).map(User::getEmail)
                .filter(e -> e != null && e.contains("@") && !e.endsWith(AccountDeletionService.DELETED_EMAIL_DOMAIN));
    }

    private Optional<String> partnerEmailOf(CustomerOrder order) {
        if (order.getPartnerId() == null || order.getPartnerId().isBlank()) {
            return Optional.empty();
        }
        return users.findById(order.getPartnerId()).map(User::getEmail)
                .filter(e -> e != null && e.contains("@") && !e.endsWith(AccountDeletionService.DELETED_EMAIL_DOMAIN));
    }

    /** "h***@gmail.com": enough for the executive to tell the customer where to look. */
    static String mask(String email) {
        int at = email.indexOf('@');
        return at <= 0 ? "your email" : email.charAt(0) + "***" + email.substring(at);
    }

    private static String deviceOf(CustomerOrder order) {
        String[] split = splitDevice(order.getDevice());
        return split != null ? split[0] : order.getDevice() == null ? "device" : order.getDevice().trim();
    }

    private static String subject(CustomerOrder order, long price) {
        return "Confirm your price: " + OrderWorkflow.rupees(price) + " for your " + deviceOf(order);
    }

    private static String paymentSubject(CustomerOrder order, long price) {
        return "Payment code: " + OrderWorkflow.rupees(price) + " for order " + order.ref();
    }

    /** The partner's email: the amount large and bold, who pays and where the money goes, and the code. */
    static String paymentHtml(CustomerOrder order, long price, String code, String executive, String destination) {
        String device = HtmlUtils.htmlEscape(deviceOf(order));
        String who = HtmlUtils.htmlEscape(executive == null || executive.isBlank() ? "Your executive" : executive);
        String to = destination == null || destination.isBlank() ? ""
                : "<p style=\"margin:0 0 20px;color:#64748b;font-size:15px\">Paid to the customer's " + HtmlUtils.htmlEscape(destination) + ".</p>";
        return """
                <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #0f172a;">
                  <h2 style="margin: 0 0 8px; color: #0f2742;">Approve the payment for order %s</h2>
                  <p style="margin: 0 0 16px; font-size: 15px;">%s is collecting the %s and paying the customer from your Fonzkart wallet:</p>
                  <div style="font-size: 44px; line-height: 1.1; font-weight: 800; color: #059669; margin: 0 0 8px;">%s</div>
                  %s
                  <p style="margin: 0 0 8px; font-size: 15px;"><b>To approve it</b>, share this code with %s:</p>
                  <div style="background-color: #f4f4f4; padding: 16px; text-align: center; font-size: 30px; font-weight: bold; letter-spacing: 8px; border-radius: 6px; margin: 0 0 16px;">%s</div>
                  <p style="color: #64748b; font-size: 13px; margin: 0;">The code works for 30 minutes. Share it only with your own executive. Without it nothing is paid from your wallet.</p>
                </div>
                """.formatted(HtmlUtils.htmlEscape(order.ref()), who, device, OrderWorkflow.rupees(price), to, who, code);
    }

    static String html(CustomerOrder order, long price, long quoted, String code) {
        String device = HtmlUtils.htmlEscape(deviceOf(order));
        String quote = quoted != price
                ? "<p style=\"margin:0 0 20px;color:#64748b;font-size:15px\">Your quote was " + OrderWorkflow.rupees(quoted)
                        + ". The price changed after the check of your device.</p>"
                : "";
        return """
                <div style="font-family: Arial, sans-serif; max-width: 560px; margin: 0 auto; padding: 24px; color: #0f172a;">
                  <h2 style="margin: 0 0 8px; color: #0f2742;">Confirm the price for your %s</h2>
                  <p style="margin: 0 0 16px; font-size: 15px;">Our executive has checked your %s. The final price is:</p>
                  <div style="font-size: 44px; line-height: 1.1; font-weight: 800; color: #059669; margin: 0 0 8px;">%s</div>
                  %s
                  <p style="margin: 0 0 8px; font-size: 15px;"><b>If you accept this price</b>, share this code with the Fonzkart executive:</p>
                  <div style="background-color: #f4f4f4; padding: 16px; text-align: center; font-size: 30px; font-weight: bold; letter-spacing: 8px; border-radius: 6px; margin: 0 0 16px;">%s</div>
                  <p style="color: #64748b; font-size: 13px; margin: 0;">The code works for 30 minutes. Share it only with the executive at your door, and only if you accept the price. If you don't, don't share it: the device stays with you.</p>
                </div>
                """.formatted(device, device, OrderWorkflow.rupees(price), quote, code);
    }
}
