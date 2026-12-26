package in.fonzkart.backend.wallet;

import java.time.Duration;
import java.util.Map;
import java.util.Set;

/**
 * The rules a RazorpayX payout status has to follow here, kept apart so they can be tested on their own.
 * <p>
 * Razorpay sends webhooks in any order and more than once, and the create and fetch answers race with them. A status
 * is applied only when the table allows the move from the last status seen for the same attempt, so a later state is
 * never overwritten by an earlier one (processed before queued, reversed after processed, ...):
 * <pre>
 *   queued, pending, scheduled  → each other, processing, processed, reversed, failed, rejected, cancelled
 *   processing                  → processed, reversed, failed
 *   processed                   → reversed
 *   reversed, failed, rejected, cancelled  → nothing (final)
 * </pre>
 */
public final class PayoutTransitions {

    private PayoutTransitions() {
    }

    private static final Set<String> FINAL = Set.of("reversed", "failed", "rejected", "cancelled");
    private static final Set<String> BEFORE_PROCESSING = Set.of("queued", "pending", "scheduled");
    private static final Map<String, Set<String>> ALLOWED = Map.of(
            "queued", Set.of("pending", "scheduled", "processing", "processed", "reversed", "failed", "rejected", "cancelled"),
            "pending", Set.of("queued", "scheduled", "processing", "processed", "reversed", "failed", "rejected", "cancelled"),
            "scheduled", Set.of("queued", "pending", "processing", "processed", "reversed", "failed", "rejected", "cancelled"),
            "processing", Set.of("processed", "reversed", "failed"),
            "processed", Set.of("reversed"));

    /** A status RazorpayX documents for payouts. */
    public static boolean known(String status) {
        return status != null && (FINAL.contains(status) || BEFORE_PROCESSING.contains(status)
                || "processing".equals(status) || "processed".equals(status));
    }

    /** RazorpayX will not move the payout on from here. */
    public static boolean isFinal(String status) {
        return status != null && FINAL.contains(status);
    }

    /** May the last seen status {@code from} (null: none yet) move to {@code to}? Same status again: no. */
    public static boolean allowed(String from, String to) {
        if (!known(to)) {
            return false;
        }
        if (from == null || !known(from)) {
            return true;
        }
        return ALLOWED.getOrDefault(from, Set.of()).contains(to);
    }

    // ------------------------------------------------------------------------------------------------ references

    /** Which payout and attempt a RazorpayX reference_id stands for. */
    public record Reference(String payoutId, Integer attempt) {
    }

    /**
     * reference_id sent to RazorpayX: the payout id for the first attempt (as before), "{id}-{attempt}" for later
     * ones, so an event of an earlier attempt can never be taken for the current one. Payout ids are cuids (no "-").
     */
    public static String reference(String payoutId, int attempt) {
        return attempt == 0 ? payoutId : payoutId + "-" + attempt;
    }

    /** The idempotency key of one attempt: the same for every resend of that attempt, so it can only pay once. */
    public static String idempotencyKey(String payoutId, int attempt) {
        return payoutId + "-" + attempt;
    }

    /** Reads a reference_id back; {@code attempt} is 0 for a bare id. Null for a blank one. */
    public static Reference parseReference(String reference) {
        if (reference == null || reference.isBlank()) {
            return null;
        }
        String r = reference.trim();
        int dash = r.lastIndexOf('-');
        if (dash > 0 && dash < r.length() - 1) {
            String tail = r.substring(dash + 1);
            if (tail.chars().allMatch(Character::isDigit) && tail.length() <= 4) {
                return new Reference(r.substring(0, dash), Integer.parseInt(tail));
            }
        }
        return new Reference(r, 0);
    }

    // ------------------------------------------------------------------------------------------------ backoff

    /** Exponential backoff: {@code base} × 2^(tries-1), never more than {@code cap}. tries starts at 1. */
    public static Duration backoff(int tries, Duration base, Duration cap) {
        int n = Math.max(1, tries);
        long factor = n > 30 ? Long.MAX_VALUE : 1L << (n - 1);
        long millis = base.toMillis() > cap.toMillis() / factor ? cap.toMillis() : base.toMillis() * factor;
        return Duration.ofMillis(Math.min(millis, cap.toMillis()));
    }
}
