package in.fonzkart.backend.order.rules;

import static org.assertj.core.api.Assertions.assertThat;

import in.fonzkart.backend.order.rules.ImeiModels.Verdict;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;

/** The IMEI check at pickup: is the scanned IMEI's model the phone on the order? */
class ImeiModelsTest {

    @Test
    void checkDigit() {
        assertThat(ImeiModels.valid("490154203237518")).isTrue();
        assertThat(ImeiModels.valid("490154203237517")).isFalse();
        assertThat(ImeiModels.valid("49015420323751")).isFalse();
        assertThat(ImeiModels.valid("49015420323751a")).isFalse();
        assertThat(ImeiModels.tac("490154203237518")).isEqualTo("49015420");
    }

    @Test
    void orderModelDropsTheVariant() {
        assertThat(ImeiModels.modelOf("Oppo Find X9 Pro (16 GB/512 GB)")).isEqualTo("Oppo Find X9 Pro");
        assertThat(ImeiModels.modelOf("Apple iPhone 15")).isEqualTo("Apple iPhone 15");
        // brackets that are part of the model's name stay
        assertThat(ImeiModels.modelOf("Nothing Phone (3a) (8 GB/128 GB)")).isEqualTo("Nothing Phone (3a)");
        assertThat(ImeiModels.modelOf("Nothing Phone (3a)")).isEqualTo("Nothing Phone (3a)");
        assertThat(ImeiModels.modelOf("Apple iPad (10th Gen)")).isEqualTo("Apple iPad (10th Gen)");
    }

    @ParameterizedTest(name = "{0} / {1} vs {2} -> {3}")
    @CsvSource(delimiter = '|', value = {
        // same phone, written differently
        "OPPO|Find X9 Pro (CPH2791) 2025|Oppo Find X9 Pro|MATCH",
        "SAMSUNG|Galaxy S24 Ultra 5G (SM-S928B/DS)|Samsung Galaxy S24 Ultra|MATCH",
        "APPLE|iPhone 15 Pro Max|Apple iPhone 15 Pro Max|MATCH",
        "APPLE|iPhone 15 Pro Max|iPhone 15 Pro Max|MATCH",
        "XIAOMI|Redmi Note 13 Pro+ 5G|Xiaomi Redmi Note 13 Pro Plus|MATCH",
        "POCO|X6 Pro 5G|Poco X6 Pro|MATCH",
        "ONEPLUS|OnePlus 12R|OnePlus 12R|MATCH",
        "GOOGLE|Pixel 8a|Google Pixel 8a|MATCH",
        "VIVO|Y200 5G|Vivo Y200|MATCH",
        "IQOO|Z9 5G|iQOO Z9|MATCH",
        // another phone
        "SAMSUNG|Galaxy S24|Oppo Find X9 Pro|MISMATCH",
        "OPPO|Find X9|Oppo Find X9 Pro|MISMATCH",
        "SAMSUNG|Galaxy S24 Ultra|Samsung Galaxy S24|MISMATCH",
        "APPLE|iPhone 14|Apple iPhone 15|MISMATCH",
        "VIVO|V30 Pro|Vivo V40 Pro|MISMATCH",
        // brackets that name the model count
        "Nothing|Nothing Phone (3A) Pro|Nothing Phone (3a) Pro|MATCH",
        "Nothing|Nothing Phone (4A) Pro|Nothing Phone (3a) Pro|MISMATCH",
        "Nothing|Nothing Phone (3)|Nothing Phone (2)|MISMATCH",
        "Apple|Apple iPad (10th Gen)|Apple iPad (10th Generation)|MATCH",
        "Apple|Apple iPad (9th Gen)|Apple iPad (10th Generation)|MISMATCH",
        // a sub-brand under its parent's name
        "Realme|Realme 5S|Realme 5s|MATCH",
        "Redmi|Redmi Note 14S|Xiaomi Redmi Note 14S|MATCH",
        "Xiaomi|Xiaomi Note 10S|Xiaomi Redmi Note 10S|MATCH",
        // same number, another line of the brand
        "Redmi|Redmi 13|Xiaomi 13|MISMATCH",
        "Xiaomi|Xiaomi 13|Xiaomi Redmi 13 5G|MISMATCH",
        "Redmi|Redmi 13 5G|Xiaomi Redmi 13|MATCH",
        "Xiaomi|Xiaomi 11T Pro|Xiaomi Mi 11T Pro 5G|MATCH",
        "OnePlus|OnePlus 3|OnePlus Nord 3|MISMATCH",
        "OnePlus|OnePlus Nord CE 3 Lite 5G|OnePlus Nord CE 3 Lite|MATCH",
        "Nothing|Nothing Phone 1|CMF Phone 1|MISMATCH",
        "Motorola|Motorola Edge 20|Motorola Moto Edge 20|MATCH",
        "Motorola|Motorola Moto G60S|Motorola G60s|MATCH",
        // only a maker's code: the executive checks the model on the phone
        "OPPO|CPH2791|Oppo Find X9 Pro|CHECK",
        "SAMSUNG|SM-S921B|Samsung Galaxy S24|CHECK",
        // a maker's code of another brand is still another phone
        "SAMSUNG|SM-S921B|Oppo Find X9 Pro|MISMATCH",
    })
    void comparesTheModel(String brand, String name, String orderModel, Verdict expected) {
        assertThat(ImeiModels.compare(brand, name, orderModel)).isEqualTo(expected);
    }

    @Test
    void unknownWithoutAName() {
        assertThat(ImeiModels.compare(null, null, "Oppo Find X9 Pro")).isEqualTo(Verdict.UNKNOWN);
        assertThat(ImeiModels.compare("", "", "Oppo Find X9 Pro")).isEqualTo(Verdict.UNKNOWN);
    }

    @Test
    void ourOwnPickupNamesHaveNoBrandField() {
        assertThat(ImeiModels.compare(null, "Oppo Find X9 Pro", "Oppo Find X9 Pro")).isEqualTo(Verdict.MATCH);
        assertThat(ImeiModels.compare(null, "Samsung Galaxy S24", "Oppo Find X9 Pro")).isEqualTo(Verdict.MISMATCH);
    }
}
