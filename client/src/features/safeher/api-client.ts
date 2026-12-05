import type { EmergencyDraft, EmergencyReceipt } from "./emergency-service";
import type { Language } from "./i18n";

export class ApiError extends Error {
  readonly status: number;
  readonly code: string;

  constructor(status: number, code: string, message: string) {
    super(message);
    this.name = "ApiError";
    this.status = status;
    this.code = code;
  }
}

export function getApiBase(): string {
  const configured = (import.meta as { env?: Record<string, string | undefined> }).env?.["VITE_API_URL"];
  if (configured && configured.trim()) {
    return configured.trim().replace(/\/+$/, "");
  }
  if (typeof window !== "undefined" && window.location?.hostname) {
    return `${window.location.protocol}//${window.location.hostname}:4000`;
  }
  return "http://127.0.0.1:4000";
}

async function apiRequest<T>(
  path: string,
  options: {
    method?: "GET" | "POST" | "PATCH" | "DELETE";
    body?: unknown;
    csrfToken?: string | null;
  } = {},
): Promise<T> {
  const method = options.method ?? "GET";
  const headers: Record<string, string> = {};
  if (options.body !== undefined) {
    headers["Content-Type"] = "application/json";
  }
  if (options.csrfToken) {
    headers["X-CSRF-Token"] = options.csrfToken;
  }

  const response = await fetch(`${getApiBase()}${path}`, {
    method,
    credentials: "include",
    headers,
    ...(options.body !== undefined ? { body: JSON.stringify(options.body) } : {}),
  });

  if (response.status === 204) {
    return undefined as T;
  }

  const data = (await response.json().catch(() => null)) as
    | { error?: { code?: string; message?: string; issues?: { message: string }[] } }
    | null;

  if (!response.ok) {
    const firstIssue = data?.error?.issues?.[0]?.message;
    const message = firstIssue || data?.error?.message || `Request failed (${response.status})`;
    const code = data?.error?.code || "API_ERROR";
    throw new ApiError(response.status, code, message);
  }

  return data as T;
}

// --- Auth ---
export interface AuthUser {
  id: string;
  email: string;
  displayName: string;
  role: "ADMIN" | "ORGANIZATION";
  organization: { id: string; slug: string; name: string } | null;
}

export interface AuthSessionResponse {
  user: AuthUser;
  csrfToken: string;
}

export const loginApi = (email: string, password: string) =>
  apiRequest<AuthSessionResponse>("/api/auth/login", {
    method: "POST",
    body: { email, password },
  });

export const fetchMeApi = () => apiRequest<AuthSessionResponse>("/api/auth/me");

export const logoutApi = (csrfToken: string | null) =>
  apiRequest<void>("/api/auth/logout", {
    method: "POST",
    csrfToken,
  });

export const changePasswordApi = (
  body: { currentPassword: string; newPassword: string },
  csrfToken: string | null,
) =>
  apiRequest<{ ok: boolean }>("/api/auth/change-password", {
    method: "POST",
    body,
    csrfToken,
  });

// --- Public Services (Find Support) ---
export interface ApiPublicService {
  id: string;
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  name: string;
  category: string;
  categoryEnum: "MEDICAL" | "LEGAL" | "PSYCHOLOGICAL" | "PROTECTION";
  categoryKey: "medical" | "legal" | "psychological" | "protection";
  description: string;
  location: string;
  contactInfo: string;
  openingHours: string;
  available: boolean;
  acceptingReferrals: boolean;
  verificationStatus: "PENDING" | "VERIFIED" | "SUSPENDED";
  verified: boolean;
  isFictionalDemo: boolean;
  createdAt: string;
  updatedAt: string;
}

export function fetchPublicServicesApi(params?: {
  q?: string;
  category?: string;
  location?: string;
}) {
  const search = new URLSearchParams();
  if (params?.q) search.set("q", params.q);
  if (params?.category) search.set("category", params.category);
  if (params?.location) search.set("location", params.location);
  const qs = search.toString();
  return apiRequest<{ services: ApiPublicService[]; total: number; demonstrationMode: boolean }>(
    `/api/services${qs ? `?${qs}` : ""}`,
  );
}

export const fetchServiceLocationsApi = () =>
  apiRequest<{ locations: string[] }>("/api/services/locations");

// --- Confidential Reports ---
export interface ReportSubmissionResponse {
  reference: string;
  status: string;
  submittedAt: string;
  isDemo: boolean;
  consentRecorded: boolean;
  automaticallyShared: boolean;
  notice: string;
}

export const submitReportApi = (body: {
  category: string;
  description: string;
  when: string;
  where: string;
  danger: string;
  needs: string[];
  anonymous: boolean;
  contact: string;
  contactAllowed: boolean;
  consent: boolean;
  language: Language;
}) =>
  apiRequest<ReportSubmissionResponse>("/api/reports", {
    method: "POST",
    body,
  });

// --- Emergency Requests ---
export interface ApiEmergencyResponse {
  reference: string;
  submittedAt: string;
  status: EmergencyReceipt["status"];
  statusCode: string;
  mode: "DEMO" | "LIVE";
  demo: boolean;
  notified: boolean;
  notice?: string;
}

export const createEmergencyApi = (draft: EmergencyDraft, language: Language) =>
  apiRequest<ApiEmergencyResponse>("/api/emergency-requests", {
    method: "POST",
    body: { ...draft, language },
  });

export const fetchEmergencyStatusApi = (reference: string) =>
  apiRequest<ApiEmergencyResponse>(`/api/emergency-requests/${encodeURIComponent(reference)}`);

// --- Referrals ---
export interface ApiReferralResponse {
  id: string;
  reference: string;
  organizationId: string;
  organizationName: string;
  providerId: string;
  serviceId: string;
  service: string;
  status: "pending" | "accepted" | "completed" | "declined";
  statusCode: string;
  date: string;
  createdAt: string;
  isDemo: boolean;
}

export const createReferralApi = (body: {
  organizationId: string;
  serviceId: string;
  consent: boolean;
  language: Language;
}) =>
  apiRequest<ApiReferralResponse>("/api/referrals", {
    method: "POST",
    body,
  });

// --- AI Assistant ---
export interface ApiAiChatResponse {
  reply: string;
  language: Language;
  mode: "live" | "fallback_demo";
  isFallback: boolean;
  immediateDangerDetected: boolean;
  disclaimer: string;
}

export const sendAiChatApi = (body: {
  message: string;
  language: Language;
  history: { role: "user" | "assistant"; text: string }[];
}) =>
  apiRequest<ApiAiChatResponse>("/api/ai/chat", {
    method: "POST",
    body,
  });

// --- Organization Dashboard ---
export interface ApiOrgOverview {
  total: number;
  pending: number;
  accepted: number;
  completed: number;
  declined: number;
  organization: {
    id: string;
    slug: string;
    name: string;
    category: "MEDICAL" | "LEGAL" | "PSYCHOLOGICAL" | "PROTECTION";
    location: string;
    description: string;
    hours: string;
    contact: string;
    verification: "PENDING" | "VERIFIED" | "SUSPENDED";
    acceptingReferrals: boolean;
    isFictionalDemo: boolean;
    services: { id: string; name: string; category: string; available: boolean }[];
  };
}

export interface ApiOrgReferral {
  id: string;
  reference: string;
  organizationId: string;
  serviceId: string | null;
  service: string;
  status: "pending" | "accepted" | "completed" | "declined";
  statusCode: string;
  contactMethod: string;
  hasContact: boolean;
  contact: string | null;
  isDemo: boolean;
  date: string;
}

export interface ApiAssignedEmergency {
  id: string;
  reference: string;
  mode: "DEMO" | "LIVE";
  category: string;
  status: string;
  statusLabel: string;
  createdAt: string;
}

export const fetchOrgOverviewApi = () =>
  apiRequest<{ overview: ApiOrgOverview }>("/api/organization/overview");

export const updateOrgProfileApi = (
  patch: Partial<{
    name: string;
    location: string;
    description: string;
    hours: string;
    contact: string;
    acceptingReferrals: boolean;
  }>,
  csrfToken: string | null,
) =>
  apiRequest<{ organization: ApiOrgOverview["organization"] }>("/api/organization/profile", {
    method: "PATCH",
    body: patch,
    csrfToken,
  });

export const fetchOrgReferralsApi = () =>
  apiRequest<{ referrals: ApiOrgReferral[] }>("/api/organization/referrals");

export const updateOrgReferralStatusApi = (
  id: string,
  status: "ACCEPTED" | "DECLINED" | "COMPLETED",
  csrfToken: string | null,
) =>
  apiRequest<{ referral: ApiOrgReferral }>(`/api/organization/referrals/${id}/status`, {
    method: "PATCH",
    body: { status },
    csrfToken,
  });

export const fetchOrgEmergenciesApi = () =>
  apiRequest<{ emergencyRequests: ApiAssignedEmergency[] }>("/api/organization/emergency-requests");

export const createOrgServiceApi = (
  body: { name: string; available?: boolean },
  csrfToken: string | null,
) =>
  apiRequest<{ service: { id: string; name: string; category: string; available: boolean } }>(
    "/api/organization/services",
    { method: "POST", body, csrfToken },
  );

export const updateOrgServiceApi = (
  id: string,
  patch: Partial<{ name: string; available: boolean }>,
  csrfToken: string | null,
) =>
  apiRequest<{ service: { id: string; name: string; category: string; available: boolean } }>(
    `/api/organization/services/${id}`,
    { method: "PATCH", body: patch, csrfToken },
  );

export const deleteOrgServiceApi = (id: string, csrfToken: string | null) =>
  apiRequest<void>(`/api/organization/services/${id}`, {
    method: "DELETE",
    csrfToken,
  });

// --- Admin Dashboard ---
export interface ApiAdminOverview {
  totalOrganizations: number;
  verifiedOrganizations: number;
  pendingOrganizations: number;
  suspendedOrganizations: number;
  totalServices: number;
  availableServices: number;
  referrals: {
    total: number;
    pending: number;
    accepted: number;
    completed: number;
    declined: number;
  };
  emergencyRequests: {
    total: number;
    demoCount: number;
    liveCount: number;
    submitted: number;
    received: number;
    assigned: number;
    inProgress: number;
    resolved: number;
  };
  reportsCount: number;
}

export interface ApiAdminOrganization {
  id: string;
  slug: string;
  name: string;
  category: "MEDICAL" | "LEGAL" | "PSYCHOLOGICAL" | "PROTECTION";
  location: string;
  description: string;
  hours: string;
  contact: string;
  verification: "PENDING" | "VERIFIED" | "SUSPENDED";
  acceptingReferrals: boolean;
  isFictionalDemo: boolean;
  serviceCount: number;
  accounts: {
    id: string;
    email: string;
    displayName: string;
    status: "ACTIVE" | "DISABLED";
    lastLoginAt: string | null;
  }[];
}

export interface ApiAdminService {
  id: string;
  organizationId: string;
  organizationName: string;
  name: string;
  category: string;
  categoryEnum: "MEDICAL" | "LEGAL" | "PSYCHOLOGICAL" | "PROTECTION";
  categoryKey: "medical" | "legal" | "psychological" | "protection";
  location: string;
  openingHours: string;
  available: boolean;
  verificationStatus: "PENDING" | "VERIFIED" | "SUSPENDED";
  isFictionalDemo: boolean;
}

export interface ApiAuditLogItem {
  id: string;
  actorId: string | null;
  action: string;
  entityType: string | null;
  entityId: string | null;
  metadata: Record<string, unknown> | null;
  createdAt: string;
}

export const fetchAdminOverviewApi = () =>
  apiRequest<{ overview: ApiAdminOverview }>("/api/admin/overview");

export const fetchAdminOrganizationsApi = () =>
  apiRequest<{ organizations: ApiAdminOrganization[] }>("/api/admin/organizations");

export const createAdminOrganizationApi = (
  body: {
    name: string;
    category: string;
    location: string;
    description: string;
    hours?: string;
    contact?: string;
    verification?: "PENDING" | "VERIFIED" | "SUSPENDED";
    acceptingReferrals?: boolean;
    isFictionalDemo?: boolean;
    account?: { email: string; password: string; displayName?: string };
  },
  csrfToken: string | null,
) =>
  apiRequest<{ organization: ApiAdminOrganization }>("/api/admin/organizations", {
    method: "POST",
    body,
    csrfToken,
  });

export const updateAdminOrganizationApi = (
  id: string,
  patch: Partial<{
    name: string;
    category: string;
    location: string;
    description: string;
    hours: string;
    contact: string;
    verification: "PENDING" | "VERIFIED" | "SUSPENDED";
    acceptingReferrals: boolean;
  }>,
  csrfToken: string | null,
) =>
  apiRequest<{ organization: ApiAdminOrganization }>(`/api/admin/organizations/${id}`, {
    method: "PATCH",
    body: patch,
    csrfToken,
  });

export const approveAdminOrganizationApi = (id: string, csrfToken: string | null) =>
  apiRequest<{ organization: ApiAdminOrganization }>(`/api/admin/organizations/${id}/approve`, {
    method: "POST",
    csrfToken,
  });

export const suspendAdminOrganizationApi = (id: string, csrfToken: string | null) =>
  apiRequest<{ organization: ApiAdminOrganization }>(`/api/admin/organizations/${id}/suspend`, {
    method: "POST",
    csrfToken,
  });

export const fetchAdminServicesApi = () =>
  apiRequest<{ services: ApiAdminService[] }>("/api/admin/services");

export const createAdminServiceApi = (
  body: { organizationId: string; name: string; category: string; available?: boolean },
  csrfToken: string | null,
) =>
  apiRequest<{ service: ApiAdminService }>("/api/admin/services", {
    method: "POST",
    body,
    csrfToken,
  });

export const updateAdminServiceApi = (
  id: string,
  patch: Partial<{ name: string; category: string; available: boolean }>,
  csrfToken: string | null,
) =>
  apiRequest<{ service: ApiAdminService }>(`/api/admin/services/${id}`, {
    method: "PATCH",
    body: patch,
    csrfToken,
  });

export const deleteAdminServiceApi = (id: string, csrfToken: string | null) =>
  apiRequest<void>(`/api/admin/services/${id}`, {
    method: "DELETE",
    csrfToken,
  });

export interface ApiAdminEmergencyTriageItem {
  id: string;
  reference: string;
  mode: "DEMO" | "LIVE";
  category: string;
  status: string;
  statusLabel: string;
  shareLocation: boolean;
  hasContact: boolean;
  partnerNotified: boolean;
  assignedOrganizationId: string | null;
  assignedOrganizationName: string | null;
  createdAt: string;
}

export const fetchAdminAuditLogsApi = () =>
  apiRequest<{ logs: ApiAuditLogItem[] }>("/api/admin/audit-logs");

export const fetchAdminEmergencyTriageApi = () =>
  apiRequest<{ items: ApiAdminEmergencyTriageItem[] }>("/api/admin/emergency-triage");

export const assignAdminEmergencyApi = (
  id: string,
  organizationId: string,
  csrfToken: string | null,
) =>
  apiRequest<{ item: ApiAdminEmergencyTriageItem }>(
    `/api/admin/emergency-triage/${id}/assign`,
    {
      method: "POST",
      body: { organizationId },
      csrfToken,
    },
  );
