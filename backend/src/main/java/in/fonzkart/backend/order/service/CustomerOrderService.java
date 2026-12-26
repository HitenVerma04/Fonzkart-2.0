package in.fonzkart.backend.order.service;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.ObjectMapper;
import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import com.fasterxml.jackson.databind.node.ObjectNode;
import in.fonzkart.backend.auth.config.AuthProperties;
import in.fonzkart.backend.auth.rules.Roles;
import in.fonzkart.backend.auth.session.SessionPayload;
import in.fonzkart.backend.auth.session.SessionUser;
import in.fonzkart.backend.catalog.dto.VariantWithModelDto;
import in.fonzkart.backend.catalog.service.VariantCatalogService;
import in.fonzkart.backend.order.dto.AppOrderDto;
import in.fonzkart.backend.order.entity.CustomerOrder;
import in.fonzkart.backend.order.repository.CustomerOrderRepository;
import in.fonzkart.backend.order.repository.OrderPeopleRepository;
import in.fonzkart.backend.order.rules.OrderJson;
import in.fonzkart.backend.order.rules.OrderRefs;
import in.fonzkart.backend.order.rules.OrderStatus;
import in.fonzkart.backend.partnercategory.PartnerCategories;
import in.fonzkart.backend.pricing.engine.PriceSheet;
import in.fonzkart.backend.pricing.engine.SheetPricer;
import in.fonzkart.backend.pricing.service.PricingService;
import in.fonzkart.backend.rider.entity.Rider;
import in.fonzkart.backend.rider.repository.RiderRepository;
import in.fonzkart.backend.shared.mail.MailService;
import in.fonzkart.backend.shared.text.JsText;
import in.fonzkart.backend.shared.time.JsDates;
import in.fonzkart.backend.shared.web.ActionException;
import in.fonzkart.backend.user.entity.User;
import in.fonzkart.backend.user.repository.UserRepository;
import in.fonzkart.backend.user.service.AccountDeletionService;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.LinkedHashSet;
import java.util.List;
import java.util.Objects;
import java.util.Map;
import java.util.Optional;
import java.util.Set;
import java.util.UUID;
import org.slf4j.Logger;
import org.slf4j.LoggerFactory;
import org.springframework.beans.factory.annotation.Value;
import org.springframework.stereotype.Service;
import org.springframework.web.util.HtmlUtils;

/**
 * The customer's side of an order: actions/orders.ts (placeOrder, getUserOrders, requestServiceArea) and
 * lib/store.ts → addOrder (routing to a partner, staff notifications and emails).
 * <p>
 * Unlike the original, placeOrder does not trust a price sent by the browser or app: the price is calculated here
 * from the variant's base price and the answers, with the same pricing rules as the quote
 * ({@link PricingService#calculatePrice}). The response includes the order's id, number and that price.
 */
@Service
public class CustomerOrderService {

    private static final Logger log = LoggerFactory.getLogger(CustomerOrderService.class);
    private static final JsonNodeFactory F = JsonNodeFactory.instance;

    public record PlaceOrderRequest(String device, String variant, String address, String pincode,
                                    JsonNode location, JsonNode answers, String category) {
    }

    private final CustomerOrderRepository orders;
    private final OrderPeopleRepository people;
    private final UserRepository users;
    private final RiderRepository riders;
    private final VariantCatalogService variants;
    private final PricingService pricing;
    private final OrderNotifications notify;
    private final AppOrderMapper mapper;
    private final OrderJson json;
    private final MailService mail;
    private final ObjectMapper objectMapper;
    private final String appUrl;
    private final String serviceAreaEmail;
    private final OrderRefService refs;
    private final PickupAlarm alarm;

    public CustomerOrderService(CustomerOrderRepository orders, OrderPeopleRepository people, UserRepository users,
                                RiderRepository riders, VariantCatalogService variants, PricingService pricing,
                                OrderNotifications notify, AppOrderMapper mapper, OrderJson json, MailService mail,
                                ObjectMapper objectMapper, AuthProperties auth, OrderRefService refs, PickupAlarm alarm,
                                @Value("${SUPERADMIN_EMAIL:admin@fonzkart.in}") String serviceAreaEmail) {
        this.orders = orders;
        this.people = people;
        this.users = users;
        this.riders = riders;
        this.variants = variants;
        this.pricing = pricing;
        this.notify = notify;
        this.mapper = mapper;
        this.json = json;
        this.mail = mail;
        this.objectMapper = objectMapper;
        this.appUrl = auth.appUrl();
        this.serviceAreaEmail = serviceAreaEmail;
        this.refs = refs;
        this.alarm = alarm;
    }

    // ------------------------------------------------------------------------------------------------ placeOrder

    public Map<String, Object> placeOrder(Optional<SessionPayload> session, PlaceOrderRequest r) {
        SessionUser me = activeUser(session).orElseThrow(ActionException::unauthorized);
        // Quick booking: answers.draft = true places the order with email + mobile only (no address or slot yet).
        boolean draft = r != null && r.answers() != null && r.answers().path("draft").asBoolean(false);
        if (r == null || !JsText.truthy(r.device()) || !JsText.truthy(r.variant()) || (r.address() == null && !draft)) {
            throw OrderAccess.invalid("Invalid: Order details");
        }
        String device = withoutRepeatedBrand(JsText.trim(r.device()));
        String deviceName = device + " (" + r.variant() + ")";
        Priced priced = priced(r.device(), r.variant(), r.answers());
        int price = (int) priced.quote().price();

        Double lat = null;
        Double lng = null;
        if (r.location() != null && r.location().isObject()) {
            lat = r.location().path("lat").isNumber() ? r.location().get("lat").asDouble() : null;
            lng = r.location().path("lng").isNumber() ? r.location().get("lng").asDouble() : null;
        }
        // order.answers ? JSON.stringify(order.answers) : null, with the device category recorded in them (partners
        // choose the categories they take: PartnerCategories).
        String category = priced.category();
        ObjectNode answers = r.answers() != null && r.answers().isObject()
                ? (ObjectNode) r.answers().deepCopy() : objectMapper.createObjectNode();
        if (PartnerCategories.isKnown(category)) {
            answers.put(PartnerCategories.ORDER_KEY, category);
        }
        // Quick booking keeps one lead per customer and device: booking the same device again updates it (answers,
        // price, pincode) and keeps its staff ID, so the Leads screen does not fill with copies.
        Optional<CustomerOrder> openLead = draft
                ? orders.findFirstByUserIdAndStatusAndDeviceOrderByCreatedAtDesc(me.id(), OrderStatus.PENDING_DETAILS, deviceName)
                : Optional.empty();
        String keptRef = openLead.map(o -> OrderRefs.stored(o.getAnswers())).orElse(null);
        // The staff ID (OrderRefs, #NRWMMKA1): ours to give, never the client's.
        answers.put(OrderRefs.KEY, keptRef != null ? keptRef : refs.reserve(category, r.pincode()));
        String answersText = json.stringify(answers);

        if (draft) {
            // No message to the customer here: the app goes straight on to the address, slot and payout screen.
            CustomerOrder order;
            if (openLead.isPresent()) {
                order = openLead.get();
                order.setPrice(price);
                order.setPickup("", r.pincode(), null, null);
                order.setAnswers(answersText);
                order.touch(JsDates.nowUtc());
                orders.saveAndFlush(order);
            } else {
                CustomerOrder saved = orders.saveAndFlush(CustomerOrder.newOrder(UUID.randomUUID().toString(), me.id(),
                        deviceName, price, OrderStatus.PENDING_DETAILS, "", r.pincode(), null, null, answersText, null,
                        JsDates.nowUtc()));
                order = orders.findById(saved.getId()).orElse(saved);
            }
            pricing.logQuote("order", order.getId(), priced.variant(), priced.quote(), priced.answers());
            return placed(order);
        }

        // The order stays with the admins for the first PARTNER_HOLD_MINUTES; then releaseToPartners() routes it
        // (one covering partner: theirs; several: offered to all, the first to accept gets it; none: staff route it).
        holdForAdmins(answers);
        answersText = json.stringify(answers);
        CustomerOrder saved = orders.saveAndFlush(CustomerOrder.newOrder(UUID.randomUUID().toString(), me.id(),
                deviceName, price, OrderStatus.PENDING, r.address(), r.pincode(), lat, lng, answersText,
                null, JsDates.nowUtc()));
        CustomerOrder order = orders.findById(saved.getId()).orElse(saved);
        pricing.logQuote("order", order.getId(), priced.variant(), priced.quote(), priced.answers());

        Optional<User> customer = users.findById(me.id());
        broadcastNewOrder(order, null, List.of(), customer.map(User::getName).orElse(null));
        customer.map(User::getEmail).filter(JsText::truthy).ifPresent(email ->
                mail.sendSystemEmailAsync(email, "Fonzkart: Order Confirmed",
                        orderConfirmedHtml(me.name(), device, r.variant(), price)));
        notify.notifyCustomer(me.id(), "Order placed", "Your order for "
                + deviceName + " is placed. We will assign an executive for the pickup shortly.", order.getId());

        Map<String, Object> result = new LinkedHashMap<>();
        result.put("success", true);
        result.put("id", order.getId());
        result.put("orderNumber", order.orderNumberValue());
        result.put("price", price);
        return result;
    }

    private static Map<String, Object> placed(CustomerOrder order) {
        Map<String, Object> result = new LinkedHashMap<>();
        result.put("success", true);
        result.put("id", order.getId());
        result.put("orderNumber", order.orderNumberValue());
        result.put("price", order.getPrice());
        return result;
    }

    // ------------------------------------------------------------------------------- quick booking: details

    /** Body of the details step: the customer's name, pickup address, and slot/payout answers. */
    public record PickupDetailsRequest(String firstName, String lastName, String address, String pincode,
            JsonNode location, JsonNode answers) {
    }

    /** The customer completes their own quick-booking order. */
    public Map<String, Object> completeMyOrder(Optional<SessionPayload> session, String id, PickupDetailsRequest r) {
        SessionUser me = activeUser(session).orElseThrow(ActionException::unauthorized);
        CustomerOrder order = orders.findById(id).filter(o -> Objects.equals(o.getUserId(), me.id()))
                .orElseThrow(() -> OrderAccess.invalid("Order not found"));
        return completeDetails(order, r);
    }

    /**
     * A quick-booking order gets its pickup details (from the customer, or from staff on the Leads screen) and is
     * then placed as usual: routed to partners, announced, and confirmed to the customer.
     */
    public Map<String, Object> completeDetails(CustomerOrder order, PickupDetailsRequest r) {
        if (!OrderStatus.PENDING_DETAILS.equals(order.getStatus())) {
            throw OrderAccess.invalid("This order already has its pickup details");
        }
        if (r == null || !JsText.truthy(r.address()) || !JsText.truthy(r.pincode())) {
            throw OrderAccess.invalid("Enter the pickup address and pincode");
        }
        String name = (clean(r.firstName()) + " " + clean(r.lastName())).trim();
        Optional<User> customer = users.findById(order.getUserId());
        if (!name.isEmpty()) {
            customer.ifPresent(u -> users.updateProfileByEmail(u.getEmail(), name, u.getPhone(), JsDates.nowUtc()));
        }

        ObjectNode answers = objectMapper.createObjectNode();
        try {
            JsonNode old = order.getAnswers() == null ? null : objectMapper.readTree(order.getAnswers());
            if (old != null && old.isObject()) {
                answers.setAll((ObjectNode) old);
            }
        } catch (Exception e) {
            log.warn("Order {} answers unreadable", order.getId());
        }
        String ref = OrderRefs.stored(order.getAnswers());
        if (r.answers() != null && r.answers().isObject()) {
            answers.setAll((ObjectNode) r.answers().deepCopy());
        }
        answers.remove("draft");
        if (ref != null) {
            answers.put(OrderRefs.KEY, ref);
        } else {
            answers.remove(OrderRefs.KEY);
        }
        if (!name.isEmpty()) {
            answers.put("firstName", clean(r.firstName()));
            answers.put("lastName", clean(r.lastName()));
        }

        Double lat = null;
        Double lng = null;
        if (r.location() != null && r.location().isObject()) {
            lat = r.location().path("lat").isNumber() ? r.location().get("lat").asDouble() : null;
            lng = r.location().path("lng").isNumber() ? r.location().get("lng").asDouble() : null;
        }
        String pincode = clean(r.pincode());
        holdForAdmins(answers); // partners get it after PARTNER_HOLD_MINUTES (releaseToPartners)

        order.setPickup(clean(r.address()), pincode, lat, lng);
        order.setAnswers(json.stringify(answers));
        order.setStatus(OrderStatus.PENDING);
        order.setPartnerId(null);
        order.touch(JsDates.nowUtc());
        orders.saveAndFlush(order);

        String customerName = name.isEmpty() ? customer.map(User::getName).orElse(null) : name;
        broadcastNewOrder(order, null, List.of(), customerName);
        String device = order.getDevice();
        customer.map(User::getEmail).filter(JsText::truthy).ifPresent(email ->
                mail.sendSystemEmailAsync(email, "Fonzkart: Order Confirmed",
                        orderConfirmedHtml(customerName, device, "", order.getPrice())));
        notify.notifyCustomer(order.getUserId(), "Order placed", "Your order for "
                + device + " is placed. We will assign an executive for the pickup shortly.", order.getId());
        return placed(order);
    }

    /** Leads: quick-booking orders still without pickup details, newest first, with the customer to call. */
    public List<Map<String, Object>> leads() {
        List<Map<String, Object>> out = new ArrayList<>();
        for (CustomerOrder o : orders.findByStatusOrderByCreatedAtDesc(OrderStatus.PENDING_DETAILS)) {
            Optional<User> u = users.findById(o.getUserId());
            Map<String, Object> row = new LinkedHashMap<>();
            row.put("id", o.getId());
            row.put("orderNumber", o.orderNumberValue());
            row.put("orderRef", o.ref());
            row.put("device", o.getDevice());
            row.put("price", o.getPrice());
            row.put("createdAt", o.getCreatedAt() == null ? null : o.getCreatedAt().toString());
            row.put("name", u.map(User::getName).orElse(""));
            row.put("email", u.map(User::getEmail).orElse(""));
            String phone = "";
            try {
                JsonNode a = o.getAnswers() == null ? null : objectMapper.readTree(o.getAnswers());
                phone = a == null ? "" : a.path("phone").asText("");
            } catch (Exception ignored) {
                // a lead without readable answers still shows the account phone
            }
            row.put("phone", phone.isEmpty() ? u.map(User::getPhone).orElse("") : phone);
            out.add(row);
        }
        return out;
    }

    private static String clean(String s) {
        return s == null ? "" : s.trim();
    }

    /**
     * The device name with a brand said twice said once: "OnePlus OnePlus Nord 4" → "OnePlus Nord 4", as the website
     * named devices whose model name already starts with the brand. Any other name is returned as it is.
     */
    static String withoutRepeatedBrand(String device) {
        String[] w = device.trim().split("\\s+");
        for (int k = 2; k >= 1; k--) {
            if (w.length > 2 * k) {
                boolean repeated = true;
                for (int i = 0; i < k && repeated; i++) {
                    repeated = w[i].equalsIgnoreCase(w[k + i]);
                }
                if (repeated) {
                    return String.join(" ", java.util.Arrays.copyOfRange(w, k, w.length));
                }
            }
        }
        return device.trim();
    }

    /**
     * The price an order for this device and these answers gets: the variant's base price and the pricing rules of
     * the category the website's sell flow uses for the model ({@link #sellCategory}). placeOrder records exactly this
     * price, so the apps show it as the final quote ({@code POST /api/orders/quote}).
     */
    public Map<String, Object> quote(String device, String variantName, JsonNode answers) {
        Priced priced = priced(device, variantName, answers);
        pricing.logQuote("quote", null, priced.variant(), priced.quote(), priced.answers());
        SheetPricer.Result result = priced.quote().result();
        Map<String, Object> m = new LinkedHashMap<>();
        m.put("price", (int) priced.quote().price());
        m.put("basePrice", priced.variant().basePrice());
        m.put("category", priced.category());
        m.put("confidence", result.confidence());
        m.put("floorApplied", result.floorApplied());
        m.put("breakdown", result.breakdown());
        m.put("engineVersion", priced.quote().sheet().engineVersion());
        return m;
    }

    /** The price sheet the apps price a device with as the customer answers (GET /api/pricing/sheet). */
    public PriceSheet sheet(String device, String variantName) {
        if (!JsText.truthy(device) || !JsText.truthy(variantName)) {
            throw OrderAccess.invalid("Invalid: Order details");
        }
        VariantWithModelDto variant = findDevice(device, variantName)
                .orElseThrow(() -> OrderAccess.invalid("Invalid: Device not found"));
        return pricing.sheetFor(variant);
    }

    /** A device priced for these answers. */
    record Priced(VariantWithModelDto variant, PricingService.Quote quote, JsonNode answers, String category) {
    }

    private Priced priced(String device, String variantName, JsonNode answers) {
        if (!JsText.truthy(device) || !JsText.truthy(variantName)) {
            throw OrderAccess.invalid("Invalid: Order details");
        }
        VariantWithModelDto variant = findDevice(device, variantName)
                .orElseThrow(() -> OrderAccess.invalid("Invalid: Device not found"));
        String category = sellCategory(variant.model() == null ? null : variant.model().category());
        JsonNode pricingAnswers = answers != null && answers.isObject() ? answers : F.objectNode();
        return new Priced(variant, pricing.quote(variant, pricingAnswers), pricingAnswers, category);
    }

    /**
     * The priced catalog variant for a device as the apps name it ("iPhone 13") or as the website's sell flow does,
     * with the brand in front ("Apple iPhone 13"). A leading brand is accepted only when it is the found model's brand
     * (its id is the brand name in lower case with dashes, as addBrand makes it).
     */
    public Optional<VariantWithModelDto> findDevice(String device, String variantName) {
        String name = JsText.trim(device);
        Optional<VariantWithModelDto> exact = priced(variants.findVariantByName(name + " (" + variantName + ")"));
        if (exact.isPresent()) {
            return exact;
        }
        for (int space = name.indexOf(' '); space > 0; space = name.indexOf(' ', space + 1)) {
            String brand = JsText.lower(name.substring(0, space)).replaceAll("\\s+", "-");
            Optional<VariantWithModelDto> found = priced(variants.findVariantByName(name.substring(space + 1).trim() + " (" + variantName + ")"))
                    .filter(v -> v.model() != null && brand.equals(v.model().brandId()));
            if (found.isPresent()) {
                return found;
            }
        }
        return Optional.empty();
    }

    private static Optional<VariantWithModelDto> priced(Optional<VariantWithModelDto> variant) {
        return variant.filter(v -> v.basePrice() != null);
    }

    /**
     * The category the website's sell flow prices a model with: the category tiles of components/sell/CategorySelector.tsx
     * (smartphone, tablet, camera, laptop, watch, smarttv, console, desktop, earbuds), whatever alias the model is stored
     * with. The same mapping as the apps' sellCategoryOf (mobile/packages/core). Never taken from the request, so a
     * client cannot pick a category without deductions.
     */
    public static String sellCategory(String modelCategory) {
        String c = modelCategory == null ? "" : JsText.lower(JsText.trim(modelCategory));
        return switch (c) {
            case "" -> "smartphone";
            case "mobile" -> "smartphone";
            case "ipad" -> "tablet";
            case "smartwatch" -> "watch";
            case "tv" -> "smarttv";
            default -> c;
        };
    }

    /** Minutes a new order stays with the admins (they may route it themselves) before partners get it. */
    public static final int PARTNER_HOLD_MINUTES = 5;
    /** In the order's answers: true while the order is held for the admins (OrderAccess hides it from partners). */
    public static final String PARTNERS_HELD = "partnersHeld";
    /** In the order's answers: when (epoch ms) the hold ends. */
    public static final String PARTNERS_AT = "partnersAtMs";

    private static void holdForAdmins(ObjectNode answers) {
        answers.put(PARTNERS_HELD, true);
        answers.put(PARTNERS_AT, System.currentTimeMillis() + PARTNER_HOLD_MINUTES * 60_000L);
    }

    /**
     * The hold is over: route the order as placing it used to. One partner covers its pincode and takes its
     * category: theirs. Several: offered to all of them, the first to accept gets it (OrderWorkflow.acceptOrder).
     * None: it stays unrouted for staff to route. An order the admins already routed, gave an executive or cancelled
     * only loses the hold. Returns true when partners were told.
     */
    @org.springframework.transaction.annotation.Transactional
    public boolean releaseToPartners(String orderId) {
        CustomerOrder order = orders.lockById(orderId).orElse(null);
        if (order == null) {
            return false;
        }
        ObjectNode answers = json.parseAnswers(order.getAnswers());
        if (!answers.path(PARTNERS_HELD).asBoolean(false)) {
            return false;
        }
        boolean open = !JsText.truthy(order.getPartnerId()) && !JsText.truthy(order.getRiderId())
                && OrderStatus.PENDING.equals(order.getStatus());
        String category = answers.path(PartnerCategories.ORDER_KEY).asText("");
        answers.remove(PARTNERS_HELD);
        List<User> covering = open && JsText.truthy(order.getPincode())
                ? people.findPartnersForPincodeAndCategory(order.getPincode(), category) : List.of();
        User routed = covering.size() == 1 ? covering.get(0) : null;
        List<User> offered = covering.size() > 1 ? covering : List.of();
        order.setAnswers(json.stringify(answers));
        if (routed != null) {
            order.setPartnerId(routed.getId());
        }
        order.touch(JsDates.nowUtc());
        orders.saveAndFlush(order);
        if (open && (routed != null || !offered.isEmpty())) {
            notifyPartners(order, routed, offered);
        }
        return open;
    }

    /** The partners an order is released to: the offer (or "New pickup for you"), the ringing and the email. */
    private void notifyPartners(CustomerOrder order, User routed, List<User> offered) {
        try {
            String customerId = order.getUserId();
            String area = JsText.truthy(order.getPincode()) ? order.getPincode() : "unknown area";
            List<User> partners = routed != null ? List.of(routed) : offered;
            List<String> ids = partners.stream().map(User::getId).filter(id -> !Objects.equals(id, customerId)).toList();
            if (ids.isEmpty()) {
                return;
            }
            if (routed == null) {
                String offer = "Order " + order.ref() + ": " + order.getDevice() + " in " + area + ", "
                        + OrderWorkflow.rupees(order.getPrice()) + ". Accept it before another partner does.";
                notify.notifyUsers(ids, "New pickup near you", offer, OrderNotifications.ORDER_OPEN, order.getId(),
                        true, PickupAlarm.CATEGORY);
                alarm.ring(order.getId(), ids, "New pickup near you", offer, OrderNotifications.ORDER_OPEN);
            } else {
                String text = "Order " + order.ref() + ": " + order.getDevice() + " in " + area + ", "
                        + OrderWorkflow.rupees(order.getPrice()) + ". Assign an executive.";
                notify.notifyUsers(ids, "New pickup for you", text, "order_new", order.getId(), true);
                alarm.ring(order.getId(), ids, "New pickup for you", text, "order_new");
            }
            String customerName = users.findById(customerId).map(User::getName).orElse(null);
            String html = newOrderAlertHtml(order, customerName);
            for (User p : partners) {
                if (JsText.truthy(p.getEmail()) && !Objects.equals(p.getId(), customerId)) {
                    mail.sendSystemEmailAsync(p.getEmail(),
                            "New Order Alert: " + order.ref() + " (" + order.getPincode() + ")", html);
                }
            }
        } catch (RuntimeException e) {
            log.error("Partner notification failed: {}", e.getMessage());
        }
    }

    /**
     * addOrder(): notify admins, accountants, zonal heads and the order's caretakers (in-app and by email); their phones
     * honk. An order offered to several partners ({@code offered}): those partners get "New pickup near you" to accept
     * it, and their RMs and zonal heads are its caretakers. The customer who placed it is never among them, even when
     * their account is a staff account (someone from the team testing the Customer app): they get their own
     * confirmation instead. The partners it goes to then ring (PickupAlarm) until they accept or pause it.
     */
    private void broadcastNewOrder(CustomerOrder order, User routed, List<User> offered, String customerName) {
        try {
            List<User> recipients = new ArrayList<>(people.findByRoleIn(List.of(Roles.SUPER_ADMIN, Roles.ADMIN)));
            recipients.addAll(people.findByRoleIn(List.of(Roles.ZONAL_HEAD, Roles.ACCOUNTANT)));
            List<String> caretakerIds;
            if (offered.isEmpty()) {
                caretakerIds = notify.caretakers(routed == null ? null : routed.getId());
            } else {
                Set<String> managers = new LinkedHashSet<>();
                for (User p : offered) {
                    if (JsText.truthy(p.getRelationshipManagerId())) {
                        managers.add(p.getRelationshipManagerId());
                    }
                    if (JsText.truthy(p.getManagerId())) {
                        managers.add(p.getManagerId());
                    }
                }
                caretakerIds = new ArrayList<>(managers);
            }
            if (!caretakerIds.isEmpty()) {
                recipients.addAll(people.findByIdIn(caretakerIds));
            }
            // Remove duplicates by email (first position kept).
            Map<String, User> unique = new LinkedHashMap<>();
            for (User u : recipients) {
                unique.put(u.getEmail(), u);
            }
            String customerId = order.getUserId();
            unique.values().removeIf(u -> Objects.equals(u.getId(), customerId));
            List<String> offeredIds = offered.stream().map(User::getId).filter(id -> !Objects.equals(id, customerId)).toList();
            String area = JsText.truthy(order.getPincode()) ? order.getPincode() : "unknown area";
            notify.notifyUsers(unique.values().stream().map(User::getId).toList(), "New Order: Action Required",
                    "Order " + order.ref() + " for " + order.getDevice() + " placed in " + area + ".",
                    "order_new", order.getId(), true);
            if (!offered.isEmpty()) {
                String offer = "Order " + order.ref() + ": " + order.getDevice() + " in " + area + ", "
                        + OrderWorkflow.rupees(order.getPrice()) + ". Accept it before another partner does.";
                notify.notifyUsers(offeredIds, "New pickup near you", offer, OrderNotifications.ORDER_OPEN, order.getId(),
                        true, PickupAlarm.CATEGORY);
                alarm.ring(order.getId(), offeredIds, "New pickup near you", offer, OrderNotifications.ORDER_OPEN);
                // The partners it is offered to get the new-order email too, as the routed partner always did.
                for (User p : offered) {
                    if (JsText.truthy(p.getEmail()) && !Objects.equals(p.getId(), customerId)) {
                        unique.putIfAbsent(p.getEmail(), p);
                    }
                }
            } else if (routed != null && !Objects.equals(routed.getId(), customerId)) {
                // The one partner covering this pincode: the order is already theirs; it rings until they accept or pause it.
                alarm.ring(order.getId(), List.of(routed.getId()), "New pickup for you",
                        "Order " + order.ref() + ": " + order.getDevice() + " in " + area + ", "
                                + OrderWorkflow.rupees(order.getPrice()) + ". Assign an executive.", "order_new");
            }
            notify.notifyRole(Roles.ADMIN, "New Order Placed",
                    "New global order " + order.ref() + " needs assignment.", "order_new", order.getId());

            String html = newOrderAlertHtml(order, customerName);
            for (User u : unique.values()) {
                mail.sendSystemEmailAsync(u.getEmail(),
                        "New Order Alert: " + order.ref() + " (" + order.getPincode() + ")", html);
            }
        } catch (RuntimeException e) {
            log.error("Critical Notification broadcast failed: {}", e.getMessage());
        }
    }

    // ------------------------------------------------------------------------------------------------ reads

    /** getUserOrders(): the customer's orders (newest first) with the assigned executive's name and phone. */
    public List<JsonNode> getUserOrders(Optional<SessionPayload> session) {
        Optional<SessionUser> me = activeUser(session);
        if (me.isEmpty()) {
            return List.of();
        }
        User user = users.findById(me.get().id()).orElse(null);
        return orders.findByUserIdOrderByCreatedAtDesc(me.get().id()).stream()
                .map(o -> withExecutive(mapper.toAppOrder(o, user), o.getRiderId())).toList();
    }

    /** One of the customer's own orders (Customer app tracker); 404 for anyone else's. */
    public JsonNode getUserOrder(Optional<SessionPayload> session, String orderId) {
        SessionUser me = activeUser(session).orElseThrow(ActionException::unauthorized);
        CustomerOrder order = JsText.truthy(orderId) ? orders.findById(orderId).orElse(null) : null;
        if (order == null || !me.id().equals(order.getUserId())) {
            throw OrderAccess.notFound();
        }
        return withExecutive(mapper.toAppOrder(order, users.findById(me.id()).orElse(null)), order.getRiderId());
    }

    private JsonNode withExecutive(AppOrderDto order, String riderId) {
        ObjectNode node = objectMapper.valueToTree(order);
        if (node.get("answers") instanceof ObjectNode answers) {
            answers.remove(OrderRefs.KEY); // the customer's own view: our order IDs stay ours
        }
        Rider rider = JsText.truthy(riderId) ? riders.findById(riderId).orElse(null) : null;
        if (rider == null) {
            node.putNull("executive");
        } else {
            ObjectNode executive = node.putObject("executive");
            executive.put("name", rider.getName());
            executive.put("phone", rider.getPhone());
        }
        return node;
    }

    /** The signed-in customer; a session of a deleted (anonymised) account no longer counts. */
    private Optional<SessionUser> activeUser(Optional<SessionPayload> session) {
        Optional<SessionUser> me = session.map(SessionPayload::user).filter(u -> u.id() != null);
        if (me.isEmpty()) {
            return me;
        }
        boolean deleted = users.findById(me.get().id()).map(User::getEmail)
                .map(e -> e.endsWith(AccountDeletionService.DELETED_EMAIL_DOMAIN)).orElse(false);
        return deleted ? Optional.empty() : me;
    }

    // ------------------------------------------------------------------------------------------------ service area

    /** requestServiceArea(pincode, phone, address): emails the admin about an area that is not served yet. */
    public Map<String, Object> requestServiceArea(String pincode, String phone, String address) {
        String html = "<h2>New Service Area Request</h2>"
                + "<p>A customer has requested service in an area that is currently not serviceable.</p><ul>"
                + "<li><b>Pincode:</b> " + escape(pincode) + "</li>"
                + "<li><b>Phone:</b> " + (JsText.truthy(phone) ? escape(phone) : "Not provided") + "</li>"
                + "<li><b>Address/Location:</b> " + (JsText.truthy(address) ? escape(address) : "Not provided") + "</li></ul>";
        mail.sendSystemEmail(serviceAreaEmail, "Service Area Request for " + pincode, html);
        return Map.of("success", true);
    }

    // ------------------------------------------------------------------------------------------------ emails

    private static String escape(String s) {
        return s == null ? "" : HtmlUtils.htmlEscape(s);
    }

    private static String orderConfirmedHtml(String name, String device, String variant, int price) {
        return "<div style=\"font-family: sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 1px solid #10b981; border-radius: 10px;\">"
                + "<h2 style=\"color: #10b981;\">Order Confirmed!</h2>"
                + "<p>Dear " + escape(name) + ", your request to sell your <b>" + escape(device)
                + (JsText.truthy(variant) ? " (" + escape(variant) + ")" : "") + "</b> has been successfully recorded.</p>"
                + "<div style=\"background-color: #f4f4f4; padding: 15px; border-radius: 8px; margin: 20px 0;\">"
                + "<p><b>Estimated Value:</b> " + OrderWorkflow.rupees(price) + "</p><p><b>Status:</b> Pending Pickup</p></div>"
                + "<p>Our team will review your order and allocate a dedicated executive to your address for pickup shortly.</p>"
                + "<p style=\"color: #888; font-size: 12px; margin-top: 20px;\">Fonzkart Logistics</p></div>";
    }

    private String newOrderAlertHtml(CustomerOrder order, String customerName) {
        return "<div style=\"font-family: sans-serif; max-width: 600px; margin: auto; padding: 20px; border: 2px solid #10b981; border-radius: 15px;\">"
                + "<h2 style=\"color: #10b981; font-size: 24px;\">🚀 New Order Received!</h2>"
                + "<p style=\"font-size: 16px; color: #333;\">Order <b>" + escape(order.ref())
                + "</b> has been placed and requires your attention.</p>"
                + "<div style=\"background-color: #f0fdf4; padding: 20px; border-radius: 12px; margin: 20px 0; border: 1px solid #d1fae5;\">"
                + "<p style=\"margin: 5px 0;\"><b>Device:</b> " + escape(order.getDevice()) + "</p>"
                + "<p style=\"margin: 5px 0;\"><b>Estimated Offer:</b> " + OrderWorkflow.rupees(order.getPrice()) + "</p>"
                + "<p style=\"margin: 5px 0;\"><b>Pincode:</b> "
                + (JsText.truthy(order.getPincode()) ? escape(order.getPincode()) : "Not provided") + "</p>"
                + "<p style=\"margin: 5px 0;\"><b>Customer:</b> " + escape(customerName) + "</p></div>"
                + "<a href=\"" + appUrl + "/admin/orders\" style=\"display: inline-block; background-color: #10b981; color: white; padding: 12px 25px; border-radius: 8px; text-decoration: none; font-weight: bold; margin-top: 10px;\">View in Dashboard</a>"
                + "<p style=\"color: #888; font-size: 12px; margin-top: 25px;\">Fonzkart Logistics Management System</p></div>";
    }
}
