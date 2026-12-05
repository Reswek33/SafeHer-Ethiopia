import type { Prisma, PrismaClient } from "@prisma/client";
import { decryptSensitive } from "../lib/encryption.js";
import { conflict, notFound } from "../lib/errors.js";
import type {
  AdminEmergencyTriageItem,
  AdminOverview,
  AppStore,
  AssignedEmergencyItem,
  OrganizationAccountSummary,
  OrganizationReferralItem,
  PublicServiceItem,
  ServiceCategory,
  UserRecord,
} from "./types.js";

const userSelect = {
  id: true,
  email: true,
  passwordHash: true,
  displayName: true,
  role: true,
  status: true,
  failedLoginCount: true,
  lockedUntil: true,
  organization: { select: { id: true, slug: true, name: true } },
} satisfies Prisma.UserSelect;

type UserRow = Prisma.UserGetPayload<{ select: typeof userSelect }>;
const mapUser = (row: UserRow): UserRecord => ({ ...row });

function isPrismaUniqueViolation(error: unknown): boolean {
  return (
    typeof error === "object" &&
    error !== null &&
    "code" in error &&
    (error as { code?: unknown }).code === "P2002"
  );
}

function mapPublicService(row: {
  id: string;
  organizationId: string;
  name: string;
  category: ServiceCategory;
  available: boolean;
  createdAt: Date;
  updatedAt: Date;
  organization: {
    id: string;
    slug: string;
    name: string;
    description: string;
    location: string;
    contact: string;
    hours: string;
    verification: "PENDING" | "VERIFIED" | "SUSPENDED";
    acceptingReferrals: boolean;
    isFictionalDemo: boolean;
  };
}): PublicServiceItem {
  return {
    id: row.id,
    organizationId: row.organizationId,
    organizationName: row.organization.name,
    organizationSlug: row.organization.slug,
    name: row.name,
    category: row.category,
    description: row.organization.description,
    location: row.organization.location,
    contactInfo: row.organization.contact,
    openingHours: row.organization.hours,
    available: row.available,
    acceptingReferrals: row.organization.acceptingReferrals,
    verificationStatus: row.organization.verification,
    isFictionalDemo: row.organization.isFictionalDemo,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

function publicOrgFilter(includeDemo: boolean): Prisma.OrganizationWhereInput {
  if (includeDemo) {
    return {
      OR: [
        { verification: "VERIFIED" },
        { isFictionalDemo: true, verification: { not: "SUSPENDED" } },
      ],
    };
  }
  return { verification: "VERIFIED", isFictionalDemo: false };
}

function parseCoordinates(encrypted: string | null): { latitude: number; longitude: number } | null {
  const plain = decryptSensitive(encrypted);
  if (!plain) return null;
  try {
    const parsed = JSON.parse(plain) as { latitude?: unknown; longitude?: unknown };
    if (typeof parsed.latitude === "number" && typeof parsed.longitude === "number") {
      return { latitude: parsed.latitude, longitude: parsed.longitude };
    }
    return null;
  } catch {
    return null;
  }
}

function mapAssignedEmergency(row: {
  id: string;
  reference: string;
  mode: "DEMO" | "LIVE";
  category: "PHYSICAL_DANGER" | "SEXUAL_VIOLENCE" | "STALKING_THREATS" | "OTHER";
  descriptionEncrypted: string | null;
  locationTextEncrypted: string | null;
  coordinatesEncrypted: string | null;
  shareLocation: boolean;
  contactMethod: "NONE" | "PHONE" | "SMS" | "EMAIL";
  contactEncrypted: string | null;
  status: "SUBMITTED" | "RECEIVED" | "ASSIGNED" | "IN_PROGRESS" | "RESOLVED";
  partnerNotified: boolean;
  assignedOrganizationId: string | null;
  createdAt: Date;
  updatedAt: Date;
}): AssignedEmergencyItem {
  return {
    id: row.id,
    reference: row.reference,
    mode: row.mode,
    category: row.category,
    description: decryptSensitive(row.descriptionEncrypted),
    locationText: decryptSensitive(row.locationTextEncrypted),
    coordinates: row.shareLocation ? parseCoordinates(row.coordinatesEncrypted) : null,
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

function mapOrgReferral(row: {
  id: string;
  reference: string;
  organizationId: string;
  serviceId: string | null;
  serviceNameSnapshot: string;
  status: "PENDING" | "ACCEPTED" | "COMPLETED" | "DECLINED" | "CANCELLED";
  contactMethod: "NONE" | "PHONE" | "SMS" | "EMAIL";
  contactEncrypted: string | null;
  createdAt: Date;
  updatedAt: Date;
  organization: { isFictionalDemo: boolean };
}): OrganizationReferralItem {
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
    isDemo: row.organization.isFictionalDemo,
    createdAt: row.createdAt,
    updatedAt: row.updatedAt,
  };
}

export function createPrismaStore(prisma: PrismaClient): AppStore {
  return {
    async findUserByEmail(email) {
      const row = await prisma.user.findUnique({ where: { email }, select: userSelect });
      return row ? mapUser(row) : null;
    },

    async findUserById(id) {
      const row = await prisma.user.findUnique({ where: { id }, select: userSelect });
      return row ? mapUser(row) : null;
    },

    async registerFailedLogin(userId, maxFailures, lockoutMs, now) {
      const updated = await prisma.user.update({
        where: { id: userId },
        data: { failedLoginCount: { increment: 1 } },
        select: { failedLoginCount: true },
      });
      if (updated.failedLoginCount >= maxFailures) {
        await prisma.user.update({
          where: { id: userId },
          data: { failedLoginCount: 0, lockedUntil: new Date(now.getTime() + lockoutMs) },
        });
      }
    },

    async registerSuccessfulLogin(userId, now) {
      await prisma.user.update({
        where: { id: userId },
        data: { failedLoginCount: 0, lockedUntil: null, lastLoginAt: now },
      });
    },

    async createSession({ userId, tokenHash, csrfToken, expiresAt, now }) {
      return prisma.session.create({
        data: { userId, tokenHash, csrfToken, expiresAt, createdAt: now, lastSeenAt: now },
        select: {
          id: true,
          userId: true,
          csrfToken: true,
          createdAt: true,
          lastSeenAt: true,
          expiresAt: true,
        },
      });
    },

    async findSessionByTokenHash(tokenHash) {
      const row = await prisma.session.findUnique({
        where: { tokenHash },
        select: {
          id: true,
          userId: true,
          csrfToken: true,
          createdAt: true,
          lastSeenAt: true,
          expiresAt: true,
          user: { select: userSelect },
        },
      });
      if (!row) return null;
      const { user, ...session } = row;
      return { ...session, user: mapUser(user) };
    },

    async touchSession(sessionId, now) {
      await prisma.session.updateMany({ where: { id: sessionId }, data: { lastSeenAt: now } });
    },

    async deleteSession(sessionId) {
      await prisma.session.deleteMany({ where: { id: sessionId } });
    },

    async deleteUserSessions(userId, exceptSessionId) {
      await prisma.session.deleteMany({
        where: exceptSessionId ? { userId, id: { not: exceptSessionId } } : { userId },
      });
    },

    async purgeExpiredSessions(now) {
      const result = await prisma.session.deleteMany({ where: { expiresAt: { lt: now } } });
      return result.count;
    },

    async updatePassword(userId, passwordHash, now) {
      await prisma.user.update({
        where: { id: userId },
        data: { passwordHash, passwordChangedAt: now, failedLoginCount: 0, lockedUntil: null },
      });
    },

    async writeAudit(entry) {
      await prisma.auditLog.create({
        data: {
          actorId: entry.actorId ?? null,
          action: entry.action,
          entityType: entry.entityType ?? null,
          entityId: entry.entityId ?? null,
          ...(entry.metadata ? { metadata: entry.metadata as Prisma.InputJsonValue } : {}),
        },
      });
    },

    // --- Public Find Support directory ---
    async listPublicServices({ q, category, location, includeDemo }) {
      const queryText = q?.trim();
      const where: Prisma.SupportServiceWhereInput = {
        ...(category ? { category } : {}),
        organization: {
          ...publicOrgFilter(includeDemo),
          ...(location ? { location } : {}),
        },
        ...(queryText
          ? {
              OR: [
                { name: { contains: queryText, mode: "insensitive" } },
                { organization: { name: { contains: queryText, mode: "insensitive" } } },
                { organization: { description: { contains: queryText, mode: "insensitive" } } },
                { organization: { location: { contains: queryText, mode: "insensitive" } } },
              ],
            }
          : {}),
      };

      const rows = await prisma.supportService.findMany({
        where,
        include: { organization: true },
        orderBy: [{ organization: { name: "asc" } }, { name: "asc" }],
      });
      return rows.map(mapPublicService);
    },

    async getPublicServiceById(id, includeDemo) {
      const row = await prisma.supportService.findFirst({
        where: { id, organization: publicOrgFilter(includeDemo) },
        include: { organization: true },
      });
      return row ? mapPublicService(row) : null;
    },

    async listPublicLocations(includeDemo) {
      const rows = await prisma.organization.findMany({
        where: publicOrgFilter(includeDemo),
        select: { location: true },
        distinct: ["location"],
        orderBy: { location: "asc" },
      });
      return rows.map((r) => r.location);
    },

    // --- Confidential Reports ---
    async createReport(input) {
      return prisma.$transaction(async (tx) => {
        const report = await tx.report.create({
          data: {
            reference: input.reference,
            accessCodeHash: input.accessCodeHash,
            category: input.category,
            descriptionEncrypted: input.descriptionEncrypted,
            occurredOn: input.occurredOn,
            locationEncrypted: input.locationEncrypted,
            immediateDanger: input.immediateDanger,
            needs: input.needs,
            isAnonymous: input.isAnonymous,
            contactEncrypted: input.contactEncrypted,
            contactAllowed: input.contactAllowed,
            retainUntil: input.retainUntil,
          },
          select: { reference: true, status: true, createdAt: true },
        });

        await tx.consentRecord.create({
          data: {
            purpose: "REPORT_SUBMISSION",
            textVersion: input.consentTextVersion,
            language: input.language,
            granted: true,
            reportId: undefined,
            report: { connect: { reference: report.reference } },
          },
        });

        return report;
      });
    },

    async getReportReceipt(reference) {
      return prisma.report.findUnique({
        where: { reference },
        select: { reference: true, status: true, createdAt: true },
      });
    },

    // --- Emergency Requests ---
    async createEmergencyRequest(input) {
      return prisma.$transaction(async (tx) => {
        const created = await tx.emergencyRequest.create({
          data: {
            reference: input.reference,
            accessCodeHash: input.accessCodeHash,
            mode: input.mode,
            category: input.category,
            descriptionEncrypted: input.descriptionEncrypted,
            locationTextEncrypted: input.locationTextEncrypted,
            coordinatesEncrypted: input.coordinatesEncrypted,
            shareLocation: input.shareLocation,
            contactMethod: input.contactMethod,
            contactEncrypted: input.contactEncrypted,
            status: "SUBMITTED",
            partnerNotified: false,
            assignedOrganizationId: null,
            purgeAfter: input.purgeAfter,
          },
          select: {
            id: true,
            reference: true,
            mode: true,
            status: true,
            partnerNotified: true,
            createdAt: true,
          },
        });

        await tx.consentRecord.create({
          data: {
            purpose: "EMERGENCY_REQUEST",
            textVersion: input.consentTextVersion,
            language: input.language,
            granted: true,
            emergencyRequestId: created.id,
          },
        });

        return {
          reference: created.reference,
          mode: created.mode,
          status: created.status,
          partnerNotified: created.partnerNotified,
          createdAt: created.createdAt,
        };
      });
    },

    async getEmergencyReceipt(reference) {
      return prisma.emergencyRequest.findUnique({
        where: { reference },
        select: {
          reference: true,
          mode: true,
          status: true,
          partnerNotified: true,
          createdAt: true,
        },
      });
    },

    async listAssignedEmergencyRequests(organizationId) {
      const rows = await prisma.emergencyRequest.findMany({
        where: { assignedOrganizationId: organizationId },
        orderBy: { createdAt: "desc" },
      });
      return rows.map(mapAssignedEmergency);
    },

    async getAssignedEmergencyRequest(organizationId, id) {
      const row = await prisma.emergencyRequest.findFirst({
        where: { id, assignedOrganizationId: organizationId },
      });
      return row ? mapAssignedEmergency(row) : null;
    },

    async updateAssignedEmergencyStatus(organizationId, id, status) {
      const existing = await prisma.emergencyRequest.findFirst({
        where: { id, assignedOrganizationId: organizationId },
      });
      if (!existing) return null;
      const updated = await prisma.emergencyRequest.update({
        where: { id: existing.id },
        data: { status },
      });
      return mapAssignedEmergency(updated);
    },

    // --- Referrals ---
    async createReferral(input) {
      return prisma.$transaction(async (tx) => {
        const created = await tx.referral.create({
          data: {
            reference: input.reference,
            accessCodeHash: input.accessCodeHash,
            organizationId: input.organizationId,
            serviceId: input.serviceId,
            serviceNameSnapshot: input.serviceNameSnapshot,
            status: "PENDING",
            contactMethod: input.contactMethod,
            contactEncrypted: input.contactEncrypted,
            retainUntil: input.retainUntil,
          },
          include: {
            organization: { select: { id: true, name: true, isFictionalDemo: true } },
          },
        });

        await tx.consentRecord.create({
          data: {
            purpose: "REFERRAL",
            textVersion: input.consentTextVersion,
            language: input.language,
            granted: true,
            referralId: created.id,
            organizationId: input.organizationId,
          },
        });

        return {
          reference: created.reference,
          organizationId: created.organizationId,
          organizationName: created.organization.name,
          serviceId: created.serviceId,
          serviceName: created.serviceNameSnapshot,
          status: created.status,
          createdAt: created.createdAt,
          isDemo: created.organization.isFictionalDemo,
        };
      });
    },

    async getReferralReceipt(reference) {
      const row = await prisma.referral.findUnique({
        where: { reference },
        include: {
          organization: { select: { id: true, name: true, isFictionalDemo: true } },
        },
      });
      if (!row) return null;
      return {
        reference: row.reference,
        organizationId: row.organizationId,
        organizationName: row.organization.name,
        serviceId: row.serviceId,
        serviceName: row.serviceNameSnapshot,
        status: row.status,
        createdAt: row.createdAt,
        isDemo: row.organization.isFictionalDemo,
      };
    },

    async listOrganizationReferrals(organizationId) {
      const rows = await prisma.referral.findMany({
        where: { organizationId },
        include: { organization: { select: { isFictionalDemo: true } } },
        orderBy: { createdAt: "desc" },
      });
      return rows.map(mapOrgReferral);
    },

    async getOrganizationReferral(organizationId, id) {
      const row = await prisma.referral.findFirst({
        where: { id, organizationId },
        include: { organization: { select: { isFictionalDemo: true } } },
      });
      return row ? mapOrgReferral(row) : null;
    },

    async updateOrganizationReferralStatus(organizationId, id, status) {
      const existing = await prisma.referral.findFirst({
        where: { id, organizationId },
      });
      if (!existing) return null;
      const updated = await prisma.referral.update({
        where: { id: existing.id },
        data: { status },
        include: { organization: { select: { isFictionalDemo: true } } },
      });
      return mapOrgReferral(updated);
    },

    // --- Organization Management ---
    async getOrganization(id) {
      return prisma.organization.findUnique({
        where: { id },
        select: {
          id: true,
          slug: true,
          name: true,
          category: true,
          location: true,
          description: true,
          hours: true,
          contact: true,
          verification: true,
          acceptingReferrals: true,
          isFictionalDemo: true,
          services: {
            select: {
              id: true,
              name: true,
              category: true,
              available: true,
              createdAt: true,
              updatedAt: true,
            },
            orderBy: { name: "asc" },
          },
        },
      });
    },

    async getOrganizationOverview(id) {
      const organization = await this.getOrganization(id);
      if (!organization) return null;
      const counts = await prisma.referral.groupBy({
        by: ["status"],
        where: { organizationId: id },
        _count: { _all: true },
      });
      const countOf = (status: string) =>
        counts.find((c) => c.status === status)?._count._all ?? 0;
      const pending = countOf("PENDING");
      const accepted = countOf("ACCEPTED");
      const completed = countOf("COMPLETED");
      const declined = countOf("DECLINED");
      return {
        total: pending + accepted + completed + declined + countOf("CANCELLED"),
        pending,
        accepted,
        completed,
        declined,
        organization,
      };
    },

    async updateOrganizationProfile(id, patch) {
      const existing = await prisma.organization.findUnique({ where: { id }, select: { id: true } });
      if (!existing) return null;
      await prisma.organization.update({
        where: { id },
        data: patch,
      });
      return this.getOrganization(id);
    },

    async listOrganizationServices(organizationId) {
      return prisma.supportService.findMany({
        where: { organizationId },
        select: {
          id: true,
          name: true,
          category: true,
          available: true,
          createdAt: true,
          updatedAt: true,
        },
        orderBy: { name: "asc" },
      });
    },

    async createOrganizationService(organizationId, input) {
      try {
        return await prisma.supportService.create({
          data: {
            organizationId,
            name: input.name,
            category: input.category,
            available: input.available,
          },
          select: {
            id: true,
            name: true,
            category: true,
            available: true,
            createdAt: true,
            updatedAt: true,
          },
        });
      } catch (error) {
        if (isPrismaUniqueViolation(error)) {
          throw conflict("A service with this name already exists for this organization.");
        }
        throw error;
      }
    },

    async updateOrganizationService(organizationId, serviceId, patch) {
      const existing = await prisma.supportService.findFirst({
        where: { id: serviceId, organizationId },
        select: { id: true },
      });
      if (!existing) return null;
      try {
        return await prisma.supportService.update({
          where: { id: existing.id },
          data: patch,
          select: {
            id: true,
            name: true,
            category: true,
            available: true,
            createdAt: true,
            updatedAt: true,
          },
        });
      } catch (error) {
        if (isPrismaUniqueViolation(error)) {
          throw conflict("A service with this name already exists for this organization.");
        }
        throw error;
      }
    },

    async deleteOrganizationService(organizationId, serviceId) {
      const result = await prisma.supportService.deleteMany({
        where: { id: serviceId, organizationId },
      });
      return result.count > 0;
    },

    // --- Admin Management ---
    async listOrganizationAccounts(): Promise<OrganizationAccountSummary[]> {
      const rows = await prisma.organization.findMany({
        orderBy: { name: "asc" },
        select: {
          id: true,
          slug: true,
          name: true,
          category: true,
          location: true,
          description: true,
          hours: true,
          contact: true,
          verification: true,
          acceptingReferrals: true,
          isFictionalDemo: true,
          _count: { select: { services: true } },
          users: {
            orderBy: { email: "asc" },
            select: { id: true, email: true, displayName: true, status: true, lastLoginAt: true },
          },
        },
      });
      return rows.map(({ _count, users, ...org }) => ({
        ...org,
        serviceCount: _count.services,
        accounts: users,
      }));
    },

    async createOrganizationWithOptionalAccount(input) {
      try {
        return await prisma.$transaction(async (tx) => {
          const org = await tx.organization.create({
            data: {
              slug: input.slug,
              name: input.name,
              category: input.category,
              location: input.location,
              description: input.description,
              hours: input.hours,
              contact: input.contact,
              verification: input.verification,
              verifiedAt: input.verification === "VERIFIED" ? new Date() : null,
              acceptingReferrals: input.acceptingReferrals,
              isFictionalDemo: input.isFictionalDemo,
            },
          });

          const accounts: OrganizationAccountSummary["accounts"] = [];
          if (input.account) {
            const user = await tx.user.create({
              data: {
                email: input.account.email,
                passwordHash: input.account.passwordHash,
                displayName: input.account.displayName,
                role: "ORGANIZATION",
                organizationId: org.id,
              },
              select: { id: true, email: true, displayName: true, status: true, lastLoginAt: true },
            });
            accounts.push(user);
          }

          return {
            id: org.id,
            slug: org.slug,
            name: org.name,
            category: org.category,
            location: org.location,
            description: org.description,
            hours: org.hours,
            contact: org.contact,
            verification: org.verification,
            acceptingReferrals: org.acceptingReferrals,
            isFictionalDemo: org.isFictionalDemo,
            serviceCount: 0,
            accounts,
          };
        });
      } catch (error) {
        if (isPrismaUniqueViolation(error)) {
          throw conflict("An organization with this slug or account email already exists.");
        }
        throw error;
      }
    },

    async updateOrganizationAdmin(id, patch) {
      const existing = await prisma.organization.findUnique({ where: { id }, select: { id: true } });
      if (!existing) return null;

      const updated = await prisma.organization.update({
        where: { id },
        data: {
          ...patch,
          ...(patch.verification === "VERIFIED"
            ? { verifiedAt: new Date() }
            : patch.verification !== undefined
              ? { verifiedAt: null }
              : {}),
        },
        select: {
          id: true,
          slug: true,
          name: true,
          category: true,
          location: true,
          description: true,
          hours: true,
          contact: true,
          verification: true,
          acceptingReferrals: true,
          isFictionalDemo: true,
          _count: { select: { services: true } },
          users: {
            orderBy: { email: "asc" },
            select: { id: true, email: true, displayName: true, status: true, lastLoginAt: true },
          },
        },
      });
      const { _count, users, ...org } = updated;
      return { ...org, serviceCount: _count.services, accounts: users };
    },

    async listAdminServices() {
      const rows = await prisma.supportService.findMany({
        include: { organization: true },
        orderBy: [{ organization: { name: "asc" } }, { name: "asc" }],
      });
      return rows.map(mapPublicService);
    },

    async createAdminService(input) {
      const org = await prisma.organization.findUnique({
        where: { id: input.organizationId },
        select: { id: true },
      });
      if (!org) throw notFound("Organization not found");
      try {
        const created = await prisma.supportService.create({
          data: {
            organizationId: input.organizationId,
            name: input.name,
            category: input.category,
            available: input.available,
          },
          include: { organization: true },
        });
        return mapPublicService(created);
      } catch (error) {
        if (isPrismaUniqueViolation(error)) {
          throw conflict("A service with this name already exists for this organization.");
        }
        throw error;
      }
    },

    async updateAdminService(serviceId, patch) {
      const existing = await prisma.supportService.findUnique({
        where: { id: serviceId },
        select: { id: true },
      });
      if (!existing) return null;
      try {
        const updated = await prisma.supportService.update({
          where: { id: serviceId },
          data: patch,
          include: { organization: true },
        });
        return mapPublicService(updated);
      } catch (error) {
        if (isPrismaUniqueViolation(error)) {
          throw conflict("A service with this name already exists for this organization.");
        }
        throw error;
      }
    },

    async deleteAdminService(serviceId) {
      const result = await prisma.supportService.deleteMany({ where: { id: serviceId } });
      return result.count > 0;
    },

    async getAdminOverview(): Promise<AdminOverview> {
      // Single round-trip aggregate query for fast, non-identifying platform counts.
      const rows = await prisma.$queryRaw<
        {
          verified_orgs: number;
          pending_orgs: number;
          suspended_orgs: number;
          total_services: number;
          available_services: number;
          ref_pending: number;
          ref_accepted: number;
          ref_completed: number;
          ref_declined: number;
          ref_cancelled: number;
          em_demo: number;
          em_live: number;
          em_submitted: number;
          em_received: number;
          em_assigned: number;
          em_in_progress: number;
          em_resolved: number;
          reports_count: number;
        }[]
      >`
        SELECT
          (SELECT COUNT(*)::int FROM "Organization" WHERE "verification" = 'VERIFIED') AS verified_orgs,
          (SELECT COUNT(*)::int FROM "Organization" WHERE "verification" = 'PENDING') AS pending_orgs,
          (SELECT COUNT(*)::int FROM "Organization" WHERE "verification" = 'SUSPENDED') AS suspended_orgs,
          (SELECT COUNT(*)::int FROM "SupportService") AS total_services,
          (SELECT COUNT(*)::int FROM "SupportService" WHERE "available" = true) AS available_services,
          (SELECT COUNT(*)::int FROM "Referral" WHERE "status" = 'PENDING') AS ref_pending,
          (SELECT COUNT(*)::int FROM "Referral" WHERE "status" = 'ACCEPTED') AS ref_accepted,
          (SELECT COUNT(*)::int FROM "Referral" WHERE "status" = 'COMPLETED') AS ref_completed,
          (SELECT COUNT(*)::int FROM "Referral" WHERE "status" = 'DECLINED') AS ref_declined,
          (SELECT COUNT(*)::int FROM "Referral" WHERE "status" = 'CANCELLED') AS ref_cancelled,
          (SELECT COUNT(*)::int FROM "EmergencyRequest" WHERE "mode" = 'DEMO') AS em_demo,
          (SELECT COUNT(*)::int FROM "EmergencyRequest" WHERE "mode" = 'LIVE') AS em_live,
          (SELECT COUNT(*)::int FROM "EmergencyRequest" WHERE "status" = 'SUBMITTED') AS em_submitted,
          (SELECT COUNT(*)::int FROM "EmergencyRequest" WHERE "status" = 'RECEIVED') AS em_received,
          (SELECT COUNT(*)::int FROM "EmergencyRequest" WHERE "status" = 'ASSIGNED') AS em_assigned,
          (SELECT COUNT(*)::int FROM "EmergencyRequest" WHERE "status" = 'IN_PROGRESS') AS em_in_progress,
          (SELECT COUNT(*)::int FROM "EmergencyRequest" WHERE "status" = 'RESOLVED') AS em_resolved,
          (SELECT COUNT(*)::int FROM "Report") AS reports_count
      `;
      const row = rows[0]!;
      const verifiedOrganizations = Number(row.verified_orgs);
      const pendingOrganizations = Number(row.pending_orgs);
      const suspendedOrganizations = Number(row.suspended_orgs);
      const refPending = Number(row.ref_pending);
      const refAccepted = Number(row.ref_accepted);
      const refCompleted = Number(row.ref_completed);
      const refDeclined = Number(row.ref_declined);
      const refCancelled = Number(row.ref_cancelled);
      const emSubmitted = Number(row.em_submitted);
      const emReceived = Number(row.em_received);
      const emAssigned = Number(row.em_assigned);
      const emInProgress = Number(row.em_in_progress);
      const emResolved = Number(row.em_resolved);

      return {
        totalOrganizations: verifiedOrganizations + pendingOrganizations + suspendedOrganizations,
        verifiedOrganizations,
        pendingOrganizations,
        suspendedOrganizations,
        totalServices: Number(row.total_services),
        availableServices: Number(row.available_services),
        referrals: {
          total: refPending + refAccepted + refCompleted + refDeclined + refCancelled,
          pending: refPending,
          accepted: refAccepted,
          completed: refCompleted,
          declined: refDeclined,
        },
        emergencyRequests: {
          total: emSubmitted + emReceived + emAssigned + emInProgress + emResolved,
          demoCount: Number(row.em_demo),
          liveCount: Number(row.em_live),
          submitted: emSubmitted,
          received: emReceived,
          assigned: emAssigned,
          inProgress: emInProgress,
          resolved: emResolved,
        },
        reportsCount: Number(row.reports_count),
      };
    },

    async listAdminEmergencyTriage(limit): Promise<AdminEmergencyTriageItem[]> {
      // Explicit allow-list select: never fetches encrypted descriptions, locations, coordinates, or contacts.
      const rows = await prisma.emergencyRequest.findMany({
        orderBy: { createdAt: "desc" },
        take: Math.min(Math.max(limit, 1), 100),
        select: {
          id: true,
          reference: true,
          mode: true,
          category: true,
          status: true,
          shareLocation: true,
          contactMethod: true,
          partnerNotified: true,
          assignedOrganizationId: true,
          assignedOrganization: { select: { name: true } },
          createdAt: true,
          updatedAt: true,
        },
      });
      return rows.map((row) => ({
        id: row.id,
        reference: row.reference,
        mode: row.mode,
        category: row.category,
        status: row.status,
        shareLocation: row.shareLocation,
        hasContact: row.contactMethod !== "NONE",
        partnerNotified: row.partnerNotified,
        assignedOrganizationId: row.assignedOrganizationId,
        assignedOrganizationName: row.assignedOrganization?.name ?? null,
        createdAt: row.createdAt,
        updatedAt: row.updatedAt,
      }));
    },

    async assignEmergencyToOrganization(
      emergencyId,
      organizationId,
    ): Promise<AdminEmergencyTriageItem | null> {
      const existing = await prisma.emergencyRequest.findUnique({
        where: { id: emergencyId },
        select: { id: true, status: true },
      });
      if (!existing) return null;

      const nextStatus =
        existing.status === "SUBMITTED" || existing.status === "RECEIVED"
          ? "ASSIGNED"
          : existing.status;

      const updated = await prisma.emergencyRequest.update({
        where: { id: emergencyId },
        data: { assignedOrganizationId: organizationId, status: nextStatus },
        select: {
          id: true,
          reference: true,
          mode: true,
          category: true,
          status: true,
          shareLocation: true,
          contactMethod: true,
          partnerNotified: true,
          assignedOrganizationId: true,
          assignedOrganization: { select: { name: true } },
          createdAt: true,
          updatedAt: true,
        },
      });
      return {
        id: updated.id,
        reference: updated.reference,
        mode: updated.mode,
        category: updated.category,
        status: updated.status,
        shareLocation: updated.shareLocation,
        hasContact: updated.contactMethod !== "NONE",
        partnerNotified: updated.partnerNotified,
        assignedOrganizationId: updated.assignedOrganizationId,
        assignedOrganizationName: updated.assignedOrganization?.name ?? null,
        createdAt: updated.createdAt,
        updatedAt: updated.updatedAt,
      };
    },

    async listAuditLogs(limit) {
      return prisma.auditLog.findMany({
        orderBy: { createdAt: "desc" },
        take: Math.min(Math.max(limit, 1), 100),
        select: {
          id: true,
          actorId: true,
          action: true,
          entityType: true,
          entityId: true,
          metadata: true,
          createdAt: true,
        },
      });
    },
  };
}
