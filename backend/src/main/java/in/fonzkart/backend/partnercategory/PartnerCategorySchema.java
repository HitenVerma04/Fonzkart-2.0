package in.fonzkart.backend.partnercategory;

import java.io.IOException;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.core.io.ClassPathResource;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Adds the partner categories column and table when the backend starts (partnercategory/schema.sql, every statement
 * IF NOT EXISTS), as WalletSchema does for the wallet, so a deploy needs no SQL run by hand. A failure is logged and
 * never stops the backend; category calls then fail with a database error until the column and table exist.
 * <p>
 * Deploy the backend before the website: the website's Prisma client reads "User"."categories".
 */
@Component
@Order(0)
public class PartnerCategorySchema implements ApplicationRunner {

    private static final Logger LOG = LoggerFactory.getLogger(PartnerCategorySchema.class);
    private final JdbcTemplate jdbc;

    public PartnerCategorySchema(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public void run(ApplicationArguments args) {
        ensure();
    }

    /** Runs partnercategory/schema.sql; true when every statement ran. */
    public boolean ensure() {
        String sql;
        try (InputStream in = new ClassPathResource("partnercategory/schema.sql").getInputStream()) {
            sql = new String(in.readAllBytes(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            LOG.error("[partner categories] partnercategory/schema.sql could not be read", e);
            return false;
        }
        StringBuilder clean = new StringBuilder();
        for (String line : sql.split("\n")) {
            if (!line.trim().startsWith("--")) {
                clean.append(line).append('\n');
            }
        }
        boolean ok = true;
        for (String statement : clean.toString().split(";")) {
            if (statement.isBlank()) {
                continue;
            }
            try {
                jdbc.execute(statement.trim());
            } catch (RuntimeException e) {
                ok = false;
                LOG.error("[partner categories] schema statement failed: {}", statement.trim().lines().findFirst().orElse(""), e);
            }
        }
        return ok;
    }
}
