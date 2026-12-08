package in.fonzkart.backend.invoice;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import in.fonzkart.backend.auth.config.AuthProperties;
import in.fonzkart.backend.invoice.InvoiceSettings.Issuer;
import in.fonzkart.backend.invoice.InvoiceSettings.PartnerBusiness;
import in.fonzkart.backend.order.entity.CustomerOrder;
import in.fonzkart.backend.order.repository.CustomerOrderRepository;
import in.fonzkart.backend.order.rules.OrderJson;
import in.fonzkart.backend.order.rules.OrderStatus;
import in.fonzkart.backend.order.service.OrderAccess;
import in.fonzkart.backend.partnercategory.PartnerCategories;
import in.fonzkart.backend.shared.id.Cuid;
import in.fonzkart.backend.shared.mail.MailService;
import in.fonzkart.backend.shared.time.JsDates;
import in.fonzkart.backend.user.entity.User;
import in.fonzkart.backend.user.repository.UserRepository;
import in.fonzkart.backend.user.service.AccountDeletionService;
import in.fonzkart.backend.wallet.CustomerPayoutService;
import java.security.SecureRandom;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneId;
import java.time.ZoneOffset;
import java.time.ZonedDateTime;
import java.time.format.DateTimeFormatter;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.dao.DuplicateKeyException;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Pickup invoices. When a device is picked up the order gets one invoice: the customer sold it (seller), the order's
 * partner bought it (buyer), issued through Fonzkart. The customer's copy is their sale invoice, the partner's copy
 * their purchase invoice; both have the same number. Numbers run per financial year without gaps: FZ + "2627" (April
 * 2026 to March 2027) + six digits.
 * <p>
 * What the invoice says is frozen when it is issued ({@code data}), so a later edit of the order, the partner or the
 * company details never changes an invoice already given out. Only the payment's status is read live, so a copy
 * downloaded after the customer was paid says so. Orders picked up before invoices existed get theirs when someone
 * first asks for it.
 */
@Service
public class InvoiceService {

    private static final Logger LOG = LoggerFactory.getLogger(InvoiceService.class);
    public static final ZoneId IST = ZoneId.of("Asia/Kolkata");
    private static final DateTimeFormatter DAY = DateTimeFormatter.ofPattern("dd MMM yyyy", Locale.ENGLISH);
    private static final SecureRandom RANDOM = new SecureRandom();

    public static final String CUSTOMER = "customer";
    public static final String PARTNER = "partner";

    public record Invoice(String id, String orderId, String number, String token, String fy, ObjectNode data,
                          LocalDateTime issuedAt, LocalDateTime emailedAt) {
    }

    /** The payment as it stands now: paid (with reference and date) or still being processed. */
    public record Payment(String methodLabel, String destination, boolean paid, String statusLabel, String reference,
                          String paidOn) {
    }

    private final JdbcTemplate jdbc;
    private final TransactionTemplate tx;
    private final CustomerOrderRepository orders;
    private final UserRepository users;
    private final OrderJson json;
    private final ObjectMapper mapper;
    private final InvoiceSettings settings;
    private final MailService mail;
    private final String appUrl;

    public InvoiceService(JdbcTemplate jdbc, TransactionTemplate tx, CustomerOrderRepository orders,
                          UserRepository users, OrderJson json, ObjectMapper mapper, InvoiceSettings settings,
                          MailService mail, AuthProperties auth) {
        this.jdbc = jdbc;
        this.tx = tx;
        this.orders = orders;
        this.users = users;
        this.json = json;
        this.mapper = mapper;
        this.settings = settings;
        this.mail = mail;
        String url = auth.appUrl() == null || auth.appUrl().isBlank() ? "https://www.fonzkart.in" : auth.appUrl().trim();
        this.appUrl = url.endsWith("/") ? url.substring(0, url.length() - 1) : url;
    }

    // ------------------------------------------------------------------------------------------------ reading

    public Optional<Invoice> byOrder(String orderId) {
        return one("\"orderId\" = ?", orderId);
    }

    public Optional<Invoice> byToken(String token) {
        if (token == null || !token.matches("[A-Za-z0-9_-]{20,64}")) {
            return Optional.empty();
        }
        return one("token = ?", token);
    }

    public Optional<CustomerOrder> orderOf(Invoice invoice) {
        return orders.findById(invoice.orderId());
    }

    // ------------------------------------------------------------------------------------------------ issuing

    /** The order's invoice, issued now when it has none. Only once the device is picked up. */
    public Invoice issue(CustomerOrder order) {
        if (!OrderStatus.isPickedUpOrLater(order.getStatus())) {
            throw OrderAccess.invalid("Invalid: The invoice is ready once the device is picked up");
        }
        Optional<Invoice> existing = byOrder(order.getId());
        if (existing.isPresent()) {
            return existing.get();
        }
        ObjectNode data = snapshot(order);
        LocalDateTime now = JsDates.nowUtc();
        String fy = financialYear(now);
        String id = Cuid.next();
        String token = newToken();
        try {
            return tx.execute(s -> {
                Integer seq = jdbc.queryForObject("INSERT INTO \"InvoiceCounter\" (fy, last) VALUES (?, 1) "
                        + "ON CONFLICT (fy) DO UPDATE SET last = \"InvoiceCounter\".last + 1 RETURNING last", Integer.class, fy);
                String number = "FZ" + fy + String.format("%06d", seq);
                data.put("number", number);
                data.put("issuedAt", JsDates.toIsoString(now));
                jdbc.update("INSERT INTO \"Invoice\" (id, \"orderId\", number, token, fy, data, \"issuedAt\") VALUES (?, ?, ?, ?, ?, ?, ?)",
                        id, order.getId(), number, token, fy, json.stringify(data), now);
                return new Invoice(id, order.getId(), number, token, fy, data, now, null);
            });
        } catch (DuplicateKeyException e) {
            // Issued at the same moment by another request: that one stands (this number was rolled back with it).
            return byOrder(order.getId()).orElseThrow(() -> e);
        }
    }

    /**
     * After a pickup: issue the invoice and email the customer and the partner a link to their copy (once). Never
     * throws: a pickup is never undone by its invoice, and the invoice can still be issued on demand later.
     */
    public void afterPickup(String orderId) {
        try {
            CustomerOrder order = orders.findById(orderId).orElse(null);
            if (order == null || !OrderStatus.isPickedUpOrLater(order.getStatus())) {
                return;
            }
            Invoice invoice = issue(order);
            int claimed = jdbc.update("UPDATE \"Invoice\" SET \"emailedAt\" = ? WHERE id = ? AND \"emailedAt\" IS NULL",
                    JsDates.nowUtc(), invoice.id());
            if (claimed == 0) {
                return;
            }
            ObjectNode d = invoice.data();
            String device = d.path("item").path("description").asText(order.getDevice());
            String amount = "₹" + IndianNumbers.amount(d.path("amount").asLong()).replace(".00", "");
            String orderNo = d.path("orderRef").isTextual() ? d.get("orderRef").asText() : "#" + d.path("orderNumber").asText("");

            users.findById(order.getUserId()).map(User::getEmail).filter(InvoiceService::mailable).ifPresent(to ->
                    mail.sendSystemEmailAsync(to, "Your sale invoice " + invoice.number() + " · " + device,
                            emailHtml("Your sale invoice is ready",
                                    "Hi " + firstName(d.path("seller").path("name").asText("")) + ", your " + esc(device)
                                            + " was picked up and sold for <b>" + amount + "</b>. Your invoice <b>" + invoice.number() + "</b> is ready.",
                                    links(invoice, CUSTOMER))));

            if (order.getPartnerId() != null && !order.getPartnerId().isEmpty()) {
                users.findById(order.getPartnerId()).map(User::getEmail).filter(InvoiceService::mailable).ifPresent(to ->
                        mail.sendSystemEmailAsync(to, "Purchase invoice " + invoice.number() + " · Order " + orderNo,
                                emailHtml("Purchase invoice " + invoice.number(),
                                        esc(device) + " was picked up for <b>" + amount + "</b> (order " + orderNo
                                                + "). Your purchase invoice is ready.",
                                        links(invoice, PARTNER))));
            }
        } catch (RuntimeException e) {
            LOG.warn("[invoice] order {}: the invoice could not be issued or emailed: {}", orderId, e.getMessage());
        }
    }

    // ------------------------------------------------------------------------------------------------ views

    /** The links of one copy: the invoice's page and its PDF. */
    public Map<String, String> links(Invoice invoice, String copy) {
        Map<String, String> m = new LinkedHashMap<>();
        m.put("url", appUrl + "/invoice/" + invoice.token() + "?copy=" + copy);
        m.put("pdfUrl", appUrl + "/invoice/" + invoice.token() + "/pdf?copy=" + copy);
        return m;
    }

    /** The QR code's link: the invoice's page, which shows that it is genuine. */
    public String verifyUrl(Invoice invoice) {
        return appUrl + "/invoice/" + invoice.token();
    }

    /** What the apps get for an order: the number and the links of the caller's copy. */
    public Map<String, Object> forOrder(CustomerOrder order, String copy) {
        Invoice invoice = issue(order);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("number", invoice.number());
        m.put("issuedAt", JsDates.toIsoString(invoice.issuedAt()));
        m.put("copy", copy);
        m.put("token", invoice.token());
        m.putAll(links(invoice, copy));
        return m;
    }

    /**
     * The invoice's page on the website (anyone with its link or QR code): enough to see that it is genuine. The
     * seller's name is shortened ("Rahul S."); the PDF has the rest.
     */
    public Map<String, Object> publicSummary(Invoice invoice) {
        ObjectNode d = invoice.data();
        Payment payment = payment(invoice);
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("number", invoice.number());
        m.put("issuedAt", JsDates.toIsoString(invoice.issuedAt()));
        m.put("issuedOn", day(invoice.issuedAt()));
        m.put("saleDate", d.path("saleDate").asText(""));
        m.put("orderNumber", d.path("orderNumber").isNumber() ? d.get("orderNumber").asInt() : null);
        m.put("orderRef", d.path("orderRef").isTextual() ? d.get("orderRef").asText() : null);
        m.put("device", d.path("item").path("description").asText(""));
        m.put("category", d.path("item").path("category").asText(""));
        m.put("amount", d.path("amount").asLong());
        m.put("amountWords", IndianNumbers.words(d.path("amount").asLong()));
        m.put("seller", shortName(d.path("seller").path("name").asText("")));
        m.put("buyer", d.path("buyer").path("name").asText(""));
        m.put("issuer", d.path("issuer").path("legalName").asText(""));
        m.put("tradeName", d.path("issuer").path("tradeName").asText("Fonzkart"));
        Map<String, Object> pay = new LinkedHashMap<>();
        pay.put("method", payment.methodLabel());
        pay.put("paid", payment.paid());
        pay.put("status", payment.statusLabel());
        pay.put("paidOn", payment.paidOn());
        m.put("payment", pay);
        return m;
    }

    /** The payment as the order records it now (answers.payout), with the method frozen in the invoice. */
    public Payment payment(Invoice invoice) {
        ObjectNode d = invoice.data();
        String methodLabel = d.path("payment").path("methodLabel").asText("Paid in person");
        String destination = d.path("payment").path("destination").asText("");
        ObjectNode answers = orderOf(invoice).map(o -> json.parseAnswers(o.getAnswers())).orElse(null);
        JsonNode payout = answers == null ? null : answers.get("payout");
        if (payout == null || !payout.isObject()) {
            return new Payment(methodLabel, destination, false, "Being processed", "", "");
        }
        boolean paid = "paid".equals(payout.path("status").asText(""));
        String reference = payout.path("reference").isTextual() ? payout.get("reference").asText() : "";
        String paidOn = "";
        if (payout.path("paidAt").isTextual()) {
            try {
                paidOn = DAY.format(Instant.parse(payout.get("paidAt").asText()).atZone(IST));
            } catch (RuntimeException e) {
                paidOn = "";
            }
        }
        return new Payment(methodLabel, destination, paid, paid ? "Paid" : "Being processed", reference, paidOn);
    }

    // ------------------------------------------------------------------------------------------------ snapshot

    /** What the invoice says, read from the order, its customer and partner, and the company details. */
    ObjectNode snapshot(CustomerOrder order) {
        ObjectNode answers = json.parseAnswers(order.getAnswers());
        JsonNode rider;
        try {
            rider = json.parse(order.getRiderAnswers());
        } catch (IllegalStateException e) {
            rider = null;
        }
        User customer = users.findById(order.getUserId()).orElse(null);
        String partnerId = order.getPartnerId();
        User partner = partnerId == null || partnerId.isEmpty() ? null : users.findById(partnerId).orElse(null);
        Issuer issuer = settings.issuer();

        ObjectNode d = mapper.createObjectNode();
        d.put("orderId", order.getId());
        if (order.orderNumberValue() != null) {
            d.put("orderNumber", order.orderNumberValue());
            d.put("orderRef", order.ref()); // staff ID, shown on the partner's copy only
        }
        d.put("saleDate", saleDate(order, rider));
        d.set("issuer", mapper.valueToTree(issuer));

        ObjectNode seller = d.putObject("seller");
        seller.put("name", customer == null || blank(customer.getName()) ? "Customer" : customer.getName().trim());
        String phone = digits(text(answers.get("phone")));
        seller.put("phone", !phone.isEmpty() ? phone : digits(customer == null ? null : customer.getPhone()));
        seller.put("address", nz(order.getAddress()));
        seller.put("pincode", nz(order.getPincode()));

        ObjectNode buyer = d.putObject("buyer");
        if (partner != null) {
            PartnerBusiness business = settings.partner(partner.getId());
            String name = blank(business.businessName()) ? nz(partner.getName()) : business.businessName();
            buyer.put("name", blank(name) ? "Fonzkart partner" : name);
            buyer.put("contactName", blank(business.businessName()) ? "" : nz(partner.getName()));
            buyer.put("gstin", business.gstin());
            buyer.put("address", business.address());
            buyer.put("state", business.state());
            buyer.put("phone", digits(partner.getPhone()));
            buyer.put("email", nz(partner.getEmail()));
            buyer.put("platform", false);
        } else {
            // No partner took the order: Fonzkart itself bought the device.
            buyer.put("name", issuer.legalName());
            buyer.put("contactName", issuer.tradeName());
            buyer.put("gstin", issuer.gstin());
            buyer.put("address", issuer.officeAddress());
            buyer.put("state", issuer.state());
            buyer.put("phone", issuer.phone());
            buyer.put("email", issuer.email());
            buyer.put("platform", true);
        }

        String category = PartnerCategories.ofOrderAnswers(order.getAnswers());
        if (category == null) {
            category = "smartphone"; // orders from before categories were recorded were all phones
        }
        ObjectNode item = d.putObject("item");
        item.put("description", nz(order.getDevice()));
        item.put("category", categoryLabel(category));
        item.put("hsn", hsn(category));
        item.put("imei", rider == null ? "" : digits(text(rider.get("imei"))));
        item.put("imei2", rider == null ? "" : digits(text(rider.get("imei2"))));
        // Laptops and other devices without an IMEI: the serial number the executive read off the label.
        item.put("serial", rider == null ? "" : serialNumber(text(rider.get("serial"))));

        d.put("amount", (long) order.getPrice());

        String method = text(answers.get("paymentMethod"));
        ObjectNode payment = d.putObject("payment");
        payment.put("method", method == null ? "" : method);
        payment.put("methodLabel", methodLabel(method));
        String destination = "";
        if ("upi".equals(method) || "bank_transfer".equals(method)) {
            destination = CustomerPayoutService.destinationOf(answers).masked();
        } else if (method != null && method.endsWith("_voucher")) {
            destination = "E-gift card sent to the seller";
        } else {
            destination = "Paid to the seller at pickup";
        }
        payment.put("destination", destination);
        return d;
    }

    /** One device of a category: "Smartphone", "Smartwatch", "Smart TV". */
    static String categoryLabel(String category) {
        return switch (category) {
            case "tablet" -> "Tablet";
            case "laptop" -> "Laptop";
            case "desktop" -> "Desktop computer";
            case "watch" -> "Smartwatch";
            case "earbuds" -> "Earbuds";
            case "camera" -> "Camera";
            case "smarttv" -> "Smart TV";
            case "console" -> "Gaming console";
            default -> "Smartphone";
        };
    }

    /** HSN codes of the devices Fonzkart buys (Customs Tariff, used on GST invoices). */
    static String hsn(String category) {
        return switch (category) {
            case "tablet", "laptop" -> "8471 30";
            case "desktop" -> "8471 50";
            case "watch" -> "8517 62";
            case "earbuds" -> "8518 30";
            case "camera" -> "8525 89";
            case "smarttv" -> "8528 72";
            case "console" -> "9504 50";
            default -> "8517 13";
        };
    }

    /** The customer's payment choice as customers see it (never "cash": paid in person). */
    static String methodLabel(String method) {
        if (method == null) {
            return "Paid in person";
        }
        return switch (method) {
            case "upi" -> "UPI";
            case "bank_transfer" -> "Bank transfer";
            case "amazon_voucher" -> "Amazon gift card";
            case "flipkart_voucher" -> "Flipkart gift card";
            default -> "Paid in person";
        };
    }

    // ------------------------------------------------------------------------------------------------ helpers

    /** "2627" for 1 April 2026 to 31 March 2027, by the date in India. */
    static String financialYear(LocalDateTime utc) {
        ZonedDateTime ist = utc.atZone(ZoneOffset.UTC).withZoneSameInstant(IST);
        int start = ist.getMonthValue() >= 4 ? ist.getYear() : ist.getYear() - 1;
        return String.format("%02d%02d", start % 100, (start + 1) % 100);
    }

    /** "07 Dec 2026", the date in India. */
    public static String day(LocalDateTime utc) {
        return utc == null ? "" : DAY.format(utc.atZone(ZoneOffset.UTC).withZoneSameInstant(IST));
    }

    /** When the device was checked at pickup (the executive's verifiedAt), else the order's last change. */
    private static String saleDate(CustomerOrder order, JsonNode rider) {
        if (rider != null && rider.path("verifiedAt").isTextual()) {
            try {
                return JsDates.toIsoString(Instant.parse(rider.get("verifiedAt").asText()));
            } catch (RuntimeException e) {
                // fall through
            }
        }
        LocalDateTime at = order.getUpdatedAt() != null ? order.getUpdatedAt() : JsDates.nowUtc();
        return JsDates.toIsoString(at);
    }

    private static String newToken() {
        byte[] bytes = new byte[24];
        RANDOM.nextBytes(bytes);
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private Optional<Invoice> one(String where, String value) {
        if (value == null || value.isEmpty()) {
            return Optional.empty();
        }
        List<Invoice> found = jdbc.query("SELECT id, \"orderId\", number, token, fy, data, \"issuedAt\", \"emailedAt\" "
                + "FROM \"Invoice\" WHERE " + where, this::row, value);
        return found.stream().findFirst();
    }

    private Invoice row(ResultSet rs, int i) throws SQLException {
        JsonNode data = json.parse(rs.getString("data"));
        return new Invoice(rs.getString("id"), rs.getString("orderId"), rs.getString("number"), rs.getString("token"),
                rs.getString("fy"), data != null && data.isObject() ? (ObjectNode) data : mapper.createObjectNode(),
                local(rs.getTimestamp("issuedAt")), local(rs.getTimestamp("emailedAt")));
    }

    private static LocalDateTime local(Timestamp t) {
        return t == null ? null : t.toLocalDateTime();
    }

    private static boolean mailable(String email) {
        return email != null && email.contains("@") && !email.endsWith(AccountDeletionService.DELETED_EMAIL_DOMAIN);
    }

    private static String text(JsonNode v) {
        return v != null && v.isTextual() ? v.asText() : null;
    }

    private static String digits(String s) {
        return s == null ? "" : s.replaceAll("\\D", "");
    }

    /** Letters and digits only, upper case, at most 30 (as the apps' cleanSerial). */
    static String serialNumber(String s) {
        String clean = s == null ? "" : s.replaceAll("[^0-9A-Za-z]", "").toUpperCase(Locale.ROOT);
        return clean.length() > 30 ? clean.substring(0, 30) : clean;
    }

    private static boolean blank(String s) {
        return s == null || s.isBlank();
    }

    private static String nz(String s) {
        return s == null ? "" : s.trim();
    }

    private static String firstName(String name) {
        String n = name.trim();
        int space = n.indexOf(' ');
        return esc(space < 0 ? n : n.substring(0, space));
    }

    /** "Rahul Sharma" → "Rahul S." */
    static String shortName(String name) {
        String[] parts = name.trim().split("\\s+");
        if (parts.length < 2) {
            return name.trim();
        }
        return parts[0] + " " + parts[parts.length - 1].charAt(0) + ".";
    }

    static String esc(String s) {
        return s == null ? "" : s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;");
    }

    private static String emailHtml(String title, String message, Map<String, String> links) {
        return "<div style=\"font-family: Arial, Helvetica, sans-serif; max-width: 560px; margin: auto; padding: 24px; "
                + "border: 1px solid #e5e7eb; border-radius: 16px; color: #111827;\">"
                + "<div style=\"font-size: 20px; font-weight: 800; letter-spacing: -0.3px;\">Fonz<span style=\"color: #16a34a;\">kart</span></div>"
                + "<h2 style=\"font-size: 20px; margin: 18px 0 8px;\">" + esc(title) + "</h2>"
                + "<p style=\"font-size: 15px; line-height: 1.55; color: #374151; margin: 0 0 20px;\">" + message + "</p>"
                + "<a href=\"" + esc(links.get("pdfUrl")) + "\" style=\"display: inline-block; background: #16a34a; color: #ffffff; "
                + "padding: 12px 22px; border-radius: 10px; text-decoration: none; font-weight: 700;\">Download invoice (PDF)</a>"
                + "<p style=\"font-size: 13px; color: #6b7280; margin: 18px 0 0;\">Or <a href=\"" + esc(links.get("url"))
                + "\" style=\"color: #16a34a;\">view it online</a>. Keep this email: the link always opens your invoice.</p>"
                + "</div>";
    }
}
