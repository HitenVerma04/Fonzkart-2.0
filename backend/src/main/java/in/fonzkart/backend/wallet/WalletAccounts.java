package in.fonzkart.backend.wallet;

import in.fonzkart.backend.shared.time.JsDates;
import java.sql.Timestamp;
import java.util.LinkedHashMap;
import java.util.Map;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Each partner's wallet settings ("WalletAccount"; no balance, see {@link WalletLedger}). Instant pay is off for every
 * partner until an admin switches it on, so turning the wallet on never blocks a partner who has not added money.
 */
@Component
public class WalletAccounts {

    private final JdbcTemplate jdbc;

    public WalletAccounts(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    public boolean instantPay(String partnerId) {
        if (partnerId == null || partnerId.isEmpty()) {
            return false;
        }
        return Boolean.TRUE.equals(jdbc.query("SELECT \"instantPay\" FROM \"WalletAccount\" WHERE \"partnerId\" = ?",
                rs -> rs.next() ? rs.getBoolean(1) : Boolean.FALSE, partnerId));
    }

    /** partnerId → instant pay, for every partner with settings. */
    public Map<String, Boolean> all() {
        Map<String, Boolean> out = new LinkedHashMap<>();
        jdbc.query("SELECT \"partnerId\", \"instantPay\" FROM \"WalletAccount\"",
                rs -> {
                    out.put(rs.getString(1), rs.getBoolean(2));
                });
        return out;
    }

    public void setInstantPay(String partnerId, boolean on, String by) {
        Timestamp now = Timestamp.valueOf(JsDates.nowUtc());
        jdbc.update("INSERT INTO \"WalletAccount\" (\"partnerId\", \"instantPay\", \"updatedBy\", \"createdAt\", \"updatedAt\") "
                + "VALUES (?, ?, ?, ?, ?) ON CONFLICT (\"partnerId\") DO UPDATE SET \"instantPay\" = EXCLUDED.\"instantPay\", "
                + "\"updatedBy\" = EXCLUDED.\"updatedBy\", \"updatedAt\" = EXCLUDED.\"updatedAt\"", partnerId, on, by, now, now);
    }
}
