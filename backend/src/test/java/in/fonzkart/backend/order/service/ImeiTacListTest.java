package in.fonzkart.backend.order.service;

import static org.assertj.core.api.Assertions.assertThat;
import static org.mockito.Mockito.mock;

import com.fasterxml.jackson.databind.ObjectMapper;
import in.fonzkart.backend.order.repository.CustomerOrderRepository;
import in.fonzkart.backend.order.rules.ImeiModels;
import in.fonzkart.backend.order.rules.OrderJson;
import java.io.ByteArrayInputStream;
import java.io.InputStream;
import java.nio.charset.StandardCharsets;
import java.util.Map;
import java.util.zip.GZIPInputStream;
import org.junit.jupiter.api.BeforeAll;
import org.junit.jupiter.api.Test;
import org.junit.jupiter.params.ParameterizedTest;
import org.junit.jupiter.params.provider.CsvSource;
import org.springframework.core.io.ClassPathResource;

/** The bundled TAC list (imei/tac.tsv.gz) and the IMEI check with it, on real TACs. */
class ImeiTacListTest {

    private static ImeiCheckService.TacList list;
    private static ImeiCheckService service;

    @BeforeAll
    static void load() throws Exception {
        try (InputStream in = new GZIPInputStream(new ClassPathResource(ImeiCheckService.TAC_LIST).getInputStream())) {
            list = ImeiCheckService.readTacList(in);
        }
        // no past pickups: the answers come from the list alone
        service = new ImeiCheckService(mock(CustomerOrderRepository.class), new OrderJson(new ObjectMapper()));
    }

    /** A valid IMEI with this TAC (the Luhn check digit added). */
    static String imei(String tac) {
        String body = tac + "123456";
        for (int d = 0; d <= 9; d++) {
            if (ImeiModels.valid(body + d)) {
                return body + d;
            }
        }
        throw new IllegalStateException();
    }

    @Test
    void theListIsBundledAndCompact() {
        assertThat(list.size()).isGreaterThan(250_000);
        assertThat(list.values().length).isLessThan(list.size() * 6 / 10); // names shared, not one string per TAC
        assertThat(list.get(35983217)).isEqualTo("Apple\tApple iPhone 15");
        assertThat(list.get(1620200)).isEqualTo("TCL\tTCL Flip 2"); // a TAC with a leading zero
        assertThat(list.get(12345)).isNull();
    }

    @Test
    void aTacListedTwiceKeepsOneName() throws Exception {
        String text = "35000001\tApple\tApple iPhone 15\n35000001\tApple\tApple iPhone 15 Pro\nbad line\n00000002\tX\tY\n";
        ImeiCheckService.TacList small = ImeiCheckService.readTacList(new ByteArrayInputStream(text.getBytes(StandardCharsets.UTF_8)));
        assertThat(small.size()).isEqualTo(2);
        assertThat(small.get(35000001)).isEqualTo("Apple\tApple iPhone 15");
        assertThat(small.get(2)).isEqualTo("X\tY");
    }

    @ParameterizedTest(name = "{0} on an order for {1} -> {2}")
    @CsvSource(delimiter = '|', value = {
        "35983217|Apple iPhone 15 (128 GB)|match",
        "35983217|Apple iPhone 15 Pro (128 GB)|mismatch",
        "35983217|Samsung Galaxy S23 Ultra (12 GB/256 GB)|mismatch",
        "35167327|Samsung Galaxy S23 Ultra 5G (12 GB/256 GB)|match",
        "35167327|Samsung Galaxy S23 (8 GB/128 GB)|mismatch",
        "86302407|Xiaomi Redmi Note 14S (8 GB/256 GB)|match",
        "86702408|Oppo A6c (4 GB/64 GB)|match",
        "86975504|Realme 5s (4 GB/64 GB)|match",
        "86001106|Poco M4 Pro (6 GB/128 GB)|match",
        "86067707|OnePlus Nord CE 3 Lite 5G (8 GB/128 GB)|match",
        "35548395|Nothing Phone (4a) Pro (8 GB/256 GB)|match",
        "35548395|Nothing Phone (3a) Pro (8 GB/256 GB)|mismatch",
        "35220565|Google Pixel 9a (8 GB/256 GB)|match",
        "35925882|Motorola Moto G60s (6 GB/128 GB)|match",
    })
    void checksRealImeis(String tac, String orderDevice, String verdict) {
        Map<String, Object> answer = service.check(imei(tac), orderDevice);
        assertThat(answer.get("verdict")).as(answer.toString()).isEqualTo(verdict);
        assertThat(answer.get("source")).isEqualTo("tac_list");
    }

    @Test
    void aWrongPhoneIsNamedInTheWarning() {
        Map<String, Object> answer = service.check(imei("35983217"), "Apple iPhone 15 Pro (256 GB)");
        assertThat(answer.get("detected")).isEqualTo("Apple iPhone 15");
        assertThat((String) answer.get("message")).isEqualTo(
                "This IMEI belongs to Apple iPhone 15, not Apple iPhone 15 Pro. Check you have the right phone before you continue.");
    }
}
