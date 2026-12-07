package in.fonzkart.backend.invoice;

/** Amounts the Indian way: 1,23,456.00 and "Rupees One Lakh Twenty Three Thousand Four Hundred Fifty Six Only". */
public final class IndianNumbers {

    private static final String[] ONES = {"", "One", "Two", "Three", "Four", "Five", "Six", "Seven", "Eight", "Nine",
            "Ten", "Eleven", "Twelve", "Thirteen", "Fourteen", "Fifteen", "Sixteen", "Seventeen", "Eighteen", "Nineteen"};
    private static final String[] TENS = {"", "", "Twenty", "Thirty", "Forty", "Fifty", "Sixty", "Seventy", "Eighty", "Ninety"};

    private IndianNumbers() {
    }

    /** 1234567 → "12,34,567.00" (whole rupees). */
    public static String amount(long rupees) {
        String digits = Long.toString(Math.abs(rupees));
        StringBuilder out = new StringBuilder();
        int n = digits.length();
        if (n <= 3) {
            out.append(digits);
        } else {
            String head = digits.substring(0, n - 3);
            StringBuilder grouped = new StringBuilder();
            for (int i = 0; i < head.length(); i++) {
                if (i > 0 && (head.length() - i) % 2 == 0) {
                    grouped.append(',');
                }
                grouped.append(head.charAt(i));
            }
            out.append(grouped).append(',').append(digits.substring(n - 3));
        }
        return (rupees < 0 ? "-" : "") + out + ".00";
    }

    /** 12500 → "Rupees Twelve Thousand Five Hundred Only". */
    public static String words(long rupees) {
        if (rupees == 0) {
            return "Rupees Zero Only";
        }
        long n = Math.abs(rupees);
        StringBuilder out = new StringBuilder();
        long crore = n / 10_000_000;
        n %= 10_000_000;
        if (crore > 0) {
            // Above 99 crore the crores are themselves written in lakhs and thousands.
            out.append(crore > 99 ? words(crore).replace("Rupees ", "").replace(" Only", "") : below100((int) crore))
                    .append(" Crore ");
        }
        int lakh = (int) (n / 100_000);
        n %= 100_000;
        if (lakh > 0) {
            out.append(below100(lakh)).append(" Lakh ");
        }
        int thousand = (int) (n / 1000);
        n %= 1000;
        if (thousand > 0) {
            out.append(below100(thousand)).append(" Thousand ");
        }
        int hundred = (int) (n / 100);
        n %= 100;
        if (hundred > 0) {
            out.append(ONES[hundred]).append(" Hundred ");
        }
        if (n > 0) {
            out.append(below100((int) n)).append(' ');
        }
        return (rupees < 0 ? "Minus " : "") + "Rupees " + out.toString().trim() + " Only";
    }

    private static String below100(int n) {
        if (n < 20) {
            return ONES[n];
        }
        return (TENS[n / 10] + " " + ONES[n % 10]).trim();
    }
}
