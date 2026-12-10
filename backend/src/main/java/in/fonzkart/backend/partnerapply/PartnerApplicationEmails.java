package in.fonzkart.backend.partnerapply;

import in.fonzkart.backend.partnerapply.PartnerApplications.Application;

/** The emails of partner onboarding. Everything the applicant typed is escaped. */
final class PartnerApplicationEmails {

    private PartnerApplicationEmails() {
    }

    private static String page(String title, String body) {
        return """
            <div style="font-family: -apple-system, Segoe UI, Roboto, sans-serif; max-width: 560px; margin: auto; padding: 24px; border: 1px solid #dcfce7; border-radius: 14px; color: #0a2914;">
              <div style="font-size: 20px; font-weight: 800; color: #15803d; margin-bottom: 16px;">Fonzkart Partners</div>
              <h2 style="margin: 0 0 12px; font-size: 20px;">%s</h2>
              %s
              <p style="color: #3f5547; font-size: 12px; margin-top: 24px;">Fonzkart, by Skillhancer Labs Pvt Ltd</p>
            </div>
            """.formatted(title, body);
    }

    static String code(String name, String code) {
        return page("Confirm your email", """
            <p>Hi %s, enter this code to send your partner application for review:</p>
            <div style="background: #f0fdf4; border: 1px solid #bbf7d0; padding: 16px; text-align: center; font-size: 28px; font-weight: 800; letter-spacing: 6px; border-radius: 10px; margin: 16px 0;">%s</div>
            <p style="color: #3f5547; font-size: 13px;">The code works for 15 minutes. If you did not apply to become a Fonzkart partner, ignore this email.</p>
            """.formatted(esc(name), code));
    }

    static String received(String name, String business) {
        return page("We received your application", """
            <p>Hi %s, thank you for applying to become a Fonzkart partner with <b>%s</b>.</p>
            <p>Our team is checking your documents. We will email you as soon as your application is approved, usually within two working days.</p>
            """.formatted(esc(name), esc(business)));
    }

    static String approved(String name, String business, String email, boolean hasPassword, String appUrl) {
        String signIn = hasPassword
                ? "<p>Sign in to the <b>Fonzkart Partner</b> app (or on the website) with <b>%s</b> and the password you chose when you applied.</p>"
                        .formatted(esc(email))
                : ("<p>To sign in, first choose your password: open <a href=\"%s/forgot-password\" style=\"color: #15803d;\">%s/forgot-password</a>, "
                        + "enter <b>%s</b> and follow the steps. Then sign in to the <b>Fonzkart Partner</b> app with that email and password.</p>")
                        .formatted(appUrl, appUrl.replaceFirst("^https?://", ""), esc(email));
        return page("Welcome to Fonzkart Partners", """
            <p>Hi %s, your partner account for <b>%s</b> is approved.</p>
            %s
            <p>In the app you can choose the pincodes you serve, add your field executives and accept pickups near you.</p>
            """.formatted(esc(name), esc(business), signIn));
    }

    static String rejected(String name, String business, String reason) {
        return page("About your partner application", """
            <p>Hi %s, we could not approve the partner application for <b>%s</b> this time.</p>
            <p style="background: #f8fcf9; border-left: 4px solid #16a34a; padding: 10px 14px;">%s</p>
            <p>You can apply again with the right documents at any time.</p>
            """.formatted(esc(name), esc(business), esc(reason)));
    }

    static String forReviewers(Application a, String city, String appUrl) {
        return page("New partner application", """
            <table style="border-collapse: collapse; font-size: 14px;">
              <tr><td style="padding: 4px 12px 4px 0; color: #3f5547;">Business</td><td><b>%s</b></td></tr>
              <tr><td style="padding: 4px 12px 4px 0; color: #3f5547;">Contact</td><td>%s, %s, %s</td></tr>
              <tr><td style="padding: 4px 12px 4px 0; color: #3f5547;">City</td><td>%s</td></tr>
              <tr><td style="padding: 4px 12px 4px 0; color: #3f5547;">GSTIN</td><td>%s</td></tr>
              <tr><td style="padding: 4px 12px 4px 0; color: #3f5547;">Documents</td><td>Certificate of incorporation%s</td></tr>
            </table>
            <p>Check the documents and approve or reject it in the Admin app (Partner applications) or at
            <a href="%s/admin/partner-applications" style="color: #15803d;">%s/admin/partner-applications</a>.</p>
            """.formatted(esc(a.businessName()), esc(a.name()), esc(a.email()), esc(a.phone() == null ? "-" : a.phone()),
                esc(city), esc(a.gstin() == null ? "None" : a.gstin()), a.gstDoc() == null ? "" : ", GST certificate",
                appUrl, appUrl.replaceFirst("^https?://", "")));
    }

    static String esc(String s) {
        if (s == null) {
            return "";
        }
        return s.replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;").replace("\"", "&quot;").replace("'", "&#39;");
    }
}
