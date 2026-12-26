package in.fonzkart.backend.partnerapply;

import static in.fonzkart.backend.shared.text.JsText.truthy;

import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import com.fasterxml.jackson.databind.node.ObjectNode;
import in.fonzkart.backend.auth.config.AuthProperties;
import in.fonzkart.backend.auth.password.PasswordHasher;
import in.fonzkart.backend.auth.rules.OneTimePasswords;
import in.fonzkart.backend.auth.rules.Roles;
import in.fonzkart.backend.auth.rules.AccessRules;
import in.fonzkart.backend.auth.rules.StaffAccess;
import in.fonzkart.backend.auth.rules.StaffAccess.Staff;
import in.fonzkart.backend.auth.session.SessionPayload;
import in.fonzkart.backend.city.entity.City;
import in.fonzkart.backend.city.repository.CityRepository;
import in.fonzkart.backend.invoice.InvoiceSettings;
import in.fonzkart.backend.order.service.OrderNotifications;
import in.fonzkart.backend.partnerapply.PartnerApplications.Application;
import in.fonzkart.backend.shared.id.Cuid;
import in.fonzkart.backend.shared.mail.MailService;
import in.fonzkart.backend.shared.time.JsDates;
import in.fonzkart.backend.shared.web.ActionException;
import in.fonzkart.backend.user.entity.User;
import in.fonzkart.backend.user.repository.UserRepository;
import java.io.IOException;
import java.nio.charset.StandardCharsets;
import java.nio.file.Files;
import java.nio.file.Path;
import java.security.MessageDigest;
import java.security.SecureRandom;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.Base64;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Locale;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import java.util.concurrent.ConcurrentHashMap;
import java.util.regex.Pattern;
import javax.crypto.Mac;
import javax.crypto.spec.SecretKeySpec;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.http.HttpStatus;
import org.springframework.stereotype.Service;
import org.springframework.web.multipart.MultipartFile;

/**
 * Partner onboarding. A business applies to become a partner from the website or the Partner app (with its certificate
 * of incorporation, and its GSTIN and GST certificate when it has GST), confirms its email with a code, and waits for a
 * review. An admin can also onboard a partner with the same form and documents. A Super Admin, an Accountant or the
 * Zonal Head of the application's city approves it (the partner account is created and can sign in with the password
 * chosen on the form) or rejects it with a reason; the applicant gets an email either way.
 * <p>
 * Documents are kept in a private folder (not under the public {@code /uploads/} URLs) and opened by reviewers through
 * short-lived signed links.
 */
@Service
public class PartnerApplicationService {

    private static final Logger log = LoggerFactory.getLogger(PartnerApplicationService.class);

    /** Who may see applications and onboard partners. */
    public static final List<String> VIEWERS = List.of(Roles.SUPER_ADMIN, Roles.ADMIN, Roles.ACCOUNTANT, Roles.ZONAL_HEAD);
    /** Who may approve or reject (a Zonal Head only in their own cities). */
    public static final List<String> REVIEWERS = List.of(Roles.SUPER_ADMIN, Roles.ACCOUNTANT, Roles.ZONAL_HEAD);

    public static final String TYPE = "partner_application";
    /** Two documents must fit in one upload (the server takes at most 11 MB per request). */
    private static final long MAX_DOC_BYTES = 5L * 1024 * 1024;
    private static final int MAX_CODE_TRIES = 5;
    private static final long LINK_SECONDS = 10 * 60;
    private static final Pattern EMAIL = Pattern.compile("[^@\\s]+@[^@\\s]+\\.[^@\\s]+");
    private static final Pattern GSTIN = Pattern.compile("^[0-9]{2}[A-Z]{5}[0-9]{4}[A-Z][1-9A-Z]Z[0-9A-Z]$");
    private static final Pattern PINCODE = Pattern.compile("[1-9][0-9]{5}");
    private static final Pattern SAFE_NAME = Pattern.compile("[A-Za-z0-9.-]+");
    private static final SecureRandom RANDOM = new SecureRandom();

    /** Form input, the same from the website, the Partner app and an admin. */
    public record Form(String name, String email, String phone, String businessName, String gstin, String address,
                       String cityId, String pincodes, String password, String source) {
    }

    private final PartnerApplications store;
    private final UserRepository users;
    private final CityRepository cities;
    private final StaffAccess access;
    private final PasswordHasher passwords;
    private final MailService mail;
    private final OrderNotifications notify;
    private final InvoiceSettings invoiceSettings;
    private final Path docs;
    private final byte[] linkKey;
    private final String appUrl;
    /** Submissions and code e-mails per caller in the last hour (in memory; a restart clears it). */
    private final Map<String, List<Long>> recent = new ConcurrentHashMap<>();

    public PartnerApplicationService(PartnerApplications store, UserRepository users, CityRepository cities,
                                     StaffAccess access, PasswordHasher passwords, MailService mail,
                                     OrderNotifications notify, InvoiceSettings invoiceSettings,
                                     @Value("${fonzkart.uploads.dir:uploads}") String uploadsDir,
                                     AuthProperties auth) {
        this.store = store;
        this.users = users;
        this.cities = cities;
        this.access = access;
        this.passwords = passwords;
        this.mail = mail;
        this.notify = notify;
        this.invoiceSettings = invoiceSettings;
        this.docs = Path.of(uploadsDir).toAbsolutePath().normalize().resolve("partner-docs");
        String url = auth == null || auth.appUrl() == null || auth.appUrl().isBlank() ? "https://fonzkart.in" : auth.appUrl();
        this.appUrl = url.endsWith("/") ? url.substring(0, url.length() - 1) : url;
        this.linkKey = keyFrom(auth == null ? null : auth.secret());
    }

    // ------------------------------------------------------------------------------------------------ applying

    /**
     * A business applies (website or Partner app). Saves the application with its documents and emails a 6-digit code;
     * the application is sent for review once the code is entered ({@link #verify}). {@code {success, id, email}}.
     */
    public Map<String, Object> apply(Form form, MultipartFile incorporation, MultipartFile gstCertificate, String caller) {
        if (tooMany("apply:" + caller, 5)) {
            throw new ActionException(HttpStatus.TOO_MANY_REQUESTS, "Too many applications from here. Try again in an hour.");
        }
        Form f = clean(form);
        String problem = problem(f, true);
        if (problem != null) {
            throw invalid(problem);
        }
        String accountProblem = accountProblem(f.email(), f.phone());
        if (accountProblem != null) {
            throw invalid(accountProblem);
        }
        LocalDateTime now = JsDates.nowUtc();
        String incorporationDoc = saveDocument(incorporation, "incorporation", true);
        String gstDoc = saveDocument(gstCertificate, "gst", false);
        for (Application old : store.openForEmail(f.email())) {
            store.withdraw(old.id(), now);
        }
        String code = OneTimePasswords.generate();
        String source = "partner_app".equals(f.source()) ? "partner_app" : "website";
        Application a = new Application(Cuid.next(), PartnerApplications.UNVERIFIED, source, f.name(), f.email(), f.phone(),
                f.businessName(), blankToNull(f.gstin()), blankToNull(f.address()), f.cityId(), pincodes(f.pincodes()),
                incorporationDoc, gstDoc, passwords.hash(f.password()), passwords.hash(code),
                now.plus(OneTimePasswords.VALIDITY), 0, null, null, null, null, null, null, now, now);
        store.insert(a);
        if (!mail.sendSystemEmail(a.email(), "Your Fonzkart partner application code", PartnerApplicationEmails.code(a.name(), code))) {
            throw new ActionException(HttpStatus.SERVICE_UNAVAILABLE, "We could not send the code to " + a.email()
                    + ". Check the address and try again.");
        }
        return Map.of("success", true, "id", a.id(), "email", a.email());
    }

    /** The code from the email: the application goes for review and the reviewers are told. */
    public Map<String, Object> verify(String id, String code) {
        Application a = store.find(id == null ? "" : id).orElseThrow(() -> invalid("Apply again: this application was not found."));
        if (!PartnerApplications.UNVERIFIED.equals(a.status())) {
            if (PartnerApplications.PENDING.equals(a.status())) {
                return Map.of("success", true, "status", a.status());
            }
            throw invalid("This application is closed. Apply again.");
        }
        String digits = code == null ? "" : code.replaceAll("\\D", "");
        if (a.codeTries() >= MAX_CODE_TRIES) {
            throw invalid("Too many wrong codes. Send a new code.");
        }
        if (a.codeExpiry() == null || a.codeExpiry().isBefore(JsDates.nowUtc())) {
            throw invalid("The code has expired. Send a new code.");
        }
        if (a.codeHash() == null || digits.length() != 6 || !passwords.matches(digits, a.codeHash())) {
            store.wrongCode(a.id(), JsDates.nowUtc());
            throw invalid("That code is not right. Check the email and try again.");
        }
        if (store.markPending(a.id(), JsDates.nowUtc())) {
            Application pending = store.find(a.id()).orElse(a);
            mail.sendSystemEmailAsync(pending.email(), "We received your Fonzkart partner application",
                    PartnerApplicationEmails.received(pending.name(), pending.businessName()));
            tellReviewers(pending);
        }
        return Map.of("success", true, "status", PartnerApplications.PENDING);
    }

    /** A new code for an application still waiting for one. */
    public Map<String, Object> resend(String id, String caller) {
        Application a = store.find(id == null ? "" : id).orElseThrow(() -> invalid("Apply again: this application was not found."));
        if (!PartnerApplications.UNVERIFIED.equals(a.status())) {
            throw invalid("This application does not need a code.");
        }
        if (tooMany("code:" + a.id(), 5) || tooMany("code-ip:" + caller, 10)) {
            throw new ActionException(HttpStatus.TOO_MANY_REQUESTS, "Too many codes sent. Try again in an hour.");
        }
        String code = OneTimePasswords.generate();
        LocalDateTime now = JsDates.nowUtc();
        store.setCode(a.id(), passwords.hash(code), now.plus(OneTimePasswords.VALIDITY), now);
        if (!mail.sendSystemEmail(a.email(), "Your Fonzkart partner application code", PartnerApplicationEmails.code(a.name(), code))) {
            throw new ActionException(HttpStatus.SERVICE_UNAVAILABLE, "We could not send the code. Try again in a minute.");
        }
        return Map.of("success", true, "email", a.email());
    }

    /** An admin onboards a partner with the same details and documents: it goes straight to review. */
    public Map<String, Object> onboard(Optional<SessionPayload> session, Form form, MultipartFile incorporation,
                                       MultipartFile gstCertificate) {
        Staff staff = access.requireRole(session, VIEWERS);
        Form f = clean(form);
        String problem = problem(f, false);
        if (problem == null && staff.isZonalHead() && !managedCityIds(staff).contains(f.cityId())) {
            problem = "Choose one of your own cities for this partner.";
        }
        if (problem != null) {
            throw invalid(problem);
        }
        String accountProblem = accountProblem(f.email(), f.phone());
        if (accountProblem != null) {
            throw invalid(accountProblem);
        }
        LocalDateTime now = JsDates.nowUtc();
        String incorporationDoc = saveDocument(incorporation, "incorporation", true);
        String gstDoc = saveDocument(gstCertificate, "gst", false);
        for (Application old : store.openForEmail(f.email())) {
            store.withdraw(old.id(), now);
        }
        Application a = new Application(Cuid.next(), PartnerApplications.PENDING, "admin", f.name(), f.email(), f.phone(),
                f.businessName(), blankToNull(f.gstin()), blankToNull(f.address()), f.cityId(), pincodes(f.pincodes()),
                incorporationDoc, gstDoc, truthy(f.password()) ? passwords.hash(f.password()) : null, null, null, 0,
                staff.id(), null, null, null, null, null, now, now);
        store.insert(a);
        tellReviewers(a);
        return Map.of("success", true, "id", a.id());
    }

    // ------------------------------------------------------------------------------------------------ reviewing

    /** The applications this staff member may see: {@code {applications, cities, canReview}}. */
    public Map<String, Object> list(Optional<SessionPayload> session, String status) {
        Staff staff = access.requireRole(session, VIEWERS);
        List<String> statuses = switch (status == null ? "pending" : status) {
            case "approved" -> List.of(PartnerApplications.APPROVED);
            case "rejected" -> List.of(PartnerApplications.REJECTED);
            case "all" -> List.of(PartnerApplications.PENDING, PartnerApplications.APPROVED, PartnerApplications.REJECTED);
            default -> List.of(PartnerApplications.PENDING);
        };
        Set<String> mine = staff.isZonalHead() ? managedCityIds(staff) : null;
        Map<String, City> cityById = new LinkedHashMap<>();
        for (City c : cities.findAllByOrderByNameAsc()) {
            cityById.put(c.getId(), c);
        }
        Map<String, String> names = new LinkedHashMap<>();
        List<Map<String, Object>> out = new ArrayList<>();
        for (Application a : store.withStatus(statuses)) {
            if (mine != null && !mine.contains(a.cityId())) {
                continue;
            }
            out.add(view(a, cityById.get(a.cityId()), canReview(staff, a), names));
        }
        List<Map<String, Object>> cityList = new ArrayList<>();
        for (City c : cityById.values()) {
            if (c.isActive() && (mine == null || mine.contains(c.getId()))) {
                cityList.add(Map.of("id", c.getId(), "name", c.getName()));
            }
        }
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("applications", out);
        result.put("cities", cityList);
        result.put("canReview", REVIEWERS.contains(staff.role()));
        return result;
    }

    /** Approve: the partner account is created (or a customer account becomes a partner) and the applicant is told. */
    public Map<String, Object> approve(Optional<SessionPayload> session, String id, String note) {
        Staff staff = access.requireRole(session, REVIEWERS, "Forbidden: Only a Super Admin, an Accountant or the Zonal Head can approve partners");
        Application a = store.find(id == null ? "" : id).orElseThrow(ActionException::recordNotFound);
        requireReviewable(staff, a);
        LocalDateTime now = JsDates.nowUtc();
        Optional<User> existing = users.findUserByEmail(a.email());
        City city = a.cityId() == null ? null : cities.findById(a.cityId()).orElse(null);
        String managerId = city == null ? null : city.getManagerId();
        String partnerId;
        if (existing.isPresent()) {
            User user = existing.get();
            if (!Roles.USER.equals(user.getRole()) && !Roles.UNVERIFIED.equals(user.getRole())) {
                throw invalid("An account with " + a.email() + " already has the role " + user.getRole()
                        + ". Reject this application or change that account first.");
            }
            users.updateRoleManagerAndCityById(user.getId(), Roles.PARTNER, managerId, a.cityId(), now);
            if (a.passwordHash() != null) {
                users.updatePasswordByEmail(user.getEmail(), a.passwordHash(), now);
            }
            partnerId = user.getId();
        } else {
            String phone = a.phone();
            if (phone != null && users.findFirstByPhone(phone).isPresent()) {
                phone = null; // phones are unique; the partner can add theirs later
            }
            String hash = a.passwordHash() != null ? a.passwordHash() : passwords.hash(UUID.randomUUID().toString());
            User partner = User.newUser(Cuid.next(), a.name(), a.email(), phone, hash, Roles.PARTNER, now);
            partner.setCityId(a.cityId());
            partner.setManagerId(managerId);
            users.saveAndFlush(partner);
            partnerId = partner.getId();
        }
        List<String> allowed = city == null || city.getPincodes() == null ? List.of() : Arrays.asList(city.getPincodes());
        String[] pins = a.pincodes().stream().filter(allowed::contains).distinct().toArray(String[]::new);
        if (pins.length > 0) {
            users.updatePincodesById(partnerId, pins, now);
        }
        try {
            ObjectNode business = JsonNodeFactory.instance.objectNode();
            business.put("businessName", a.businessName());
            business.put("gstin", a.gstin() == null ? "" : a.gstin());
            business.put("address", a.address() == null ? "" : a.address());
            invoiceSettings.savePartner(partnerId, business, staff.id());
        } catch (RuntimeException e) {
            log.warn("[partner-apply] business details not saved for {}: {}", partnerId, e.getMessage());
        }
        if (!store.review(a.id(), PartnerApplications.APPROVED, staff.id(), staff.user().getName(), blankToNull(note),
                partnerId, now)) {
            throw invalid("Someone else has just reviewed this application.");
        }
        mail.sendSystemEmailAsync(a.email(), "Your Fonzkart partner account is ready",
                PartnerApplicationEmails.approved(a.name(), a.businessName(), a.email(), a.passwordHash() != null, appUrl));
        return Map.of("success", true, "partnerId", partnerId, "pincodesAdded", pins.length,
                "pincodesSkipped", a.pincodes().size() - pins.length);
    }

    /** Reject with a reason the applicant sees. */
    public Map<String, Object> reject(Optional<SessionPayload> session, String id, String note) {
        Staff staff = access.requireRole(session, REVIEWERS, "Forbidden: Only a Super Admin, an Accountant or the Zonal Head can reject partners");
        Application a = store.find(id == null ? "" : id).orElseThrow(ActionException::recordNotFound);
        requireReviewable(staff, a);
        String reason = note == null ? "" : note.trim();
        if (reason.length() < 5) {
            throw invalid("Write the reason the applicant will see.");
        }
        if (!store.review(a.id(), PartnerApplications.REJECTED, staff.id(), staff.user().getName(), reason, null,
                JsDates.nowUtc())) {
            throw invalid("Someone else has just reviewed this application.");
        }
        mail.sendSystemEmailAsync(a.email(), "Your Fonzkart partner application",
                PartnerApplicationEmails.rejected(a.name(), a.businessName(), reason));
        return Map.of("success", true);
    }

    // ------------------------------------------------------------------------------------------------ documents

    /** A link that opens one document for 10 minutes, for staff who may see the application. */
    public Map<String, Object> documentLink(Optional<SessionPayload> session, String id, String kind) {
        Staff staff = access.requireRole(session, VIEWERS);
        Application a = store.find(id == null ? "" : id).orElseThrow(ActionException::recordNotFound);
        if (staff.isZonalHead() && !managedCityIds(staff).contains(a.cityId())) {
            throw ActionException.forbidden(StaffAccess.FORBIDDEN_SCOPE);
        }
        if (fileName(a, kind) == null) {
            throw ActionException.notFound();
        }
        long expires = JsDates.nowUtc().toEpochSecond(ZoneOffset.UTC) + LINK_SECONDS;
        String payload = a.id() + ":" + kind + ":" + expires;
        String token = b64(payload.getBytes(StandardCharsets.UTF_8)) + "." + b64(mac(payload));
        return Map.of("url", "/api/partner-documents/" + token, "expiresInSeconds", LINK_SECONDS);
    }

    /** The document behind a signed link: {@code [file name, path]}, or empty when the link is wrong or expired. */
    public Optional<Path> document(String token) {
        int dot = token == null ? -1 : token.indexOf('.');
        if (dot <= 0) {
            return Optional.empty();
        }
        try {
            String payload = new String(Base64.getUrlDecoder().decode(token.substring(0, dot)), StandardCharsets.UTF_8);
            byte[] given = Base64.getUrlDecoder().decode(token.substring(dot + 1));
            if (!MessageDigest.isEqual(given, mac(payload))) {
                return Optional.empty();
            }
            String[] parts = payload.split(":");
            if (parts.length != 3 || Long.parseLong(parts[2]) < JsDates.nowUtc().toEpochSecond(ZoneOffset.UTC)) {
                return Optional.empty();
            }
            Optional<Application> a = store.find(parts[0]);
            String name = a.map(x -> fileName(x, parts[1])).orElse(null);
            if (name == null || !SAFE_NAME.matcher(name).matches()) {
                return Optional.empty();
            }
            Path file = docs.resolve(name).normalize();
            return file.startsWith(docs) && Files.isRegularFile(file) ? Optional.of(file) : Optional.empty();
        } catch (IllegalArgumentException e) {
            return Optional.empty();
        }
    }

    // ------------------------------------------------------------------------------------------------ helpers

    private void tellReviewers(Application a) {
        try {
            Set<String> ids = new LinkedHashSet<>();
            for (User u : users.findByRoleOrderByNameAsc(Roles.SUPER_ADMIN)) {
                ids.add(u.getId());
            }
            for (User u : users.findByRoleOrderByNameAsc(Roles.ACCOUNTANT)) {
                ids.add(u.getId());
            }
            City city = a.cityId() == null ? null : cities.findById(a.cityId()).orElse(null);
            if (city != null && truthy(city.getManagerId())) {
                ids.add(city.getManagerId());
            }
            String where = city == null ? "" : " in " + city.getName();
            notify.notifyUsers(new ArrayList<>(ids), "New partner application",
                    a.businessName() + where + " wants to become a partner. Check the documents and approve or reject it.",
                    TYPE, null);
            String html = PartnerApplicationEmails.forReviewers(a, city == null ? "-" : city.getName(), appUrl);
            for (String userId : ids) {
                users.findById(userId).map(User::getEmail).filter(e -> truthy(e))
                        .ifPresent(e -> mail.sendSystemEmailAsync(e, "New partner application: " + a.businessName(), html));
            }
        } catch (RuntimeException e) {
            log.error("[partner-apply] reviewers not told about {}: {}", a.id(), e.getMessage());
        }
    }

    private Map<String, Object> view(Application a, City city, boolean canReview, Map<String, String> names) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", a.id());
        m.put("status", a.status());
        m.put("source", a.source());
        m.put("name", a.name());
        m.put("email", a.email());
        m.put("phone", a.phone());
        m.put("businessName", a.businessName());
        m.put("gstin", a.gstin());
        m.put("address", a.address());
        m.put("city", city == null ? null : Map.of("id", city.getId(), "name", city.getName()));
        m.put("pincodes", a.pincodes());
        m.put("hasGstDocument", a.gstDoc() != null);
        m.put("hasPassword", a.passwordHash() != null || PartnerApplications.APPROVED.equals(a.status()));
        m.put("submittedBy", a.submittedBy() == null ? null
                : names.computeIfAbsent(a.submittedBy(), uid -> users.findById(uid).map(User::getName).orElse("Staff")));
        m.put("reviewedBy", a.reviewedByName());
        m.put("reviewedAt", a.reviewedAt() == null ? null : JsDates.toIsoString(a.reviewedAt()));
        m.put("reviewNote", a.reviewNote());
        m.put("createdAt", JsDates.toIsoString(a.createdAt()));
        m.put("canReview", canReview);
        return m;
    }

    private boolean canReview(Staff staff, Application a) {
        if (!PartnerApplications.PENDING.equals(a.status()) || !REVIEWERS.contains(staff.role())) {
            return false;
        }
        return !staff.isZonalHead() || managedCityIds(staff).contains(a.cityId());
    }

    private void requireReviewable(Staff staff, Application a) {
        if (staff.isZonalHead() && !managedCityIds(staff).contains(a.cityId())) {
            throw ActionException.forbidden(StaffAccess.FORBIDDEN_SCOPE);
        }
        if (!PartnerApplications.PENDING.equals(a.status())) {
            throw invalid("This application has already been " + a.status() + ".");
        }
    }

    private Set<String> managedCityIds(Staff staff) {
        Set<String> ids = new LinkedHashSet<>();
        for (City c : cities.findByManagerId(staff.id())) {
            ids.add(c.getId());
        }
        return ids;
    }

    private static Form clean(Form f) {
        String email = trim(f.email()).toLowerCase(Locale.ROOT);
        String phone = trim(f.phone()).replaceAll("[^0-9+]", "");
        String digits = phone.replaceAll("\\D", "");
        if (digits.length() == 12 && digits.startsWith("91")) {
            digits = digits.substring(2);
        }
        return new Form(trim(f.name()), email, digits.isEmpty() ? "" : "+91" + digits, trim(f.businessName()),
                trim(f.gstin()).toUpperCase(Locale.ROOT).replace(" ", ""), trim(f.address()), trim(f.cityId()),
                trim(f.pincodes()), f.password() == null ? "" : f.password(), trim(f.source()));
    }

    /** What is wrong with the form, or null. {@code needsPassword}: an applicant chooses their own password. */
    private String problem(Form f, boolean needsPassword) {
        if (f.name().length() < 2) {
            return "Enter your full name.";
        }
        if (!EMAIL.matcher(f.email()).matches()) {
            return "Enter a valid email address.";
        }
        if (access.isReservedEmail(f.email())) {
            return AccessRules.SUPER_ADMIN_EMAIL_RESERVED;
        }
        if (!f.phone().matches("\\+91[6-9][0-9]{9}")) {
            return "Enter a 10-digit Indian mobile number.";
        }
        if (f.businessName().length() < 2) {
            return "Enter the business name as on the certificate of incorporation.";
        }
        if (!f.gstin().isEmpty() && !GSTIN.matcher(f.gstin()).matches()) {
            return "The GSTIN has 15 characters, like 29ABCDE1234F1Z5.";
        }
        if (!truthy(f.cityId()) || cities.findById(f.cityId()).filter(City::isActive).isEmpty()) {
            return "Choose the city you will work in.";
        }
        if (needsPassword || truthy(f.password())) {
            if (f.password().length() < 8) {
                return "Choose a password of at least 8 characters.";
            }
        }
        for (String p : f.pincodes().split("[,\\s]+")) {
            if (!p.isEmpty() && !PINCODE.matcher(p).matches()) {
                return "Pincodes have 6 digits: " + p + " is not one.";
            }
        }
        return null;
    }

    /** Why this email or phone cannot become a partner, or null. A customer account may become a partner. */
    private String accountProblem(String email, String phone) {
        Optional<User> byEmail = users.findUserByEmail(email);
        if (byEmail.isPresent()) {
            String role = byEmail.get().getRole();
            if (Roles.PARTNER.equals(role)) {
                return "This email already has a partner account. Sign in to the Partner app instead.";
            }
            if (!Roles.USER.equals(role) && !Roles.UNVERIFIED.equals(role)) {
                return "This email belongs to a Fonzkart staff account. Use another email for the partner account.";
            }
        }
        Optional<User> byPhone = users.findFirstByPhone(phone);
        if (byPhone.isPresent() && !byPhone.get().getEmail().equalsIgnoreCase(email)
                && !Roles.USER.equals(byPhone.get().getRole()) && !Roles.UNVERIFIED.equals(byPhone.get().getRole())) {
            return "This mobile number belongs to another Fonzkart staff account.";
        }
        return null;
    }

    private static List<String> pincodes(String raw) {
        List<String> out = new ArrayList<>();
        for (String p : (raw == null ? "" : raw).split("[,\\s]+")) {
            if (PINCODE.matcher(p).matches() && !out.contains(p) && out.size() < 200) {
                out.add(p);
            }
        }
        return out;
    }

    /** Saves a PDF or image into the private documents folder; null when an optional file is missing. */
    private String saveDocument(MultipartFile file, String kind, boolean required) {
        if (file == null || file.isEmpty()) {
            if (required) {
                throw invalid("Attach the certificate of incorporation (PDF or photo).");
            }
            return null;
        }
        if (file.getSize() > MAX_DOC_BYTES) {
            throw new ActionException(HttpStatus.PAYLOAD_TOO_LARGE, "Each document can be at most 5 MB. Send a smaller PDF or photo.");
        }
        try {
            byte[] bytes = file.getBytes();
            String extension = documentExtension(bytes);
            if (extension == null) {
                throw new ActionException(HttpStatus.UNSUPPORTED_MEDIA_TYPE, "Documents must be a PDF or a photo (JPG, PNG, WebP, HEIC).");
            }
            String name = kind + "-" + System.currentTimeMillis() + "-" + Long.toHexString(RANDOM.nextLong()) + "." + extension;
            Files.createDirectories(docs);
            Files.write(docs.resolve(name), bytes);
            return name;
        } catch (IOException e) {
            log.error("[partner-apply] document not saved: {}", e.getMessage());
            throw new ActionException(HttpStatus.INTERNAL_SERVER_ERROR, "The document could not be saved. Try again.");
        }
    }

    /** PDF, JPEG, PNG, WebP or HEIC, recognised by the first bytes; null for anything else. */
    static String documentExtension(byte[] b) {
        if (b.length >= 5 && b[0] == '%' && b[1] == 'P' && b[2] == 'D' && b[3] == 'F' && b[4] == '-') {
            return "pdf";
        }
        if (b.length >= 3 && (b[0] & 0xFF) == 0xFF && (b[1] & 0xFF) == 0xD8 && (b[2] & 0xFF) == 0xFF) {
            return "jpg";
        }
        if (b.length >= 8 && (b[0] & 0xFF) == 0x89 && b[1] == 'P' && b[2] == 'N' && b[3] == 'G') {
            return "png";
        }
        if (b.length >= 12 && b[0] == 'R' && b[1] == 'I' && b[2] == 'F' && b[3] == 'F'
                && b[8] == 'W' && b[9] == 'E' && b[10] == 'B' && b[11] == 'P') {
            return "webp";
        }
        if (b.length >= 12 && b[4] == 'f' && b[5] == 't' && b[6] == 'y' && b[7] == 'p') {
            String brand = new String(b, 8, 4, StandardCharsets.US_ASCII).toLowerCase(Locale.ROOT);
            if (brand.equals("heic") || brand.equals("heix") || brand.equals("mif1") || brand.equals("msf1")) {
                return "heic";
            }
        }
        return null;
    }

    private static String fileName(Application a, String kind) {
        return switch (kind == null ? "" : kind) {
            case "incorporation" -> a.incorporationDoc();
            case "gst" -> a.gstDoc();
            default -> null;
        };
    }

    /** True when {@code key} has been used {@code max} times in the last hour (and counts this use otherwise). */
    private boolean tooMany(String key, int max) {
        long now = System.currentTimeMillis();
        List<Long> times = recent.computeIfAbsent(key, k -> new ArrayList<>());
        synchronized (times) {
            times.removeIf(t -> now - t > 3_600_000L);
            if (times.size() >= max) {
                return true;
            }
            times.add(now);
            return false;
        }
    }

    private byte[] mac(String payload) {
        try {
            Mac m = Mac.getInstance("HmacSHA256");
            m.init(new SecretKeySpec(linkKey, "HmacSHA256"));
            return m.doFinal(payload.getBytes(StandardCharsets.UTF_8));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private static byte[] keyFrom(String secret) {
        try {
            if (secret == null || secret.isBlank()) {
                byte[] random = new byte[32];
                RANDOM.nextBytes(random);
                return random;
            }
            return MessageDigest.getInstance("SHA-256").digest(("partner-docs:" + secret).getBytes(StandardCharsets.UTF_8));
        } catch (Exception e) {
            throw new IllegalStateException(e);
        }
    }

    private static String b64(byte[] bytes) {
        return Base64.getUrlEncoder().withoutPadding().encodeToString(bytes);
    }

    private static String trim(String s) {
        return s == null ? "" : s.trim();
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }

    private static ActionException invalid(String message) {
        return new ActionException(HttpStatus.BAD_REQUEST, message);
    }
}
