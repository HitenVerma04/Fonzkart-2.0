package in.fonzkart.backend.partnerapply;

import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.boot.ApplicationArguments;
import org.springframework.boot.ApplicationRunner;
import org.springframework.core.annotation.Order;
import org.springframework.stereotype.Component;

/** On startup: creates the "PartnerApplication" table when it is missing. A failure is logged and never stops the backend. */
@Component
@Order(2)
class PartnerApplicationSetup implements ApplicationRunner {

    private static final Logger LOG = LoggerFactory.getLogger(PartnerApplicationSetup.class);
    private final PartnerApplications applications;

    PartnerApplicationSetup(PartnerApplications applications) {
        this.applications = applications;
    }

    @Override
    public void run(ApplicationArguments args) {
        try {
            applications.ensureTable();
        } catch (RuntimeException e) {
            LOG.error("[partner-apply] the PartnerApplication table could not be created", e);
        }
    }
}
