package in.fonzkart.backend.pricing.rules;

import static org.assertj.core.api.Assertions.assertThat;

import java.util.List;
import org.junit.jupiter.api.Test;

/** A model's variants in order: more memory or storage never pays less (real catalog cases, November 2026). */
class VariantOrderTest {

    private static VariantOrder.Priced v(String id, String name, long price) {
        return new VariantOrder.Priced(id, name, price);
    }

    @Test
    void onePlusNord4MoreStorageIsRaisedAboveTheSmallerVariant() {
        // 8/256 was ₹19,080, under the 8/128 at ₹19,370: raised 3% above it, ₹19,951.1 → ₹19,960.
        List<VariantOrder.Raise> raises = VariantOrder.fix(List.of(
                v("a", "8 GB/256GB", 19_080), v("b", "8 GB/128GB", 19_370), v("c", "12 GB/256GB", 21_210)));
        assertThat(raises).containsExactly(new VariantOrder.Raise("a", "8 GB/256GB", 19_080, 19_960, "8 GB/128GB", 19_370));
    }

    @Test
    void anOrderedModelIsLeftAlone() {
        assertThat(VariantOrder.fix(List.of(v("a", "8 GB/128 GB", 14_530), v("b", "12 GB/256 GB", 15_220),
                v("c", "12 GB/512 GB", 16_000)))).isEmpty();
    }

    @Test
    void theSamePriceForMoreMemoryIsRaisedToo() {
        // Galaxy M14: 6/128 and 8/128 both ₹5,700.
        assertThat(VariantOrder.fix(List.of(v("a", "6 GB / 128 GB", 5_700), v("b", "8 GB / 128 GB", 5_700))))
                .extracting(VariantOrder.Raise::id, VariantOrder.Raise::to).containsExactly(org.assertj.core.groups.Tuple.tuple("b", 5_880L));
    }

    @Test
    void aVariantIsRaisedAboveTheDearestVariantItOutranksAndRaisesCarryUp() {
        // Vivo Y16: the 4/128 (₹4,630) outranks the 3/32, 3/64 and 4/64; the dearest is the 4/64 at ₹5,340 → ₹5,510.
        assertThat(VariantOrder.fix(List.of(v("a", "3 GB/32 GB", 3_590), v("b", "3 GB/64 GB", 5_240),
                v("c", "4 GB/64 GB", 5_340), v("d", "4 GB/128 GB", 4_630))))
                .extracting(VariantOrder.Raise::id, VariantOrder.Raise::to).containsExactly(org.assertj.core.groups.Tuple.tuple("d", 5_510L));
        // OnePlus Nord CE 6 5G: 8/128 raised above the 6/128 (₹22,500 → ₹23,180); the 12/256 (₹23,500) is still above it.
        assertThat(VariantOrder.fix(List.of(v("a", "6GB + 128GB", 22_500), v("b", "8GB + 128GB", 22_500), v("c", "12GB + 256GB", 23_500))))
                .extracting(VariantOrder.Raise::id, VariantOrder.Raise::to).containsExactly(org.assertj.core.groups.Tuple.tuple("b", 23_180L));
        // A raise the next size then has to clear: the 8/256 at ₹23,000 must go above the raised 8/128.
        assertThat(VariantOrder.fix(List.of(v("a", "6GB + 128GB", 22_500), v("b", "8GB + 128GB", 22_500), v("c", "8GB + 256GB", 23_000))))
                .extracting(VariantOrder.Raise::id, VariantOrder.Raise::to)
                .containsExactly(org.assertj.core.groups.Tuple.tuple("b", 23_180L), org.assertj.core.groups.Tuple.tuple("c", 23_880L));
    }

    @Test
    void storageOnlyNamesAndTerabytes() {
        // Galaxy S22 Ultra: the 1 TB (₹31,000) under the 512GB (₹33,980) → ₹35,000.
        assertThat(VariantOrder.fix(List.of(v("a", "128GB", 29_520), v("b", "256GB", 31_980), v("c", "512GB", 33_980), v("d", "1TB", 31_000))))
                .extracting(VariantOrder.Raise::id, VariantOrder.Raise::to).containsExactly(org.assertj.core.groups.Tuple.tuple("d", 35_000L));
    }

    @Test
    void onlyNamesThatDifferInTheirSizesAreCompared() {
        // Neither more RAM nor more storage: 12/128 against 8/256 is not an order.
        assertThat(VariantOrder.fix(List.of(v("a", "12 GB/128 GB", 30_000), v("b", "8 GB/256 GB", 29_000)))).isEmpty();
        // WiFi and cellular tablets are separate ladders; a storage-only name is not compared with a RAM/storage one.
        assertThat(VariantOrder.fix(List.of(v("a", "WiFi + Cellular - 128 GB", 40_000), v("b", "WiFi - 256 GB", 35_000),
                v("c", "128 GB", 20_000), v("d", "8 GB/256 GB", 19_000)))).isEmpty();
        // Names without a size, unpriced variants and the same size written twice are left alone.
        assertThat(VariantOrder.fix(List.of(v("a", "Base", 9_000), v("b", "No Variant", 0), v("c", "256 GB", 0), v("d", "128 GB", 5_000),
                v("e", "8 GB/128GB", 7_000), v("f", "8 GB/128 GB", 6_000)))).isEmpty();
        // Within one connectivity the order holds.
        assertThat(VariantOrder.fix(List.of(v("a", "WiFi - 128 GB", 30_000), v("b", "WiFi - 256 GB", 29_000))))
                .extracting(VariantOrder.Raise::id).containsExactly("b");
    }
}
