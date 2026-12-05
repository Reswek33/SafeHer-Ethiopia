// Data-access contract used by the HTTP layer. The Prisma implementation lives in prismaStore.ts;
// tests use an in-memory implementation, so no database is needed to test authorization rules.
// Privacy boundary:
// - Staff (ADMIN / ORGANIZATION) methods NEVER return confidential report contents or unassigned emergency details.
// - Report creation never creates referrals.

export type Role = "ADMIN" | "ORGANIZATION";
export type UserStatus = "ACTIVE" | "DISABLED";
export type ServiceCategory = "MEDICAL" | "LEGAL" | "PSYCHOLOGICAL" | "PROTECTION";
export type Verification = "PENDING" | "VERIFIED" | "SUSPENDED";
export type ReportCategory =
  | "PHYSICAL"
  | "SEXUAL"
  | "DOMESTIC"
  | "EMOTIONAL"
  | "ECONOMIC"
  | "DIGITAL"
  | "HARMFUL"
  | "OTHER";
export type DangerAnswer = "YES" | "NO" | "UNSPECIFIED";
export type ReportNeed = "MEDICAL" | "LEGAL" | "PSYCHOLOGICAL" | "SHELTER" | "EMERGENCY" | "OTHER";
export type ReportStatus = "RECEIVED" | "WITHDRAWN";
export type EmergencyCategory = "PHYSICAL_DANGER" | "SEXUAL_VIOLENCE" | "STALKING_THREATS" | "OTHER";
export type EmergencyStatus = "SUBMITTED" | "RECEIVED" | "ASSIGNED" | "IN_PROGRESS" | "RESOLVED";
export type EmergencyMode = "DEMO" | "LIVE";
export type ContactMethod = "NONE" | "PHONE" | "SMS" | "EMAIL";
export type ReferralStatus = "PENDING" | "ACCEPTED" | "COMPLETED" | "DECLINED" | "CANCELLED";

export interface OrganizationSummary {
  id: string;
  slug: string;
  name: string;
}

export interface UserRecord {
  id: string;
  email: string;
  passwordHash: string;
  displayName: string;
  role: Role;
  status: UserStatus;
  failedLoginCount: number;
  lockedUntil: Date | null;
  organization: OrganizationSummary | null;
}

export interface SessionRecord {
  id: string;
  userId: string;
  csrfToken: string;
  createdAt: Date;
  lastSeenAt: Date;
  expiresAt: Date;
}

export interface AuditEntry {
  actorId?: string | null;
  action: string;
  entityType?: string;
  entityId?: string;
  /** Must never contain survivor information, passwords, tokens or contact details. */
  metadata?: Record<string, string | number | boolean | null>;
}

export interface AuditLogItem {
  id: string;
  actorId: string | null;
  action: string;
  entityType: string | null;
  entityId: string | null;
  metadata: unknown;
  createdAt: Date;
}

export interface OrganizationServiceSummary {
  id: string;
  name: string;
  category: ServiceCategory;
  available: boolean;
  createdAt?: Date;
  updatedAt?: Date;
}

export interface OrganizationDetail {
  id: string;
  slug: string;
  name: string;
  category: ServiceCategory;
  location: string;
  description: string;
  hours: string;
  contact: string;
  verification: Verification;
  acceptingReferrals: boolean;
  isFictionalDemo: boolean;
  services: OrganizationServiceSummary[];
}

export interface OrganizationAccountSummary {
  id: string;
  slug: string;
  name: string;
  category: ServiceCategory;
  location: string;
  description: string;
  hours: string;
  contact: string;
  verification: Verification;
  acceptingReferrals: boolean;
  isFictionalDemo: boolean;
  serviceCount: number;
  accounts: {
    id: string;
    email: string;
    displayName: string;
    status: UserStatus;
    lastLoginAt: Date | null;
  }[];
}

export interface PublicServiceItem {
  id: string;
  organizationId: string;
  organizationName: string;
  organizationSlug: string;
  name: string;
  category: ServiceCategory;
  description: string;
  location: string;
  contactInfo: string;
  openingHours: string;
  available: boolean;
  acceptingReferrals: boolean;
  verificationStatus: Verification;
  isFictionalDemo: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateReportInput {
  reference: string;
  accessCodeHash: string;
  category: ReportCategory | null;
  descriptionEncrypted: string | null;
  occurredOn: Date | null;
  locationEncrypted: string | null;
  immediateDanger: DangerAnswer;
  needs: ReportNeed[];
  isAnonymous: boolean;
  contactEncrypted: string | null;
  contactAllowed: boolean;
  retainUntil: Date;
  consentTextVersion: string;
  language: string;
}

export interface ReportReceipt {
  reference: string;
  status: ReportStatus;
  createdAt: Date;
}

export interface CreateEmergencyInput {
  reference: string;
  accessCodeHash: string;
  mode: EmergencyMode;
  category: EmergencyCategory;
  descriptionEncrypted: string | null;
  locationTextEncrypted: string | null;
  coordinatesEncrypted: string | null;
  shareLocation: boolean;
  contactMethod: ContactMethod;
  contactEncrypted: string | null;
  purgeAfter: Date;
  consentTextVersion: string;
  language: string;
}

export interface EmergencyReceipt {
  reference: string;
  mode: EmergencyMode;
  status: EmergencyStatus;
  partnerNotified: boolean;
  createdAt: Date;
}

export interface AssignedEmergencyItem {
  id: string;
  reference: string;
  mode: EmergencyMode;
  category: EmergencyCategory;
  description: string | null;
  locationText: string | null;
  coordinates: { latitude: number; longitude: number } | null;
  shareLocation: boolean;
  contactMethod: ContactMethod;
  contact: string | null;
  status: EmergencyStatus;
  partnerNotified: boolean;
  assignedOrganizationId: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface CreateReferralInput {
  reference: string;
  accessCodeHash: string;
  organizationId: string;
  serviceId: string;
  serviceNameSnapshot: string;
  contactMethod: ContactMethod;
  contactEncrypted: string | null;
  retainUntil: Date;
  consentTextVersion: string;
  language: string;
}

export interface PublicReferralReceipt {
  reference: string;
  organizationId: string;
  organizationName: string;
  serviceId: string | null;
  serviceName: string;
  status: ReferralStatus;
  createdAt: Date;
  isDemo: boolean;
}

export interface OrganizationReferralItem {
  id: string;
  reference: string;
  organizationId: string;
  serviceId: string | null;
  serviceName: string;
  status: ReferralStatus;
  contactMethod: ContactMethod;
  hasContact: boolean;
  contact: string | null;
  isDemo: boolean;
  createdAt: Date;
  updatedAt: Date;
}

export interface OrganizationOverview {
  total: number;
  pending: number;
  accepted: number;
  completed: number;
  declined: number;
  organization: OrganizationDetail;
}

export interface AdminOverview {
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

/** Strictly non-identifying triage metadata visible to ADMIN for routing only. */
export interface AdminEmergencyTriageItem {
  id: string;
  reference: string;
  mode: EmergencyMode;
  category: EmergencyCategory;
  status: EmergencyStatus;
  shareLocation: boolean;
  hasContact: boolean;
  partnerNotified: boolean;
  assignedOrganizationId: string | null;
  assignedOrganizationName: string | null;
  createdAt: Date;
  updatedAt: Date;
}

export interface AppStore {
  // Auth & sessions
  findUserByEmail(email: string): Promise<UserRecord | null>;
  findUserById(id: string): Promise<UserRecord | null>;
  registerFailedLogin(userId: string, maxFailures: number, lockoutMs: number, now: Date): Promise<void>;
  registerSuccessfulLogin(userId: string, now: Date): Promise<void>;
  createSession(input: {
    userId: string;
    tokenHash: string;
    csrfToken: string;
    expiresAt: Date;
    now: Date;
  }): Promise<SessionRecord>;
  findSessionByTokenHash(tokenHash: string): Promise<(SessionRecord & { user: UserRecord }) | null>;
  touchSession(sessionId: string, now: Date): Promise<void>;
  deleteSession(sessionId: string): Promise<void>;
  deleteUserSessions(userId: string, exceptSessionId?: string): Promise<void>;
  purgeExpiredSessions(now: Date): Promise<number>;
  updatePassword(userId: string, passwordHash: string, now: Date): Promise<void>;
  writeAudit(entry: AuditEntry): Promise<void>;

  // Public Find Support directory
  listPublicServices(filters: {
    q?: string;
    category?: ServiceCategory;
    location?: string;
    includeDemo: boolean;
  }): Promise<PublicServiceItem[]>;
  getPublicServiceById(id: string, includeDemo: boolean): Promise<PublicServiceItem | null>;
  listPublicLocations(includeDemo: boolean): Promise<string[]>;

  // Confidential reports (write + non-sensitive receipt only)
  createReport(input: CreateReportInput): Promise<ReportReceipt>;
  getReportReceipt(reference: string): Promise<ReportReceipt | null>;

  // Emergency requests (separate from reports)
  createEmergencyRequest(input: CreateEmergencyInput): Promise<EmergencyReceipt>;
  getEmergencyReceipt(reference: string): Promise<EmergencyReceipt | null>;
  listAssignedEmergencyRequests(organizationId: string): Promise<AssignedEmergencyItem[]>;
  getAssignedEmergencyRequest(organizationId: string, id: string): Promise<AssignedEmergencyItem | null>;
  updateAssignedEmergencyStatus(
    organizationId: string,
    id: string,
    status: EmergencyStatus,
  ): Promise<AssignedEmergencyItem | null>;

  // Referrals
  createReferral(input: CreateReferralInput): Promise<PublicReferralReceipt>;
  getReferralReceipt(reference: string): Promise<PublicReferralReceipt | null>;
  listOrganizationReferrals(organizationId: string): Promise<OrganizationReferralItem[]>;
  getOrganizationReferral(organizationId: string, id: string): Promise<OrganizationReferralItem | null>;
  updateOrganizationReferralStatus(
    organizationId: string,
    id: string,
    status: ReferralStatus,
  ): Promise<OrganizationReferralItem | null>;

  // Organization management (self-scoped)
  getOrganization(id: string): Promise<OrganizationDetail | null>;
  getOrganizationOverview(id: string): Promise<OrganizationOverview | null>;
  updateOrganizationProfile(
    id: string,
    patch: Partial<{
      name: string;
      location: string;
      description: string;
      hours: string;
      contact: string;
      acceptingReferrals: boolean;
    }>,
  ): Promise<OrganizationDetail | null>;
  listOrganizationServices(organizationId: string): Promise<OrganizationServiceSummary[]>;
  createOrganizationService(
    organizationId: string,
    input: { name: string; category: ServiceCategory; available: boolean },
  ): Promise<OrganizationServiceSummary>;
  updateOrganizationService(
    organizationId: string,
    serviceId: string,
    patch: Partial<{ name: string; category: ServiceCategory; available: boolean }>,
  ): Promise<OrganizationServiceSummary | null>;
  deleteOrganizationService(organizationId: string, serviceId: string): Promise<boolean>;

  // Admin management (aggregate & organization/service metadata only — zero report contents)
  listOrganizationAccounts(): Promise<OrganizationAccountSummary[]>;
  createOrganizationWithOptionalAccount(input: {
    slug: string;
    name: string;
    category: ServiceCategory;
    location: string;
    description: string;
    hours: string;
    contact: string;
    verification: Verification;
    acceptingReferrals: boolean;
    isFictionalDemo: boolean;
    account?: { email: string; displayName: string; passwordHash: string };
  }): Promise<OrganizationAccountSummary>;
  updateOrganizationAdmin(
    id: string,
    patch: Partial<{
      name: string;
      category: ServiceCategory;
      location: string;
      description: string;
      hours: string;
      contact: string;
      verification: Verification;
      acceptingReferrals: boolean;
      isFictionalDemo: boolean;
    }>,
  ): Promise<OrganizationAccountSummary | null>;
  listAdminServices(): Promise<PublicServiceItem[]>;
  createAdminService(input: {
    organizationId: string;
    name: string;
    category: ServiceCategory;
    available: boolean;
  }): Promise<PublicServiceItem>;
  updateAdminService(
    serviceId: string,
    patch: Partial<{ name: string; category: ServiceCategory; available: boolean }>,
  ): Promise<PublicServiceItem | null>;
  deleteAdminService(serviceId: string): Promise<boolean>;
  getAdminOverview(): Promise<AdminOverview>;
  listAdminEmergencyTriage(limit: number): Promise<AdminEmergencyTriageItem[]>;
  assignEmergencyToOrganization(
    emergencyId: string,
    organizationId: string,
  ): Promise<AdminEmergencyTriageItem | null>;
  listAuditLogs(limit: number): Promise<AuditLogItem[]>;
}
