package in.fonzkart.backend.order.api;

import in.fonzkart.backend.auth.rules.Roles;
import in.fonzkart.backend.auth.rules.StaffAccess;
import in.fonzkart.backend.auth.session.SessionService;
import in.fonzkart.backend.order.repository.CustomerOrderRepository;
import in.fonzkart.backend.order.service.CustomerOrderService;
import in.fonzkart.backend.order.service.CustomerOrderService.PickupDetailsRequest;
import in.fonzkart.backend.order.service.OrderAccess;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RestController;

/**
 * Leads: quick-booking orders placed with email + mobile only, still without slot and address. An accountant or a
 * super admin calls the customer and either asks them to finish in the app or fills the details in here.
 */
@RestController
@RequestMapping("/api/staff/leads")
public class LeadController {

    static final List<String> LEAD_ROLES = List.of(Roles.SUPER_ADMIN, Roles.ACCOUNTANT);

    private final CustomerOrderService orders;
    private final CustomerOrderRepository repository;
    private final StaffAccess access;
    private final SessionService sessions;

    public LeadController(CustomerOrderService orders, CustomerOrderRepository repository, StaffAccess access,
            SessionService sessions) {
        this.orders = orders;
        this.repository = repository;
        this.access = access;
        this.sessions = sessions;
    }

    @GetMapping
    public List<Map<String, Object>> leads(HttpServletRequest request) {
        access.requireRole(sessions.getSession(request), LEAD_ROLES);
        return orders.leads();
    }

    @PostMapping("/{id}/details")
    public Map<String, Object> complete(HttpServletRequest request, @PathVariable String id,
            @RequestBody(required = false) PickupDetailsRequest r) {
        access.requireRole(sessions.getSession(request), LEAD_ROLES);
        return orders.completeDetails(repository.findById(id).orElseThrow(() -> OrderAccess.invalid("Order not found")), r);
    }
}
