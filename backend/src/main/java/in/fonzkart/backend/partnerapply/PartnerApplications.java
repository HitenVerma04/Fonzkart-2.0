package in.fonzkart.backend.partnerapply;

import java.sql.Array;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.Arrays;
import java.util.Collection;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.jdbc.core.RowMapper;
import org.springframework.stereotype.Component;

/**
 * The {@code "PartnerApplication"} table (prisma/schema.prisma: PartnerApplication): a business asking to become a
 * Fonzkart partner, with its documents, until a Super Admin, Accountant or the city's Zonal Head approves or rejects
 * it. The backend creates the table on startup ({@link #ensureTable}), so a deploy needs no hand-run SQL.
 */
@Component
public class PartnerApplications {

    /** Waiting for the applicant's email code. */
    public static final String UNVERIFIED = "unverified";
    /** Waiting for a review. */
    public static final String PENDING = "pending";
    public static final String APPROVED = "approved";
    public static final String REJECTED = "rejected";

    /** One application. {@code incorporationDoc} and {@code gstDoc} are file names in the private documents folder. */
    public record Application(String id, String status, String source, String name, String email, String phone,
                              String businessName, String gstin, String address, String cityId, List<String> pincodes,
                              String incorporationDoc, String gstDoc, String passwordHash, String codeHash,
                              LocalDateTime codeExpiry, int codeTries, String submittedBy, String reviewedBy,
                              String reviewedByName, LocalDateTime reviewedAt, String reviewNote, String userId,
                              LocalDateTime createdAt, LocalDateTime updatedAt) {
    }

    private static final String COLUMNS = "\"id\", \"status\", \"source\", \"name\", \"email\", \"phone\", \"businessName\", "
            + "\"gstin\", \"address\", \"cityId\", \"pincodes\", \"incorporationDoc\", \"gstDoc\", \"passwordHash\", "
            + "\"codeHash\", \"codeExpiry\", \"codeTries\", \"submittedBy\", \"reviewedBy\", \"reviewedByName\", "
            + "\"reviewedAt\", \"reviewNote\", \"userId\", \"createdAt\", \"updatedAt\"";

    private static final RowMapper<Application> ROW = PartnerApplications::row;

    private final JdbcTemplate jdbc;

    public PartnerApplications(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    /** CREATE TABLE IF NOT EXISTS "PartnerApplication". */
    public void ensureTable() {
        jdbc.execute("CREATE TABLE IF NOT EXISTS \"PartnerApplication\" ("
                + "\"id\" TEXT NOT NULL, "
                + "\"status\" TEXT NOT NULL DEFAULT 'unverified', "
                + "\"source\" TEXT NOT NULL DEFAULT 'website', "
                + "\"name\" TEXT NOT NULL, "
                + "\"email\" TEXT NOT NULL, "
                + "\"phone\" TEXT, "
                + "\"businessName\" TEXT NOT NULL, "
                + "\"gstin\" TEXT, "
                + "\"address\" TEXT, "
                + "\"cityId\" TEXT, "
                + "\"pincodes\" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[], "
                + "\"incorporationDoc\" TEXT NOT NULL, "
                + "\"gstDoc\" TEXT, "
                + "\"passwordHash\" TEXT, "
                + "\"codeHash\" TEXT, "
                + "\"codeExpiry\" TIMESTAMP(3), "
                + "\"codeTries\" INTEGER NOT NULL DEFAULT 0, "
                + "\"submittedBy\" TEXT, "
                + "\"reviewedBy\" TEXT, "
                + "\"reviewedByName\" TEXT, "
                + "\"reviewedAt\" TIMESTAMP(3), "
                + "\"reviewNote\" TEXT, "
                + "\"userId\" TEXT, "
                + "\"createdAt\" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "
                + "\"updatedAt\" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP, "
                + "CONSTRAINT \"PartnerApplication_pkey\" PRIMARY KEY (\"id\"))");
        jdbc.execute("CREATE INDEX IF NOT EXISTS \"PartnerApplication_status_idx\" ON \"PartnerApplication\" (\"status\")");
        jdbc.execute("CREATE INDEX IF NOT EXISTS \"PartnerApplication_email_idx\" ON \"PartnerApplication\" (\"email\")");
    }

    public void insert(Application a) {
        jdbc.update(con -> {
            var ps = con.prepareStatement("INSERT INTO \"PartnerApplication\" (" + COLUMNS + ") VALUES ("
                    + "?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)");
            int i = 1;
            ps.setString(i++, a.id());
            ps.setString(i++, a.status());
            ps.setString(i++, a.source());
            ps.setString(i++, a.name());
            ps.setString(i++, a.email());
            ps.setString(i++, a.phone());
            ps.setString(i++, a.businessName());
            ps.setString(i++, a.gstin());
            ps.setString(i++, a.address());
            ps.setString(i++, a.cityId());
            ps.setArray(i++, con.createArrayOf("text", a.pincodes().toArray()));
            ps.setString(i++, a.incorporationDoc());
            ps.setString(i++, a.gstDoc());
            ps.setString(i++, a.passwordHash());
            ps.setString(i++, a.codeHash());
            ps.setTimestamp(i++, ts(a.codeExpiry()));
            ps.setInt(i++, a.codeTries());
            ps.setString(i++, a.submittedBy());
            ps.setString(i++, a.reviewedBy());
            ps.setString(i++, a.reviewedByName());
            ps.setTimestamp(i++, ts(a.reviewedAt()));
            ps.setString(i++, a.reviewNote());
            ps.setString(i++, a.userId());
            ps.setTimestamp(i++, ts(a.createdAt()));
            ps.setTimestamp(i, ts(a.updatedAt()));
            return ps;
        });
    }

    public Optional<Application> find(String id) {
        return jdbc.query("SELECT " + COLUMNS + " FROM \"PartnerApplication\" WHERE \"id\" = ?", ROW, id).stream().findFirst();
    }

    /** Applications in these states, newest first. */
    public List<Application> withStatus(Collection<String> statuses) {
        if (statuses.isEmpty()) {
            return List.of();
        }
        return jdbc.query("SELECT " + COLUMNS + " FROM \"PartnerApplication\" WHERE \"status\" IN ("
                + String.join(", ", java.util.Collections.nCopies(statuses.size(), "?"))
                + ") ORDER BY \"createdAt\" DESC LIMIT 500", ROW, statuses.toArray());
    }

    /** An open application (unverified or pending) for this email. */
    public List<Application> openForEmail(String email) {
        return jdbc.query("SELECT " + COLUMNS + " FROM \"PartnerApplication\" WHERE lower(\"email\") = lower(?) "
                + "AND \"status\" IN ('unverified', 'pending') ORDER BY \"createdAt\" DESC", ROW, email);
    }

    public void setCode(String id, String codeHash, LocalDateTime expiry, LocalDateTime now) {
        jdbc.update("UPDATE \"PartnerApplication\" SET \"codeHash\" = ?, \"codeExpiry\" = ?, \"codeTries\" = 0, "
                + "\"updatedAt\" = ? WHERE \"id\" = ?", codeHash, ts(expiry), ts(now), id);
    }

    public void wrongCode(String id, LocalDateTime now) {
        jdbc.update("UPDATE \"PartnerApplication\" SET \"codeTries\" = \"codeTries\" + 1, \"updatedAt\" = ? WHERE \"id\" = ?",
                ts(now), id);
    }

    /** The email is confirmed: the application waits for a review. */
    public boolean markPending(String id, LocalDateTime now) {
        return jdbc.update("UPDATE \"PartnerApplication\" SET \"status\" = 'pending', \"codeHash\" = NULL, "
                + "\"codeExpiry\" = NULL, \"updatedAt\" = ? WHERE \"id\" = ? AND \"status\" = 'unverified'", ts(now), id) == 1;
    }

    /** An older open application replaced by a new one from the same email. */
    public void withdraw(String id, LocalDateTime now) {
        jdbc.update("UPDATE \"PartnerApplication\" SET \"status\" = 'withdrawn', \"codeHash\" = NULL, \"updatedAt\" = ? "
                + "WHERE \"id\" = ? AND \"status\" IN ('unverified', 'pending')", ts(now), id);
    }

    /** Approved or rejected; only a pending application can be reviewed (true when this call did it). */
    public boolean review(String id, String status, String reviewerId, String reviewerName, String note, String userId,
                          LocalDateTime now) {
        return jdbc.update("UPDATE \"PartnerApplication\" SET \"status\" = ?, \"reviewedBy\" = ?, \"reviewedByName\" = ?, "
                        + "\"reviewedAt\" = ?, \"reviewNote\" = ?, \"userId\" = ?, \"passwordHash\" = NULL, \"updatedAt\" = ? "
                        + "WHERE \"id\" = ? AND \"status\" = 'pending'",
                status, reviewerId, reviewerName, ts(now), note, userId, ts(now), id) == 1;
    }

    private static Timestamp ts(LocalDateTime t) {
        return t == null ? null : Timestamp.valueOf(t);
    }

    private static LocalDateTime time(ResultSet rs, String column) throws SQLException {
        Timestamp t = rs.getTimestamp(column);
        return t == null ? null : t.toLocalDateTime();
    }

    private static Application row(ResultSet rs, int n) throws SQLException {
        Array pins = rs.getArray("pincodes");
        List<String> pincodes = pins == null ? List.of() : Arrays.stream((Object[]) pins.getArray()).map(String::valueOf).toList();
        return new Application(rs.getString("id"), rs.getString("status"), rs.getString("source"), rs.getString("name"),
                rs.getString("email"), rs.getString("phone"), rs.getString("businessName"), rs.getString("gstin"),
                rs.getString("address"), rs.getString("cityId"), pincodes, rs.getString("incorporationDoc"),
                rs.getString("gstDoc"), rs.getString("passwordHash"), rs.getString("codeHash"), time(rs, "codeExpiry"),
                rs.getInt("codeTries"), rs.getString("submittedBy"), rs.getString("reviewedBy"),
                rs.getString("reviewedByName"), time(rs, "reviewedAt"), rs.getString("reviewNote"), rs.getString("userId"),
                time(rs, "createdAt"), time(rs, "updatedAt"));
    }
}
