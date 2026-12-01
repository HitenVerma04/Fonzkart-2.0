package in.fonzkart.backend.partnercategory;

import in.fonzkart.backend.auth.session.SessionService;
import jakarta.servlet.http.HttpServletRequest;
import java.util.List;
import java.util.Map;
import org.springframework.web.bind.annotation.DeleteMapping;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.PutMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestMapping;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RestController;

/**
 * A partner's device categories. Partner (Partner app, website): {@code GET /mine}, {@code PUT /mine} (the first
 * choice, or dropping categories), {@code POST /requests} (ask for more), {@code DELETE /requests/{id}} (cancel a
 * pending one). Reviewers (admins, zonal heads for their partners; Admin app, website):
 * {@code GET /requests?status=pending|decided}, {@code POST /requests/{id}/approve} (all or some),
 * {@code POST /requests/{id}/reject}.
 */
@RestController
@RequestMapping("/api/partner-categories")
public class PartnerCategoryController {

    public record ChooseRequest(List<String> categories) {
    }

    public record AskRequest(List<String> categories, String note) {
    }

    public record ReviewRequest(List<String> categories, String note) {
    }

    private final PartnerCategoryService service;
    private final SessionService sessions;

    public PartnerCategoryController(PartnerCategoryService service, SessionService sessions) {
        this.service = service;
        this.sessions = sessions;
    }

    @GetMapping("/mine")
    public Map<String, Object> mine(HttpServletRequest request) {
        return service.mine(sessions.getSession(request));
    }

    @PutMapping("/mine")
    public Map<String, Object> choose(HttpServletRequest request, @RequestBody(required = false) ChooseRequest r) {
        return service.choose(sessions.getSession(request), r == null ? null : r.categories());
    }

    @PostMapping("/requests")
    public Map<String, Object> ask(HttpServletRequest request, @RequestBody(required = false) AskRequest r) {
        return service.ask(sessions.getSession(request), r == null ? null : r.categories(), r == null ? null : r.note());
    }

    @DeleteMapping("/requests/{id}")
    public Map<String, Object> cancel(HttpServletRequest request, @PathVariable String id) {
        return service.cancel(sessions.getSession(request), id);
    }

    @GetMapping("/requests")
    public List<Map<String, Object>> list(HttpServletRequest request,
                                          @RequestParam(defaultValue = "pending") String status) {
        return service.list(sessions.getSession(request), !"decided".equals(status));
    }

    @PostMapping("/requests/{id}/approve")
    public Map<String, Object> approve(HttpServletRequest request, @PathVariable String id,
                                       @RequestBody(required = false) ReviewRequest r) {
        return service.approve(sessions.getSession(request), id, r == null ? null : r.categories(), r == null ? null : r.note());
    }

    @PostMapping("/requests/{id}/reject")
    public Map<String, Object> reject(HttpServletRequest request, @PathVariable String id,
                                      @RequestBody(required = false) ReviewRequest r) {
        return service.reject(sessions.getSession(request), id, r == null ? null : r.note());
    }
}
