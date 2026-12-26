package in.fonzkart.backend.order.service;

import static in.fonzkart.backend.order.service.OrderAccess.FORBIDDEN_ASSIGNEE;
import static in.fonzkart.backend.order.service.OrderAccess.invalid;
import static in.fonzkart.backend.order.service.OrderAccess.requireStatus;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ArrayNode;
import com.fasterxml.jackson.databind.node.JsonNodeFactory;
import com.fasterxml.jackson.databind.node.ObjectNode;
import in.fonzkart.backend.auth.rules.Roles;
import in.fonzkart.backend.auth.rules.StaffAccess.Staff;
import in.fonzkart.backend.invoice.InvoiceService;
import in.fonzkart.backend.order.entity.CustomerOrder;
import in.fonzkart.backend.order.repository.CustomerOrderRepository;
import in.fonzkart.backend.order.rules.OrderJson;
import in.fonzkart.backend.order.rules.OrderStatus;
import in.fonzkart.backend.order.service.OrderAccess.OrderContext;
import in.fonzkart.backend.pricing.rules.JsValues;
import in.fonzkart.backend.rider.entity.Rider;
import in.fonzkart.backend.rider.repository.RiderRepository;
import in.fonzkart.backend.shared.text.JsText;
import in.fonzkart.backend.shared.time.JsDates;
import in.fonzkart.backend.shared.web.ActionException;
import in.fonzkart.backend.user.entity.User;
import in.fonzkart.backend.user.repository.UserRepository;
import in.fonzkart.backend.wallet.WalletOrderHooks;
import java.util.ArrayList;
import java.util.LinkedHashMap;
import java.util.List;
import java.util.Map;
import java.util.OptionalLong;
import java.util.function.Consumer;
import org.springframework.stereotype.Service;
import org.springframework.transaction.support.TransactionTemplate;

/**
 * Port of lib/order-workflow.ts: every change of an order's state, shared by the customer, executive and staff
 * endpoints. Callers check WHO may act ({@link OrderAccess}); these methods check that the change makes sense for the
 * order's current status and record it. Logs in {@code answers} name the actor by role and id, never by email,
 * because customers can see their own order's data.
 * <p>
 * Each change is written on its own (only the changed columns, plus updatedAt) and notifications follow it, as in
 * the original: a failed notification never undoes the change.
 */
@Service
public class OrderWorkflow {

    private static final org.slf4j.Logger log = org.slf4j.LoggerFactory.getLogger(OrderWorkflow.class);

    /** Who made a change; {@code name} is shown to staff (hub receipts, payouts). */
    public record Actor(String role, String id, String name) {
    }

    private static final JsonNodeFactory F = JsonNodeFactory.instance;

    private final CustomerOrderRepository orders;
    private final RiderRepository riders;
    private final UserRepository users;
    private final OrderNotifications notify;
    private final OrderJson json;
    private final TransactionTemplate tx;
    private final WalletOrderHooks wallet;
    private final InvoiceService invoices;
    private final PickupAlarm alarm;
    private final PriceCodes codes;

    public OrderWorkflow(CustomerOrderRepository orders, RiderRepository riders, UserRepository users,
                         OrderNotifications notify, OrderJson json, TransactionTemplate tx, WalletOrderHooks wallet,
                         InvoiceService invoices, PickupAlarm alarm, PriceCodes codes) {
        this.orders = orders;
        this.riders = riders;
        this.users = users;
        this.notify = notify;
        this.json = json;
        this.tx = tx;
        this.wallet = wallet;
        this.invoices = invoices;
        this.alarm = alarm;
        this.codes = codes;
    }

    /** staffActor(staff): the display name for logs shown to staff. */
    public Actor staffActor(Staff staff) {
        String name = staff.user().getName();
        return new Actor(staff.role(), staff.id(), JsText.truthy(name) ? name : staff.role());
    }

    // ------------------------------------------------------------------------------------------------ routing

    /** Routes (or re-routes) an order to a partner. A different partner takes over: the executive is released. */
    public Map<String, Object> assignPartner(OrderContext ctx, String partnerId) {
        CustomerOrder order = ctx.order();
        requireStatus(OrderStatus.isAssignable(order.getStatus()));
        User partner = JsText.truthy(partnerId) ? users.findById(partnerId).orElse(null) : null;
        if (partner == null || !Roles.PARTNER.equals(partner.getRole())) {
            throw invalid("Invalid: Not a partner");
        }
        if (!OrderAccess.canRouteTo(ctx.scope(), partner.getId())) {
            throw ActionException.forbidden(FORBIDDEN_ASSIGNEE);
        }
        if (partner.getId().equals(order.getPartnerId())) {
            return result("changed", false);
        }

        ObjectNode answers = json.parseAnswers(order.getAnswers());
        ObjectNode entry = F.objectNode();
        entry.put("date", now());
        entry.put("partnerId", partner.getId());
        entry.put("previousPartnerId", order.getPartnerId());
        by(entry, ctx.staff().role(), ctx.staff().id());
        OrderJson.appendToLog(answers, "routingLog", entry);
        boolean hadExecutive = JsText.truthy(order.getRiderId());
        tx.executeWithoutResult(s -> {
            // The new partner holds the price when it assigns its own executive.
            wallet.onClosed(order.getId(), "Order moved to another partner", actorKey(ctx.staff().role(), ctx.staff().id()));
            update(order, o -> {
                o.setPartnerId(partner.getId());
                if (hadExecutive) {
                    o.setRiderId(null);
                    o.setStatus(OrderStatus.PENDING);
                }
                o.setAnswers(json.stringify(answers));
            });
        });

        notify.notifyUsers(List.of(partner.getId()), "Order routed to you",
                "Order " + order.ref() + " (" + order.getDevice() + ") is now yours to assign.",
                "order_new", order.getId());
        if (hadExecutive) {
            notify.notifyRider(order.getRiderId(), "Order reassigned",
                    "Order " + order.ref() + " was moved to another partner and is no longer yours.",
                    "order_assigned", order.getId());
        }
        return result("changed", true);
    }

    /**
     * A partner accepts an order offered to every partner covering its pincode (CustomerOrderService.placeOrder): it
     * becomes theirs to assign an executive to. The first to accept wins; the others are told it is taken. Refused
     * when the partner wallet will pay this customer and cannot hold the price.
     */
    public Map<String, Object> acceptOrder(OrderContext ctx) {
        Staff staff = ctx.staff();
        if (!staff.isPartner()) {
            throw ActionException.forbidden(FORBIDDEN_ASSIGNEE);
        }
        CustomerOrder order = ctx.order();
        if (staff.id().equals(order.getPartnerId())) {
            alarm.stop(order.getId()); // already theirs (routed to them): accepting just stops the ringing
            return result("changed", false);
        }
        if (JsText.truthy(order.getPartnerId())) {
            throw taken();
        }
        requireStatus(OrderStatus.isAssignable(order.getStatus()));
        wallet.requireCanHold(staff.id(), order);
        tx.executeWithoutResult(s -> {
            CustomerOrder current = claimable(order.getId(), staff.id());
            // Partner wallet: the price is held as soon as the partner takes the order up.
            wallet.onTakenUp(current, staff.id(), actorKey(staff.role(), staff.id()));
            ObjectNode answers = json.parseAnswers(current.getAnswers());
            ObjectNode entry = F.objectNode();
            entry.put("date", now());
            entry.put("partnerId", staff.id());
            entry.putNull("previousPartnerId");
            entry.put("accepted", true);
            by(entry, staff.role(), staff.id());
            OrderJson.appendToLog(answers, "routingLog", entry);
            update(current, o -> {
                o.setPartnerId(staff.id());
                o.setAnswers(json.stringify(answers));
            });
        });
        alarm.stop(order.getId());
        notify.notifyCustomer(order.getUserId(), "Pickup partner found",
                "A Fonzkart partner accepted the pickup of your " + order.getDevice()
                        + ". We will assign an executive shortly.", order.getId());
        return result("changed", true);
    }

    /**
     * The order, locked for this transaction, while it is still free or already {@code partnerId}'s; refused once
     * another partner has it or it has moved on (an executive assigned, cancelled).
     */
    private CustomerOrder claimable(String orderId, String partnerId) {
        CustomerOrder current = orders.lockById(orderId).orElseThrow(ActionException::recordNotFound);
        if (JsText.truthy(current.getPartnerId()) && !current.getPartnerId().equals(partnerId)) {
            throw taken();
        }
        if (!OrderStatus.isAssignable(current.getStatus())) {
            throw invalid("Invalid: This order can no longer be accepted");
        }
        return current;
    }

    static ActionException taken() {
        return new ActionException(org.springframework.http.HttpStatus.CONFLICT,
                "Another partner accepted this order first.");
    }

    /** Gives the order to an executive; the order follows the executive's partner. */
    public Rider assignRider(OrderContext ctx, String riderId) {
        CustomerOrder order = ctx.order();
        requireStatus(OrderStatus.isAssignable(order.getStatus()));
        Rider rider = JsText.truthy(riderId) ? riders.findById(riderId).orElse(null) : null;
        if (rider == null) {
            throw invalid("Invalid: Executive not found");
        }
        if (!OrderAccess.canAssignRider(ctx.scope(), rider)) {
            throw ActionException.forbidden(FORBIDDEN_ASSIGNEE);
        }
        String partnerId = rider.getPartnerId() != null ? rider.getPartnerId() : order.getPartnerId();
        // Partner wallet: the price is held now; a wallet too low refuses the assignment (nothing changes).
        tx.executeWithoutResult(s -> {
            if (!JsText.truthy(order.getPartnerId()) && JsText.truthy(partnerId)) {
                claimable(order.getId(), partnerId); // an order offered to several partners: one wins
            }
            wallet.onExecutiveAssigned(order, partnerId, actorKey(ctx.staff().role(), ctx.staff().id()));
            update(order, o -> {
                o.setRiderId(rider.getId());
                o.setStatus(OrderStatus.ASSIGNED);
                o.setPartnerId(partnerId);
            });
        });
        notify.notifyRider(rider.getId(), "New Task Assigned",
                "You have been assigned order " + order.ref() + " for pickup.", "order_assigned", order.getId(),
                true);
        if (JsText.truthy(order.getRiderId()) && !order.getRiderId().equals(rider.getId())) {
            notify.notifyRider(order.getRiderId(), "Order reassigned",
                    "Order " + order.ref() + " was given to another executive.", "order_assigned", order.getId());
        }
        notify.notifyCustomer(order.getUserId(), "Executive assigned",
                rider.getName() + " will pick up your " + order.getDevice() + ". They will call you before arriving.",
                order.getId());
        return rider;
    }

    // ------------------------------------------------------------------------------------------------ price review

    /** submitPickup's answer when the customer's code is needed (not an order status: the order stays assigned). */
    public static final String AWAITING_CODE = "awaiting_customer_code";
    /** The pickup waits for the partner's payment code (the wallet pays this customer). */
    public static final String AWAITING_PAYMENT_CODE = "awaiting_payment_code";

    /**
     * The executive's pickup decision.
     * <ul>
     * <li>The quoted price stands: picked up.</li>
     * <li>The system's price for the checked answers (the check changed it, e.g. a flawless screen found average): no
     * approval. The customer gets the price and a code by email ({@link PriceCodes}); the executive enters the code
     * ({@link #confirmPriceCode}) and the device is picked up.</li>
     * <li>Any other price (the executive changed the system's price): the order waits for approval (partner, RM, zonal
     * head or admin) before the device may be collected; then the customer's code as above.</li>
     * <li>Pick anyway ({@code pickAnyway {reason, issues}}): something does not match (another phone's IMEI, a
     * serial number that will not pass, ...) and the executive asks to take the device all the same. Whatever the
     * price, it waits for approval as above, the approver seeing the issues and the executive's reason.</li>
     * </ul>
     */
    public Map<String, Object> submitPickup(CustomerOrder order, JsonNode priceInput, JsonNode riderAnswers,
                                            JsonNode images, JsonNode updatedAnswers) {
        return submitPickup(order, priceInput, riderAnswers, images, updatedAnswers, null);
    }

    public Map<String, Object> submitPickup(CustomerOrder order, JsonNode priceInput, JsonNode riderAnswers,
                                            JsonNode images, JsonNode updatedAnswers, JsonNode pickAnywayInput) {
        requireStatus(OrderStatus.ASSIGNED.equals(OrderStatus.normalize(order.getStatus())));
        long price = jsRound(JsValues.toNumber(priceInput == null ? JsValues.undefined() : priceInput));
        if (price == INVALID) {
            throw invalid("Invalid: Price");
        }
        PickAnyway pickAnyway = PickAnyway.of(pickAnywayInput);
        if (pickAnyway == null) {
            requireDeviceNumber(riderAnswers);
        }

        ObjectNode answers = json.parseAnswers(order.getAnswers());
        answers.setAll(json.parseAnswers(updatedAnswers));
        // A new check replaces the codes still waiting (and the app's copy never sets one).
        answers.remove(PriceCodes.KEY);
        answers.remove(PriceCodes.PAYMENT_KEY);
        String[] imageList = strings(images);
        String riderAnswersText = json.stringify(riderAnswers);

        if (price == order.getPrice() && pickAnyway == null) {
            return pickUp(order, price, answers, o -> {
                o.setRiderAnswers(riderAnswersText);
                o.setVerificationImages(imageList);
            });
        }

        OptionalLong system = codes.systemPrice(order, answers);
        if (pickAnyway == null && system.isPresent() && price == system.getAsLong() && codes.canEmail(order)) {
            PriceCodes.Issued issued = codes.issue(order, price, order.getPrice(), 1);
            answers.set(PriceCodes.KEY, issued.confirm());
            update(order, o -> {
                o.setRiderAnswers(riderAnswersText);
                o.setVerificationImages(imageList);
                o.setOfferedPrice((int) price);
                o.setAnswers(json.stringify(answers));
            });
            notifyCustomerOfCode(order, price, order.getPrice());
            Map<String, Object> r = result("status", AWAITING_CODE);
            r.put("emailed", issued.emailed());
            return r;
        }

        ObjectNode review = F.objectNode();
        JsonNode quoted = answers.get("quotedPrice");
        if (quoted != null && quoted.isNumber()) {
            review.set("quotedPrice", quoted);
        } else {
            review.put("quotedPrice", order.getPrice());
        }
        review.put("requestedPrice", price);
        if (system.isPresent()) {
            // What the system worked out for the checked answers, for the approver.
            review.put("systemPrice", system.getAsLong());
        }
        review.put("requestedAt", now());
        review.put("decision", "pending");
        if (pickAnyway != null) {
            pickAnyway.writeTo(review, false);
        }
        answers.set("priceReview", review);
        update(order, o -> {
            o.setRiderAnswers(riderAnswersText);
            o.setVerificationImages(imageList);
            o.setOfferedPrice((int) price);
            o.setStatus(OrderStatus.PRICE_REVIEW);
            o.setAnswers(json.stringify(answers));
        });

        if (pickAnyway != null) {
            notifyPickAnyway(order, price, pickAnyway);
            if (price == order.getPrice()) {
                notify.notifyCustomer(order.getUserId(), "Pickup check under review",
                        "The executive's check of your " + order.getDevice() + " is with us for a quick approval. "
                                + "We will confirm it shortly.", order.getId());
            } else {
                notify.notifyCustomer(order.getUserId(), "Revised price under review",
                        "After checking your " + order.getDevice() + ", the executive offered " + rupees(price) + " (quoted "
                                + rupees(order.getPrice()) + "). We will confirm it shortly.", order.getId());
            }
            return result("status", OrderStatus.PRICE_REVIEW);
        }
        List<String> approvers = new ArrayList<>(notify.caretakers(order.getPartnerId()));
        approvers.addAll(notify.adminIds());
        notify.notifyUsers(approvers, "Price approval needed",
                "Order " + order.ref() + ": the executive offers " + rupees(price) + " instead of " + rupees(order.getPrice())
                        + ". Approve or reject it.", "order_price_review", order.getId());
        notify.notifyCustomer(order.getUserId(), "Revised price under review",
                "After checking your " + order.getDevice() + ", the executive offered " + rupees(price) + " (quoted "
                        + rupees(order.getPrice()) + "). We will confirm it shortly.", order.getId());
        return result("status", OrderStatus.PRICE_REVIEW);
    }

    /**
     * An ordinary pickup names the device it took: a whole IMEI (15 digits) or a serial number, which the invoice and
     * any later question about the device rest on. When it cannot be read (a phone that will not start) the executive
     * asks with pick anyway, and the partner decides.
     */
    private static void requireDeviceNumber(JsonNode riderAnswers) {
        String imei = JsText.trim(riderAnswers == null ? "" : riderAnswers.path("imei").asText(""));
        String serial = JsText.trim(riderAnswers == null ? "" : riderAnswers.path("serial").asText(""));
        if (imei.isEmpty() && serial.isEmpty()) {
            throw invalid("Enter the IMEI (dial *#06#) or the serial number. Can't read it? Use Pick anyway to ask the partner.");
        }
        if (!imei.isEmpty() && !imei.matches("[0-9]{15}")) {
            throw invalid("An IMEI has 15 digits; this has " + imei.replaceAll("[^0-9]", "").length() + ".");
        }
    }

    /**
     * The executive's request to take the device although something is wrong: the reason they give and the problems
     * the app found (each kept short). Null when the request carries neither.
     */
    record PickAnyway(String reason, List<String> issues) {
        static PickAnyway of(JsonNode input) {
            if (input == null || !input.isObject()) {
                return null;
            }
            String reason = input.path("reason").isTextual() ? jsSlice(JsText.trim(input.get("reason").asText()), 500) : "";
            List<String> issues = new ArrayList<>();
            JsonNode list = input.get("issues");
            if (list != null && list.isArray()) {
                for (JsonNode i : list) {
                    String text = i.isTextual() ? jsSlice(JsText.trim(i.asText()), 200) : "";
                    if (!text.isEmpty() && issues.size() < 8) {
                        issues.add(text);
                    }
                }
            }
            if (reason.isEmpty()) {
                throw invalid("Say why the device should be picked up anyway.");
            }
            return new PickAnyway(reason, issues);
        }

        void writeTo(ObjectNode review, boolean skipCustomerCode) {
            review.put("pickAnyway", true);
            if (skipCustomerCode) {
                review.put("skipCustomerCode", true);
            }
            ArrayNode list = review.putArray("issues");
            issues.forEach(list::add);
            review.put("note", reason);
        }
    }

    /** The partner (and Fonzkart's admins) asked to approve a pick-anyway, with what is wrong. */
    private void notifyPickAnyway(CustomerOrder order, long price, PickAnyway pickAnyway) {
        List<String> approvers = new ArrayList<>(notify.caretakers(order.getPartnerId()));
        approvers.addAll(notify.adminIds());
        String what = pickAnyway.issues().isEmpty() ? pickAnyway.reason() : String.join("; ", pickAnyway.issues());
        notify.notifyUsers(approvers, "Pick up anyway?",
                "Order " + order.ref() + ": " + executiveName(order) + " asks to pick up the " + order.getDevice()
                        + " anyway at " + rupees(price) + " (" + jsSlice(what, 160) + "). Approve or reject it.",
                "order_price_review", order.getId());
    }

    /**
     * Pick anyway when the customer cannot give the code for the new price (no email at hand, say): the code is set
     * aside and the price goes to the partner for approval instead; once approved the executive confirms the pickup
     * without the customer's code.
     */
    public Map<String, Object> pickAnywayWithoutCode(CustomerOrder order, JsonNode reasonInput) {
        requireStatus(OrderStatus.ASSIGNED.equals(OrderStatus.normalize(order.getStatus())));
        ObjectNode answers = json.parseAnswers(order.getAnswers());
        ObjectNode confirm = PriceCodes.pending(answers);
        if (confirm == null) {
            throw invalid("No price is waiting for the customer's code. Check the device again.");
        }
        ObjectNode input = F.objectNode();
        input.set("reason", reasonInput);
        input.putArray("issues").add("The customer could not give the code for the new price");
        PickAnyway pickAnyway = PickAnyway.of(input);
        long price = confirm.path("price").asLong();

        ObjectNode review = F.objectNode();
        JsonNode quoted = answers.get("quotedPrice");
        review.put("quotedPrice", quoted != null && quoted.isNumber() ? quoted.asLong() : confirm.path("quotedPrice").asLong(order.getPrice()));
        review.put("requestedPrice", price);
        review.put("requestedAt", now());
        review.put("decision", "pending");
        pickAnyway.writeTo(review, true);
        answers.set("priceReview", review);
        confirm.put("status", "set_aside");
        confirm.remove("codeMac");
        answers.set(PriceCodes.KEY, confirm);
        update(order, o -> {
            o.setOfferedPrice((int) price);
            o.setStatus(OrderStatus.PRICE_REVIEW);
            o.setAnswers(json.stringify(answers));
        });
        notifyPickAnyway(order, price, pickAnyway);
        return result("status", OrderStatus.PRICE_REVIEW);
    }

    /** Approve (optionally at another price) or reject the executive's revised price. Either way the executive continues. */
    public Map<String, Object> decidePrice(OrderContext ctx, boolean approve, JsonNode overridePrice, JsonNode reasonInput) {
        CustomerOrder order = ctx.order();
        requireStatus(OrderStatus.PRICE_REVIEW.equals(OrderStatus.normalize(order.getStatus())));
        ObjectNode answers = json.parseAnswers(order.getAnswers());
        ObjectNode review = OrderStatus.priceReviewOf(answers);
        if (review == null) {
            review = F.objectNode();
            review.put("quotedPrice", order.getPrice());
            review.put("requestedPrice", order.getOfferedPrice() != null ? order.getOfferedPrice() : order.getPrice());
            review.put("decision", "pending");
        }
        String decidedAt = now();

        if (approve) {
            long price;
            if (overridePrice == null || overridePrice.isNull() || overridePrice.isMissingNode()
                    || (overridePrice.isTextual() && overridePrice.asText().isEmpty())) {
                price = order.getOfferedPrice() != null ? order.getOfferedPrice() : order.getPrice();
            } else {
                price = jsRound(JsValues.toNumber(overridePrice));
            }
            if (price == INVALID) {
                throw invalid("Invalid: Price");
            }
            JsonNode quoted = answers.get("quotedPrice");
            if (quoted == null || !quoted.isNumber()) {
                JsonNode reviewQuoted = review.get("quotedPrice");
                if (reviewQuoted == null) {
                    answers.remove("quotedPrice");
                } else {
                    answers.set("quotedPrice", reviewQuoted);
                }
            }
            ObjectNode decided = review.deepCopy();
            decided.put("decidedAt", decidedAt);
            decided.put("decidedBy", ctx.staff().role());
            decided.put("decision", "approved");
            decided.put("approvedPrice", price);
            answers.set("priceReview", decided);
            // A price other than the customer's quote: the customer accepts it with the code from their email. Not
            // when the executive asked to pick up anyway because the customer could not give that code.
            boolean pickAnyway = review.path("pickAnyway").asBoolean(false);
            boolean skipCustomerCode = pickAnyway && review.path("skipCustomerCode").asBoolean(false);
            JsonNode quotedNode = answers.get("quotedPrice");
            long quotedPrice = quotedNode != null && quotedNode.isNumber() ? quotedNode.asLong() : order.getPrice();
            boolean needsCode = price != quotedPrice && codes.canEmail(order) && !skipCustomerCode;
            if (!skipCustomerCode) {
                answers.remove(PriceCodes.KEY);
            }
            if (needsCode) {
                answers.set(PriceCodes.KEY, codes.issue(order, price, quotedPrice, 1).confirm());
            }
            tx.executeWithoutResult(s -> {
                wallet.onPriceApproved(order, price, actorKey(ctx.staff().role(), ctx.staff().id()));
                update(order, o -> {
                    o.setStatus(OrderStatus.ASSIGNED);
                    o.setPrice((int) price);
                    o.setOfferedPrice((int) price);
                    o.setAnswers(json.stringify(answers));
                });
            });
            notify.notifyRider(order.getRiderId(), pickAnyway ? "Pickup approved" : "Price approved", needsCode
                    ? "Order " + order.ref() + ": " + rupees(price) + " approved. The customer got the price and a code by email: enter the code to complete the pickup."
                    : pickAnyway
                    ? "Order " + order.ref() + ": picking up anyway at " + rupees(price) + " is approved. Confirm the pickup."
                    : "Order " + order.ref() + ": " + rupees(price) + " approved. Pay the customer and confirm the pickup.",
                    "order_assigned", order.getId());
            if (needsCode) {
                notifyCustomerOfCode(order, price, quotedPrice);
            } else if (pickAnyway && price == quotedPrice) {
                notify.notifyCustomer(order.getUserId(), "Pickup check approved",
                        "The check of your " + order.getDevice() + " is approved at " + rupees(price)
                                + ". The executive will complete the pickup.", order.getId());
            } else {
                notify.notifyCustomer(order.getUserId(), "Revised price approved",
                        "The revised price of " + rupees(price) + " for your " + order.getDevice() + " was approved.", order.getId());
            }
            return result("price", price);
        }

        String reason = reasonInput != null && reasonInput.isTextual() ? jsSlice(reasonInput.asText(), 500) : "";
        if (!reason.isEmpty()) {
            ObjectNode entry = F.objectNode();
            entry.put("date", decidedAt);
            entry.put("reason", reason);
            OrderJson.appendToLog(answers, "adminRejectionLog", entry);
        }
        ObjectNode decided = review.deepCopy();
        decided.put("decidedAt", decidedAt);
        decided.put("decidedBy", ctx.staff().role());
        decided.put("decision", "rejected");
        if (reason.isEmpty()) {
            decided.remove("reason");
        } else {
            decided.put("reason", reason);
        }
        answers.set("priceReview", decided);
        update(order, o -> {
            o.setStatus(OrderStatus.ASSIGNED);
            o.setVerificationImages(new String[0]);
            o.setOfferedPrice(null);
            o.setRiderAnswers(null);
            o.setAnswers(json.stringify(answers));
        });
        boolean pickAnyway = review.path("pickAnyway").asBoolean(false);
        notify.notifyRider(order.getRiderId(), pickAnyway ? "Pickup not approved" : "Revised price rejected",
                JsText.trim("Order " + order.ref() + (pickAnyway
                        ? ": picking up anyway was not approved. Do not take the device; check it again. "
                        : ": the revised price was not approved. ") + reason),
                "order_assigned", order.getId());
        notify.notifyCustomer(order.getUserId(), "Price check continues", pickAnyway
                ? "The executive will check your " + order.getDevice() + " again."
                : "The revised price was not approved. The executive will check your " + order.getDevice() + " again.",
                order.getId());
        return result("price", order.getPrice());
    }

    // ------------------------------------------------------------------------------------------------ other changes

    public void failOrder(CustomerOrder order, Actor actor, JsonNode reason) {
        requireStatus(!OrderStatus.isCompleted(order.getStatus()) && !OrderStatus.isFailed(order.getStatus()));
        ObjectNode answers = json.parseAnswers(order.getAnswers());
        String text = reason != null && reason.isTextual() && !JsText.trim(reason.asText()).isEmpty()
                ? JsText.trim(reason.asText()) : "Marked as failed";
        ObjectNode entry = F.objectNode();
        entry.put("date", now());
        entry.put("reason", jsSlice(text, 500));
        entry.put("by", Roles.FIELD_EXECUTIVE.equals(actor.role()) ? "executive" : actor.role());
        OrderJson.appendToLog(answers, "failLog", entry);
        tx.executeWithoutResult(s -> {
            wallet.onClosed(order.getId(), "Order " + order.ref() + " cancelled", actorKey(actor.role(), actor.id()));
            update(order, o -> {
                o.setStatus(OrderStatus.FAILED);
                o.setAnswers(json.stringify(answers));
            });
        });
        notify.notifyCustomer(order.getUserId(), "Order cancelled",
                "Your order for " + order.getDevice() + " was cancelled. Contact us if this is unexpected.", order.getId());
    }

    public String restoreOrder(CustomerOrder order, Actor actor) {
        requireStatus(OrderStatus.isFailed(order.getStatus()));
        ObjectNode answers = json.parseAnswers(order.getAnswers());
        ObjectNode entry = F.objectNode();
        entry.put("date", now());
        entry.put("previousStatus", order.getStatus());
        by(entry, actor.role(), actor.id());
        OrderJson.appendToLog(answers, "restoreLog", entry);
        // With an executive: back to them (In Progress). Without: back to "To Be Assigned".
        String status = JsText.truthy(order.getRiderId()) ? OrderStatus.ASSIGNED : OrderStatus.PENDING;
        CustomerOrder restored = update(order, o -> {
            o.setStatus(status);
            o.setAnswers(json.stringify(answers));
        });
        if (OrderStatus.ASSIGNED.equals(status)) {
            wallet.onRestored(restored, actorKey(actor.role(), actor.id())); // after the commit: never stops the restore
        }
        notify.notifyCustomer(order.getUserId(), "Order restored",
                "Your order for " + order.getDevice() + " is active again.", order.getId());
        return status;
    }

    public String setHubStatus(CustomerOrder order, Actor actor, JsonNode hubStatusInput) {
        String hubStatus = hubStatusInput != null && hubStatusInput.isTextual() ? hubStatusInput.asText() : null;
        if (!"handed_over".equals(hubStatus) && !"pending".equals(hubStatus)) {
            throw invalid("Invalid: Hub status");
        }
        requireStatus(OrderStatus.isCompleted(order.getStatus()));
        ObjectNode answers = json.parseAnswers(order.getAnswers());
        boolean handedOver = "handed_over".equals(hubStatus);
        answers.put("hubStatus", hubStatus);
        if (handedOver) {
            answers.put("hubHandoverAt", now());
            answers.put("hubReceivedBy", JsText.truthy(actor.name()) ? actor.name() : "Hub Staff");
        } else {
            answers.putNull("hubHandoverAt");
            answers.putNull("hubReceivedBy");
        }
        update(order, o -> o.setAnswers(json.stringify(answers)));
        return hubStatus;
    }

    /** The executive delivered the device to the hub. */
    public void completeAtHub(CustomerOrder order) {
        requireStatus(OrderStatus.PICKED_UP.equals(OrderStatus.normalize(order.getStatus())));
        ObjectNode answers = json.parseAnswers(order.getAnswers());
        if (!JsValues.truthy(answers.get("hubStatus"))) {
            answers.put("hubStatus", "pending");
        }
        update(order, o -> {
            o.setStatus(OrderStatus.COMPLETED);
            o.setAnswers(json.stringify(answers));
        });
        if (JsText.truthy(order.getPartnerId())) {
            notify.notifyUsers(List.of(order.getPartnerId()), "Delivered to the hub",
                    "Order " + order.ref() + ": " + executiveName(order) + " delivered the " + order.getDevice()
                            + " to the hub.", OrderNotifications.ORDER_PROGRESS, order.getId());
        }
    }

    /** Tells the partner their executive collected the device. */
    private void notifyPartnerPickedUp(CustomerOrder order, long price) {
        if (JsText.truthy(order.getPartnerId())) {
            notify.notifyUsers(List.of(order.getPartnerId()), "Device picked up",
                    "Order " + order.ref() + ": " + executiveName(order) + " picked up the " + order.getDevice()
                            + " at " + rupees(price) + ".", OrderNotifications.ORDER_PROGRESS, order.getId());
        }
    }

    private String executiveName(CustomerOrder order) {
        return JsText.truthy(order.getRiderId())
                ? riders.findById(order.getRiderId()).map(Rider::getName).filter(JsText::truthy).orElse("The executive")
                : "The executive";
    }

    /**
     * The customer's code for the changed price ({@link PriceCodes}): the right code picks the device up at that price;
     * a wrong one counts against {@link PriceCodes#MAX_ATTEMPTS}.
     */
    public Map<String, Object> confirmPriceCode(CustomerOrder order, String code) {
        requireStatus(OrderStatus.ASSIGNED.equals(OrderStatus.normalize(order.getStatus())));
        ObjectNode answers = json.parseAnswers(order.getAnswers());
        ObjectNode confirm = PriceCodes.pending(answers);
        if (confirm == null) {
            throw invalid("No price is waiting for the customer's code. Check the device again.");
        }
        int attempts = confirm.path("attempts").asInt(0);
        if (attempts >= PriceCodes.MAX_ATTEMPTS) {
            throw invalid("Too many wrong codes. Send the customer a new code.");
        }
        if (PriceCodes.expired(confirm)) {
            throw invalid("The code has expired. Send the customer a new code.");
        }
        if (!codes.matches(order.getId(), confirm, code)) {
            confirm.put("attempts", attempts + 1);
            answers.set(PriceCodes.KEY, confirm);
            update(order, o -> o.setAnswers(json.stringify(answers)));
            int left = PriceCodes.MAX_ATTEMPTS - attempts - 1;
            throw invalid(left > 0
                    ? "That code is not right. " + left + (left == 1 ? " try" : " tries") + " left."
                    : "That code is not right. Send the customer a new code.");
        }
        long price = confirm.path("price").asLong();
        confirm.put("status", "confirmed");
        confirm.put("confirmedAt", now());
        confirm.remove("codeMac");
        answers.set(PriceCodes.KEY, confirm);
        JsonNode quoted = answers.get("quotedPrice");
        if (quoted == null || !quoted.isNumber()) {
            answers.put("quotedPrice", confirm.path("quotedPrice").asLong(order.getPrice()));
        }
        return pickUp(order, price, answers, o -> { });
    }

    /** A new code for the price waiting for the customer (the email did not arrive, or the code expired). */
    public Map<String, Object> resendPriceCode(CustomerOrder order) {
        requireStatus(OrderStatus.ASSIGNED.equals(OrderStatus.normalize(order.getStatus())));
        ObjectNode answers = json.parseAnswers(order.getAnswers());
        ObjectNode confirm = PriceCodes.pending(answers);
        if (confirm == null) {
            throw invalid("No price is waiting for the customer's code. Check the device again.");
        }
        int sends = confirm.path("sends").asInt(1);
        if (sends >= PriceCodes.MAX_SENDS) {
            throw invalid("Too many codes sent. Call your partner.");
        }
        long price = confirm.path("price").asLong();
        long quoted = confirm.path("quotedPrice").asLong(order.getPrice());
        PriceCodes.Issued issued = codes.issue(order, price, quoted, sends + 1);
        answers.set(PriceCodes.KEY, issued.confirm());
        update(order, o -> o.setAnswers(json.stringify(answers)));
        Map<String, Object> r = result("emailed", issued.emailed());
        r.put("sentTo", issued.confirm().path("sentTo").asText(""));
        return r;
    }

    /**
     * The partner wallet pays this customer: before the pickup the partner approves the payment with the code sent to
     * their email (the PriceCodes payment code). Returns the reply when the pickup now waits for that code (what the
     * check gave is saved; a code still valid for this amount is not sent again), or null when the pickup goes ahead:
     * the wallet does not pay this order, or the partner approved this amount.
     */
    private Map<String, Object> awaitPartnerCode(CustomerOrder order, long price, ObjectNode answers, Consumer<CustomerOrder> also) {
        if (PriceCodes.paymentApproved(answers, price) || !wallet.needsPartnerCode(order, price, answers)) {
            return null;
        }
        if (!codes.canEmailPartner(order)) {
            log.warn("[payment code] order {}: the partner has no email address; the wallet pays without their code", order.getId());
            return null;
        }
        ObjectNode pending = PriceCodes.pendingPayment(answers);
        boolean stillValid = pending != null && pending.path("price").asLong() == price && !PriceCodes.expired(pending)
                && pending.path("attempts").asInt(0) < PriceCodes.MAX_ATTEMPTS && pending.path("emailed").asBoolean(false);
        boolean emailed = true;
        if (!stillValid) {
            String executive = executiveName(order);
            PriceCodes.Issued issued = codes.issuePayment(order, price, 1, executive, WalletOrderHooks.destinationOf(answers));
            answers.set(PriceCodes.PAYMENT_KEY, issued.confirm());
            emailed = issued.emailed();
            notify.notifyUsers(List.of(order.getPartnerId()), "Approve the payment",
                    "Order " + order.ref() + ": " + executive + " is paying the customer " + rupees(price)
                            + " from your wallet. The code is in your email: share it with them to approve.",
                    "wallet_payout", order.getId());
        }
        update(order, o -> {
            also.accept(o);
            o.setAnswers(json.stringify(answers));
        });
        Map<String, Object> r = result("status", AWAITING_PAYMENT_CODE);
        r.put("emailed", emailed);
        return r;
    }

    /**
     * The partner's payment code: right, and the wallet pays the customer and the device is picked up at the amount the
     * partner approved; a wrong one counts against {@link PriceCodes#MAX_ATTEMPTS}.
     */
    public Map<String, Object> confirmPaymentCode(CustomerOrder order, String code) {
        requireStatus(OrderStatus.ASSIGNED.equals(OrderStatus.normalize(order.getStatus())));
        ObjectNode answers = json.parseAnswers(order.getAnswers());
        ObjectNode confirm = PriceCodes.pendingPayment(answers);
        if (confirm == null) {
            throw invalid("No payment is waiting for your partner's code.");
        }
        if (PriceCodes.pending(answers) != null) {
            throw invalid("Enter the customer's code to confirm the new price.");
        }
        int attempts = confirm.path("attempts").asInt(0);
        if (attempts >= PriceCodes.MAX_ATTEMPTS) {
            throw invalid("Too many wrong codes. Send your partner a new code.");
        }
        if (PriceCodes.expired(confirm)) {
            throw invalid("The code has expired. Send your partner a new code.");
        }
        if (!codes.matchesPayment(order.getId(), confirm, code)) {
            confirm.put("attempts", attempts + 1);
            answers.set(PriceCodes.PAYMENT_KEY, confirm);
            update(order, o -> o.setAnswers(json.stringify(answers)));
            int left = PriceCodes.MAX_ATTEMPTS - attempts - 1;
            throw invalid(left > 0
                    ? "That code is not right. " + left + (left == 1 ? " try" : " tries") + " left."
                    : "That code is not right. Send your partner a new code.");
        }
        long price = confirm.path("price").asLong();
        confirm.put("status", "confirmed");
        confirm.put("confirmedAt", now());
        confirm.remove("codeMac");
        answers.set(PriceCodes.PAYMENT_KEY, confirm);
        return pickUp(order, price, answers, o -> { });
    }

    /** A new payment code for the partner (the email did not arrive, or the code expired or ran out of tries). */
    public Map<String, Object> resendPaymentCode(CustomerOrder order) {
        requireStatus(OrderStatus.ASSIGNED.equals(OrderStatus.normalize(order.getStatus())));
        ObjectNode answers = json.parseAnswers(order.getAnswers());
        ObjectNode confirm = PriceCodes.pendingPayment(answers);
        if (confirm == null) {
            throw invalid("No payment is waiting for your partner's code.");
        }
        int sends = confirm.path("sends").asInt(1);
        if (sends >= PriceCodes.MAX_SENDS) {
            throw invalid("Too many codes sent. Call your partner.");
        }
        long price = confirm.path("price").asLong();
        wallet.needsPartnerCode(order, price, answers); // refused when the wallet can no longer pay it
        PriceCodes.Issued issued = codes.issuePayment(order, price, sends + 1, executiveName(order),
                WalletOrderHooks.destinationOf(answers));
        answers.set(PriceCodes.PAYMENT_KEY, issued.confirm());
        update(order, o -> o.setAnswers(json.stringify(answers)));
        Map<String, Object> r = result("emailed", issued.emailed());
        r.put("sentTo", issued.confirm().path("sentTo").asText(""));
        return r;
    }

    /**
     * The device is collected at {@code price}: the partner wallet charged (when it pays this customer) in the same
     * transaction, then the customer and the partner told and the pickup invoice issued.
     */
    private Map<String, Object> pickUp(CustomerOrder order, long price, ObjectNode answers, Consumer<CustomerOrder> also) {
        Map<String, Object> waiting = awaitPartnerCode(order, price, answers, also);
        if (waiting != null) {
            return waiting;
        }
        if (!JsValues.truthy(answers.get("hubStatus"))) {
            answers.put("hubStatus", "pending");
        }
        boolean walletPays = Boolean.TRUE.equals(tx.execute(s -> {
            if (price != order.getPrice()) {
                // The check changed the price without an approval: the wallet's hold follows it, as on approval.
                wallet.onPriceApproved(order, price, executiveKey(order));
            }
            ObjectNode walletPayout = wallet.chargeAtPickup(order, price, answers, executiveKey(order));
            if (walletPayout != null) {
                answers.set("payout", walletPayout);
            }
            update(order, o -> {
                also.accept(o);
                o.setPrice((int) price);
                o.setOfferedPrice((int) price);
                o.setStatus(OrderStatus.PICKED_UP);
                o.setAnswers(json.stringify(answers));
            });
            return walletPayout != null;
        }));
        notify.notifyCustomer(order.getUserId(), "Device picked up",
                "Your " + order.getDevice() + " was picked up at " + rupees(price) + ".", order.getId());
        notifyPartnerPickedUp(order, price);
        if (walletPays) {
            wallet.afterPickup(order.getId());
        }
        // The pickup invoice: issued now and emailed to the customer and the partner (never fails the pickup).
        invoices.afterPickup(order.getId());
        return result("status", OrderStatus.PICKED_UP);
    }

    /** The customer's inbox and phone: the new price and where the code is (never the code itself). */
    private void notifyCustomerOfCode(CustomerOrder order, long price, long quoted) {
        notify.notifyCustomer(order.getUserId(), "Confirm the new price",
                "After the check of your " + order.getDevice() + " the price is " + rupees(price) + " (quoted " + rupees(quoted)
                        + "). The code to accept it is in your email: share it with the executive only if you accept.",
                order.getId());
    }

    /**
     * The executive confirms the pickup at the order's current (quoted or approved) price. When the partner wallet pays
     * the customer, the pickup first waits for the partner's payment code (the reply's status says so).
     */
    public Map<String, Object> confirmPickup(CustomerOrder order) {
        requireStatus(OrderStatus.ASSIGNED.equals(OrderStatus.normalize(order.getStatus())));
        ObjectNode answers = json.parseAnswers(order.getAnswers());
        if (PriceCodes.pending(answers) != null) {
            throw invalid("Enter the customer's code to confirm the new price.");
        }
        Map<String, Object> waiting = awaitPartnerCode(order, order.getPrice(), answers, o -> { });
        if (waiting != null) {
            return waiting;
        }
        if (!JsValues.truthy(answers.get("hubStatus"))) {
            answers.put("hubStatus", "pending");
        }
        boolean walletPays = Boolean.TRUE.equals(tx.execute(s -> {
            ObjectNode walletPayout = wallet.chargeAtPickup(order, order.getPrice(), answers, executiveKey(order));
            if (walletPayout != null) {
                answers.set("payout", walletPayout);
            }
            update(order, o -> {
                o.setStatus(OrderStatus.PICKED_UP);
                o.setAnswers(json.stringify(answers));
            });
            return walletPayout != null;
        }));
        notify.notifyCustomer(order.getUserId(), "Device picked up",
                "Your " + order.getDevice() + " was picked up at " + rupees(order.getPrice()) + ".", order.getId());
        notifyPartnerPickedUp(order, order.getPrice());
        if (walletPays) {
            wallet.afterPickup(order.getId());
        }
        invoices.afterPickup(order.getId());
        return result("status", OrderStatus.PICKED_UP);
    }

    /**
     * Records that the customer was paid (cash handed over, gift card / UPI / bank transfer sent). Once the device is
     * collected; once only. {@code reference} is a transaction or gift-card ORDER id — never the gift card code itself.
     */
    public ObjectNode markPayoutPaid(CustomerOrder order, Actor actor, JsonNode reference) {
        String status = OrderStatus.normalize(order.getStatus());
        requireStatus(OrderStatus.PICKED_UP.equals(status) || OrderStatus.COMPLETED.equals(status));
        ObjectNode answers = json.parseAnswers(order.getAnswers());
        if (OrderStatus.payoutPaid(answers)) {
            throw invalid("Invalid: Payout already recorded");
        }
        String ref = reference != null && reference.isTextual() ? jsSlice(JsText.trim(reference.asText()), 100) : "";
        if (wallet.payoutOf(order.getId()).isPresent()) {
            // Paid from the partner wallet: Fonzkart sends the money. Only an admin records a transfer made by hand.
            if (!in.fonzkart.backend.auth.rules.StaffAccess.ADMINS.contains(actor.role())) {
                throw invalid("Invalid: Fonzkart pays this customer from the partner wallet");
            }
            ObjectNode payout = wallet.markPaidByHand(order.getId(), ref,
                    JsText.truthy(actor.name()) ? actor.name() : actor.role());
            return payout;
        }
        JsonNode method = answers.get("paymentMethod");
        ObjectNode payout = F.objectNode();
        payout.put("status", "paid");
        if (JsValues.truthy(method)) {
            payout.set("method", method);
        } else {
            payout.put("method", "cash");
        }
        payout.put("amount", order.getPrice());
        if (ref.isEmpty()) {
            payout.putNull("reference");
        } else {
            payout.put("reference", ref);
        }
        payout.put("paidAt", now());
        payout.put("paidBy", JsText.truthy(actor.name()) ? actor.name() : actor.role());
        by(payout, actor.role(), actor.id());
        answers.set("payout", payout);
        update(order, o -> o.setAnswers(json.stringify(answers)));
        notify.notifyCustomer(order.getUserId(), "Payment sent",
                rupees(order.getPrice()) + " for your " + order.getDevice() + " was marked as paid.", order.getId());
        return payout;
    }

    // ------------------------------------------------------------------------------------------------ helpers

    /**
     * prisma.order.update({ where: { id }, data }): only the changed columns and updatedAt are written. A deleted
     * order makes the original throw P2025 ("Record to update not found.").
     */
    public CustomerOrder update(CustomerOrder snapshot, Consumer<CustomerOrder> changes) {
        return tx.execute(status -> {
            CustomerOrder current = orders.findById(snapshot.getId()).orElseThrow(ActionException::recordNotFound);
            changes.accept(current);
            current.touch(JsDates.nowUtc());
            return orders.saveAndFlush(current);
        });
    }

    static Map<String, Object> result(String key, Object value) {
        Map<String, Object> m = new LinkedHashMap<>();
        m.put(key, value);
        return m;
    }

    /** Who changed the wallet, as the ledger records it ("PARTNER:u-p1"). */
    static String actorKey(String role, String id) {
        return role + ":" + id;
    }

    private static String executiveKey(CustomerOrder order) {
        return actorKey(Roles.FIELD_EXECUTIVE, order.getRiderId());
    }

    private static void by(ObjectNode target, String role, String id) {
        target.put("byRole", role);
        target.put("byId", id);
    }

    static String now() {
        return JsDates.toIsoString(JsDates.nowUtc());
    }

    private static final long INVALID = Long.MIN_VALUE;

    /** Math.round(Number(x)) with the original's check {@code Number.isFinite(price) && price >= 0}. */
    static long jsRound(double value) {
        if (Double.isNaN(value) || Double.isInfinite(value)) {
            return INVALID;
        }
        long rounded = (long) Math.floor(value + 0.5);
        return rounded < 0 ? INVALID : rounded;
    }

    /** Array.isArray(images) ? images.filter(i => typeof i === 'string') : [] */
    static String[] strings(JsonNode images) {
        if (images == null || !images.isArray()) {
            return new String[0];
        }
        List<String> out = new ArrayList<>();
        for (JsonNode i : (ArrayNode) images) {
            if (i.isTextual()) {
                out.add(i.asText());
            }
        }
        return out.toArray(String[]::new);
    }

    /** String.prototype.slice(0, n) (UTF-16 code units, like Java). */
    static String jsSlice(String s, int n) {
        return s.length() <= n ? s : s.substring(0, n);
    }

    /** ₹ amounts with Indian digit grouping (₹1,23,456), as the tracker shows them, for the customer's inbox. */
    static String rupees(long amount) {
        String digits = Long.toString(Math.abs(amount));
        StringBuilder out = new StringBuilder();
        int n = digits.length();
        for (int i = 0; i < n; i++) {
            int fromEnd = n - i;
            out.append(digits.charAt(i));
            if (fromEnd > 1 && (fromEnd == 4 || (fromEnd > 4 && fromEnd % 2 == 0))) {
                out.append(',');
            }
        }
        return (amount < 0 ? "-₹" : "₹") + out;
    }
}
