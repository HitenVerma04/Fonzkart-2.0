package in.fonzkart.backend.wallet;

import in.fonzkart.backend.order.rules.OrderRefs;
import in.fonzkart.backend.shared.id.Cuid;
import in.fonzkart.backend.shared.time.JsDates;
import in.fonzkart.backend.shared.web.ActionException;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * The partner wallet's ledger ("WalletEntry"). A balance is never stored: it is the sum of the partner's entries, in
 * two parts — available (money the partner can spend) and held (set aside for pickups in progress). Every change is a
 * new entry with a unique idempotency key, so a repeated call (a webhook delivered twice, a retried request) changes
 * nothing. Changes that spend money take a per-partner lock (a PostgreSQL advisory lock for the transaction) and check
 * the balance under it, so two pickups at the same moment can never overdraw a wallet.
 * <p>
 * Every method runs in a transaction, joining the caller's when there is one (an order change and its wallet change
 * commit together, or neither does).
 */
@Service
public class WalletLedger {

    public static final String TOPUP = "TOPUP";
    public static final String HOLD = "HOLD";
    public static final String RELEASE = "RELEASE";
    public static final String DEBIT = "DEBIT";
    public static final String ADJUSTMENT = "ADJUSTMENT";

    public record Balance(long availablePaise, long heldPaise) {
        public long totalPaise() {
            return availablePaise + heldPaise;
        }
    }

    /** A partner's balance with the number of pickups money is held for. */
    public record PartnerBalance(String partnerId, long availablePaise, long heldPaise, int heldOrders,
                                 LocalDateTime lastEntryAt) {
    }

    public record Entry(String id, String partnerId, String kind, long availablePaise, long heldPaise, String orderId,
                        Integer orderNumber, String device, String topUpId, String payoutId, String note,
                        String createdBy, LocalDateTime createdAt, String orderRef) {
    }

    /** Money held for one open pickup. */
    public record Hold(String partnerId, String orderId, long heldPaise) {
    }

    /** Not enough money in the wallet: {@code shortfallPaise} more is needed. HTTP 400 with a plain message. */
    public static class InsufficientBalance extends ActionException {
        private final long shortfallPaise;

        public InsufficientBalance(long neededPaise, long availablePaise) {
            super(HttpStatus.BAD_REQUEST, "Wallet balance too low: add " + rupees(neededPaise - availablePaise)
                    + " to the partner wallet first (" + rupees(neededPaise) + " needed, " + rupees(availablePaise)
                    + " available).");
            this.shortfallPaise = neededPaise - availablePaise;
        }

        public long shortfallPaise() {
            return shortfallPaise;
        }
    }

    private final JdbcTemplate jdbc;
    private final TransactionTemplate tx;

    public WalletLedger(JdbcTemplate jdbc, TransactionTemplate tx) {
        this.jdbc = jdbc;
        this.tx = tx;
    }

    // ------------------------------------------------------------------------------------------------ reading

    public Balance balance(String partnerId) {
        return jdbc.queryForObject("SELECT COALESCE(SUM(\"availablePaise\"), 0) a, COALESCE(SUM(\"heldPaise\"), 0) h "
                + "FROM \"WalletEntry\" WHERE \"partnerId\" = ?", (rs, i) -> new Balance(rs.getLong("a"), rs.getLong("h")),
                partnerId);
    }

    /** Every partner that has a ledger entry, with its balance. */
    public Map<String, PartnerBalance> balances() {
        Map<String, Integer> heldCounts = new LinkedHashMap<>();
        jdbc.query("SELECT \"partnerId\", COUNT(*) n FROM (SELECT \"partnerId\", \"orderId\" FROM \"WalletEntry\" "
                + "WHERE \"orderId\" IS NOT NULL GROUP BY \"partnerId\", \"orderId\" HAVING SUM(\"heldPaise\") > 0) x "
                + "GROUP BY \"partnerId\"", rs -> {
                    heldCounts.put(rs.getString("partnerId"), rs.getInt("n"));
                });
        Map<String, PartnerBalance> out = new LinkedHashMap<>();
        jdbc.query("SELECT \"partnerId\", SUM(\"availablePaise\") a, SUM(\"heldPaise\") h, MAX(\"createdAt\") last "
                + "FROM \"WalletEntry\" GROUP BY \"partnerId\"", rs -> {
                    String id = rs.getString("partnerId");
                    out.put(id, new PartnerBalance(id, rs.getLong("a"), rs.getLong("h"), heldCounts.getOrDefault(id, 0),
                            time(rs, "last")));
                });
        return out;
    }

    /** Money held for this order by this partner. */
    public long heldFor(String partnerId, String orderId) {
        Long held = jdbc.queryForObject("SELECT COALESCE(SUM(\"heldPaise\"), 0) FROM \"WalletEntry\" "
                + "WHERE \"partnerId\" = ? AND \"orderId\" = ?", Long.class, partnerId, orderId);
        return held == null ? 0 : held;
    }

    /** Open holds: of one partner, or of every partner when {@code partnerId} is null. */
    public List<Hold> holds(String partnerId) {
        String where = partnerId == null ? "" : "AND \"partnerId\" = ? ";
        Object[] args = partnerId == null ? new Object[0] : new Object[]{partnerId};
        return jdbc.query("SELECT \"partnerId\", \"orderId\", SUM(\"heldPaise\") h FROM \"WalletEntry\" "
                + "WHERE \"orderId\" IS NOT NULL " + where + "GROUP BY \"partnerId\", \"orderId\" HAVING SUM(\"heldPaise\") <> 0",
                (rs, i) -> new Hold(rs.getString("partnerId"), rs.getString("orderId"), rs.getLong("h")), args);
    }

    /** The order was paid for from a wallet (its DEBIT exists). */
    public boolean isCharged(String orderId) {
        return Boolean.TRUE.equals(jdbc.queryForObject("SELECT EXISTS (SELECT 1 FROM \"WalletEntry\" WHERE \"idempotencyKey\" = ?)",
                Boolean.class, debitKey(orderId)));
    }

    /** The partner's entries, newest first. */
    public List<Entry> entries(String partnerId, int limit, int offset) {
        return jdbc.query("SELECT e.*, o.\"orderNumber\" AS \"orderNumber\", o.device AS device, o.answers AS \"orderAnswers\" FROM \"WalletEntry\" e "
                + "LEFT JOIN \"Order\" o ON o.id = e.\"orderId\" WHERE e.\"partnerId\" = ? "
                + "ORDER BY e.\"createdAt\" DESC, e.id DESC LIMIT ? OFFSET ?", this::entry, partnerId, limit, offset);
    }

    // ------------------------------------------------------------------------------------------------ changes

    /**
     * Adds money (a paid top-up). Applied once per {@code key}: true when this call added it, false when it was
     * already there.
     */
    public boolean credit(String partnerId, long amountPaise, String key, String topUpId, String note, String by) {
        if (amountPaise <= 0) {
            throw new IllegalArgumentException("credit must be positive");
        }
        return Boolean.TRUE.equals(tx.execute(s -> insert(partnerId, TOPUP, amountPaise, 0, null, topUpId, null, key,
                note, by)));
    }

    /**
     * Sets the money held for this order to {@code targetPaise}: holds more (refused when the available balance is
     * too low) or releases the difference. Calling it again with the same target changes nothing.
     *
     * @return the change to the held amount
     */
    public long setHold(String partnerId, String orderId, long targetPaise, String note, String by) {
        if (targetPaise < 0) {
            throw new IllegalArgumentException("hold must not be negative");
        }
        Long delta = tx.execute(s -> {
            lock(partnerId);
            long current = heldFor(partnerId, orderId);
            long change = targetPaise - current;
            if (change == 0) {
                return 0L;
            }
            if (change > 0) {
                Balance b = balance(partnerId);
                if (b.availablePaise() < change) {
                    throw new InsufficientBalance(change, Math.max(0, b.availablePaise()));
                }
            }
            String kind = change > 0 ? HOLD : RELEASE;
            insert(partnerId, kind, -change, change, orderId, null, null, kind.toLowerCase() + ":" + orderId + ":" + Cuid.next(),
                    note, by);
            return change;
        });
        return delta == null ? 0 : delta;
    }

    /** Releases every hold on this order, except the one of {@code keepPartnerId} (null: all of them). */
    public void releaseOrder(String orderId, String keepPartnerId, String note, String by) {
        tx.executeWithoutResult(s -> {
            List<String> partners = jdbc.queryForList("SELECT \"partnerId\" FROM \"WalletEntry\" WHERE \"orderId\" = ? "
                    + "GROUP BY \"partnerId\" HAVING SUM(\"heldPaise\") <> 0", String.class, orderId);
            for (String partnerId : partners) {
                if (!partnerId.equals(keepPartnerId)) {
                    setHold(partnerId, orderId, 0, note, by);
                }
            }
        });
    }

    /**
     * Pays for a picked-up device: takes the order's hold (and, when the hold is smaller than the price, the rest from
     * the available balance) and releases what is left of the hold. Once per order.
     *
     * @return true when this call charged it, false when the order was already charged
     * @throws InsufficientBalance when hold plus available balance do not cover the price (nothing is changed)
     */
    public boolean charge(String partnerId, String orderId, long amountPaise, String payoutId, String note, String by) {
        if (amountPaise <= 0) {
            throw new IllegalArgumentException("charge must be positive");
        }
        return Boolean.TRUE.equals(tx.execute(s -> {
            lock(partnerId);
            if (isCharged(orderId)) {
                return false;
            }
            long held = Math.max(0, heldFor(partnerId, orderId));
            long fromHeld = Math.min(held, amountPaise);
            long fromAvailable = amountPaise - fromHeld;
            if (fromAvailable > 0) {
                long available = balance(partnerId).availablePaise();
                if (available < fromAvailable) {
                    throw new InsufficientBalance(fromAvailable, Math.max(0, available));
                }
            }
            insert(partnerId, DEBIT, -fromAvailable, -fromHeld, orderId, null, payoutId, debitKey(orderId), note, by);
            long leftover = held - fromHeld;
            if (leftover > 0) {
                insert(partnerId, RELEASE, leftover, -leftover, orderId, null, null,
                        "release:" + orderId + ":" + Cuid.next(), "Held more than the final price", by);
            }
            releaseOrder(orderId, partnerId, "Paid by another partner", by);
            return true;
        }));
    }

    /**
     * A top-up payment refunded through Razorpay: takes the refunded money back from the wallet (an ADJUSTMENT by
     * "razorpay"), once per {@code key}. Never more than the payment added less what earlier refunds already took
     * ({@code refundPrefix} groups the refunds of one payment). It may take the available balance below zero: the
     * money already left Fonzkart, and a wallet below zero holds nothing new until it is topped up.
     *
     * @return the paise taken (0 when already applied or nothing is left to take)
     */
    public long takeRefund(String partnerId, long amountPaise, String key, String refundPrefix, long creditedPaise,
                           String topUpId, String note) {
        if (amountPaise <= 0) {
            return 0;
        }
        Long taken = tx.execute(s -> {
            lock(partnerId);
            if (Boolean.TRUE.equals(jdbc.queryForObject("SELECT EXISTS (SELECT 1 FROM \"WalletEntry\" WHERE \"idempotencyKey\" = ?)",
                    Boolean.class, key))) {
                return 0L;
            }
            Long before = jdbc.queryForObject("SELECT COALESCE(-SUM(\"availablePaise\"), 0) FROM \"WalletEntry\" "
                    + "WHERE \"idempotencyKey\" LIKE ?", Long.class, refundPrefix.replace("%", "\\%").replace("_", "\\_") + "%");
            long left = creditedPaise - (before == null ? 0 : before);
            long take = Math.min(amountPaise, Math.max(0, left));
            if (take == 0) {
                return 0L;
            }
            return insert(partnerId, ADJUSTMENT, -take, 0, null, topUpId, null, key, note, "razorpay") ? take : 0L;
        });
        return taken == null ? 0 : taken;
    }

    /** A refund that failed after it was taken: the money goes back to the wallet, once per {@code key}. */
    public boolean returnRefund(String partnerId, long amountPaise, String key, String topUpId, String note) {
        if (amountPaise <= 0) {
            return false;
        }
        return Boolean.TRUE.equals(tx.execute(s -> {
            lock(partnerId);
            return insert(partnerId, ADJUSTMENT, amountPaise, 0, null, topUpId, null, key, note, "razorpay");
        }));
    }

    /** The entry with this idempotency key, if there is one. */
    public java.util.Optional<Entry> byKey(String key) {
        List<Entry> found = jdbc.query("SELECT e.*, o.\"orderNumber\" AS \"orderNumber\", o.device AS device, "
                + "o.answers AS \"orderAnswers\" FROM \"WalletEntry\" e LEFT JOIN \"Order\" o ON o.id = e.\"orderId\" "
                + "WHERE e.\"idempotencyKey\" = ?", this::entry, key);
        return found.isEmpty() ? java.util.Optional.empty() : java.util.Optional.of(found.get(0));
    }

    /** A correction by an admin: adds (positive) or takes (negative) available money, with a reason. */
    public void adjust(String partnerId, long deltaPaise, String note, String by) {
        if (deltaPaise == 0) {
            throw new IllegalArgumentException("adjustment must not be zero");
        }
        tx.executeWithoutResult(s -> {
            lock(partnerId);
            if (deltaPaise < 0) {
                long available = balance(partnerId).availablePaise();
                if (available < -deltaPaise) {
                    throw new InsufficientBalance(-deltaPaise, Math.max(0, available));
                }
            }
            insert(partnerId, ADJUSTMENT, deltaPaise, 0, null, null, null, "adjust:" + Cuid.next(), note, by);
        });
    }

    // ------------------------------------------------------------------------------------------------ helpers

    public static String debitKey(String orderId) {
        return "debit:" + orderId;
    }

    public static String topUpKey(String paymentId) {
        return "topup:" + paymentId;
    }

    /** Serialises every spending change of one partner until the transaction ends. */
    private void lock(String partnerId) {
        jdbc.query("SELECT pg_advisory_xact_lock(hashtextextended(?, 0))", rs -> {
        }, "wallet:" + partnerId);
    }

    private boolean insert(String partnerId, String kind, long availablePaise, long heldPaise, String orderId,
                           String topUpId, String payoutId, String key, String note, String by) {
        int rows = jdbc.update("INSERT INTO \"WalletEntry\" (id, \"partnerId\", kind, \"availablePaise\", \"heldPaise\", "
                        + "\"orderId\", \"topUpId\", \"payoutId\", \"idempotencyKey\", note, \"createdBy\", \"createdAt\") "
                        + "VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) ON CONFLICT (\"idempotencyKey\") DO NOTHING",
                Cuid.next(), partnerId, kind, availablePaise, heldPaise, orderId, topUpId, payoutId, key,
                note == null ? null : note.length() > 500 ? note.substring(0, 500) : note, by,
                Timestamp.valueOf(JsDates.nowUtc()));
        return rows == 1;
    }

    private Entry entry(ResultSet rs, int i) throws SQLException {
        int number = rs.getInt("orderNumber");
        Integer orderNumber = rs.wasNull() ? null : number;
        return new Entry(rs.getString("id"), rs.getString("partnerId"), rs.getString("kind"), rs.getLong("availablePaise"),
                rs.getLong("heldPaise"), rs.getString("orderId"), orderNumber, rs.getString("device"),
                rs.getString("topUpId"), rs.getString("payoutId"), rs.getString("note"), rs.getString("createdBy"),
                time(rs, "createdAt"), orderNumber == null ? null : OrderRefs.display(rs.getString("orderAnswers"), orderNumber));
    }

    static LocalDateTime time(ResultSet rs, String column) throws SQLException {
        Timestamp t = rs.getTimestamp(column);
        return t == null ? null : t.toLocalDateTime();
    }

    /** ₹ with Indian digit grouping; paise shown only when there are any. */
    public static String rupees(long paise) {
        long whole = Math.abs(paise) / 100;
        long rest = Math.abs(paise) % 100;
        String digits = Long.toString(whole);
        StringBuilder out = new StringBuilder();
        int n = digits.length();
        for (int i = 0; i < n; i++) {
            int fromEnd = n - i;
            out.append(digits.charAt(i));
            if (fromEnd > 1 && (fromEnd == 4 || (fromEnd > 4 && fromEnd % 2 == 0))) {
                out.append(',');
            }
        }
        if (rest != 0) {
            out.append('.').append(rest < 10 ? "0" : "").append(rest);
        }
        return (paise < 0 ? "-₹" : "₹") + out;
    }
}
