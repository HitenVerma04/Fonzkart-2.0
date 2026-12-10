// Partner onboarding (backend PartnerApplicationController): a business applies from the Partner app or the website
// with its certificate of incorporation (and GSTIN and GST certificate when it has GST), confirms its email with a
// code, and a Super Admin, Accountant or the city's Zonal Head approves or rejects it. Admins can onboard a partner
// with the same form.
import { config } from '@fonzkart/core';
import { buildUrl, postMultipart, request, type UploadFile } from './client';

export interface PartnerApplicationForm {
  name: string;
  email: string;
  /** 10-digit mobile number. */
  phone: string;
  businessName: string;
  gstin?: string;
  address?: string;
  cityId: string;
  /** Comma separated 6-digit pincodes the business wants to serve. */
  pincodes?: string;
  /** Chosen by the applicant; optional when an admin onboards (the partner then sets it with Forgot password). */
  password?: string;
  source?: 'partner_app' | 'website';
}

export interface PartnerApplicationDocuments {
  incorporation: UploadFile | null;
  gstCertificate?: UploadFile | null;
}

export type PartnerApplicationStatus = 'pending' | 'approved' | 'rejected';

export interface PartnerApplication {
  id: string;
  status: PartnerApplicationStatus;
  source: 'website' | 'partner_app' | 'admin';
  name: string;
  email: string;
  phone: string | null;
  businessName: string;
  gstin: string | null;
  address: string | null;
  city: { id: string; name: string } | null;
  pincodes: string[];
  hasGstDocument: boolean;
  hasPassword: boolean;
  submittedBy: string | null;
  reviewedBy: string | null;
  reviewedAt: string | null;
  reviewNote: string | null;
  createdAt: string;
  /** This staff member may approve or reject it now. */
  canReview: boolean;
}

export interface PartnerApplicationList {
  applications: PartnerApplication[];
  cities: { id: string; name: string }[];
  canReview: boolean;
}

const enc = encodeURIComponent;

export const partnerApplicationsApi = {
  /** The cities a partner can apply for. */
  cities: async (signal?: AbortSignal) =>
    (await request<{ id: string; name: string }[]>('GET', '/api/partner-applications/cities', { signal })).data,
  /** Applies and emails a code to the applicant: { id, email }. */
  apply: (form: PartnerApplicationForm, docs: PartnerApplicationDocuments) =>
    postMultipart<{ success: boolean; id: string; email: string }>('/api/partner-applications', fieldsOf(form),
      { incorporation: docs.incorporation, gstCertificate: docs.gstCertificate }),
  /** The code from the email: the application goes for review. */
  verify: async (id: string, code: string) =>
    (await request<{ success: boolean; status: string }>('POST', `/api/partner-applications/${enc(id)}/verify`, { body: { code } })).data,
  resend: async (id: string) =>
    (await request<{ success: boolean; email: string }>('POST', `/api/partner-applications/${enc(id)}/resend`)).data,

  list: async (status: PartnerApplicationStatus | 'all', signal?: AbortSignal) =>
    (await request<PartnerApplicationList>('GET', '/api/staff/partner-applications', { query: { status }, signal })).data,
  /** An admin onboards a partner: straight to review. */
  onboard: (form: PartnerApplicationForm, docs: PartnerApplicationDocuments) =>
    postMultipart<{ success: boolean; id: string }>('/api/staff/partner-applications', fieldsOf(form),
      { incorporation: docs.incorporation, gstCertificate: docs.gstCertificate }),
  approve: async (id: string, note?: string) =>
    (await request<{ success: boolean; partnerId: string; pincodesAdded: number; pincodesSkipped: number }>(
      'POST', `/api/staff/partner-applications/${enc(id)}/approve`, { body: { note } })).data,
  reject: async (id: string, note: string) =>
    (await request<{ success: boolean }>('POST', `/api/staff/partner-applications/${enc(id)}/reject`, { body: { note } })).data,
  /** A full URL that opens the document for 10 minutes (in the browser). */
  documentUrl: async (id: string, kind: 'incorporation' | 'gst') => {
    const { url } = (await request<{ url: string }>('GET', `/api/staff/partner-applications/${enc(id)}/documents/${kind}/link`)).data;
    return buildUrl(config.apiUrl, url);
  },
};

function fieldsOf(form: PartnerApplicationForm): Record<string, string | undefined> {
  return {
    name: form.name, email: form.email, phone: form.phone, businessName: form.businessName, gstin: form.gstin,
    address: form.address, cityId: form.cityId, pincodes: form.pincodes, password: form.password, source: form.source,
  };
}
