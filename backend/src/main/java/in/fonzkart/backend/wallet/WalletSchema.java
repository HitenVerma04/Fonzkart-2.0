package in.fonzkart.backend.wallet;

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
 * Creates the partner wallet's tables when the backend starts (wallet/schema.sql, every statement IF NOT EXISTS), so a
 * deploy needs no SQL run by hand. A failure is logged and never stops the backend; wallet calls then fail with a
 * database error until the tables exist.
 */
@Component
@Order(0)
public class WalletSchema implements ApplicationRunner {

    private static final Logger LOG = LoggerFactory.getLogger(WalletSchema.class);
    private final JdbcTemplate jdbc;

    public WalletSchema(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public void run(ApplicationArguments args) {
        ensure();
    }

    /** Runs wallet/schema.sql; true when every statement ran. */
    public boolean ensure() {
        String sql;
        try (InputStream in = new ClassPathResource("wallet/schema.sql").getInputStream()) {
            sql = new String(in.readAllBytes(), StandardCharsets.UTF_8);
        } catch (IOException e) {
            LOG.error("[wallet] wallet/schema.sql could not be read", e);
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
                LOG.error("[wallet] schema statement failed: {}", statement.trim().lines().findFirst().orElse(""), e);
            }
        }
        return ok;
    }
}
