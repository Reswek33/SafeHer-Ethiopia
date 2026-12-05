import { decryptSensitive } from "../../src/lib/encryption.js";
import { conflict, notFound } from "../../src/lib/errors.js";
import { hashPassword } from "../../src/lib/password.js";
import type {
  AdminEmergencyTriageItem,
  AdminOverview,
  AppStore,
  AssignedEmergencyItem,
  AuditEntry,
  AuditLogItem,
  CreateEmergencyInput,
  CreateReferralInput,
  CreateReportInput,
  EmergencyReceipt,
  EmergencyStatus,
  OrganizationAccountSummary,
  OrganizationDetail,
  OrganizationOverview,
  OrganizationReferralItem,
  OrganizationServiceSummary,
  PublicReferralReceipt,
  PublicServiceItem,
  ReferralStatus,
  ReportReceipt,
  Role,
  ServiceCategory,
  SessionRecord,
  UserRecord,
  Verification,
} from "../../src/store/types.js";

interface MemoryOrg extends OrganizationDetail {
  createdAt: Date;
  updatedAt: Date;
  services: (OrganizationServiceSummary & { createdAt: Date; updatedAt: Date })[];
}
interface StoredSession extends SessionRecord {
  tokenHash: string;
}
interface StoredReport extends CreateReportInput {
  id: string;
  status: "RECEIVED" | "WITHDRAWN";
  createdAt: Date;
}
interface StoredEmergency extends CreateEmergencyInput {
  id: string;
  status: EmergencyStatus;
  partnerNotified: boolean;
  assignedOrganizationId: string | null;
  createdAt: Date;
  updatedAt: Date;
}
interface StoredReferral extends CreateReferralInput {
  id: string;
  status: ReferralStatus;
  createdAt: Date;
  updatedAt: Date;
}
interface StoredConsent {
  purpose: string;
  textVersion: string;
  language: string;
  granted: boolean;
  grantedAt: Date;
  reportId?: string;
  emergencyRequestId?: string;
  referralId?: string;
  organizationId?: string;
}

const hashCache = new Map<string, Promise<string>>();
const cachedHash = (password: string) => {
  let hashed = hashCache.get(password);
  if (!hashed) {
    hashed = hashPassword(password);
    hashCache.set(password, hashed);
  }
  return hashed;
};

/** In-memory AppStore so authorization and privacy rules can be tested without PostgreSQL. */
export class MemoryStore implements AppStore {
  users: (UserRecord & { lastLoginAt: Date | null })[] = [];
  sessions: StoredSession[] = [];
  organizations: MemoryOrg[] = [];
  reports: StoredReport[] = [];
  emergencies: StoredEmergency[] = [];
  referrals: StoredReferral[] = [];
  consents: StoredConsent[] = [];
  audit: AuditEntry[] = [];
  auditLogs: AuditLogItem[] = [];
  private seq = 0;

  private id(prefix: string) {
    this.seq += 1;
    return `${prefix}_${this.seq}`;
  }

  addOrganization(
    name: string,
    slug: string,
    opts?: {
      category?: ServiceCategory;
      location?: string;
      verification?: Verification;
      acceptingReferrals?: boolean;
      isFictionalDemo?: boolean;
      available?: boolean;
    },
  ): MemoryOrg {
    const now = new Date();
    const category = opts?.category ?? "MEDICAL";
    const org: MemoryOrg = {
      id: this.id("org"),
      slug,
      name,
      category,
      location: opts?.location ?? "Addis Ababa (sample district)",
      description: "A fictional test organization.",
      hours: "Mon–Fri (sample)",
      contact: "Not available — fictional provider",
      verification: opts?.verification ?? "PENDING",
      acceptingReferrals: opts?.acceptingReferrals ?? true,
      isFictionalDemo: opts?.isFictionalDemo ?? true,
      createdAt: now,
      updatedAt: now,
      services: [
        {
          id: this.id("svc"),
          name: `${name} service`,
          category,
          available: opts?.available ?? true,
          createdAt: now,
          updatedAt: now,
        },
      ],
    };
    this.organizations.push(org);
    return org;
  }

  async addUser(input: {
    email: string;
    password: string;
    role: Role;
    organizationId?: string;
  }): Promise<UserRecord> {
    const org = input.organizationId
      ? this.organizations.find((o) => o.id === input.organizationId)
      : undefined;
    const user = {
      id: this.id("usr"),
      email: input.email,
      passwordHash: await cachedHash(input.password),
      displayName: input.email,
      role: input.role,
      status: "ACTIVE" as const,
      failedLoginCount: 0,
      lockedUntil: null,
      lastLoginAt: null,
      organization: org ? { id: org.id, slug: org.slug, name: org.name } : null,
    };
    this.users.push(user);
    return user;
  }

  async findUserByEmail(email: string) {
    return this.users.find((u) => u.email === email) ?? null;
  }
  async findUserById(id: string) {
    return this.users.find((u) => u.id === id) ?? null;
  }
  async registerFailedLogin(userId: string, maxFailures: number, lockoutMs: number, now: Date) {
    const user = this.users.find((u) => u.id === userId);
    if (!user) return;
    user.failedLoginCount += 1;
    if (user.failedLoginCount >= maxFailures) {
      user.failedLoginCount = 0;
      user.lockedUntil = new Date(now.getTime() + lockoutMs);
    }
  }
  async registerSuccessfulLogin(userId: string, now: Date) {
    const user = this.users.find((u) => u.id === userId);
    if (!user) return;
    user.failedLoginCount = 0;
    user.lockedUntil = null;
    user.lastLoginAt = now;
  }
  async createSession(input: {
    userId: string;
    tokenHash: string;
    csrfToken: string;
    expiresAt: Date;
    now: Date;
  }) {
    const session: StoredSession = {
      id: this.id("ses"),
      userId: input.userId,
      tokenHash: input.tokenHash,
      csrfToken: input.csrfToken,
      createdAt: input.now,
      lastSeenAt: input.now,
      expiresAt: input.expiresAt,
    };
    this.sessions.push(session);
    return session;
  }
  async findSessionByTokenHash(tokenHash: string) {
    const session = this.sessions.find((s) => s.tokenHash === tokenHash);
    const user = session ? this.users.find((u) => u.id === session.userId) : undefined;
    return session && user ? { ...session, user } : null;
  }
  async touchSession(sessionId: string, now: Date) {
    const session = this.sessions.find((s) => s.id === sessionId);
    if (session) session.lastSeenAt = now;
  }
  async deleteSession(sessionId: string) {
    this.sessions = this.sessions.filter((s) => s.id !== sessionId);
  }
  async deleteUserSessions(userId: string, exceptSessionId?: string) {
    this.sessions = this.sessions.filter((s) => s.userId !== userId || s.id === exceptSessionId);
  }
  async purgeExpiredSessions(now: Date) {
    const before = this.sessions.length;
    this.sessions = this.sessions.filter((s) => s.expiresAt.getTime() >= now.getTime());
    return before - this.sessions.length;
  }
  async updatePassword(userId: string, passwordHash: string) {
    const user = this.users.find((u) => u.id === userId);
    if (user) {
      user.passwordHash = passwordHash;
      user.failedLoginCount = 0;
      user.lockedUntil = null;
    }
  }
  async writeAudit(entry: AuditEntry) {
    this.audit.push(entry);
    this.auditLogs.unshift({
      id: this.id("aud"),
      actorId: entry.actorId ?? null,
      action: entry.action,
      entityType: entry.entityType ?? null,
      entityId: entry.entityId ?? null,
      metadata: entry.metadata ?? null,
      createdAt: new Date(),
    });
  }

  private isOrgPublic(org: MemoryOrg, includeDemo: boolean) {
    if (org.verification === "SUSPENDED") return false;
    if (org.verification === "VERIFIED") return true;
    return includeDemo && org.isFictionalDemo;
  }

  private toPublicService(
    org: MemoryOrg,
    svc: MemoryOrg["services"][number],
  ): PublicServiceItem {
    return {
      id: svc.id,
      organizationId: org.id,
      organizationName: org.name,
      organizationSlug: org.slug,
      name: svc.name,
      category: svc.category,
      description: org.description,
      location: org.location,
      contactInfo: org.contact,
      openingHours: org.hours,
      available: svc.available,
      acceptingReferrals: org.acceptingReferrals,
      verificationStatus: org.verification,
      isFictionalDemo: org.isFictionalDemo,
      createdAt: svc.createdAt,
      updatedAt: svc.updatedAt,
    };
  }

  async listPublicServices(filters: {
    q?: string;
    category?: ServiceCategory;
    location?: string;
    includeDemo: boolean;
  }): Promise<PublicServiceItem[]> {
    const q = filters.q?.trim().toLowerCase();
    const out: PublicServiceItem[] = [];
    for (const org of this.organizations) {
      if (!this.isOrgPublic(org, filters.includeDemo)) continue;
      if (filters.location && org.location !== filters.location) continue;
      for (const svc of org.services) {
        if (filters.category && svc.category !== filters.category) continue;
        if (
          q &&
          !`${svc.name} ${org.name} ${org.description} ${org.location}`.toLowerCase().includes(q)
        ) {
          continue;
        }
        out.push(this.toPublicService(org, svc));
      }
    }
    return out;
  }

  async getPublicServiceById(id: string, includeDemo: boolean): Promise<PublicServiceItem | null> {
    for (const org of this.organizations) {
      if (!this.isOrgPublic(org, includeDemo)) continue;
      const svc = org.services.find((s) => s.id === id);
      if (svc) return this.toPublicService(org, svc);
    }
    return null;
  }

  async listPublicLocations(includeDemo: boolean): Promise<string[]> {
    const locs = new Set<string>();
    for (const org of this.organizations) {
      if (this.isOrgPublic(org, includeDemo)) locs.add(org.location);
    }
    return [...locs].sort();
  }

  async createReport(input: CreateReportInput): Promise<ReportReceipt> {
    const id = this.id("rpt");
    const createdAt = new Date();
    this.reports.push({ ...input, id, status: "RECEIVED", createdAt });
    this.consents.push({
      purpose: "REPORT_SUBMISSION",
      textVersion: input.consentTextVersion,
      language: input.language,
      granted: true,
      grantedAt: createdAt,
      reportId: id,
    });
    return { reference: input.reference, status: "RECEIVED", createdAt };
  }

  async getReportReceipt(reference: string): Promise<ReportReceipt | null> {
    const found = this.reports.find((r) => r.reference === reference);
    return found ? { reference: found.reference, status: found.status, createdAt: found.createdAt } : null;
  }

  async createEmergencyRequest(input: CreateEmergencyInput): Promise<EmergencyReceipt> {
    const id = this.id("emg");
    const now = new Date();
    this.emergencies.push({
      ...input,
      id,
      status: "SUBMITTED",
      partnerNotified: false,
      assignedOrganizationId: null,
      createdAt: now,
      updatedAt: now,
    });
    this.consents.push({
      purpose: "EMERGENCY_REQUEST",
      textVersion: input.consentTextVersion,
      language: input.language,
      granted: true,
      grantedAt: now,
      emergencyRequestId: id,
    });
    return {
      reference: input.reference,
      mode: input.mode,
      status: "SUBMITTED",
      partnerNotified: false,
      createdAt: now,
    };
  }

  async getEmergencyReceipt(reference: string): Promise<EmergencyReceipt | null> {
    const found = this.emergencies.find((e) => e.reference === reference);
    return found
      ? {
          reference: found.reference,
          mode: found.mode,
          status: found.status,
          partnerNotified: found.partnerNotified,
          createdAt: found.createdAt,
        }
      : null;
  }

  private mapEmergency(row: StoredEmergency): AssignedEmergencyItem {
    let coordinates: { latitude: number; longitude: number } | null = null;
    if (row.shareLocation) {
      const plainCoords = decryptSensitive(row.coordinatesEncrypted);
      if (plainCoords) {
        try {
          coordinates = JSON.parse(plainCoords) as { latitude: number; longitude: number };
        } catch {
          coordinates = null;
        }
      }
    }
    return {
      id: row.id,
      reference: row.reference,
      mode: row.mode,
      category: row.category,
      description: decryptSensitive(row.descriptionEncrypted),
      locationText: decryptSensitive(row.locationTextEncrypted),
      coordinates,
      shareLocation: row.shareLocation,
      contactMethod: row.contactMethod,
      contact: decryptSensitive(row.contactEncrypted),
      status: row.status,
      partnerNotified: row.partnerNotified,
      assignedOrganizationId: row.assignedOrganizationId,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  async listAssignedEmergencyRequests(organizationId: string): Promise<AssignedEmergencyItem[]> {
    return this.emergencies
      .filter((e) => e.assignedOrganizationId === organizationId)
      .map((e) => this.mapEmergency(e));
  }

  async getAssignedEmergencyRequest(organizationId: string, id: string): Promise<AssignedEmergencyItem | null> {
    const found = this.emergencies.find(
      (e) => e.id === id && e.assignedOrganizationId === organizationId,
    );
    return found ? this.mapEmergency(found) : null;
  }

  async updateAssignedEmergencyStatus(
    organizationId: string,
    id: string,
    status: EmergencyStatus,
  ): Promise<AssignedEmergencyItem | null> {
    const found = this.emergencies.find(
      (e) => e.id === id && e.assignedOrganizationId === organizationId,
    );
    if (!found) return null;
    found.status = status;
    found.updatedAt = new Date();
    return this.mapEmergency(found);
  }

  async createReferral(input: CreateReferralInput): Promise<PublicReferralReceipt> {
    const org = this.organizations.find((o) => o.id === input.organizationId);
    if (!org) throw notFound("Organization not found");
    const id = this.id("ref");
    const now = new Date();
    this.referrals.push({
      ...input,
      id,
      status: "PENDING",
      createdAt: now,
      updatedAt: now,
    });
    this.consents.push({
      purpose: "REFERRAL",
      textVersion: input.consentTextVersion,
      language: input.language,
      granted: true,
      grantedAt: now,
      referralId: id,
      organizationId: org.id,
    });
    return {
      reference: input.reference,
      organizationId: org.id,
      organizationName: org.name,
      serviceId: input.serviceId,
      serviceName: input.serviceNameSnapshot,
      status: "PENDING",
      createdAt: now,
      isDemo: org.isFictionalDemo,
    };
  }

  async getReferralReceipt(reference: string): Promise<PublicReferralReceipt | null> {
    const found = this.referrals.find((r) => r.reference === reference);
    if (!found) return null;
    const org = this.organizations.find((o) => o.id === found.organizationId);
    return {
      reference: found.reference,
      organizationId: found.organizationId,
      organizationName: org?.name ?? "Organization",
      serviceId: found.serviceId,
      serviceName: found.serviceNameSnapshot,
      status: found.status,
      createdAt: found.createdAt,
      isDemo: org?.isFictionalDemo ?? true,
    };
  }

  private mapReferral(row: StoredReferral): OrganizationReferralItem {
    const org = this.organizations.find((o) => o.id === row.organizationId);
    const contact = decryptSensitive(row.contactEncrypted);
    return {
      id: row.id,
      reference: row.reference,
      organizationId: row.organizationId,
      serviceId: row.serviceId,
      serviceName: row.serviceNameSnapshot,
      status: row.status,
      contactMethod: row.contactMethod,
      hasContact: Boolean(contact),
      contact,
      isDemo: org?.isFictionalDemo ?? true,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  async listOrganizationReferrals(organizationId: string): Promise<OrganizationReferralItem[]> {
    return this.referrals
      .filter((r) => r.organizationId === organizationId)
      .map((r) => this.mapReferral(r));
  }

  async getOrganizationReferral(organizationId: string, id: string): Promise<OrganizationReferralItem | null> {
    const found = this.referrals.find((r) => r.id === id && r.organizationId === organizationId);
    return found ? this.mapReferral(found) : null;
  }

  async updateOrganizationReferralStatus(
    organizationId: string,
    id: string,
    status: ReferralStatus,
  ): Promise<OrganizationReferralItem | null> {
    const found = this.referrals.find((r) => r.id === id && r.organizationId === organizationId);
    if (!found) return null;
    found.status = status;
    found.updatedAt = new Date();
    return this.mapReferral(found);
  }

  async getOrganization(id: string) {
    return this.organizations.find((o) => o.id === id) ?? null;
  }

  async getOrganizationOverview(id: string): Promise<OrganizationOverview | null> {
    const org = await this.getOrganization(id);
    if (!org) return null;
    const own = this.referrals.filter((r) => r.organizationId === id);
    return {
      total: own.length,
      pending: own.filter((r) => r.status === "PENDING").length,
      accepted: own.filter((r) => r.status === "ACCEPTED").length,
      completed: own.filter((r) => r.status === "COMPLETED").length,
      declined: own.filter((r) => r.status === "DECLINED").length,
      organization: org,
    };
  }

  async updateOrganizationProfile(
    id: string,
    patch: Partial<{
      name: string;
      location: string;
      description: string;
      hours: string;
      contact: string;
      acceptingReferrals: boolean;
    }>,
  ): Promise<OrganizationDetail | null> {
    const org = this.organizations.find((o) => o.id === id);
    if (!org) return null;
    Object.assign(org, patch, { updatedAt: new Date() });
    return org;
  }

  async listOrganizationServices(organizationId: string) {
    const org = this.organizations.find((o) => o.id === organizationId);
    return org ? [...org.services] : [];
  }

  async createOrganizationService(
    organizationId: string,
    input: { name: string; category: ServiceCategory; available: boolean },
  ) {
    const org = this.organizations.find((o) => o.id === organizationId);
    if (!org) throw notFound("Organization not found");
    if (org.services.some((s) => s.name === input.name)) {
      throw conflict("A service with this name already exists for this organization.");
    }
    const now = new Date();
    const svc = {
      id: this.id("svc"),
      name: input.name,
      category: input.category,
      available: input.available,
      createdAt: now,
      updatedAt: now,
    };
    org.services.push(svc);
    return svc;
  }

  async updateOrganizationService(
    organizationId: string,
    serviceId: string,
    patch: Partial<{ name: string; category: ServiceCategory; available: boolean }>,
  ) {
    const org = this.organizations.find((o) => o.id === organizationId);
    const svc = org?.services.find((s) => s.id === serviceId);
    if (!org || !svc) return null;
    if (patch.name && org.services.some((s) => s.id !== serviceId && s.name === patch.name)) {
      throw conflict("A service with this name already exists for this organization.");
    }
    Object.assign(svc, patch, { updatedAt: new Date() });
    return svc;
  }

  async deleteOrganizationService(organizationId: string, serviceId: string) {
    const org = this.organizations.find((o) => o.id === organizationId);
    if (!org) return false;
    const before = org.services.length;
    org.services = org.services.filter((s) => s.id !== serviceId);
    return org.services.length < before;
  }

  async listOrganizationAccounts(): Promise<OrganizationAccountSummary[]> {
    return this.organizations.map((o) => ({
      id: o.id,
      slug: o.slug,
      name: o.name,
      category: o.category,
      location: o.location,
      description: o.description,
      hours: o.hours,
      contact: o.contact,
      verification: o.verification,
      acceptingReferrals: o.acceptingReferrals,
      isFictionalDemo: o.isFictionalDemo,
      serviceCount: o.services.length,
      accounts: this.users
        .filter((u) => u.organization?.id === o.id)
        .map((u) => ({
          id: u.id,
          email: u.email,
          displayName: u.displayName,
          status: u.status,
          lastLoginAt: u.lastLoginAt,
        })),
    }));
  }

  async createOrganizationWithOptionalAccount(input: {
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
  }): Promise<OrganizationAccountSummary> {
    if (this.organizations.some((o) => o.slug === input.slug)) {
      throw conflict("An organization with this slug already exists.");
    }
    if (input.account && this.users.some((u) => u.email === input.account?.email)) {
      throw conflict("An account with this email already exists.");
    }
    const now = new Date();
    const org: MemoryOrg = {
      id: this.id("org"),
      slug: input.slug,
      name: input.name,
      category: input.category,
      location: input.location,
      description: input.description,
      hours: input.hours,
      contact: input.contact,
      verification: input.verification,
      acceptingReferrals: input.acceptingReferrals,
      isFictionalDemo: input.isFictionalDemo,
      createdAt: now,
      updatedAt: now,
      services: [],
    };
    this.organizations.push(org);
    const accounts: OrganizationAccountSummary["accounts"] = [];
    if (input.account) {
      const user = {
        id: this.id("usr"),
        email: input.account.email,
        passwordHash: input.account.passwordHash,
        displayName: input.account.displayName,
        role: "ORGANIZATION" as const,
        status: "ACTIVE" as const,
        failedLoginCount: 0,
        lockedUntil: null,
        lastLoginAt: null,
        organization: { id: org.id, slug: org.slug, name: org.name },
      };
      this.users.push(user);
      accounts.push({
        id: user.id,
        email: user.email,
        displayName: user.displayName,
        status: user.status,
        lastLoginAt: null,
      });
    }
    return {
      ...org,
      serviceCount: 0,
      accounts,
    };
  }

  async updateOrganizationAdmin(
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
  ): Promise<OrganizationAccountSummary | null> {
    const org = this.organizations.find((o) => o.id === id);
    if (!org) return null;
    Object.assign(org, patch, { updatedAt: new Date() });
    const all = await this.listOrganizationAccounts();
    return all.find((o) => o.id === id) ?? null;
  }

  async listAdminServices(): Promise<PublicServiceItem[]> {
    const out: PublicServiceItem[] = [];
    for (const org of this.organizations) {
      for (const svc of org.services) {
        out.push(this.toPublicService(org, svc));
      }
    }
    return out;
  }

  async createAdminService(input: {
    organizationId: string;
    name: string;
    category: ServiceCategory;
    available: boolean;
  }): Promise<PublicServiceItem> {
    const org = this.organizations.find((o) => o.id === input.organizationId);
    if (!org) throw notFound("Organization not found");
    const svc = await this.createOrganizationService(input.organizationId, input);
    return this.toPublicService(org, {
      ...svc,
      createdAt: svc.createdAt ?? new Date(),
      updatedAt: svc.updatedAt ?? new Date(),
    });
  }

  async updateAdminService(
    serviceId: string,
    patch: Partial<{ name: string; category: ServiceCategory; available: boolean }>,
  ): Promise<PublicServiceItem | null> {
    for (const org of this.organizations) {
      const svc = org.services.find((s) => s.id === serviceId);
      if (svc) {
        await this.updateOrganizationService(org.id, serviceId, patch);
        return this.toPublicService(org, svc);
      }
    }
    return null;
  }

  async deleteAdminService(serviceId: string): Promise<boolean> {
    for (const org of this.organizations) {
      const removed = await this.deleteOrganizationService(org.id, serviceId);
      if (removed) return true;
    }
    return false;
  }

  async getAdminOverview(): Promise<AdminOverview> {
    const totalServices = this.organizations.reduce((sum, o) => sum + o.services.length, 0);
    const availableServices = this.organizations.reduce(
      (sum, o) => sum + o.services.filter((s) => s.available).length,
      0,
    );
    return {
      totalOrganizations: this.organizations.length,
      verifiedOrganizations: this.organizations.filter((o) => o.verification === "VERIFIED").length,
      pendingOrganizations: this.organizations.filter((o) => o.verification === "PENDING").length,
      suspendedOrganizations: this.organizations.filter((o) => o.verification === "SUSPENDED").length,
      totalServices,
      availableServices,
      referrals: {
        total: this.referrals.length,
        pending: this.referrals.filter((r) => r.status === "PENDING").length,
        accepted: this.referrals.filter((r) => r.status === "ACCEPTED").length,
        completed: this.referrals.filter((r) => r.status === "COMPLETED").length,
        declined: this.referrals.filter((r) => r.status === "DECLINED").length,
      },
      emergencyRequests: {
        total: this.emergencies.length,
        demoCount: this.emergencies.filter((e) => e.mode === "DEMO").length,
        liveCount: this.emergencies.filter((e) => e.mode === "LIVE").length,
        submitted: this.emergencies.filter((e) => e.status === "SUBMITTED").length,
        received: this.emergencies.filter((e) => e.status === "RECEIVED").length,
        assigned: this.emergencies.filter((e) => e.status === "ASSIGNED").length,
        inProgress: this.emergencies.filter((e) => e.status === "IN_PROGRESS").length,
        resolved: this.emergencies.filter((e) => e.status === "RESOLVED").length,
      },
      reportsCount: this.reports.length,
    };
  }

  async listAdminEmergencyTriage(limit: number): Promise<AdminEmergencyTriageItem[]> {
    return this.emergencies
      .slice()
      .sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
      .slice(0, Math.min(Math.max(limit, 1), 100))
      .map((row) => {
        const org = row.assignedOrganizationId
          ? this.organizations.find((o) => o.id === row.assignedOrganizationId)
          : undefined;
        return {
          id: row.id,
          reference: row.reference,
          mode: row.mode,
          category: row.category,
          status: row.status,
          shareLocation: row.shareLocation,
          hasContact: row.contactMethod !== "NONE",
          partnerNotified: row.partnerNotified,
          assignedOrganizationId: row.assignedOrganizationId,
          assignedOrganizationName: org?.name ?? null,
          createdAt: row.createdAt,
          updatedAt: row.updatedAt,
        };
      });
  }

  async assignEmergencyToOrganization(
    emergencyId: string,
    organizationId: string,
  ): Promise<AdminEmergencyTriageItem | null> {
    const row = this.emergencies.find((e) => e.id === emergencyId);
    if (!row) return null;
    row.assignedOrganizationId = organizationId;
    if (row.status === "SUBMITTED" || row.status === "RECEIVED") {
      row.status = "ASSIGNED";
    }
    row.updatedAt = new Date();
    const org = this.organizations.find((o) => o.id === organizationId);
    return {
      id: row.id,
      reference: row.reference,
      mode: row.mode,
      category: row.category,
      status: row.status,
      shareLocation: row.shareLocation,
      hasContact: row.contactMethod !== "NONE",
      partnerNotified: row.partnerNotified,
      assignedOrganizationId: row.assignedOrganizationId,
      assignedOrganizationName: org?.name ?? null,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
    };
  }

  async listAuditLogs(limit: number): Promise<AuditLogItem[]> {
    return this.auditLogs.slice(0, Math.min(Math.max(limit, 1), 100));
  }
}
