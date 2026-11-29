package in.fonzkart.backend.order.service;

import static org.assertj.core.api.Assertions.assertThat;

import org.junit.jupiter.api.Test;

/** An order's device name says the brand once, whatever the website sent. */
class DeviceNameTest {

    @Test
    void aBrandSaidTwiceIsSaidOnce() {
        assertThat(CustomerOrderService.withoutRepeatedBrand("OnePlus OnePlus Nord 4")).isEqualTo("OnePlus Nord 4");
        assertThat(CustomerOrderService.withoutRepeatedBrand("vivo Vivo Y16")).isEqualTo("Vivo Y16");
        assertThat(CustomerOrderService.withoutRepeatedBrand("Xiaomi Redmi Xiaomi Redmi Note 13")).isEqualTo("Xiaomi Redmi Note 13");
    }

    @Test
    void otherNamesStayAsTheyAre() {
        assertThat(CustomerOrderService.withoutRepeatedBrand("Apple iPhone 15")).isEqualTo("Apple iPhone 15");
        assertThat(CustomerOrderService.withoutRepeatedBrand("OnePlus Nord 4")).isEqualTo("OnePlus Nord 4");
        assertThat(CustomerOrderService.withoutRepeatedBrand(" iPhone 13 ")).isEqualTo("iPhone 13");
        assertThat(CustomerOrderService.withoutRepeatedBrand("Nothing Nothing")).isEqualTo("Nothing Nothing");
    }
}
