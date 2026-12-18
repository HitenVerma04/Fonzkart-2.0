package in.fonzkart.backend.push;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.jdbc.core.JdbcTemplate;
import org.springframework.stereotype.Component;

/**
 * Adds the PushToken "sound" column (the Partner app's chosen alert sound) when the backend starts, so a deploy needs
 * no SQL run by hand. A failure is logged and never stops the backend.
 */
@Component
@Order(0)
public class PushSchema implements ApplicationRunner {

    private static final Logger LOG = LoggerFactory.getLogger(PushSchema.class);
    private final JdbcTemplate jdbc;

    public PushSchema(JdbcTemplate jdbc) {
        this.jdbc = jdbc;
    }

    @Override
    public void run(ApplicationArguments args) {
        try {
            jdbc.execute("ALTER TABLE \"PushToken\" ADD COLUMN IF NOT EXISTS sound TEXT");
        } catch (RuntimeException e) {
            LOG.error("[push] could not add the PushToken sound column: {}", e.getMessage());
        }
    }
}
