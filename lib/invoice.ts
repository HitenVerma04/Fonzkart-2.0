// Pickup invoices (backend: InvoiceController). One invoice per picked-up order: the customer's copy is their sale
// invoice, the partner's copy their purchase invoice, both with the same number. The PDF is made by the backend.

export type InvoiceCopy = 'customer' | 'partner';

/** What the invoice page shows (anyone with the link or the QR code): enough to see that it is genuine. */
export interface InvoiceSummary {
    number: string;
    issuedAt: string;
    issuedOn: string;
    saleDate: string;
    orderNumber: number | null;
    /** The staff order ID, e.g. "#NRWMMKA1" (shown on the partner's copy only). */
    orderRef?: string | null;
    device: string;
    category: string;
    amount: number;
    amountWords: string;
    seller: string;
    buyer: string;
    issuer: string;
    tradeName: string;
    payment: { method: string; paid: boolean; status: string; paidOn: string };
}

/** The company details printed at the top of every invoice (admins edit them). A blank line is left off. */
export interface InvoiceIssuer {
    legalName: string;
    tradeName: string;
    cin: string;
    gstin: string;
    officeAddress: string;
    registeredAddress: string;
    state: string;
    email: string;
    phone: string;
    website: string;
}

/** A partner's details on the buyer's side of their invoices. */
export interface PartnerBusiness {
    partnerId: string;
    accountName: string;
    businessName: string;
    gstin: string;
    address: string;
    state: string;
}

export const ISSUER_FIELDS: { key: keyof InvoiceIssuer; label: string; hint?: string; long?: boolean }[] = [
    { key: 'legalName', label: 'Legal name', hint: 'As registered, e.g. NR Waste Management Private Limited' },
    { key: 'tradeName', label: 'Brand name', hint: 'Fonzkart' },
    { key: 'cin', label: 'CIN', hint: '21 characters, e.g. U12345KA2020PTC123456' },
    { key: 'gstin', label: 'GSTIN', hint: '15 characters, e.g. 29ABCDE1234F1Z5' },
    { key: 'officeAddress', label: 'Office address', long: true },
    { key: 'registeredAddress', label: 'Registered office', hint: 'Leave blank when it is the office address', long: true },
    { key: 'state', label: 'State' },
    { key: 'email', label: 'Email' },
    { key: 'phone', label: 'Phone' },
    { key: 'website', label: 'Website' },
];

/** The backend's link (www.fonzkart.in/invoice/<token>/pdf?copy=…) made relative, so it opens on this website. */
export function invoicePdfPath(token: string, copy: InvoiceCopy) {
    return `/invoice/${encodeURIComponent(token)}/pdf?copy=${copy}`;
}
