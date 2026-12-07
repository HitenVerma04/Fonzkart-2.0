package in.fonzkart.backend.invoice;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.ObjectNode;
import in.fonzkart.backend.shared.time.JsDates;
import in.fonzkart.backend.shared.web.ActionException;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.regex.Pattern;
import org.springframework.http.HttpStatus;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * What invoices print about the company issuing them (the {@code AppSetting} "app.invoiceIssuer", edited by admins on
 * the website) and about each partner as a buyer ({@code PartnerBusiness}, edited by the partner or an admin). A blank
 * line is left off the invoice, so the CIN appears once it is filled in.
 */
@Component
public class InvoiceSettings {

    public static final String ISSUER_KEY = "app.invoiceIssuer";

    private static final Pattern GSTIN = Pattern.compile("^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$");
    private static final Pattern CIN = Pattern.compile("^[LU][0-9]{5}[A-Z]{2}[0-9]{4}[A-Z]{3}[0-9]{6}$");

    /** The company behind Fonzkart, as the website's footer names it. */
    public record Issuer(String legalName, String tradeName, String cin, String gstin, String officeAddress,
                         String registeredAddress, String state, String email, String phone, String website) {
    }

    public record PartnerBusiness(String businessName, String gstin, String address, String state) {
        public static final PartnerBusiness NONE = new PartnerBusiness("", "", "", "");
    }

    /** GSTIN 29AALCN9187D1ZU: Karnataka registration, approved 2026-12-06. The website shows it from lib/company.ts. */
    static final Issuer DEFAULT_ISSUER = new Issuer("NR Waste Management Private Limited", "Fonzkart", "",
            "29AALCN9187D1ZU",
            "#69 8th cross Hegde Nagar, SRK Nagar Post, Bangalore - 560077", "", "Karnataka", "connect@fonzkart.in",
            "+91 90603 36060", "www.fonzkart.in");

    private static final List<String> ISSUER_FIELDS = List.of("legalName", "tradeName", "cin", "gstin",
            "officeAddress", "registeredAddress", "state", "email", "phone", "website");

    private final JdbcTemplate jdbc;
    private final ObjectMapper mapper;

    public InvoiceSettings(JdbcTemplate jdbc, ObjectMapper mapper) {
        this.jdbc = jdbc;
        this.mapper = mapper;
    }

    // ------------------------------------------------------------------------------------------------ issuer

    /** The saved details; a field never saved keeps its default (a field saved blank stays blank). */
    public Issuer issuer() {
        Optional<String> raw = jdbc.queryForList("SELECT value FROM \"AppSetting\" WHERE key = ?", String.class, ISSUER_KEY)
                .stream().findFirst();
        ObjectNode merged = mapper.valueToTree(DEFAULT_ISSUER);
        raw.ifPresent(text -> {
            try {
                JsonNode saved = mapper.readTree(text);
                for (String field : ISSUER_FIELDS) {
                    if (saved.path(field).isTextual()) {
                        merged.put(field, saved.get(field).asText());
                    }
                }
            } catch (Exception e) {
                // A broken value: the defaults stand until an admin saves again.
            }
        });
        return mapper.convertValue(merged, Issuer.class);
    }

    /** Saves every field of {@code body} (missing fields keep their current value). */
    public Issuer saveIssuer(JsonNode body) {
        Issuer current = issuer();
        Map<String, String> next = new LinkedHashMap<>();
        ObjectNode currentNode = mapper.valueToTree(current);
        for (String field : ISSUER_FIELDS) {
            int max = field.endsWith("Address") ? 300 : 160;
            next.put(field, body != null && body.has(field) ? clean(body.get(field), max) : currentNode.path(field).asText(""));
        }
        next.put("cin", next.get("cin").toUpperCase());
        next.put("gstin", next.get("gstin").toUpperCase());
        if (next.get("legalName").isEmpty()) {
            throw invalid("Invalid: Legal name");
        }
        if (!next.get("cin").isEmpty() && !CIN.matcher(next.get("cin")).matches()) {
            throw invalid("Invalid: CIN (21 characters, like U12345KA2020PTC123456)");
        }
        if (!next.get("gstin").isEmpty() && !GSTIN.matcher(next.get("gstin")).matches()) {
            throw invalid("Invalid: GSTIN (15 characters, like 29ABCDE1234F1Z5)");
        }
        try {
            jdbc.update("INSERT INTO \"AppSetting\" (key, value, \"updatedAt\") VALUES (?, ?, ?) "
                    + "ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, \"updatedAt\" = EXCLUDED.\"updatedAt\"",
                    ISSUER_KEY, mapper.writeValueAsString(next), JsDates.nowUtc());
        } catch (com.fasterxml.jackson.core.JsonProcessingException e) {
            throw new IllegalStateException(e);
        }
        return issuer();
    }

    // ------------------------------------------------------------------------------------------------ partners

    public PartnerBusiness partner(String partnerId) {
        if (partnerId == null || partnerId.isEmpty()) {
            return PartnerBusiness.NONE;
        }
        return jdbc.query("SELECT \"businessName\", gstin, address, state FROM \"PartnerBusiness\" WHERE \"partnerId\" = ?",
                (rs, i) -> new PartnerBusiness(nz(rs.getString(1)), nz(rs.getString(2)), nz(rs.getString(3)), nz(rs.getString(4))),
                partnerId).stream().findFirst().orElse(PartnerBusiness.NONE);
    }

    public PartnerBusiness savePartner(String partnerId, JsonNode body, String by) {
        PartnerBusiness current = partner(partnerId);
        String name = body != null && body.has("businessName") ? clean(body.get("businessName"), 160) : current.businessName();
        String gstin = (body != null && body.has("gstin") ? clean(body.get("gstin"), 15) : current.gstin()).toUpperCase();
        String address = body != null && body.has("address") ? clean(body.get("address"), 300) : current.address();
        String state = body != null && body.has("state") ? clean(body.get("state"), 60) : current.state();
        if (!gstin.isEmpty() && !GSTIN.matcher(gstin).matches()) {
            throw invalid("Invalid: GSTIN (15 characters, like 29ABCDE1234F1Z5)");
        }
        jdbc.update("INSERT INTO \"PartnerBusiness\" (\"partnerId\", \"businessName\", gstin, address, state, \"updatedBy\", \"updatedAt\") "
                + "VALUES (?, ?, ?, ?, ?, ?, ?) ON CONFLICT (\"partnerId\") DO UPDATE SET \"businessName\" = EXCLUDED.\"businessName\", "
                + "gstin = EXCLUDED.gstin, address = EXCLUDED.address, state = EXCLUDED.state, "
                + "\"updatedBy\" = EXCLUDED.\"updatedBy\", \"updatedAt\" = EXCLUDED.\"updatedAt\"",
                partnerId, name, gstin, address, state, by, JsDates.nowUtc());
        return partner(partnerId);
    }

    // ------------------------------------------------------------------------------------------------ helpers

    /** Trimmed text on one line (line breaks become ", "); null, numbers and objects count as blank. */
    private static String clean(JsonNode value, int max) {
        if (value == null || !value.isTextual()) {
            return "";
        }
        String text = value.asText().replaceAll("[\\t ]+", " ").replaceAll("\\s*,?\\s*[\\r\\n]+\\s*", ", ").trim();
        return text.length() > max ? text.substring(0, max).trim() : text;
    }

    private static String nz(String s) {
        return s == null ? "" : s;
    }

    private static ActionException invalid(String message) {
        return new ActionException(HttpStatus.BAD_REQUEST, message);
    }
}
