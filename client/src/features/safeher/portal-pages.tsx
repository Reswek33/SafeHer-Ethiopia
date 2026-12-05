import { useCallback, useEffect, useState } from "react";
import { Link, useNavigate } from "@tanstack/react-router";
import {
  ArrowRight,
  LayoutDashboard,
  Inbox,
  BriefcaseMedical,
  Building2,
  Settings,
  LogOut,
  Plus,
  Pencil,
  ShieldCheck,
  Check,
  Trash2,
  LockKeyhole,
  Ban,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  ApiError,
  approveAdminOrganizationApi,
  assignAdminEmergencyApi,
  changePasswordApi,
  createAdminOrganizationApi,
  createAdminServiceApi,
  createOrgServiceApi,
  deleteAdminServiceApi,
  deleteOrgServiceApi,
  fetchAdminAuditLogsApi,
  fetchAdminEmergencyTriageApi,
  fetchAdminOrganizationsApi,
  fetchAdminOverviewApi,
  fetchAdminServicesApi,
  fetchOrgEmergenciesApi,
  fetchOrgOverviewApi,
  fetchOrgReferralsApi,
  loginApi,
  logoutApi,
  suspendAdminOrganizationApi,
  updateAdminOrganizationApi,
  updateAdminServiceApi,
  updateOrgProfileApi,
  updateOrgReferralStatusApi,
  updateOrgServiceApi,
  type ApiAdminEmergencyTriageItem,
  type ApiAdminOrganization,
  type ApiAdminOverview,
  type ApiAdminService,
  type ApiAssignedEmergency,
  type ApiAuditLogItem,
  type ApiOrgOverview,
  type ApiOrgReferral,
} from "./api-client";
import { useSafeHer } from "./context";
import { Modal, Notice, PageIntro, categories } from "./shared";
import type { CopyKey } from "./i18n";

export function OrganizationLoginPage() {
  const { t, authUser, setAuthSession } = useSafeHer();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const navigate = useNavigate();

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (submitting) return;
    setError("");
    setSubmitting(true);
    try {
      const session = await loginApi(email, password);
      setAuthSession(session.user, session.csrfToken);
      setPassword("");
      if (session.user.role === "ADMIN") {
        void navigate({ to: "/admin" });
      } else {
        void navigate({ to: "/organization/dashboard" });
      }
    } catch (err: unknown) {
      setError(err instanceof ApiError ? err.message : "Could not sign in. Please try again.");
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div className="page site-container">
      <PageIntro title="orgLogin" description="tagline" />
      <div className="form-panel">
        <Building2 className="size-9 text-primary mb-5" />
        <h2>{t("organization")}</h2>
        <p className="hint">
          Sign in with your organization account credentials. Each organization can view only
          referrals and services assigned to its own account. Confidential reports are never
          accessible here.
        </p>
        {authUser?.role === "ORGANIZATION" ? (
          <div className="mt-6 space-y-4">
            <Notice>
              Signed in as <strong>{authUser.organization?.name ?? authUser.email}</strong>.
            </Notice>
            <Button asChild>
              <Link to="/organization/dashboard">
                Open organization dashboard
                <ArrowRight />
              </Link>
            </Button>
          </div>
        ) : (
          <form onSubmit={(e) => void handleSubmit(e)}>
            <label className="form-field">
              Email address
              <input
                type="email"
                required
                autoComplete="email"
                className="field-control"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <label className="form-field">
              Password
              <input
                type="password"
                required
                autoComplete="current-password"
                className="field-control"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            {error && (
              <p role="alert" className="text-sm text-destructive mt-4">
                {error}
              </p>
            )}
            <Button className="mt-6" type="submit" disabled={submitting || !email || !password}>
              <LockKeyhole />
              {submitting ? "Signing in…" : "Sign in"}
              <ArrowRight />
            </Button>
          </form>
        )}
        <div className="border-t border-border pt-5 mt-7">
          <Button asChild variant="link">
            <Link to="/admin">
              {t("admin")}
              <ArrowRight />
            </Link>
          </Button>
        </div>
      </div>
    </div>
  );
}

const tabs = [
  { key: "overview", icon: LayoutDashboard },
  { key: "referrals", icon: Inbox },
  { key: "services", icon: BriefcaseMedical },
  { key: "profile", icon: Building2 },
  { key: "settings", icon: Settings },
] as const;

export function OrganizationDashboardPage() {
  const { t, authUser, authLoading, csrfToken, setAuthSession } = useSafeHer();
  const [tab, setTab] = useState<CopyKey>("overview");
  const [overview, setOverview] = useState<ApiOrgOverview | null>(null);
  const [referrals, setReferrals] = useState<ApiOrgReferral[]>([]);
  const [emergencies, setEmergencies] = useState<ApiAssignedEmergency[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const [newService, setNewService] = useState("");
  const [serviceEditId, setServiceEditId] = useState<string | null>(null);

  const [profileName, setProfileName] = useState("");
  const [profileLocation, setProfileLocation] = useState("");
  const [profileDescription, setProfileDescription] = useState("");
  const [profileContact, setProfileContact] = useState("");
  const [profileHours, setProfileHours] = useState("");
  const [saved, setSaved] = useState(false);
  const [showCompleted, setShowCompleted] = useState(true);

  const [currentPassword, setCurrentPassword] = useState("");
  const [newPassword, setNewPassword] = useState("");
  const [passwordStatus, setPasswordStatus] = useState("");

  const navigate = useNavigate();

  const loadDashboard = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const ov = await fetchOrgOverviewApi();
      setOverview(ov.overview);
      const org = ov.overview.organization;
      setProfileName(org.name);
      setProfileLocation(org.location);
      setProfileDescription(org.description);
      setProfileContact(org.contact);
      setProfileHours(org.hours);
      const refs = await fetchOrgReferralsApi();
      setReferrals(refs.referrals);
      const ems = await fetchOrgEmergenciesApi();
      setEmergencies(ems.emergencyRequests);
    } catch (err: unknown) {
      setError(
        err instanceof ApiError ? err.message : "Could not load organization dashboard.",
      );
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (authUser?.role === "ORGANIZATION") {
      void loadDashboard();
    }
  }, [authUser, loadDashboard]);

  if (authLoading) {
    return (
      <div className="page site-container">
        <PageIntro title="organization" />
        <p className="section-subtitle">Checking session…</p>
      </div>
    );
  }

  if (!authUser || authUser.role !== "ORGANIZATION" || !authUser.organization) {
    return (
      <div className="page site-container">
        <PageIntro title="organization" />
        <Notice>
          Sign in with an organization account before opening the organization dashboard.
        </Notice>
        <Button asChild>
          <Link to="/organization/login">
            Sign in
            <ArrowRight />
          </Link>
        </Button>
      </div>
    );
  }

  const org = overview?.organization;
  const visible = showCompleted ? referrals : referrals.filter((r) => r.status !== "completed");

  async function updateReferralStatus(status: "ACCEPTED" | "DECLINED" | "COMPLETED", id: string) {
    setError("");
    try {
      await updateOrgReferralStatusApi(id, status, csrfToken);
      await loadDashboard();
    } catch (err: unknown) {
      setError(err instanceof ApiError ? err.message : "Could not update referral.");
    }
  }

  async function saveService(e: React.FormEvent) {
    e.preventDefault();
    const name = newService.trim();
    if (!name) return;
    setError("");
    try {
      if (serviceEditId) {
        await updateOrgServiceApi(serviceEditId, { name }, csrfToken);
      } else {
        await createOrgServiceApi({ name, available: true }, csrfToken);
      }
      setNewService("");
      setServiceEditId(null);
      await loadDashboard();
    } catch (err: unknown) {
      setError(err instanceof ApiError ? err.message : "Could not save service.");
    }
  }

  async function toggleServiceAvailability(serviceId: string, available: boolean) {
    setError("");
    try {
      await updateOrgServiceApi(serviceId, { available }, csrfToken);
      await loadDashboard();
    } catch (err: unknown) {
      setError(err instanceof ApiError ? err.message : "Could not update service availability.");
    }
  }

  async function removeService(serviceId: string) {
    setError("");
    try {
      await deleteOrgServiceApi(serviceId, csrfToken);
      await loadDashboard();
    } catch (err: unknown) {
      setError(err instanceof ApiError ? err.message : "Could not remove service.");
    }
  }

  async function saveProfile(e: React.FormEvent) {
    e.preventDefault();
    setError("");
    setSaved(false);
    try {
      await updateOrgProfileApi(
        {
          name: profileName.trim(),
          location: profileLocation.trim(),
          description: profileDescription.trim(),
          contact: profileContact.trim(),
          hours: profileHours.trim(),
        },
        csrfToken,
      );
      setSaved(true);
      await loadDashboard();
    } catch (err: unknown) {
      setError(err instanceof ApiError ? err.message : "Could not save organization profile.");
    }
  }

  async function handleChangePassword(e: React.FormEvent) {
    e.preventDefault();
    setPasswordStatus("");
    setError("");
    try {
      await changePasswordApi({ currentPassword, newPassword }, csrfToken);
      setCurrentPassword("");
      setNewPassword("");
      setPasswordStatus("Password updated. Other active sessions were signed out.");
    } catch (err: unknown) {
      setError(err instanceof ApiError ? err.message : "Could not update password.");
    }
  }

  async function handleLogout() {
    try {
      await logoutApi(csrfToken);
    } finally {
      setAuthSession(null, null);
      void navigate({ to: "/organization/login" });
    }
  }

  return (
    <div className="page site-container">
      <div className="flex flex-wrap justify-between gap-4 items-start mb-6">
        <PageIntro title="organization" description="demo" />
        <span className="tag">{org?.name ?? authUser.organization.name}</span>
      </div>
      <Notice>
        Confidential GBV reports are never accessible here. Only explicitly consented referrals and
        requests assigned to your organization are shown.
      </Notice>
      {error && (
        <p role="alert" className="text-sm text-destructive mb-4">
          {error}
        </p>
      )}
      <div className="dashboard">
        <aside className="dashboard-sidebar">
          {tabs.map(({ key, icon: Icon }) => (
            <Button
              variant={tab === key ? "secondary" : "ghost"}
              key={key}
              onClick={() => {
                setTab(key);
                setSaved(false);
                setPasswordStatus("");
              }}
            >
              <Icon />
              {t(key)}
            </Button>
          ))}
          <Button variant="ghost" onClick={() => void handleLogout()}>
            <LogOut />
            {t("logout")}
          </Button>
        </aside>
        <section>
          {(tab === "overview" || tab === "referrals") && (
            <>
              <h2 className="section-title mt-0">{t(tab)}</h2>
              {tab === "overview" && (
                <div className="stat-grid">
                  {(
                    [
                      { label: "total", value: overview?.total ?? referrals.length },
                      {
                        label: "pending",
                        value:
                          overview?.pending ??
                          referrals.filter((r) => r.status === "pending").length,
                      },
                      {
                        label: "accepted",
                        value:
                          overview?.accepted ??
                          referrals.filter((r) => r.status === "accepted").length,
                      },
                      {
                        label: "completed",
                        value:
                          overview?.completed ??
                          referrals.filter((r) => r.status === "completed").length,
                      },
                    ] as const
                  ).map((s) => (
                    <div className="stat" key={s.label}>
                      <p>{t(s.label)}</p>
                      <strong>{s.value}</strong>
                    </div>
                  ))}
                </div>
              )}
              <div className="flex items-center justify-between mb-4">
                <h3 className="text-base font-semibold">{t("referrals")}</h3>
                <span className="tag">{loading ? "Loading…" : t("demo")}</span>
              </div>
              <div className="table-wrap">
                <table className="data-table">
                  <thead>
                    <tr>
                      <th>Reference</th>
                      <th>{t("services")}</th>
                      <th>Date</th>
                      <th>Status</th>
                      <th>Actions</th>
                    </tr>
                  </thead>
                  <tbody>
                    {visible.map((r) => (
                      <tr key={r.id}>
                        <td>{r.reference}</td>
                        <td>{r.service}</td>
                        <td>{r.date}</td>
                        <td>
                          <span className="tag">{t(r.status)}</span>
                        </td>
                        <td>
                          <div className="flex gap-2">
                            {r.status === "pending" && (
                              <>
                                <Button
                                  size="sm"
                                  onClick={() => void updateReferralStatus("ACCEPTED", r.id)}
                                >
                                  {t("accept")}
                                </Button>
                                <Button
                                  variant="outline"
                                  size="sm"
                                  onClick={() => void updateReferralStatus("DECLINED", r.id)}
                                >
                                  {t("decline")}
                                </Button>
                              </>
                            )}
                            {r.status === "accepted" && (
                              <Button
                                variant="outline"
                                size="sm"
                                onClick={() => void updateReferralStatus("COMPLETED", r.id)}
                              >
                                {t("complete")}
                              </Button>
                            )}
                            {(r.status === "completed" || r.status === "declined") && (
                              <span className="text-muted-foreground">—</span>
                            )}
                          </div>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
              {visible.length === 0 && (
                <div className="empty-state">No referrals assigned to this organization.</div>
              )}
              {tab === "overview" && (
                <div className="mt-8">
                  <h3 className="text-base font-semibold mb-3">Assigned Emergency Requests</h3>
                  {emergencies.length === 0 ? (
                    <p className="text-sm text-muted-foreground">
                      No emergency requests are assigned to your organization. In demonstration mode,
                      emergency requests are never dispatched to organizations.
                    </p>
                  ) : (
                    <div className="table-wrap">
                      <table className="data-table">
                        <thead>
                          <tr>
                            <th>Reference</th>
                            <th>Category</th>
                            <th>Mode</th>
                            <th>Status</th>
                            <th>Date</th>
                          </tr>
                        </thead>
                        <tbody>
                          {emergencies.map((em) => (
                            <tr key={em.id}>
                              <td>{em.reference}</td>
                              <td>{em.category}</td>
                              <td>
                                <span className="tag">{em.mode}</span>
                              </td>
                              <td>
                                <span className="tag">{em.statusLabel}</span>
                              </td>
                              <td>{new Date(em.createdAt).toLocaleDateString()}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              )}
            </>
          )}
          {tab === "services" && org && (
            <>
              <h2 className="section-title mt-0">{t("services")}</h2>
              <label className="consent my-6">
                <input
                  type="checkbox"
                  checked={org.acceptingReferrals}
                  onChange={(e) => {
                    setError("");
                    void updateOrgProfileApi(
                      { acceptingReferrals: e.target.checked },
                      csrfToken,
                    )
                      .then(() => loadDashboard())
                      .catch((err: unknown) =>
                        setError(
                          err instanceof ApiError
                            ? err.message
                            : "Could not update referral acceptance.",
                        ),
                      );
                  }}
                />
                Accepting public referrals
              </label>
              <div className="space-y-3">
                {org.services.map((s) => (
                  <div
                    key={s.id}
                    className="flex items-center justify-between border-b border-border py-3 gap-3"
                  >
                    <div>
                      <p className="text-sm font-medium">{s.name}</p>
                      <p className="text-xs text-muted-foreground">
                        {s.available ? "Available" : "Unavailable"}
                      </p>
                    </div>
                    <div className="flex items-center gap-2">
                      <Button
                        variant="outline"
                        size="sm"
                        onClick={() => void toggleServiceAvailability(s.id, !s.available)}
                      >
                        {s.available ? "Pause" : "Enable"}
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Edit ${s.name}`}
                        title={`Edit ${s.name}`}
                        onClick={() => {
                          setNewService(s.name);
                          setServiceEditId(s.id);
                        }}
                      >
                        <Pencil />
                      </Button>
                      <Button
                        variant="ghost"
                        size="icon"
                        aria-label={`Delete ${s.name}`}
                        title={`Delete ${s.name}`}
                        onClick={() => void removeService(s.id)}
                      >
                        <Trash2 />
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
              <form className="mt-6" onSubmit={(e) => void saveService(e)}>
                <label className="form-field">
                  {serviceEditId === null ? t("addService") : "Edit service"}
                  <input
                    className="field-control"
                    value={newService}
                    maxLength={100}
                    onChange={(e) => setNewService(e.target.value)}
                    required
                  />
                </label>
                <div className="flex gap-2">
                  <Button type="submit">
                    <Plus />
                    {serviceEditId === null ? t("addService") : t("save")}
                  </Button>
                  {serviceEditId && (
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => {
                        setServiceEditId(null);
                        setNewService("");
                      }}
                    >
                      Cancel
                    </Button>
                  )}
                </div>
              </form>
            </>
          )}
          {tab === "profile" && (
            <>
              <h2 className="section-title mt-0">{t("profile")}</h2>
              <form onSubmit={(e) => void saveProfile(e)}>
                <label className="form-field">
                  Organization name
                  <input
                    required
                    className="field-control"
                    value={profileName}
                    maxLength={100}
                    onChange={(e) => setProfileName(e.target.value)}
                  />
                </label>
                <label className="form-field">
                  Location
                  <input
                    required
                    className="field-control"
                    value={profileLocation}
                    maxLength={150}
                    onChange={(e) => setProfileLocation(e.target.value)}
                  />
                </label>
                <label className="form-field">
                  Description
                  <textarea
                    required
                    className="field-control"
                    value={profileDescription}
                    maxLength={600}
                    onChange={(e) => setProfileDescription(e.target.value)}
                  />
                </label>
                <label className="form-field">
                  Contact information
                  <input
                    className="field-control"
                    value={profileContact}
                    maxLength={200}
                    onChange={(e) => setProfileContact(e.target.value)}
                  />
                </label>
                <label className="form-field">
                  Operating hours
                  <input
                    className="field-control"
                    value={profileHours}
                    maxLength={120}
                    onChange={(e) => setProfileHours(e.target.value)}
                  />
                </label>
                <Button type="submit">{t("save")}</Button>
                {saved && (
                  <p role="status" className="text-sm text-success mt-4">
                    Organization profile updated.
                  </p>
                )}
              </form>
            </>
          )}
          {tab === "settings" && (
            <>
              <h2 className="section-title mt-0">{t("settings")}</h2>
              <label className="consent mt-7">
                <input
                  type="checkbox"
                  checked={showCompleted}
                  onChange={(e) => setShowCompleted(e.target.checked)}
                />
                Show completed referrals
              </label>
              <form className="mt-8 max-w-md" onSubmit={(e) => void handleChangePassword(e)}>
                <h3 className="text-base font-semibold mb-3">Change password</h3>
                <label className="form-field">
                  Current password
                  <input
                    type="password"
                    required
                    className="field-control"
                    value={currentPassword}
                    onChange={(e) => setCurrentPassword(e.target.value)}
                  />
                </label>
                <label className="form-field">
                  New password (min 12 characters)
                  <input
                    type="password"
                    required
                    minLength={12}
                    className="field-control"
                    value={newPassword}
                    onChange={(e) => setNewPassword(e.target.value)}
                  />
                </label>
                <Button type="submit">Update password</Button>
                {passwordStatus && (
                  <p role="status" className="text-sm text-success mt-4">
                    {passwordStatus}
                  </p>
                )}
              </form>
            </>
          )}
        </section>
      </div>
    </div>
  );
}

export function AdminPage() {
  const { t, authUser, authLoading, csrfToken, setAuthSession } = useSafeHer();
  const [tab, setTab] = useState<
    "overview" | "verification" | "organizations" | "services" | "triage" | "audit"
  >("overview");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [authError, setAuthError] = useState("");
  const [signingIn, setSigningIn] = useState(false);

  const [overview, setOverview] = useState<ApiAdminOverview | null>(null);
  const [orgs, setOrgs] = useState<ApiAdminOrganization[]>([]);
  const [services, setServices] = useState<ApiAdminService[]>([]);
  const [triageItems, setTriageItems] = useState<ApiAdminEmergencyTriageItem[]>([]);
  const [assignOrgById, setAssignOrgById] = useState<Record<string, string>>({});
  const [auditLogs, setAuditLogs] = useState<ApiAuditLogItem[]>([]);
  const [error, setError] = useState("");

  const [editingOrg, setEditingOrg] = useState<{
    id?: string;
    name: string;
    category: string;
    location: string;
    description: string;
    hours: string;
    contact: string;
    verification: "PENDING" | "VERIFIED" | "SUSPENDED";
    acceptingReferrals: boolean;
    accountEmail?: string;
    accountPassword?: string;
  } | null>(null);

  const [newSvcOrgId, setNewSvcOrgId] = useState("");
  const [newSvcName, setNewSvcName] = useState("");
  const [newSvcCategory, setNewSvcCategory] = useState<string>("medical");

  const loadAdmin = useCallback(async () => {
    setError("");
    try {
      const ov = await fetchAdminOverviewApi();
      setOverview(ov.overview);
      const orgRes = await fetchAdminOrganizationsApi();
      setOrgs(orgRes.organizations);
      setNewSvcOrgId((prev) => prev || orgRes.organizations[0]?.id || "");
      const svcRes = await fetchAdminServicesApi();
      setServices(svcRes.services);
      const triageRes = await fetchAdminEmergencyTriageApi();
      setTriageItems(triageRes.items);
      const logRes = await fetchAdminAuditLogsApi();
      setAuditLogs(logRes.logs);
    } catch (err: unknown) {
      setError(err instanceof ApiError ? err.message : "Could not load administrator data.");
    }
  }, []);

  useEffect(() => {
    if (authUser?.role === "ADMIN") {
      void loadAdmin();
    }
  }, [authUser, loadAdmin]);

  async function handleAdminSignIn(e: React.FormEvent) {
    e.preventDefault();
    if (signingIn) return;
    setAuthError("");
    setSigningIn(true);
    try {
      const session = await loginApi(email, password);
      if (session.user.role !== "ADMIN") {
        setAuthError("This account does not have administrator permissions.");
        return;
      }
      setAuthSession(session.user, session.csrfToken);
      setPassword("");
    } catch (err: unknown) {
      setAuthError(err instanceof ApiError ? err.message : "Sign-in failed.");
    } finally {
      setSigningIn(false);
    }
  }

  async function handleLogout() {
    try {
      await logoutApi(csrfToken);
    } finally {
      setAuthSession(null, null);
    }
  }

  if (authLoading) {
    return (
      <div className="page site-container">
        <PageIntro title="admin" />
        <p className="section-subtitle">Checking session…</p>
      </div>
    );
  }

  if (!authUser || authUser.role !== "ADMIN") {
    return (
      <div className="page site-container">
        <PageIntro title="admin" description="demo" />
        <Notice>
          Administrator authentication is required. Administrators manage organizations and
          support listings only and have no access to confidential GBV reports or emergency request
          contents.
        </Notice>
        <div className="form-panel">
          <ShieldCheck className="size-9 text-primary mb-5" />
          <h2>Administrator Sign In</h2>
          <form onSubmit={(e) => void handleAdminSignIn(e)}>
            <label className="form-field">
              Administrator email
              <input
                type="email"
                required
                className="field-control"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
            </label>
            <label className="form-field">
              Password
              <input
                type="password"
                required
                className="field-control"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </label>
            {authError && (
              <p role="alert" className="text-sm text-destructive mt-4">
                {authError}
              </p>
            )}
            <Button className="mt-6" type="submit" disabled={signingIn || !email || !password}>
              <LockKeyhole />
              {signingIn ? "Signing in…" : "Sign in"}
              <ArrowRight />
            </Button>
          </form>
        </div>
      </div>
    );
  }

  async function saveOrgModal(e: React.FormEvent) {
    e.preventDefault();
    if (!editingOrg) return;
    setError("");
    try {
      if (editingOrg.id) {
        await updateAdminOrganizationApi(
          editingOrg.id,
          {
            name: editingOrg.name,
            category: editingOrg.category,
            location: editingOrg.location,
            description: editingOrg.description,
            hours: editingOrg.hours,
            contact: editingOrg.contact,
            verification: editingOrg.verification,
            acceptingReferrals: editingOrg.acceptingReferrals,
          },
          csrfToken,
        );
      } else {
        await createAdminOrganizationApi(
          {
            name: editingOrg.name,
            category: editingOrg.category,
            location: editingOrg.location,
            description: editingOrg.description,
            hours: editingOrg.hours,
            contact: editingOrg.contact,
            verification: editingOrg.verification,
            acceptingReferrals: editingOrg.acceptingReferrals,
            isFictionalDemo: true,
            ...(editingOrg.accountEmail && editingOrg.accountPassword
              ? {
                  account: {
                    email: editingOrg.accountEmail,
                    password: editingOrg.accountPassword,
                  },
                }
              : {}),
          },
          csrfToken,
        );
      }
      setEditingOrg(null);
      await loadAdmin();
    } catch (err: unknown) {
      setError(err instanceof ApiError ? err.message : "Could not save organization.");
    }
  }

  async function handleCreateAdminService(e: React.FormEvent) {
    e.preventDefault();
    if (!newSvcOrgId || !newSvcName.trim()) return;
    setError("");
    try {
      await createAdminServiceApi(
        {
          organizationId: newSvcOrgId,
          name: newSvcName.trim(),
          category: newSvcCategory,
          available: true,
        },
        csrfToken,
      );
      setNewSvcName("");
      await loadAdmin();
    } catch (err: unknown) {
      setError(err instanceof ApiError ? err.message : "Could not create service.");
    }
  }

  return (
    <div className="page site-container">
      <div className="flex flex-wrap justify-between gap-4 items-start mb-6">
        <PageIntro title="admin" description="demo" />
        <Button variant="outline" onClick={() => void handleLogout()}>
          <LogOut />
          {t("logout")}
        </Button>
      </div>
      <Notice>
        Administrators have no access to confidential report contents, AI conversations, or
        emergency request contents. Only aggregated counts, organization accounts, and service
        listings are managed here.
      </Notice>
      {overview && overview.emergencyRequests.total > 0 && (
        <div role="alert" className="emergency-errors mb-6">
          <strong>
            Emergency Request Alert ({overview.emergencyRequests.total} total ·{" "}
            {overview.emergencyRequests.submitted} Submitted)
          </strong>
          <p className="mt-1">
            {overview.emergencyRequests.demoCount} demonstration and{" "}
            {overview.emergencyRequests.liveCount} live emergency request(s) have been logged in
            aggregate. Per privacy rules, descriptions, locations, coordinates, and survivor contact
            details are never shown to administrators.
          </p>
          <Button
            variant="outline"
            size="sm"
            className="mt-3"
            onClick={() => setTab("triage")}
          >
            Open Emergency Triage
            <ArrowRight />
          </Button>
        </div>
      )}
      {error && (
        <p role="alert" className="text-sm text-destructive mb-4">
          {error}
        </p>
      )}
      <div className="flex flex-wrap gap-2 mb-8">
        {(["overview", "verification", "organizations", "services", "triage", "audit"] as const).map(
          (key) => (
            <Button
              variant={tab === key ? "secondary" : "outline"}
              key={key}
              onClick={() => setTab(key)}
            >
              {key === "organizations"
                ? t("organization")
                : key === "services"
                  ? t("services")
                  : key === "triage"
                    ? "Emergency Triage"
                    : key === "audit"
                      ? "Audit log"
                      : t(key)}
            </Button>
          ),
        )}
      </div>

      {tab === "overview" && (
        <>
          <div className="stat-grid">
            {[
              { label: "Registered organizations", value: overview?.totalOrganizations ?? orgs.length },
              {
                label: "Verified organizations",
                value: overview?.verifiedOrganizations ?? 0,
              },
              { label: "Listed services", value: overview?.totalServices ?? services.length },
              { label: "Total referrals", value: overview?.referrals.total ?? 0 },
              {
                label: "Emergency requests (total)",
                value: overview?.emergencyRequests.total ?? 0,
              },
              {
                label: "Confidential reports (count only)",
                value: overview?.reportsCount ?? 0,
              },
            ].map((s) => (
              <div className="stat" key={s.label}>
                <p>{s.label}</p>
                <strong>{s.value}</strong>
              </div>
            ))}
          </div>
          <h2 className="section-title">{t("verification")}</h2>
          <p className="section-subtitle">
            Organization verification and service approval are strictly separated from confidential
            reporting.
          </p>
          <Button variant="outline" className="mt-6" onClick={() => setTab("verification")}>
            {t("verification")}
            <ArrowRight />
          </Button>
        </>
      )}

      {(tab === "verification" || tab === "organizations") && (
        <>
          <div className="flex flex-wrap items-center justify-between gap-3 mb-6">
            <h2 className="section-title">
              {t(tab === "verification" ? "verification" : "organization")}
            </h2>
            {tab === "organizations" && (
              <Button
                onClick={() =>
                  setEditingOrg({
                    name: "",
                    category: "medical",
                    location: "Addis Ababa (sample district)",
                    description: "",
                    hours: "Mon–Fri, 9:00–17:00 (sample)",
                    contact: "Not available — fictional provider",
                    verification: "PENDING",
                    acceptingReferrals: true,
                    accountEmail: "",
                    accountPassword: "",
                  })
                }
              >
                <Plus />
                Add organization
              </Button>
            )}
          </div>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Organization</th>
                  <th>{t("category")}</th>
                  <th>Status</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {orgs.map((p) => (
                  <tr key={p.id}>
                    <td>
                      {p.name}
                      {p.isFictionalDemo && (
                        <span className="block text-xs text-muted-foreground">Fictional demo</span>
                      )}
                    </td>
                    <td>{p.category}</td>
                    <td>
                      <span className="tag">
                        {p.verification === "VERIFIED" && <Check className="size-3" />}
                        {p.verification}
                      </span>
                    </td>
                    <td>
                      <div className="flex flex-wrap gap-2">
                        {p.verification !== "VERIFIED" && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setError("");
                              void approveAdminOrganizationApi(p.id, csrfToken)
                                .then(() => loadAdmin())
                                .catch((err: unknown) =>
                                  setError(
                                    err instanceof ApiError
                                      ? err.message
                                      : "Could not approve organization.",
                                  ),
                                );
                            }}
                          >
                            <ShieldCheck />
                            Approve
                          </Button>
                        )}
                        {p.verification !== "SUSPENDED" && (
                          <Button
                            variant="outline"
                            size="sm"
                            onClick={() => {
                              setError("");
                              void suspendAdminOrganizationApi(p.id, csrfToken)
                                .then(() => loadAdmin())
                                .catch((err: unknown) =>
                                  setError(
                                    err instanceof ApiError
                                      ? err.message
                                      : "Could not suspend organization.",
                                  ),
                                );
                            }}
                          >
                            <Ban />
                            Suspend
                          </Button>
                        )}
                        {tab === "organizations" && (
                          <Button
                            variant="ghost"
                            size="icon"
                            aria-label={`Edit ${p.name}`}
                            title={`Edit ${p.name}`}
                            onClick={() =>
                              setEditingOrg({
                                id: p.id,
                                name: p.name,
                                category: p.category.toLowerCase(),
                                location: p.location,
                                description: p.description,
                                hours: p.hours,
                                contact: p.contact,
                                verification: p.verification,
                                acceptingReferrals: p.acceptingReferrals,
                              })
                            }
                          >
                            <Pencil />
                          </Button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {tab === "services" && (
        <>
          <h2 className="section-title">Support service listings</h2>
          <form
            className="max-w-xl mb-8"
            onSubmit={(e) => void handleCreateAdminService(e)}
          >
            <label className="form-field">
              Organization
              <select
                className="field-control"
                value={newSvcOrgId}
                onChange={(e) => setNewSvcOrgId(e.target.value)}
              >
                {orgs.map((o) => (
                  <option key={o.id} value={o.id}>
                    {o.name}
                  </option>
                ))}
              </select>
            </label>
            <label className="form-field">
              Service name
              <input
                required
                className="field-control"
                maxLength={100}
                value={newSvcName}
                onChange={(e) => setNewSvcName(e.target.value)}
              />
            </label>
            <label className="form-field">
              {t("category")}
              <select
                className="field-control"
                value={newSvcCategory}
                onChange={(e) => setNewSvcCategory(e.target.value)}
              >
                {categories.map((c) => (
                  <option key={c.key} value={c.key}>
                    {t(c.key)}
                  </option>
                ))}
              </select>
            </label>
            <Button type="submit">
              <Plus />
              {t("addService")}
            </Button>
          </form>

          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Service</th>
                  <th>Organization</th>
                  <th>Category</th>
                  <th>Availability</th>
                  <th>Actions</th>
                </tr>
              </thead>
              <tbody>
                {services.map((s) => (
                  <tr key={s.id}>
                    <td>{s.name}</td>
                    <td>{s.organizationName}</td>
                    <td>{s.category}</td>
                    <td>
                      <span className="tag">{s.available ? "Available" : "Paused"}</span>
                    </td>
                    <td>
                      <div className="flex gap-2">
                        <Button
                          variant="outline"
                          size="sm"
                          onClick={() => {
                            setError("");
                            void updateAdminServiceApi(
                              s.id,
                              { available: !s.available },
                              csrfToken,
                            )
                              .then(() => loadAdmin())
                              .catch((err: unknown) =>
                                setError(
                                  err instanceof ApiError
                                    ? err.message
                                    : "Could not update service.",
                                ),
                              );
                          }}
                        >
                          {s.available ? "Pause" : "Enable"}
                        </Button>
                        <Button
                          variant="ghost"
                          size="icon"
                          aria-label={`Delete ${s.name}`}
                          onClick={() => {
                            setError("");
                            void deleteAdminServiceApi(s.id, csrfToken)
                              .then(() => loadAdmin())
                              .catch((err: unknown) =>
                                setError(
                                  err instanceof ApiError
                                    ? err.message
                                    : "Could not delete service.",
                                ),
                              );
                          }}
                        >
                          <Trash2 />
                        </Button>
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {tab === "triage" && (
        <>
          <h2 className="section-title">Emergency Alert Triage</h2>
          <p className="section-subtitle mb-6">
            Route emergency alerts to an active organization using non-identifying metadata only.
            Descriptions, locations, coordinates, and survivor contact details stay hidden.
          </p>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Reference</th>
                  <th>Category</th>
                  <th>Mode</th>
                  <th>Status</th>
                  <th>Assigned To</th>
                  <th>Route to Organization</th>
                </tr>
              </thead>
              <tbody>
                {triageItems.map((item) => {
                  const activeOrgs = orgs.filter((o) => o.verification !== "SUSPENDED");
                  const selectedOrgId =
                    assignOrgById[item.id] ??
                    item.assignedOrganizationId ??
                    activeOrgs[0]?.id ??
                    "";
                  return (
                    <tr key={item.id}>
                      <td>{item.reference}</td>
                      <td>{item.category}</td>
                      <td>
                        <span className="tag">{item.mode}</span>
                      </td>
                      <td>
                        <span className="tag">{item.statusLabel}</span>
                      </td>
                      <td>{item.assignedOrganizationName ?? "Unassigned"}</td>
                      <td>
                        <div className="flex flex-wrap items-center gap-2">
                          <select
                            aria-label={`Assign ${item.reference}`}
                            className="field-control w-auto"
                            value={selectedOrgId}
                            onChange={(e) =>
                              setAssignOrgById((prev) => ({
                                ...prev,
                                [item.id]: e.target.value,
                              }))
                            }
                          >
                            {activeOrgs.map((o) => (
                              <option key={o.id} value={o.id}>
                                {o.name}
                              </option>
                            ))}
                          </select>
                          <Button
                            size="sm"
                            disabled={!selectedOrgId}
                            onClick={() => {
                              setError("");
                              void assignAdminEmergencyApi(item.id, selectedOrgId, csrfToken)
                                .then(() => loadAdmin())
                                .catch((err: unknown) =>
                                  setError(
                                    err instanceof ApiError
                                      ? err.message
                                      : "Could not assign emergency request.",
                                  ),
                                );
                            }}
                          >
                            Assign
                          </Button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
          {triageItems.length === 0 && (
            <div className="empty-state">No emergency requests recorded yet.</div>
          )}
        </>
      )}

      {tab === "audit" && (
        <>
          <h2 className="section-title">Platform Audit Trail</h2>
          <p className="section-subtitle mb-6">
            Non-identifying administrative and operational events. Survivor data is never logged.
          </p>
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Action</th>
                  <th>Entity</th>
                  <th>Timestamp</th>
                </tr>
              </thead>
              <tbody>
                {auditLogs.map((log) => (
                  <tr key={log.id}>
                    <td>{log.action}</td>
                    <td>{log.entityType ?? "—"}</td>
                    <td>{new Date(log.createdAt).toLocaleString()}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </>
      )}

      {editingOrg && (
        <Modal
          title={editingOrg.id ? "Edit organization" : "Add organization"}
          onClose={() => setEditingOrg(null)}
        >
          <form onSubmit={(e) => void saveOrgModal(e)}>
            <label className="form-field">
              Organization name
              <input
                className="field-control"
                required
                maxLength={100}
                value={editingOrg.name}
                onChange={(e) => setEditingOrg({ ...editingOrg, name: e.target.value })}
              />
            </label>
            <label className="form-field">
              {t("category")}
              <select
                className="field-control"
                value={editingOrg.category}
                onChange={(e) => setEditingOrg({ ...editingOrg, category: e.target.value })}
              >
                {categories.map((c) => (
                  <option key={c.key} value={c.key}>
                    {t(c.key)}
                  </option>
                ))}
              </select>
            </label>
            <label className="form-field">
              Location
              <input
                className="field-control"
                required
                value={editingOrg.location}
                onChange={(e) => setEditingOrg({ ...editingOrg, location: e.target.value })}
              />
            </label>
            <label className="form-field">
              Service description
              <textarea
                className="field-control"
                required
                value={editingOrg.description}
                onChange={(e) =>
                  setEditingOrg({ ...editingOrg, description: e.target.value })
                }
              />
            </label>
            <label className="form-field">
              Operating hours
              <input
                className="field-control"
                required
                value={editingOrg.hours}
                onChange={(e) => setEditingOrg({ ...editingOrg, hours: e.target.value })}
              />
            </label>
            <label className="form-field">
              Contact information
              <input
                className="field-control"
                required
                value={editingOrg.contact}
                onChange={(e) => setEditingOrg({ ...editingOrg, contact: e.target.value })}
              />
            </label>
            {!editingOrg.id && (
              <>
                <label className="form-field">
                  Organization login email (optional)
                  <input
                    type="email"
                    className="field-control"
                    value={editingOrg.accountEmail ?? ""}
                    onChange={(e) =>
                      setEditingOrg({ ...editingOrg, accountEmail: e.target.value })
                    }
                  />
                </label>
                <label className="form-field">
                  Initial password (min 12 chars, optional)
                  <input
                    type="password"
                    minLength={12}
                    className="field-control"
                    value={editingOrg.accountPassword ?? ""}
                    onChange={(e) =>
                      setEditingOrg({ ...editingOrg, accountPassword: e.target.value })
                    }
                  />
                </label>
              </>
            )}
            <label className="consent">
              <input
                type="checkbox"
                checked={editingOrg.acceptingReferrals}
                onChange={(e) =>
                  setEditingOrg({ ...editingOrg, acceptingReferrals: e.target.checked })
                }
              />
              Accepting referrals
            </label>
            <Button className="mt-6" type="submit">
              {t("save")}
            </Button>
          </form>
        </Modal>
      )}
    </div>
  );
}
