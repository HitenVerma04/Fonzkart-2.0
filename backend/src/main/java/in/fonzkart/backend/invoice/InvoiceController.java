package in.fonzkart.backend.invoice;

import com.fasterxml.jackson.databind.JsonNode;
import in.fonzkart.backend.auth.rules.Roles;
import in.fonzkart.backend.auth.rules.StaffAccess;
import in.fonzkart.backend.auth.rules.StaffAccess.Staff;
import in.fonzkart.backend.auth.session.SessionService;
import in.fonzkart.backend.invoice.InvoiceService.Invoice;
import in.fonzkart.backend.order.entity.CustomerOrder;
import in.fonzkart.backend.order.repository.CustomerOrderRepository;
import in.fonzkart.backend.order.service.CustomerOrderService;
import in.fonzkart.backend.order.service.ExecutiveOrderService;
import in.fonzkart.backend.order.service.OrderAccess;
import in.fonzkart.backend.shared.web.ActionException;
import in.fonzkart.backend.user.entity.User;
import in.fonzkart.backend.user.repository.UserRepository;
import jakarta.servlet.http.HttpServletRequest;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import org.springframework.http.CacheControl;
import org.springframework.http.ContentDisposition;
import org.springframework.http.HttpHeaders;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * Pickup invoices.
 * <pre>
 *   Anyone with the link      GET /api/invoices/{token}                  what the invoice page shows
 *   (or the QR code)          GET /api/invoices/{token}/pdf?copy=customer|partner
 *   Customer                  GET /api/orders/{id}/invoice               my sale invoice (issued if needed)
 *   Executive                 GET /api/executive/orders/{id}/invoice     the order's purchase invoice
 *   Staff (partner, RM, ...)  GET /api/staff/orders/{id}/invoice         the order's purchase invoice
 *   Admins                    GET|PUT /api/staff/invoice-settings        company details printed on invoices
 *                             GET|PUT /api/staff/partners/{id}/business  a partner's business details
 *   Partner                   GET|PUT /api/partner/business              my business details (buyer's side)
 * </pre>
 */
@RestController
public class InvoiceController {

    private final InvoiceService invoices;
    private final InvoicePdf pdf;
    private final InvoiceSettings settings;
    private final SessionService sessions;
    private final StaffAccess staffAccess;
    private final OrderAccess orderAccess;
    private final CustomerOrderService customerOrders;
    private final ExecutiveOrderService executiveOrders;
    private final CustomerOrderRepository orders;
    private final UserRepository users;

    public InvoiceController(InvoiceService invoices, InvoicePdf pdf, InvoiceSettings settings, SessionService sessions,
                             StaffAccess staffAccess, OrderAccess orderAccess, CustomerOrderService customerOrders,
                             ExecutiveOrderService executiveOrders, CustomerOrderRepository orders, UserRepository users) {
        this.invoices = invoices;
        this.pdf = pdf;
        this.settings = settings;
        this.sessions = sessions;
        this.staffAccess = staffAccess;
        this.orderAccess = orderAccess;
        this.customerOrders = customerOrders;
        this.executiveOrders = executiveOrders;
        this.orders = orders;
        this.users = users;
    }

    // ------------------------------------------------------------------------------------------------ public

    @GetMapping("/api/invoices/{token}")
    public Map<String, Object> summary(@PathVariable String token) {
        return invoices.publicSummary(invoices.byToken(token).orElseThrow(ActionException::notFound));
    }

    @GetMapping("/api/invoices/{token}/pdf")
    public ResponseEntity<byte[]> pdf(@PathVariable String token, @RequestParam(defaultValue = "customer") String copy) {
        Invoice invoice = invoices.byToken(token).orElseThrow(ActionException::notFound);
        String which = InvoiceService.PARTNER.equals(copy) ? InvoiceService.PARTNER : InvoiceService.CUSTOMER;
        byte[] bytes = pdf.render(invoice, invoices.payment(invoice), which, invoices.verifyUrl(invoice));
        String name = "Fonzkart-" + (which.equals(InvoiceService.PARTNER) ? "Purchase" : "Sale") + "-Invoice-"
                + invoice.number() + ".pdf";
        return ResponseEntity.ok()
                .contentType(MediaType.APPLICATION_PDF)
                .header(HttpHeaders.CONTENT_DISPOSITION, ContentDisposition.inline().filename(name).build().toString())
                // The payment's status is drawn live: never served from a cache.
                .cacheControl(CacheControl.noStore())
                .header("X-Robots-Tag", "noindex")
                .body(bytes);
    }

    // ------------------------------------------------------------------------------------------------ orders

    @GetMapping("/api/orders/{id}/invoice")
    public Map<String, Object> customerInvoice(HttpServletRequest request, @PathVariable String id) {
        customerOrders.getUserOrder(sessions.getSession(request), id); // 401 / 404 unless it is my order
        return invoices.forOrder(load(id), InvoiceService.CUSTOMER);
    }

    @GetMapping("/api/executive/orders/{id}/invoice")
    public Map<String, Object> executiveInvoice(HttpServletRequest request, @PathVariable String id) {
        executiveOrders.getExecutiveOrder(request, id); // refused unless the order is assigned to me
        return invoices.forOrder(load(id), InvoiceService.PARTNER);
    }

    @GetMapping("/api/staff/orders/{id}/invoice")
    public Map<String, Object> staffInvoice(HttpServletRequest request, @PathVariable String id) {
        CustomerOrder order = orderAccess.requireOrderAccess(sessions.getSession(request), id, OrderAccess.ORDER_STAFF).order();
        Map<String, Object> result = invoices.forOrder(order, InvoiceService.PARTNER);
        Invoice invoice = invoices.byOrder(order.getId()).orElseThrow();
        result.put("customerPdfUrl", invoices.links(invoice, InvoiceService.CUSTOMER).get("pdfUrl"));
        return result;
    }

    // ------------------------------------------------------------------------------------------------ settings

    @GetMapping("/api/staff/invoice-settings")
    public Map<String, Object> issuer(HttpServletRequest request) {
        staffAccess.requireRole(sessions.getSession(request), StaffAccess.ADMINS);
        return Map.of("issuer", settings.issuer());
    }

    @PutMapping("/api/staff/invoice-settings")
    public Map<String, Object> saveIssuer(HttpServletRequest request, @RequestBody(required = false) JsonNode body) {
        staffAccess.requireRole(sessions.getSession(request), StaffAccess.ADMINS);
        return Map.of("issuer", settings.saveIssuer(body));
    }

    @GetMapping("/api/partner/business")
    public Map<String, Object> myBusiness(HttpServletRequest request) {
        Staff partner = staffAccess.requireRole(sessions.getSession(request), List.of(Roles.PARTNER));
        return business(partner.user());
    }

    @PutMapping("/api/partner/business")
    public Map<String, Object> saveMyBusiness(HttpServletRequest request, @RequestBody(required = false) JsonNode body) {
        Staff partner = staffAccess.requireRole(sessions.getSession(request), List.of(Roles.PARTNER));
        settings.savePartner(partner.id(), body, Roles.PARTNER + ":" + partner.id());
        return business(partner.user());
    }

    @GetMapping("/api/staff/partners/{id}/business")
    public Map<String, Object> partnerBusiness(HttpServletRequest request, @PathVariable String id) {
        staffAccess.requireRole(sessions.getSession(request), StaffAccess.ADMINS);
        return business(partner(id));
    }

    @PutMapping("/api/staff/partners/{id}/business")
    public Map<String, Object> savePartnerBusiness(HttpServletRequest request, @PathVariable String id,
                                                   @RequestBody(required = false) JsonNode body) {
        Staff admin = staffAccess.requireRole(sessions.getSession(request), StaffAccess.ADMINS);
        User partner = partner(id);
        settings.savePartner(partner.getId(), body, admin.role() + ":" + admin.id());
        return business(partner);
    }

    // ------------------------------------------------------------------------------------------------ helpers

    private CustomerOrder load(String id) {
        return orders.findById(id).orElseThrow(OrderAccess::notFound);
    }

    private User partner(String id) {
        return users.findById(id).filter(u -> Roles.PARTNER.equals(u.getRole())).orElseThrow(ActionException::notFound);
    }

    private Map<String, Object> business(User partner) {
        InvoiceSettings.PartnerBusiness b = settings.partner(partner.getId());
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("partnerId", partner.getId());
        m.put("accountName", partner.getName());
        m.put("businessName", b.businessName());
        m.put("gstin", b.gstin());
        m.put("address", b.address());
        m.put("state", b.state());
        return m;
    }
}
