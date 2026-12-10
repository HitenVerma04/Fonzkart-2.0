package in.fonzkart.backend.partnerapply;

import com.fasterxml.jackson.databind.JsonNode;
import in.fonzkart.backend.auth.session.SessionService;
import in.fonzkart.backend.city.entity.City;
import in.fonzkart.backend.city.repository.CityRepository;
import in.fonzkart.backend.partnerapply.PartnerApplicationService.Form;
import jakarta.servlet.http.HttpServletRequest;
import java.nio.file.Path;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import org.springframework.core.io.FileSystemResource;
import org.springframework.core.io.Resource;
import org.springframework.http.CacheControl;
import org.springframework.http.MediaType;
import org.springframework.http.ResponseEntity;
import org.springframework.web.bind.annotation.GetMapping;
import org.springframework.web.bind.annotation.PathVariable;
import org.springframework.web.bind.annotation.PostMapping;
import org.springframework.web.bind.annotation.RequestBody;
import org.springframework.web.bind.annotation.RequestParam;
import org.springframework.web.bind.annotation.RequestPart;
import org.springframework.web.bind.annotation.RestController;
import org.springframework.web.multipart.MultipartFile;

/**
 * Partner onboarding (PartnerApplicationService).
 * <pre>
 *   Anyone        GET  /api/partner-applications/cities            cities a partner can apply for
 *                 POST /api/partner-applications                   apply (multipart: form fields, incorporation, gstCertificate)
 *                 POST /api/partner-applications/{id}/verify       {code} from the email: sent for review
 *                 POST /api/partner-applications/{id}/resend       a new code
 *   Staff         GET  /api/staff/partner-applications?status=     pending | approved | rejected | all
 *                 POST /api/staff/partner-applications             onboard a partner (multipart, as above)
 *                 POST /api/staff/partner-applications/{id}/approve  {note?}
 *                 POST /api/staff/partner-applications/{id}/reject   {note}
 *                 GET  /api/staff/partner-applications/{id}/documents/{incorporation|gst}/link
 *   Signed link   GET  /api/partner-documents/{token}               the document, for 10 minutes
 * </pre>
 */
@RestController
public class PartnerApplicationController {

    private final PartnerApplicationService applications;
    private final SessionService sessions;
    private final CityRepository cities;

    public PartnerApplicationController(PartnerApplicationService applications, SessionService sessions,
                                        CityRepository cities) {
        this.applications = applications;
        this.sessions = sessions;
        this.cities = cities;
    }

    @GetMapping("/api/partner-applications/cities")
    public List<Map<String, String>> cities() {
        return cities.findByIsActiveTrueOrderByNameAsc().stream()
                .map((City c) -> Map.of("id", c.getId(), "name", c.getName())).toList();
    }

    @PostMapping(value = "/api/partner-applications", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public Map<String, Object> apply(HttpServletRequest request,
                                     @RequestParam Map<String, String> fields,
                                     @RequestPart(value = "incorporation", required = false) MultipartFile incorporation,
                                     @RequestPart(value = "gstCertificate", required = false) MultipartFile gstCertificate) {
        return applications.apply(form(fields), incorporation, gstCertificate, caller(request));
    }

    @PostMapping("/api/partner-applications/{id}/verify")
    public Map<String, Object> verify(@PathVariable String id, @RequestBody(required = false) JsonNode body) {
        return applications.verify(id, body == null ? null : body.path("code").asText(null));
    }

    @PostMapping("/api/partner-applications/{id}/resend")
    public Map<String, Object> resend(HttpServletRequest request, @PathVariable String id) {
        return applications.resend(id, caller(request));
    }

    @GetMapping("/api/staff/partner-applications")
    public Map<String, Object> list(HttpServletRequest request, @RequestParam(required = false) String status) {
        return applications.list(sessions.getSession(request), status);
    }

    @PostMapping(value = "/api/staff/partner-applications", consumes = MediaType.MULTIPART_FORM_DATA_VALUE)
    public Map<String, Object> onboard(HttpServletRequest request,
                                       @RequestParam Map<String, String> fields,
                                       @RequestPart(value = "incorporation", required = false) MultipartFile incorporation,
                                       @RequestPart(value = "gstCertificate", required = false) MultipartFile gstCertificate) {
        return applications.onboard(sessions.getSession(request), form(fields), incorporation, gstCertificate);
    }

    @PostMapping("/api/staff/partner-applications/{id}/approve")
    public Map<String, Object> approve(HttpServletRequest request, @PathVariable String id,
                                       @RequestBody(required = false) JsonNode body) {
        return applications.approve(sessions.getSession(request), id, body == null ? null : body.path("note").asText(null));
    }

    @PostMapping("/api/staff/partner-applications/{id}/reject")
    public Map<String, Object> reject(HttpServletRequest request, @PathVariable String id,
                                      @RequestBody(required = false) JsonNode body) {
        return applications.reject(sessions.getSession(request), id, body == null ? null : body.path("note").asText(null));
    }

    @GetMapping("/api/staff/partner-applications/{id}/documents/{kind}/link")
    public Map<String, Object> documentLink(HttpServletRequest request, @PathVariable String id, @PathVariable String kind) {
        return applications.documentLink(sessions.getSession(request), id, kind);
    }

    @GetMapping("/api/partner-documents/{token:.+}")
    public ResponseEntity<Resource> document(@PathVariable String token) {
        Optional<Path> file = applications.document(token);
        if (file.isEmpty()) {
            return ResponseEntity.notFound().build();
        }
        String name = file.get().getFileName().toString().toLowerCase(Locale.ROOT);
        MediaType type = name.endsWith(".pdf") ? MediaType.APPLICATION_PDF
                : name.endsWith(".png") ? MediaType.IMAGE_PNG
                : name.endsWith(".webp") ? MediaType.parseMediaType("image/webp")
                : name.endsWith(".heic") ? MediaType.parseMediaType("image/heic")
                : MediaType.IMAGE_JPEG;
        return ResponseEntity.ok()
                .contentType(type)
                .cacheControl(CacheControl.noStore().cachePrivate())
                .header("X-Content-Type-Options", "nosniff")
                .header("Content-Disposition", "inline; filename=\"" + name + "\"")
                .body(new FileSystemResource(file.get()));
    }

    private static Form form(Map<String, String> f) {
        return new Form(f.get("name"), f.get("email"), f.get("phone"), f.get("businessName"), f.get("gstin"),
                f.get("address"), f.get("cityId"), f.get("pincodes"), f.get("password"), f.get("source"));
    }

    /** The caller's address for the hourly limits (the proxy's X-Forwarded-For first). */
    private static String caller(HttpServletRequest request) {
        String forwarded = request.getHeader("X-Forwarded-For");
        if (forwarded != null && !forwarded.isBlank()) {
            return forwarded.split(",")[0].trim();
        }
        return request.getRemoteAddr();
    }
}
