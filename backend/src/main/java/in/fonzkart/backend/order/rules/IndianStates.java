package in.fonzkart.backend.order.rules;

/**
 * The state of an Indian pincode, as its short code (the vehicle-registration codes: KA, MH, DL, TG, …), from the
 * pincode's first digits (India Post's postal circles). Three-digit ranges inside a bigger circle are checked first
 * (Goa inside Maharashtra's 40, Telangana's 50, Uttarakhand inside Uttar Pradesh's, …). Unknown or missing: "XX".
 */
public final class IndianStates {

    private IndianStates() {
    }

    public static String codeForPincode(String pincode) {
        String p = pincode == null ? "" : pincode.replaceAll("\\D", "");
        if (p.length() < 3 || p.charAt(0) == '0') {
            return "XX";
        }
        int three = Integer.parseInt(p.substring(0, 3));
        String special = byThree(three);
        return special != null ? special : byTwo(three / 10);
    }

    private static String byThree(int n) {
        if (n == 160) return "CH";                                   // Chandigarh
        if (n == 194) return "LA";                                   // Ladakh
        if (n == 246 || n == 248 || n == 249 || n == 262 || n == 263) return "UK"; // Uttarakhand
        if (n == 396) return "GJ";
        if (n == 403) return "GA";                                   // Goa
        if (n == 605) return "PY";                                   // Puducherry
        if (n == 682) return "KL";
        if (n == 737) return "SK";                                   // Sikkim
        if (n == 744) return "AN";                                   // Andaman and Nicobar
        if (n >= 790 && n <= 792) return "AR";                       // Arunachal Pradesh
        if (n == 793 || n == 794) return "ML";                       // Meghalaya
        if (n == 795) return "MN";                                   // Manipur
        if (n == 796) return "MZ";                                   // Mizoram
        if (n == 797 || n == 798) return "NL";                       // Nagaland
        if (n == 799) return "TR";                                   // Tripura
        if (n >= 814 && n <= 835) return "JH";                       // Jharkhand
        return null;
    }

    private static String byTwo(int n) {
        if (n == 11) return "DL";
        if (n == 12 || n == 13) return "HR";
        if (n >= 14 && n <= 16) return "PB";
        if (n == 17) return "HP";
        if (n == 18 || n == 19) return "JK";
        if (n >= 20 && n <= 28) return "UP";
        if (n >= 30 && n <= 34) return "RJ";
        if (n >= 36 && n <= 39) return "GJ";
        if (n >= 40 && n <= 44) return "MH";
        if (n >= 45 && n <= 48) return "MP";
        if (n == 49) return "CG";
        if (n == 50) return "TG";
        if (n >= 51 && n <= 53) return "AP";
        if (n >= 56 && n <= 59) return "KA";
        if (n >= 60 && n <= 64) return "TN";
        if (n >= 67 && n <= 69) return "KL";
        if (n >= 70 && n <= 74) return "WB";
        if (n >= 75 && n <= 77) return "OD";
        if (n == 78) return "AS";
        if (n >= 80 && n <= 85) return "BR";
        return "XX";
    }
}
