package in.fonzkart.backend.wallet;

import static org.assertj.core.api.Assertions.assertThat;

import in.fonzkart.backend.wallet.PayoutTransitions.Reference;
import java.time.Duration;
import org.junit.jupiter.api.Test;

class PayoutTransitionsTest {

    @Test
    void aLaterStateIsNeverOverwrittenByAnEarlierOne() {
        // In order.
        assertThat(PayoutTransitions.allowed(null, "queued")).isTrue();
        assertThat(PayoutTransitions.allowed("queued", "processing")).isTrue();
        assertThat(PayoutTransitions.allowed("processing", "processed")).isTrue();
        assertThat(PayoutTransitions.allowed("processed", "reversed")).isTrue();
        // Skipping states is fine (webhooks get lost or come late).
        assertThat(PayoutTransitions.allowed(null, "processed")).isTrue();
        assertThat(PayoutTransitions.allowed("queued", "processed")).isTrue();
        assertThat(PayoutTransitions.allowed("pending", "rejected")).isTrue();
        // Backwards: never.
        assertThat(PayoutTransitions.allowed("processed", "queued")).isFalse();
        assertThat(PayoutTransitions.allowed("processed", "processing")).isFalse();
        assertThat(PayoutTransitions.allowed("processing", "queued")).isFalse();
        // Final states stay final.
        assertThat(PayoutTransitions.allowed("reversed", "processed")).isFalse();
        assertThat(PayoutTransitions.allowed("failed", "processed")).isFalse();
        assertThat(PayoutTransitions.allowed("cancelled", "queued")).isFalse();
        // Failed after processed is not a RazorpayX move (only a reversal is).
        assertThat(PayoutTransitions.allowed("processed", "failed")).isFalse();
        assertThat(PayoutTransitions.allowed("processed", "rejected")).isFalse();
        // The same status again changes nothing; unknown statuses are never applied.
        assertThat(PayoutTransitions.allowed("processing", "processing")).isFalse();
        assertThat(PayoutTransitions.allowed(null, "teleported")).isFalse();
        assertThat(PayoutTransitions.allowed(null, null)).isFalse();
    }

    @Test
    void finalStates() {
        assertThat(PayoutTransitions.isFinal("reversed")).isTrue();
        assertThat(PayoutTransitions.isFinal("failed")).isTrue();
        assertThat(PayoutTransitions.isFinal("processed")).isFalse();
        assertThat(PayoutTransitions.isFinal(null)).isFalse();
    }

    @Test
    void eachAttemptHasItsOwnReferenceAndKey() {
        assertThat(PayoutTransitions.reference("cabc123", 0)).isEqualTo("cabc123");
        assertThat(PayoutTransitions.reference("cabc123", 2)).isEqualTo("cabc123-2");
        assertThat(PayoutTransitions.idempotencyKey("cabc123", 0)).isEqualTo("cabc123-0");
        assertThat(PayoutTransitions.idempotencyKey("cabc123", 3)).isEqualTo("cabc123-3");
        assertThat(PayoutTransitions.parseReference("cabc123")).isEqualTo(new Reference("cabc123", 0));
        assertThat(PayoutTransitions.parseReference("cabc123-2")).isEqualTo(new Reference("cabc123", 2));
        assertThat(PayoutTransitions.parseReference(" cabc123-12 ")).isEqualTo(new Reference("cabc123", 12));
        assertThat(PayoutTransitions.parseReference("weird-ref-x")).isEqualTo(new Reference("weird-ref-x", 0));
        assertThat(PayoutTransitions.parseReference("trailing-")).isEqualTo(new Reference("trailing-", 0));
        assertThat(PayoutTransitions.parseReference("")).isNull();
        assertThat(PayoutTransitions.parseReference(null)).isNull();
    }

    @Test
    void backoffDoublesUpToTheCap() {
        Duration base = Duration.ofMinutes(1);
        Duration cap = Duration.ofHours(6);
        assertThat(PayoutTransitions.backoff(1, base, cap)).isEqualTo(Duration.ofMinutes(1));
        assertThat(PayoutTransitions.backoff(2, base, cap)).isEqualTo(Duration.ofMinutes(2));
        assertThat(PayoutTransitions.backoff(5, base, cap)).isEqualTo(Duration.ofMinutes(16));
        assertThat(PayoutTransitions.backoff(10, base, cap)).isEqualTo(Duration.ofHours(6));
        assertThat(PayoutTransitions.backoff(500, base, cap)).isEqualTo(Duration.ofHours(6));
        assertThat(PayoutTransitions.backoff(0, base, cap)).isEqualTo(Duration.ofMinutes(1));
    }
}
