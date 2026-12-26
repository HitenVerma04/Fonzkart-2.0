package in.fonzkart.backend.wallet;

import com.fasterxml.jackson.databind.JsonNode;
import in.fonzkart.backend.auth.session.SessionService;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestHeader;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Partner wallet endpoints.
 * <pre>
 *   Partner (PARTNER role)   GET  /api/wallet                      balance, holds, history, top-ups, payouts
 *                            POST /api/wallet/topups {amount}       start a top-up (→ checkoutUrl)
 *                            GET  /api/wallet/topups/{id}           one of my top-ups
 *   Checkout page (public)   GET  /api/wallet/topups/{id}/checkout  what Razorpay Checkout needs
 *                            POST /api/wallet/topups/verify         Checkout's result (signature-checked)
 *   Razorpay (public)        POST /api/wallet/razorpay/webhook      signature-checked, each event applied once
 *   Admins                   GET  /api/staff/wallets                every partner's balance
 *                            GET  /api/staff/wallets/{partnerId}    one wallet
 *                            POST /api/staff/wallets/{partnerId}/instant-pay {on}
 *                            POST /api/staff/wallets/{partnerId}/adjust {amount, note}
 *                            GET  /api/staff/wallets/payouts?status=open|paid|all|review
 *                            POST /api/staff/wallets/payouts/{id}/paid {reference}
 *                            POST /api/staff/wallets/payouts/{id}/retry
 *                            GET  /api/staff/wallets/webhook-events?status=open|retry|dead
 *                            POST /api/staff/wallets/webhook-events/{eventId}/retry
 *                            POST /api/staff/wallets/webhook-events/{eventId}/dismiss
 * </pre>
 */
@RestController
public class WalletController {

    private final WalletService wallets;
    private final WalletTopUpService topUps;
    private final RazorpayWebhookService webhooks;
    private final SessionService sessions;

    public WalletController(WalletService wallets, WalletTopUpService topUps, RazorpayWebhookService webhooks,
                            SessionService sessions) {
        this.wallets = wallets;
        this.topUps = topUps;
        this.webhooks = webhooks;
        this.sessions = sessions;
    }

    // ------------------------------------------------------------------------------------------------ partner

    @GetMapping("/api/wallet")
    public Map<String, Object> mine(HttpServletRequest request) {
        return wallets.mine(sessions.getSession(request));
    }

    @PostMapping("/api/wallet/topups")
    public Map<String, Object> startTopUp(HttpServletRequest request, @RequestBody(required = false) JsonNode body) {
        return wallets.startTopUp(sessions.getSession(request), body == null ? null : body.get("amount"));
    }

    @GetMapping("/api/wallet/topups/{id}")
    public Map<String, Object> myTopUp(HttpServletRequest request, @PathVariable String id) {
        return wallets.myTopUp(sessions.getSession(request), id);
    }

    // ------------------------------------------------------------------------------------------------ public

    @GetMapping("/api/wallet/topups/{id}/checkout")
    public Map<String, Object> checkout(@PathVariable String id) {
        return topUps.checkout(id);
    }

    @PostMapping("/api/wallet/topups/verify")
    public Map<String, Object> verify(@RequestBody(required = false) JsonNode body) {
        return topUps.verify(text(body, "razorpay_order_id"), text(body, "razorpay_payment_id"),
                text(body, "razorpay_signature"));
    }

    /** The raw body is kept as bytes: the signature is over exactly what Razorpay sent. */
    @PostMapping("/api/wallet/razorpay/webhook")
    public Map<String, Object> webhook(@RequestBody(required = false) byte[] body,
                                       @RequestHeader(value = "X-Razorpay-Signature", required = false) String signature,
                                       @RequestHeader(value = "X-Razorpay-Event-Id", required = false) String eventId) {
        return webhooks.handle(body == null ? new byte[0] : body, signature, eventId);
    }

    // ------------------------------------------------------------------------------------------------ admins

    @GetMapping("/api/staff/wallets")
    public Map<String, Object> overview(HttpServletRequest request) {
        return wallets.overview(sessions.getSession(request));
    }

    @GetMapping("/api/staff/wallets/payouts")
    public List<Map<String, Object>> payouts(HttpServletRequest request,
                                             @RequestParam(defaultValue = "open") String status) {
        return wallets.payoutList(sessions.getSession(request), status);
    }

    @PostMapping("/api/staff/wallets/payouts/{id}/paid")
    public Map<String, Object> payoutPaid(HttpServletRequest request, @PathVariable String id,
                                          @RequestBody(required = false) JsonNode body) {
        return wallets.payoutPaid(sessions.getSession(request), id, text(body, "reference"));
    }

    @PostMapping("/api/staff/wallets/payouts/{id}/retry")
    public Map<String, Object> payoutRetry(HttpServletRequest request, @PathVariable String id) {
        return wallets.payoutRetry(sessions.getSession(request), id);
    }

    @GetMapping("/api/staff/wallets/webhook-events")
    public List<Map<String, Object>> webhookEvents(HttpServletRequest request,
                                                   @RequestParam(defaultValue = "open") String status) {
        return wallets.webhookEvents(sessions.getSession(request), status);
    }

    @PostMapping("/api/staff/wallets/webhook-events/{eventId}/retry")
    public Map<String, Object> webhookEventRetry(HttpServletRequest request, @PathVariable String eventId) {
        return wallets.webhookEventRetry(sessions.getSession(request), eventId);
    }

    @PostMapping("/api/staff/wallets/webhook-events/{eventId}/dismiss")
    public Map<String, Object> webhookEventDismiss(HttpServletRequest request, @PathVariable String eventId) {
        return wallets.webhookEventDismiss(sessions.getSession(request), eventId);
    }

    @GetMapping("/api/staff/wallets/{partnerId}")
    public Map<String, Object> partnerWallet(HttpServletRequest request, @PathVariable String partnerId) {
        return wallets.partnerWallet(sessions.getSession(request), partnerId);
    }

    @PostMapping("/api/staff/wallets/{partnerId}/instant-pay")
    public Map<String, Object> instantPay(HttpServletRequest request, @PathVariable String partnerId,
                                          @RequestBody(required = false) JsonNode body) {
        return wallets.setInstantPay(sessions.getSession(request), partnerId,
                body != null && body.path("on").asBoolean(false));
    }

    @PostMapping("/api/staff/wallets/{partnerId}/adjust")
    public Map<String, Object> adjust(HttpServletRequest request, @PathVariable String partnerId,
                                      @RequestBody(required = false) JsonNode body) {
        return wallets.adjust(sessions.getSession(request), partnerId, body == null ? null : body.get("amount"),
                text(body, "note"));
    }

    private static String text(JsonNode body, String field) {
        return body != null && body.path(field).isTextual() ? body.get(field).asText() : null;
    }
}
