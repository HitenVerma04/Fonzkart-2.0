package in.fonzkart.backend.partnercategory;

import in.fonzkart.backend.auth.rules.Roles;
import in.fonzkart.backend.auth.rules.StaffAccess;
import in.fonzkart.backend.auth.rules.StaffAccess.Staff;
import in.fonzkart.backend.auth.session.SessionPayload;
import in.fonzkart.backend.city.service.CityAccess;
import in.fonzkart.backend.order.service.OrderNotifications;
import in.fonzkart.backend.partnercategory.PartnerCategoryStore.CategoryRequest;
import in.fonzkart.backend.shared.id.Cuid;
import in.fonzkart.backend.shared.time.JsDates;
import in.fonzkart.backend.shared.web.ActionException;
import in.fonzkart.backend.user.entity.User;
import in.fonzkart.backend.user.repository.UserRepository;
import java.time.LocalDateTime;
import java.util.ArrayList;
import java.util.Arrays;
import java.util.HashMap;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import org.springframework.stereotype.Service;
import org.springframework.transaction.annotation.Transactional;

/**
 * A partner's device categories (Partner app, website): the partner ticks the categories they take orders for. The
 * first choice is theirs alone; after that, dropping a category is immediate and adding one is a request that an admin,
 * or the zonal head of the partner's city, approves (all or some) or rejects, usually within a day (Admin app,
 * website). Both sides get a notification. Orders are routed only to partners who take their category
 * (OrderPeopleRepository.findPartnerForPincodeAndCategory).
 */
@Service
public class PartnerCategoryService {

    static final String TYPE = "category_request";
    static final String APPROVAL_TIME = "Approval usually takes up to 1 day.";

    private final PartnerCategoryStore store;
    private final UserRepository users;
    private final StaffAccess staffAccess;
    private final CityAccess cityAccess;
    private final OrderNotifications notifications;

    public PartnerCategoryService(PartnerCategoryStore store, UserRepository users, StaffAccess staffAccess,
                                  CityAccess cityAccess, OrderNotifications notifications) {
        this.store = store;
        this.users = users;
        this.staffAccess = staffAccess;
        this.cityAccess = cityAccess;
        this.notifications = notifications;
    }

    // ------------------------------------------------------------------ partner

    /** The partner's categories (empty: not chosen yet), every option, and their requests (newest first). */
    public Map<String, Object> mine(Optional<SessionPayload> session) {
        User partner = partner(session);
        String[] categories = store.categoriesOf(partner.getId());
        Map<String, Object> out = new LinkedHashMap<>();
        out.put("categories", Arrays.asList(categories));
        out.put("chosen", categories.length > 0);
        out.put("options", PartnerCategories.options());
        out.put("approvalTime", APPROVAL_TIME);
        out.put("requests", store.ofPartner(partner.getId()).stream().map(this::view).toList());
        return out;
    }

    /**
     * Saves the partner's ticked categories. The first time, any of them; after that only fewer (adding one needs
     * approval: {@link #ask}).
     */
    @Transactional
    public Map<String, Object> choose(Optional<SessionPayload> session, List<String> ticked) {
        User partner = partner(session);
        List<String> chosen = PartnerCategories.clean(ticked);
        if (chosen == null) {
            return Map.of("error", "Unknown category.");
        }
        if (chosen.isEmpty()) {
            return Map.of("error", "Choose at least one category.");
        }
        List<String> current = Arrays.asList(store.categoriesOf(partner.getId()));
        if (!current.isEmpty()) {
            List<String> added = chosen.stream().filter(c -> !current.contains(c)).toList();
            if (!added.isEmpty()) {
                return Map.of("error", "Adding " + PartnerCategories.names(added) + " needs approval: ask for it instead. "
                        + APPROVAL_TIME);
            }
        }
        store.setCategories(partner.getId(), chosen.toArray(String[]::new), JsDates.nowUtc());
        return Map.of("success", true, "categories", chosen);
    }

    /** Asks for more categories; the reviewers are notified. */
    @Transactional
    public Map<String, Object> ask(Optional<SessionPayload> session, List<String> categories, String note) {
        User partner = partner(session);
        List<String> current = Arrays.asList(store.categoriesOf(partner.getId()));
        if (current.isEmpty()) {
            return Map.of("error", "Choose your categories first: the first choice needs no approval.");
        }
        List<String> cleaned = PartnerCategories.clean(categories);
        if (cleaned == null) {
            return Map.of("error", "Unknown category.");
        }
        Set<String> wanted = new LinkedHashSet<>(cleaned);
        wanted.removeAll(current);
        if (wanted.isEmpty()) {
            return Map.of("error", cleaned.isEmpty() ? "Choose at least one category to ask for."
                    : "You already take orders for these categories.");
        }
        for (CategoryRequest r : store.ofPartner(partner.getId())) {
            if (PartnerCategoryStore.PENDING.equals(r.status())) {
                wanted.removeAll(Arrays.asList(r.categories()));
            }
        }
        if (wanted.isEmpty()) {
            return Map.of("error", "These categories are already in a request waiting for approval.");
        }
        String trimmedNote = blankToNull(note);
        if (trimmedNote != null && trimmedNote.length() > 500) {
            trimmedNote = trimmedNote.substring(0, 500);
        }
        CategoryRequest r = new CategoryRequest(Cuid.next(), partner.getId(), wanted.toArray(String[]::new), trimmedNote,
                PartnerCategoryStore.PENDING, new String[0], null, null, null, JsDates.nowUtc());
        store.insert(r);

        List<String> reviewers = new ArrayList<>(notifications.adminIds());
        if (partner.getManagerId() != null) {
            reviewers.add(partner.getManagerId());
        }
        notifications.notifyUsers(reviewers, "Category request",
                partner.getName() + " asks to take orders for " + PartnerCategories.names(wanted)
                        + ". Review it under Category requests (Admin app or website).", TYPE, null);
        return Map.of("success", true, "id", r.id());
    }

    @Transactional
    public Map<String, Object> cancel(Optional<SessionPayload> session, String id) {
        User partner = partner(session);
        CategoryRequest r = store.find(id).filter(x -> x.partnerId().equals(partner.getId()))
                .orElseThrow(ActionException::notFound);
        if (!store.close(r.id(), PartnerCategoryStore.CANCELLED, new String[0], null, partner.getId(), JsDates.nowUtc())) {
            return Map.of("error", "This request was already " + r.status().toLowerCase() + ".");
        }
        return Map.of("success", true);
    }

    // ------------------------------------------------------------------ reviewers (admins, zonal heads)

    /** Pending requests (oldest first) or decided ones (newest first), limited to what this reviewer may decide. */
    public List<Map<String, Object>> list(Optional<SessionPayload> session, boolean pending) {
        Staff staff = staffAccess.requireRole(session, StaffAccess.CITY_STAFF);
        List<CategoryRequest> found = pending ? store.pending() : store.decided();
        Map<String, Optional<User>> partners = new HashMap<>();
        List<Map<String, Object>> out = new ArrayList<>();
        for (CategoryRequest r : found) {
            if (staff.isZonalHead() && !mayReview(session, r.partnerId())) {
                continue;
            }
            Optional<User> partner = partners.computeIfAbsent(r.partnerId(), users::findById);
            Map<String, Object> v = view(r);
            v.put("partner", partner.map(p -> {
                Map<String, Object> m = new LinkedHashMap<>();
                m.put("id", p.getId());
                m.put("name", p.getName());
                m.put("email", p.getEmail());
                m.put("phone", p.getPhone());
                m.put("categories", Arrays.asList(store.categoriesOf(p.getId())));
                return m;
            }).orElse(null));
            out.add(v);
        }
        return out;
    }

    /** Adds the chosen categories (all of the request's when none are given) to the partner. */
    @Transactional
    public Map<String, Object> approve(Optional<SessionPayload> session, String id, List<String> chosen, String note) {
        CategoryRequest r = store.find(id).orElseThrow(ActionException::notFound);
        cityAccess.requirePartner(session, r.partnerId());
        if (!PartnerCategoryStore.PENDING.equals(r.status())) {
            return Map.of("error", "This request was already " + r.status().toLowerCase() + ".");
        }
        Set<String> approve = new LinkedHashSet<>(Arrays.asList(r.categories()));
        if (chosen != null) {
            approve.retainAll(chosen);
        }
        if (approve.isEmpty()) {
            return Map.of("error", "Choose at least one category to approve, or reject the request.");
        }
        User partner = users.findById(r.partnerId()).orElseThrow(ActionException::notFound);
        if (!Roles.PARTNER.equals(partner.getRole())) {
            return Map.of("error", partner.getName() + " is no longer a partner.");
        }
        LocalDateTime now = JsDates.nowUtc();
        String reviewNote = blankToNull(note);
        if (!store.close(r.id(), PartnerCategoryStore.APPROVED, approve.toArray(String[]::new), reviewNote,
                session.map(s -> s.user().id()).orElse(null), now)) {
            return Map.of("error", "This request was already decided.");
        }
        Set<String> categories = new LinkedHashSet<>(Arrays.asList(store.categoriesOf(partner.getId())));
        categories.addAll(approve);
        List<String> ordered = PartnerCategories.clean(categories);
        store.setCategories(partner.getId(), (ordered == null ? List.copyOf(categories) : ordered).toArray(String[]::new), now);

        int left = r.categories().length - approve.size();
        notifications.notifyUsers(List.of(partner.getId()), "Categories approved",
                "You can now take orders for " + PartnerCategories.names(approve) + "."
                        + (left > 0 ? " " + left + " not approved." : "")
                        + (reviewNote != null ? " Note: " + reviewNote : ""), TYPE, null);
        return Map.of("success", true, "approved", approve.size());
    }

    @Transactional
    public Map<String, Object> reject(Optional<SessionPayload> session, String id, String note) {
        CategoryRequest r = store.find(id).orElseThrow(ActionException::notFound);
        cityAccess.requirePartner(session, r.partnerId());
        String reviewNote = blankToNull(note);
        if (!store.close(r.id(), PartnerCategoryStore.REJECTED, new String[0], reviewNote,
                session.map(s -> s.user().id()).orElse(null), JsDates.nowUtc())) {
            return Map.of("error", "This request was already " + r.status().toLowerCase() + ".");
        }
        notifications.notifyUsers(List.of(r.partnerId()), "Category request not approved",
                "Your request for " + PartnerCategories.names(Arrays.asList(r.categories())) + " was not approved."
                        + (reviewNote != null ? " Reason: " + reviewNote : ""), TYPE, null);
        return Map.of("success", true);
    }

    // ------------------------------------------------------------------ helpers

    private User partner(Optional<SessionPayload> session) {
        Staff staff = staffAccess.requireRole(session, List.of(Roles.PARTNER),
                "Only partners choose device categories.");
        return users.findById(staff.id()).orElseThrow(ActionException::notFound);
    }

    private boolean mayReview(Optional<SessionPayload> session, String partnerId) {
        try {
            cityAccess.requirePartner(session, partnerId);
            return true;
        } catch (ActionException e) {
            return false;
        }
    }

    private Map<String, Object> view(CategoryRequest r) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("id", r.id());
        m.put("partnerId", r.partnerId());
        m.put("categories", Arrays.asList(r.categories()));
        m.put("note", r.note());
        m.put("status", r.status());
        m.put("approved", Arrays.asList(r.approved()));
        m.put("reviewNote", r.reviewNote());
        m.put("reviewedAt", r.reviewedAt() == null ? null : JsDates.toIsoString(r.reviewedAt()));
        m.put("createdAt", r.createdAt() == null ? null : JsDates.toIsoString(r.createdAt()));
        return m;
    }

    private static String blankToNull(String s) {
        return s == null || s.isBlank() ? null : s.trim();
    }
}
