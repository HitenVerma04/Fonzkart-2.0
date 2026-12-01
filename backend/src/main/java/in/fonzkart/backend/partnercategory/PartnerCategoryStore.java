package in.fonzkart.backend.partnercategory;

import java.sql.Array;
import java.sql.ResultSet;
import java.sql.SQLException;
import java.sql.Timestamp;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Repository;

/**
 * "User"."categories" and the "CategoryRequest" table, with plain SQL (no JPA mapping: they are added on startup by
 * PartnerCategorySchema, after Hibernate's schema validation).
 */
@Repository
public class PartnerCategoryStore {

    public static final String PENDING = "PENDING";
    public static final String APPROVED = "APPROVED";
    public static final String REJECTED = "REJECTED";
    public static final String CANCELLED = "CANCELLED";

    /** A partner's request for more categories; {@code approved}: the ones a reviewer added. */
    public record CategoryRequest(String id, String partnerId, String[] categories, String note, String status,
                                  String[] approved, String reviewNote, String reviewedById, LocalDateTime reviewedAt,
                                  LocalDateTime createdAt) {
    }

    private static final String COLUMNS = "\"id\", \"partnerId\", \"categories\", \"note\", \"status\", \"approved\", "
            + "\"reviewNote\", \"reviewedById\", \"reviewedAt\", \"createdAt\"";

    private final JdbcTemplate jdbc;

    public PartnerCategoryStore(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    // ------------------------------------------------------------------ a partner's categories

    /** The user's categories; empty when not chosen yet (or no such user). */
    public String[] categoriesOf(String userId) {
        List<String[]> found = jdbc.query("SELECT \"categories\" FROM \"User\" WHERE \"id\" = ?",
                (rs, i) -> array(rs, "categories"), userId);
        return found.isEmpty() ? new String[0] : found.get(0);
    }

    public void setCategories(String userId, String[] categories, LocalDateTime now) {
        jdbc.update(con -> {
            var ps = con.prepareStatement("UPDATE \"User\" SET \"categories\" = ?, \"updatedAt\" = ? WHERE \"id\" = ?");
            ps.setArray(1, con.createArrayOf("text", categories));
            ps.setTimestamp(2, Timestamp.valueOf(now));
            ps.setString(3, userId);
            return ps;
        });
    }

    // ------------------------------------------------------------------ requests

    public void insert(CategoryRequest r) {
        jdbc.update(con -> {
            var ps = con.prepareStatement("INSERT INTO \"CategoryRequest\" (\"id\", \"partnerId\", \"categories\", \"note\", "
                    + "\"status\", \"approved\", \"createdAt\", \"updatedAt\") VALUES (?, ?, ?, ?, ?, ?, ?, ?)");
            ps.setString(1, r.id());
            ps.setString(2, r.partnerId());
            ps.setArray(3, con.createArrayOf("text", r.categories()));
            ps.setString(4, r.note());
            ps.setString(5, r.status());
            ps.setArray(6, con.createArrayOf("text", r.approved()));
            ps.setTimestamp(7, Timestamp.valueOf(r.createdAt()));
            ps.setTimestamp(8, Timestamp.valueOf(r.createdAt()));
            return ps;
        });
    }

    public Optional<CategoryRequest> find(String id) {
        return jdbc.query("SELECT " + COLUMNS + " FROM \"CategoryRequest\" WHERE \"id\" = ?", this::request, id)
                .stream().findFirst();
    }

    /** A partner's requests, newest first. */
    public List<CategoryRequest> ofPartner(String partnerId) {
        return jdbc.query("SELECT " + COLUMNS + " FROM \"CategoryRequest\" WHERE \"partnerId\" = ? "
                + "ORDER BY \"createdAt\" DESC", this::request, partnerId);
    }

    /** Pending requests, oldest first. */
    public List<CategoryRequest> pending() {
        return jdbc.query("SELECT " + COLUMNS + " FROM \"CategoryRequest\" WHERE \"status\" = ? "
                + "ORDER BY \"createdAt\" ASC", this::request, PENDING);
    }

    /** The last 100 decided (or cancelled) requests, newest first. */
    public List<CategoryRequest> decided() {
        return jdbc.query("SELECT " + COLUMNS + " FROM \"CategoryRequest\" WHERE \"status\" <> ? "
                + "ORDER BY \"createdAt\" DESC LIMIT 100", this::request, PENDING);
    }

    /** Closes a pending request: APPROVED (with the categories added), REJECTED or CANCELLED. False if no longer pending. */
    public boolean close(String id, String status, String[] approved, String reviewNote, String reviewedById, LocalDateTime now) {
        int changed = jdbc.update(con -> {
            var ps = con.prepareStatement("UPDATE \"CategoryRequest\" SET \"status\" = ?, \"approved\" = ?, \"reviewNote\" = ?, "
                    + "\"reviewedById\" = ?, \"reviewedAt\" = ?, \"updatedAt\" = ? WHERE \"id\" = ? AND \"status\" = ?");
            ps.setString(1, status);
            ps.setArray(2, con.createArrayOf("text", approved));
            ps.setString(3, reviewNote);
            ps.setString(4, reviewedById);
            ps.setTimestamp(5, Timestamp.valueOf(now));
            ps.setTimestamp(6, Timestamp.valueOf(now));
            ps.setString(7, id);
            ps.setString(8, PENDING);
            return ps;
        });
        return changed > 0;
    }

    private CategoryRequest request(ResultSet rs, int row) throws SQLException {
        Timestamp reviewed = rs.getTimestamp("reviewedAt");
        Timestamp created = rs.getTimestamp("createdAt");
        return new CategoryRequest(rs.getString("id"), rs.getString("partnerId"), array(rs, "categories"),
                rs.getString("note"), rs.getString("status"), array(rs, "approved"), rs.getString("reviewNote"),
                rs.getString("reviewedById"), reviewed == null ? null : reviewed.toLocalDateTime(),
                created == null ? null : created.toLocalDateTime());
    }

    private static String[] array(ResultSet rs, String column) throws SQLException {
        Array a = rs.getArray(column);
        return a == null ? new String[0] : (String[]) a.getArray();
    }
}
