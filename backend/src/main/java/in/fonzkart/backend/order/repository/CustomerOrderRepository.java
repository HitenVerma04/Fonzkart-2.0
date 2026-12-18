package in.fonzkart.backend.order.repository;

import in.fonzkart.backend.order.entity.CustomerOrder;
import java.util.Collection;
import jakarta.persistence.LockModeType;
import java.time.LocalDateTime;
import java.util.List;
import java.util.Optional;
import org.springframework.data.jpa.repository.JpaRepository;
import org.springframework.data.jpa.repository.Lock;
import org.springframework.data.jpa.repository.Query;
import org.springframework.data.repository.query.Param;

/** "Order" queries equivalent to the Prisma calls in lib/store.ts, actions/*.ts and app/api/admin/orders. */
public interface CustomerOrderRepository extends JpaRepository<CustomerOrder, String> {

    /** db.getOrders(userId): findMany({ where: { userId }, orderBy: { createdAt: 'desc' } }) */
    List<CustomerOrder> findByUserIdOrderByCreatedAtDesc(String userId);

    /** db.getAllOrders(): findMany({ orderBy: { createdAt: 'desc' } }) */
    List<CustomerOrder> findAllByOrderByCreatedAtDesc();

    /** Quick-booking leads: orders still waiting for their pickup details. */
    List<CustomerOrder> findByStatusOrderByCreatedAtDesc(String status);

    /** The customer's open lead for this device, if any: booking the same device again updates it. */
    Optional<CustomerOrder> findFirstByUserIdAndStatusAndDeviceOrderByCreatedAtDesc(String userId, String status, String device);

    /** findMany({ where: { id: { in: ids } } }) */
    List<CustomerOrder> findByIdIn(Collection<String> ids);

    /** unassigned-count: findMany({ where: { riderId: null, status: { notIn: ['completed', 'failed'] } } }) */
    @Query("SELECT o FROM CustomerOrder o WHERE o.riderId IS NULL AND o.status NOT IN ('completed', 'failed')")
    List<CustomerOrder> findOpenWithoutExecutive();

    /**
     * The order, locked until the transaction ends (SELECT ... FOR UPDATE): when several partners accept the same
     * order at once, one waits for the other and then sees it taken.
     */
    @Lock(LockModeType.PESSIMISTIC_WRITE)
    @Query("SELECT o FROM CustomerOrder o WHERE o.id = :id")
    Optional<CustomerOrder> lockById(@Param("id") String id);

    /** New orders still held for the admins (CustomerOrderService.releaseToPartners). */
    @Query("SELECT o.id FROM CustomerOrder o WHERE o.answers LIKE '%\"partnersHeld\":true%'")
    List<String> findHeldForAdmins();

    /** Orders placed between these times that still have no executive (OrderWaitingAlerts). */
    @Query("SELECT o FROM CustomerOrder o WHERE o.riderId IS NULL AND o.status = 'Pending Pickup' "
            + "AND o.createdAt >= :from AND o.createdAt < :to ORDER BY o.createdAt")
    List<CustomerOrder> findWaitingForExecutive(@Param("from") LocalDateTime from, @Param("to") LocalDateTime to);
}
