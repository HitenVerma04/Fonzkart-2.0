package in.fonzkart.backend.invoice;

import com.fasterxml.jackson.databind.JsonNode;
import com.fasterxml.jackson.databind.node.ObjectNode;
import com.google.zxing.BarcodeFormat;
import com.google.zxing.EncodeHintType;
import com.google.zxing.WriterException;
import com.google.zxing.common.BitMatrix;
import com.google.zxing.qrcode.QRCodeWriter;
import com.google.zxing.qrcode.decoder.ErrorCorrectionLevel;
import com.lowagie.text.Chunk;
import com.lowagie.text.Document;
import com.lowagie.text.DocumentException;
import com.lowagie.text.Element;
import com.lowagie.text.Font;
import com.lowagie.text.Image;
import com.lowagie.text.PageSize;
import com.lowagie.text.Paragraph;
import com.lowagie.text.Phrase;
import com.lowagie.text.Rectangle;
import com.lowagie.text.pdf.ColumnText;
import com.lowagie.text.pdf.PdfContentByte;
import com.lowagie.text.pdf.PdfPCell;
import com.lowagie.text.pdf.PdfPCellEvent;
import com.lowagie.text.pdf.PdfPTable;
import com.lowagie.text.pdf.PdfPageEventHelper;
import com.lowagie.text.pdf.PdfTemplate;
import com.lowagie.text.pdf.PdfWriter;
import in.fonzkart.backend.invoice.InvoiceService.Invoice;
import in.fonzkart.backend.invoice.InvoiceService.Payment;
import java.awt.Color;
import java.io.ByteArrayOutputStream;
import java.io.IOException;
import java.io.InputStream;
import java.time.Instant;
import java.time.LocalDateTime;
import java.time.ZoneOffset;
import java.util.ArrayList;
import java.util.List;
import java.util.Map;
import org.springframework.core.io.ClassPathResource;
import org.springframework.stereotype.Component;

/**
 * Draws an invoice as an A4 PDF in Fonzkart's design: the brand lockup, ink text, brand-green accents and soft
 * rounded boxes. The customer's copy is titled "Sale Invoice", the partner's "Purchase Invoice"; everything else is
 * the same document. Built-in Helvetica has no rupee sign, so amounts read "Rs." / "INR".
 */
@Component
public class InvoicePdf {

    private static final Color INK = new Color(0x11, 0x18, 0x27);
    private static final Color BODY = new Color(0x37, 0x41, 0x51);
    private static final Color MUTED = new Color(0x6b, 0x72, 0x80);
    private static final Color LINE = new Color(0xe5, 0xe7, 0xeb);
    private static final Color GREEN = new Color(0x16, 0xa3, 0x4a);
    private static final Color GREEN_DARK = new Color(0x15, 0x80, 0x3d);
    private static final Color GREEN_TINT = new Color(0xf0, 0xfd, 0xf4);
    private static final Color GREEN_LINE = new Color(0xbb, 0xf7, 0xd0);
    private static final Color AMBER = new Color(0xb4, 0x53, 0x09);
    private static final Color SOFT = new Color(0xf9, 0xfa, 0xfb);

    private static final float MARGIN = 40;

    private final byte[] logo;

    public InvoicePdf() {
        byte[] bytes;
        try (InputStream in = new ClassPathResource("invoice/logo.png").getInputStream()) {
            bytes = in.readAllBytes();
        } catch (IOException e) {
            bytes = null;
        }
        this.logo = bytes;
    }

    public byte[] render(Invoice invoice, Payment payment, String copy, String verifyUrl) {
        ByteArrayOutputStream out = new ByteArrayOutputStream();
        Document doc = new Document(PageSize.A4, MARGIN, MARGIN, 34, 58);
        try {
            PdfWriter writer = PdfWriter.getInstance(doc, out);
            writer.setPageEvent(new Footer(invoice.number()));
            ObjectNode d = invoice.data();
            boolean partnerCopy = InvoiceService.PARTNER.equals(copy);
            doc.addTitle((partnerCopy ? "Purchase invoice " : "Sale invoice ") + invoice.number());
            doc.addAuthor(d.path("issuer").path("legalName").asText("Fonzkart"));
            doc.addCreator("Fonzkart");
            doc.open();

            doc.add(header(writer, d.path("issuer"), verifyUrl));
            doc.add(rule(GREEN, 1.6f, 10, 14));
            doc.add(titleBlock(invoice, d, partnerCopy));
            doc.add(spacer(12));
            doc.add(parties(d));
            doc.add(spacer(14));
            doc.add(items(d));
            doc.add(spacer(12));
            doc.add(paymentBox(payment));
            doc.add(spacer(12));
            doc.add(declarations());
            doc.add(spacer(10));
            doc.add(closing(d));
            doc.close();
        } catch (DocumentException e) {
            throw new IllegalStateException("The invoice PDF could not be drawn", e);
        }
        return out.toByteArray();
    }

    // ------------------------------------------------------------------------------------------------ sections

    /** Logo and the issuing company on the left, the QR code (to the invoice's page) on the right. */
    private PdfPTable header(PdfWriter writer, JsonNode issuer, String verifyUrl) throws DocumentException {
        PdfPTable t = table(new float[]{70, 30});
        PdfPCell left = plain();
        if (logo != null) {
            try {
                Image image = Image.getInstance(logo);
                image.scaleToFit(150, 34);
                left.addElement(image);
            } catch (IOException | RuntimeException e) {
                left.addElement(para(issuer.path("tradeName").asText("Fonzkart"), font(18, Font.BOLD, INK), 0));
            }
        }
        left.addElement(para(issuer.path("legalName").asText(""), font(10, Font.BOLD, INK), 8));
        List<String> ids = new ArrayList<>();
        if (!issuer.path("cin").asText("").isBlank()) {
            ids.add("CIN: " + issuer.get("cin").asText());
        }
        if (!issuer.path("gstin").asText("").isBlank()) {
            ids.add("GSTIN: " + issuer.get("gstin").asText());
        }
        if (!ids.isEmpty()) {
            left.addElement(para(String.join("   |   ", ids), font(8, Font.NORMAL, BODY), 2));
        }
        String office = issuer.path("officeAddress").asText("");
        String registered = issuer.path("registeredAddress").asText("");
        if (!office.isBlank()) {
            left.addElement(para((registered.isBlank() || registered.equals(office) ? "Address: " : "Office: ") + office,
                    font(8, Font.NORMAL, MUTED), 2));
        }
        if (!registered.isBlank() && !registered.equals(office)) {
            left.addElement(para("Registered office: " + registered, font(8, Font.NORMAL, MUTED), 1));
        }
        List<String> contact = new ArrayList<>();
        for (String field : List.of("website", "email", "phone")) {
            if (!issuer.path(field).asText("").isBlank()) {
                contact.add(issuer.get(field).asText());
            }
        }
        if (!contact.isEmpty()) {
            left.addElement(para(String.join("   ·   ", contact), font(8, Font.NORMAL, MUTED), 1));
        }
        t.addCell(left);

        PdfPCell right = plain();
        right.setHorizontalAlignment(Element.ALIGN_RIGHT);
        Image qr = qr(writer, verifyUrl, 76);
        if (qr != null) {
            qr.setAlignment(Image.ALIGN_RIGHT);
            right.addElement(qr);
        }
        Paragraph scan = para("Scan to verify", font(7, Font.NORMAL, MUTED), 2);
        scan.setAlignment(Element.ALIGN_RIGHT);
        right.addElement(scan);
        t.addCell(right);
        return t;
    }

    /** "Sale Invoice" with the copy's tag on the left; number, dates and order on the right. */
    private PdfPTable titleBlock(Invoice invoice, ObjectNode d, boolean partnerCopy) throws DocumentException {
        PdfPTable t = table(new float[]{52, 48});
        PdfPCell left = plain();
        left.addElement(para(partnerCopy ? "Purchase Invoice" : "Sale Invoice", font(21, Font.BOLD, INK), 0));
        Paragraph tag = new Paragraph();
        tag.setSpacingBefore(5);
        Chunk chip = new Chunk("  " + (partnerCopy ? "PARTNER COPY  ·  BUYER" : "CUSTOMER COPY  ·  SELLER") + "  ",
                font(7.5f, Font.BOLD, GREEN_DARK));
        chip.setBackground(GREEN_TINT, 0, 3, 0, 3);
        tag.add(chip);
        left.addElement(tag);
        left.addElement(para(partnerCopy
                ? "Your record of a pre-owned device you bought through Fonzkart."
                : "Your record of a pre-owned device you sold through Fonzkart.", font(8, Font.NORMAL, MUTED), 7));
        t.addCell(left);

        PdfPTable facts = table(new float[]{45, 55});
        fact(facts, "Invoice no.", invoice.number(), true);
        fact(facts, "Invoice date", InvoiceService.day(invoice.issuedAt()), false);
        if (partnerCopy && d.path("orderNumber").isNumber()) { // the customer's copy never shows our order count
            fact(facts, "Order no.", d.path("orderRef").isTextual() ? d.get("orderRef").asText() : "#" + d.get("orderNumber").asInt(), false);
        }
        fact(facts, "Date of sale", isoDay(d.path("saleDate").asText("")), false);
        String state = d.path("buyer").path("state").asText("");
        if (!state.isBlank()) {
            fact(facts, "Place of supply", state, false);
        }
        PdfPCell right = plain();
        right.addElement(facts);
        t.addCell(right);
        return t;
    }

    /** Seller (the customer) and buyer (the partner) side by side. */
    private PdfPTable parties(ObjectNode d) throws DocumentException {
        JsonNode s = d.path("seller");
        JsonNode b = d.path("buyer");
        PdfPTable t = table(new float[]{49, 2, 49});

        PdfPCell seller = box(SOFT, LINE);
        seller.addElement(label("SOLD BY (SELLER)"));
        seller.addElement(para(s.path("name").asText(""), font(10.5f, Font.BOLD, INK), 5));
        String address = s.path("address").asText("");
        if (!address.isBlank()) {
            seller.addElement(para(address, font(8.5f, Font.NORMAL, BODY), 3));
        }
        if (!s.path("pincode").asText("").isBlank()) {
            seller.addElement(line("Pincode", s.get("pincode").asText()));
        }
        if (!s.path("phone").asText("").isBlank()) {
            seller.addElement(line("Phone", maskPhone(s.get("phone").asText())));
        }
        seller.addElement(para("Individual, not registered under GST", font(8, Font.ITALIC, MUTED), 3));
        t.addCell(seller);

        t.addCell(plain());

        PdfPCell buyer = box(SOFT, LINE);
        buyer.addElement(label(b.path("platform").asBoolean(false) ? "BOUGHT BY (BUYER)" : "BOUGHT BY (BUYER, FONZKART PARTNER)"));
        buyer.addElement(para(b.path("name").asText(""), font(10.5f, Font.BOLD, INK), 5));
        if (!b.path("contactName").asText("").isBlank() && !b.get("contactName").asText().equals(b.path("name").asText())) {
            buyer.addElement(line("Contact", b.get("contactName").asText()));
        }
        if (!b.path("address").asText("").isBlank()) {
            buyer.addElement(para(b.get("address").asText(), font(8.5f, Font.NORMAL, BODY), 3));
        }
        buyer.addElement(line("GSTIN", b.path("gstin").asText("").isBlank() ? "Not registered" : b.get("gstin").asText()));
        if (!b.path("phone").asText("").isBlank()) {
            buyer.addElement(line("Phone", displayPhone(b.get("phone").asText())));
        }
        if (!b.path("email").asText("").isBlank()) {
            buyer.addElement(line("Email", b.get("email").asText()));
        }
        t.addCell(buyer);
        return t;
    }

    /** The device, its HSN code, the price, GST and the total in figures and in words. */
    private PdfPTable items(ObjectNode d) throws DocumentException {
        JsonNode item = d.path("item");
        long amount = d.path("amount").asLong();
        PdfPTable t = table(new float[]{5, 47, 12, 7, 14.5f, 14.5f});
        t.setHeaderRows(1);
        String[] heads = {"#", "Description of goods", "HSN", "Qty", "Rate (INR)", "Amount (INR)"};
        for (int i = 0; i < heads.length; i++) {
            PdfPCell h = new PdfPCell(new Phrase(heads[i], font(7.5f, Font.BOLD, GREEN_DARK)));
            h.setBackgroundColor(GREEN_TINT);
            h.setBorder(Rectangle.BOTTOM | Rectangle.TOP);
            h.setBorderColor(GREEN_LINE);
            h.setBorderWidth(0.8f);
            h.setPadding(6);
            h.setPaddingTop(5);
            h.setHorizontalAlignment(i >= 3 ? Element.ALIGN_RIGHT : Element.ALIGN_LEFT);
            t.addCell(h);
        }

        t.addCell(itemCell("1", Element.ALIGN_LEFT));
        PdfPCell description = itemCell(null, Element.ALIGN_LEFT);
        description.addElement(para(item.path("description").asText(""), font(9.5f, Font.BOLD, INK), 0));
        description.addElement(para("Pre-owned " + item.path("category").asText("device").toLowerCase()
                + ", bought from an individual", font(8, Font.NORMAL, MUTED), 2));
        String imei = item.path("imei").asText("");
        String imei2 = item.path("imei2").asText("");
        if (!imei.isBlank()) {
            description.addElement(para((imei2.isBlank() ? "IMEI / Serial: " : "IMEI 1: ") + imei, font(8, Font.NORMAL, BODY), 2));
        }
        if (!imei2.isBlank()) {
            description.addElement(para("IMEI 2: " + imei2, font(8, Font.NORMAL, BODY), 1));
        }
        String serial = item.path("serial").asText("");
        if (!serial.isBlank()) {
            description.addElement(para("Serial No.: " + serial, font(8, Font.NORMAL, BODY), 2));
        }
        t.addCell(description);
        t.addCell(itemCell(item.path("hsn").asText(""), Element.ALIGN_LEFT));
        t.addCell(itemCell("1", Element.ALIGN_RIGHT));
        t.addCell(itemCell(IndianNumbers.amount(amount), Element.ALIGN_RIGHT));
        t.addCell(itemCell(IndianNumbers.amount(amount), Element.ALIGN_RIGHT));

        total(t, "Taxable value", IndianNumbers.amount(amount), false);
        total(t, "GST", "Not applicable *", false);
        total(t, "Grand total (INR)", IndianNumbers.amount(amount), true);

        PdfPCell words = new PdfPCell();
        words.setColspan(6);
        words.setBorder(Rectangle.BOTTOM);
        words.setBorderColor(LINE);
        words.setPadding(7);
        Paragraph w = new Paragraph();
        w.add(new Chunk("Amount in words:  ", font(8, Font.NORMAL, MUTED)));
        w.add(new Chunk(IndianNumbers.words(amount), font(8.5f, Font.BOLD, INK)));
        words.addElement(w);
        t.addCell(words);
        return t;
    }

    /** How the seller is paid, and whether they have been (read when the PDF is made). */
    private PdfPTable paymentBox(Payment p) throws DocumentException {
        PdfPTable outer = table(new float[]{100});
        PdfPCell cell = box(null, LINE);
        cell.addElement(label("PAYMENT TO THE SELLER"));
        PdfPTable cols = table(new float[]{22, 34, 18, 26});
        cols.setSpacingBefore(5);
        column(cols, "Method", p.methodLabel(), INK);
        column(cols, "Paid to", p.destination().isBlank() ? "-" : p.destination(), INK);
        column(cols, "Status", p.statusLabel(), p.paid() ? GREEN_DARK : AMBER);
        String reference = p.reference().isBlank() ? "-" : p.reference();
        column(cols, p.paid() && !p.paidOn().isBlank() ? "Reference · " + p.paidOn() : "Reference", reference, INK);
        cell.addElement(cols);
        outer.addCell(cell);
        return outer;
    }

    private PdfPTable declarations() throws DocumentException {
        PdfPTable t = table(new float[]{49, 2, 49});
        PdfPCell seller = plain();
        seller.addElement(para("Seller's declaration", font(8.5f, Font.BOLD, INK), 0));
        seller.addElement(para("I am the lawful owner of this device and have the right to sell it. It is not stolen, lost, "
                + "on finance or EMI, or blocked, and I have signed out of my accounts and removed my personal data from it. "
                + "I sold it of my own free will at the price above.", font(7.5f, Font.NORMAL, BODY), 3));
        t.addCell(seller);
        t.addCell(plain());
        PdfPCell buyer = plain();
        buyer.addElement(para("Buyer's acknowledgement", font(8.5f, Font.BOLD, INK), 0));
        buyer.addElement(para("The device was checked at pickup and received in the condition the executive recorded, "
                + "with the photos taken then. The price above is the full and final price agreed with the seller.",
                font(7.5f, Font.NORMAL, BODY), 3));
        t.addCell(buyer);
        return t;
    }

    /** The GST note, the platform's role and the signature block. */
    private PdfPTable closing(ObjectNode d) throws DocumentException {
        String legal = d.path("issuer").path("legalName").asText("Fonzkart");
        String trade = d.path("issuer").path("tradeName").asText("Fonzkart");
        PdfPTable t = table(new float[]{60, 40});
        PdfPCell notes = plain();
        notes.setPaddingTop(4);
        notes.addElement(para("* The seller is an individual not registered under GST, so no GST is charged on this sale.",
                font(7.5f, Font.NORMAL, MUTED), 0));
        notes.addElement(para("Issued through " + trade + (legal.equals(trade) ? "" : " (" + legal + ")")
                + " on behalf of the seller and the buyer, for a sale made on the " + trade + " platform.",
                font(7.5f, Font.NORMAL, MUTED), 3));
        t.addCell(notes);

        PdfPCell sign = plain();
        Paragraph forCompany = para("For " + legal, font(8.5f, Font.BOLD, INK), 0);
        forCompany.setAlignment(Element.ALIGN_RIGHT);
        sign.addElement(forCompany);
        Paragraph space = para(" ", font(8, Font.NORMAL, INK), 22);
        sign.addElement(space);
        Paragraph signatory = para("Authorised Signatory", font(8, Font.NORMAL, MUTED), 0);
        signatory.setAlignment(Element.ALIGN_RIGHT);
        sign.addElement(signatory);
        t.addCell(sign);
        return t;
    }

    // ------------------------------------------------------------------------------------------------ pieces

    private static void fact(PdfPTable t, String name, String value, boolean strong) {
        PdfPCell k = new PdfPCell(new Phrase(name, font(8, Font.NORMAL, MUTED)));
        k.setBorder(Rectangle.NO_BORDER);
        k.setPadding(2.5f);
        k.setHorizontalAlignment(Element.ALIGN_RIGHT);
        t.addCell(k);
        PdfPCell v = new PdfPCell(new Phrase(value, font(strong ? 10 : 9, Font.BOLD, strong ? GREEN_DARK : INK)));
        v.setBorder(Rectangle.NO_BORDER);
        v.setPadding(2.5f);
        v.setPaddingLeft(8);
        v.setHorizontalAlignment(Element.ALIGN_RIGHT);
        t.addCell(v);
    }

    private static void column(PdfPTable t, String name, String value, Color color) {
        PdfPCell c = plain();
        c.addElement(para(name, font(7, Font.NORMAL, MUTED), 0));
        c.addElement(para(value, font(9, Font.BOLD, color), 2));
        t.addCell(c);
    }

    private static PdfPCell itemCell(String text, int align) {
        PdfPCell c = new PdfPCell();
        if (text != null) {
            Paragraph p = para(text, font(9, Font.NORMAL, INK), 0);
            p.setLeading(9.5f * 1.32f);
            p.setAlignment(align);
            c.addElement(p);
        }
        c.setBorder(Rectangle.BOTTOM);
        c.setBorderColor(LINE);
        c.setPadding(7);
        c.setPaddingBottom(9);
        c.setHorizontalAlignment(align);
        return c;
    }

    private static void total(PdfPTable t, String name, String value, boolean grand) {
        PdfPCell blank = new PdfPCell(new Phrase(""));
        blank.setColspan(2);
        blank.setBorder(Rectangle.NO_BORDER);
        t.addCell(blank);
        PdfPCell k = new PdfPCell(new Phrase(name, font(grand ? 9.5f : 8, grand ? Font.BOLD : Font.NORMAL, grand ? GREEN_DARK : MUTED)));
        k.setColspan(3);
        PdfPCell v = new PdfPCell(new Phrase(value, font(grand ? 11 : 8.5f, Font.BOLD, grand ? GREEN_DARK : INK)));
        for (PdfPCell c : new PdfPCell[]{k, v}) {
            c.setBorder(grand ? Rectangle.TOP | Rectangle.BOTTOM : Rectangle.NO_BORDER);
            c.setBorderColor(GREEN_LINE);
            c.setPadding(5);
            c.setPaddingBottom(grand ? 8 : 5);
            c.setHorizontalAlignment(Element.ALIGN_RIGHT);
            if (grand) {
                c.setBackgroundColor(GREEN_TINT);
            }
            t.addCell(c);
        }
    }

    private static Paragraph label(String text) {
        Paragraph p = para(text, font(7, Font.BOLD, GREEN_DARK), 0);
        return p;
    }

    private static Paragraph line(String name, String value) {
        Paragraph p = new Paragraph();
        p.setSpacingBefore(2);
        p.setLeading(11);
        p.add(new Chunk(name + ":  ", font(8, Font.NORMAL, MUTED)));
        p.add(new Chunk(value, font(8.5f, Font.NORMAL, INK)));
        return p;
    }

    private static Paragraph para(String text, Font font, float before) {
        Paragraph p = new Paragraph(text, font);
        p.setLeading(font.getSize() * 1.32f);
        p.setSpacingBefore(before);
        return p;
    }

    private static Paragraph spacer(float height) {
        Paragraph p = new Paragraph(" ", font(1, Font.NORMAL, INK));
        p.setLeading(height);
        return p;
    }

    private static PdfPTable rule(Color color, float width, float before, float after) throws DocumentException {
        PdfPTable t = table(new float[]{100});
        t.setSpacingBefore(before);
        t.setSpacingAfter(after);
        PdfPCell c = new PdfPCell();
        c.setBorder(Rectangle.BOTTOM);
        c.setBorderColor(color);
        c.setBorderWidth(width);
        c.setFixedHeight(1);
        c.setPadding(0);
        t.addCell(c);
        return t;
    }

    private static PdfPTable table(float[] widths) throws DocumentException {
        PdfPTable t = new PdfPTable(widths);
        t.setWidthPercentage(100);
        t.setSplitLate(false);
        return t;
    }

    private static PdfPCell plain() {
        PdfPCell c = new PdfPCell();
        c.setBorder(Rectangle.NO_BORDER);
        c.setPadding(0);
        return c;
    }

    /** A cell drawn as a rounded box (fill optional). */
    private static PdfPCell box(Color fill, Color stroke) {
        PdfPCell c = new PdfPCell();
        c.setBorder(Rectangle.NO_BORDER);
        c.setPadding(11);
        c.setPaddingTop(9);
        c.setPaddingBottom(12);
        c.setCellEvent(new Rounded(fill, stroke));
        return c;
    }

    private static Font font(float size, int style, Color color) {
        return new Font(Font.HELVETICA, size, style, color);
    }

    /** "919876543210" or "9876543210" → "+91 98765 43210"; anything else as it is. */
    static String displayPhone(String phone) {
        String digits = phone.replaceAll("\\D", "");
        if (digits.length() == 12 && digits.startsWith("91")) {
            digits = digits.substring(2);
        }
        return digits.length() == 10 ? "+91 " + digits.substring(0, 5) + " " + digits.substring(5) : phone;
    }

    /** "9876543210" → "98•••••210": enough to recognise, not enough to call. */
    static String maskPhone(String digits) {
        if (digits.length() < 7) {
            return digits;
        }
        String tail = digits.length() > 10 ? digits.substring(digits.length() - 10) : digits;
        return tail.substring(0, 2) + "•".repeat(tail.length() - 5) + tail.substring(tail.length() - 3);
    }

    private static String isoDay(String iso) {
        try {
            return InvoiceService.day(LocalDateTime.ofInstant(Instant.parse(iso), ZoneOffset.UTC));
        } catch (RuntimeException e) {
            return "";
        }
    }

    /** The QR code as vector squares (sharp at any zoom), {@code size} points wide. */
    private static Image qr(PdfWriter writer, String text, float size) {
        try {
            BitMatrix m = new QRCodeWriter().encode(text, BarcodeFormat.QR_CODE, 0, 0,
                    Map.of(EncodeHintType.MARGIN, 0, EncodeHintType.ERROR_CORRECTION, ErrorCorrectionLevel.M));
            int n = m.getWidth();
            PdfTemplate tpl = writer.getDirectContent().createTemplate(n, n);
            tpl.setColorFill(INK);
            for (int y = 0; y < n; y++) {
                int x = 0;
                while (x < n) {
                    if (!m.get(x, y)) {
                        x++;
                        continue;
                    }
                    int run = x;
                    while (run < n && m.get(run, y)) {
                        run++;
                    }
                    tpl.rectangle(x, n - 1 - y, run - x, 1.02f);
                    x = run;
                }
            }
            tpl.fill();
            Image image = Image.getInstance(tpl);
            image.scaleAbsolute(size, size);
            return image;
        } catch (WriterException | RuntimeException e) {
            return null;
        }
    }

    private record Rounded(Color fill, Color stroke) implements PdfPCellEvent {
        @Override
        public void cellLayout(PdfPCell cell, Rectangle r, PdfContentByte[] canvases) {
            PdfContentByte cb = canvases[PdfPTable.BACKGROUNDCANVAS];
            cb.saveState();
            cb.setLineWidth(0.8f);
            cb.setColorStroke(stroke);
            if (fill != null) {
                cb.setColorFill(fill);
            }
            cb.roundRectangle(r.getLeft() + 0.5f, r.getBottom() + 0.5f, r.getWidth() - 1, r.getHeight() - 1, 9);
            if (fill != null) {
                cb.fillStroke();
            } else {
                cb.stroke();
            }
            cb.restoreState();
        }
    }

    /** On every page: a thin line, the computer-generated note and "Page 1 of 2". */
    private static final class Footer extends PdfPageEventHelper {
        private final String number;
        private PdfTemplate total;

        Footer(String number) {
            this.number = number;
        }

        @Override
        public void onOpenDocument(PdfWriter writer, Document document) {
            total = writer.getDirectContent().createTemplate(30, 12);
        }

        @Override
        public void onEndPage(PdfWriter writer, Document document) {
            PdfContentByte cb = writer.getDirectContent();
            float y = 34;
            cb.saveState();
            cb.setColorStroke(LINE);
            cb.setLineWidth(0.6f);
            cb.moveTo(MARGIN, y + 12);
            cb.lineTo(document.getPageSize().getWidth() - MARGIN, y + 12);
            cb.stroke();
            cb.restoreState();
            ColumnText.showTextAligned(cb, Element.ALIGN_LEFT,
                    new Phrase("Computer-generated invoice " + number + "  ·  Scan the QR code to check it is genuine",
                            font(7, Font.NORMAL, MUTED)), MARGIN, y, 0);
            float right = document.getPageSize().getWidth() - MARGIN;
            String page = "Page " + writer.getPageNumber() + " of ";
            Font f = font(7, Font.NORMAL, MUTED);
            float pageWidth = f.getCalculatedBaseFont(false).getWidthPoint(page, 7);
            ColumnText.showTextAligned(cb, Element.ALIGN_LEFT, new Phrase(page, f), right - pageWidth - 10, y, 0);
            cb.addTemplate(total, right - 10, y);
        }

        @Override
        public void onCloseDocument(PdfWriter writer, Document document) {
            ColumnText.showTextAligned(total, Element.ALIGN_LEFT,
                    new Phrase(String.valueOf(writer.getPageNumber() - 1), font(7, Font.NORMAL, MUTED)), 0, 0, 0);
        }
    }
}
