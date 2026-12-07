package in.fonzkart.backend.invoice;

import static org.assertj.core.api.Assertions.assertThat;

import java.time.LocalDateTime;
import org.junit.jupiter.api.Test;

/** The small rules an invoice is written with: Indian amounts and words, the financial year, masking. */
class InvoiceTextTest {

    @Test
    void amountsUseIndianGrouping() {
        assertThat(IndianNumbers.amount(0)).isEqualTo("0.00");
        assertThat(IndianNumbers.amount(999)).isEqualTo("999.00");
        assertThat(IndianNumbers.amount(1000)).isEqualTo("1,000.00");
        assertThat(IndianNumbers.amount(32500)).isEqualTo("32,500.00");
        assertThat(IndianNumbers.amount(112500)).isEqualTo("1,12,500.00");
        assertThat(IndianNumbers.amount(12345678)).isEqualTo("1,23,45,678.00");
    }

    @Test
    void amountsInWordsUseLakhAndCrore() {
        assertThat(IndianNumbers.words(0)).isEqualTo("Rupees Zero Only");
        assertThat(IndianNumbers.words(7)).isEqualTo("Rupees Seven Only");
        assertThat(IndianNumbers.words(15)).isEqualTo("Rupees Fifteen Only");
        assertThat(IndianNumbers.words(40)).isEqualTo("Rupees Forty Only");
        assertThat(IndianNumbers.words(101)).isEqualTo("Rupees One Hundred One Only");
        assertThat(IndianNumbers.words(32500)).isEqualTo("Rupees Thirty Two Thousand Five Hundred Only");
        assertThat(IndianNumbers.words(112500)).isEqualTo("Rupees One Lakh Twelve Thousand Five Hundred Only");
        assertThat(IndianNumbers.words(20_00_000)).isEqualTo("Rupees Twenty Lakh Only");
        assertThat(IndianNumbers.words(1_05_00_099)).isEqualTo("Rupees One Crore Five Lakh Ninety Nine Only");
    }

    @Test
    void theFinancialYearTurnsOnFirstAprilInIndia() {
        assertThat(InvoiceService.financialYear(LocalDateTime.of(2026, 12, 7, 8, 0))).isEqualTo("2627");
        assertThat(InvoiceService.financialYear(LocalDateTime.of(2027, 3, 31, 18, 29))).isEqualTo("2627"); // 23:59 IST
        assertThat(InvoiceService.financialYear(LocalDateTime.of(2027, 3, 31, 18, 30))).isEqualTo("2728"); // 00:00 IST, 1 April
        assertThat(InvoiceService.financialYear(LocalDateTime.of(2099, 6, 1, 0, 0))).isEqualTo("9900");
    }

    @Test
    void phonesAndNamesAreShortened() {
        assertThat(InvoicePdf.maskPhone("9876543210")).isEqualTo("98•••••210");
        assertThat(InvoicePdf.maskPhone("919876543210")).isEqualTo("98•••••210");
        assertThat(InvoicePdf.maskPhone("12345")).isEqualTo("12345");
        assertThat(InvoicePdf.displayPhone("918000000001")).isEqualTo("+91 80000 00001");
        assertThat(InvoicePdf.displayPhone("9060336060")).isEqualTo("+91 90603 36060");
        assertThat(InvoicePdf.displayPhone("4412345")).isEqualTo("4412345");
        assertThat(InvoiceService.shortName("Rahul Kumar Sharma")).isEqualTo("Rahul S.");
        assertThat(InvoiceService.shortName("Customer")).isEqualTo("Customer");
    }

    @Test
    void devicesGetTheirHsnCode() {
        assertThat(InvoiceService.hsn("smartphone")).isEqualTo("8517 13");
        assertThat(InvoiceService.hsn("laptop")).isEqualTo("8471 30");
        assertThat(InvoiceService.hsn("watch")).isEqualTo("8517 62");
        assertThat(InvoiceService.methodLabel(null)).isEqualTo("Paid in person");
        assertThat(InvoiceService.methodLabel("cash")).isEqualTo("Paid in person");
    }

    @Test
    void aLaptopSerialNumberKeepsItsLetters() {
        assertThat(InvoiceService.serialNumber(" c02x-l0gh jgh5 ")).isEqualTo("C02XL0GHJGH5");
        assertThat(InvoiceService.serialNumber(null)).isEmpty();
        assertThat(InvoiceService.serialNumber("A".repeat(40))).hasSize(30);
    }
}
