import { createContext, useCallback, useContext, useEffect, useState, type ReactNode } from "react";
import { fetchMeApi, logoutApi, type AuthUser } from "./api-client";
import { providers, seedReferrals, type Provider, type Referral } from "./demo-service";
import type { EmergencyReceipt } from "./emergency-service";
import { translate, type CopyKey, type Language } from "./i18n";

interface SafeHerState {
  language: Language;
  setLanguage: (l: Language) => void;
  t: (key: CopyKey) => string;
  providers: Provider[];
  setProviders: React.Dispatch<React.SetStateAction<Provider[]>>;
  referrals: Referral[];
  setReferrals: React.Dispatch<React.SetStateAction<Referral[]>>;
  organizationId: string | null;
  setOrganizationId: (id: string | null) => void;
  clearSession: () => void;
  emergencyReceipt: EmergencyReceipt | null;
  setEmergencyReceipt: (receipt: EmergencyReceipt | null) => void;
  authUser: AuthUser | null;
  authLoading: boolean;
  csrfToken: string | null;
  setAuthSession: (user: AuthUser | null, csrfToken: string | null) => void;
  refreshAuth: () => Promise<void>;
}

const SafeHerContext = createContext<SafeHerState | null>(null);

export function SafeHerProvider({ children }: { children: ReactNode }) {
  const [language, setLanguage] = useState<Language>("en");
  const [directory, setProviders] = useState<Provider[]>(
    providers.map((p) => ({ ...p, services: [...p.services] })),
  );
  const [referrals, setReferrals] = useState<Referral[]>(seedReferrals.map((r) => ({ ...r })));
  const [organizationId, setOrganizationId] = useState<string | null>(null);
  const [session, setSession] = useState(0);
  const [emergencyReceipt, setEmergencyReceipt] = useState<EmergencyReceipt | null>(null);
  const [authUser, setAuthUser] = useState<AuthUser | null>(null);
  const [csrfToken, setCsrfToken] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);

  const setAuthSession = useCallback((user: AuthUser | null, token: string | null) => {
    setAuthUser(user);
    setCsrfToken(token);
    setOrganizationId(user?.organization?.id ?? null);
  }, []);

  const refreshAuth = useCallback(async () => {
    try {
      const me = await fetchMeApi();
      setAuthSession(me.user, me.csrfToken);
    } catch {
      setAuthSession(null, null);
    } finally {
      setAuthLoading(false);
    }
  }, [setAuthSession]);

  useEffect(() => {
    void refreshAuth();
  }, [refreshAuth]);

  function clearSession() {
    if (csrfToken) {
      void logoutApi(csrfToken).catch(() => undefined);
    }
    setAuthSession(null, null);
    setReferrals([]);
    setOrganizationId(null);
    setEmergencyReceipt(null);
    setSession((v) => v + 1);
  }

  return (
    <SafeHerContext.Provider
      value={{
        language,
        setLanguage,
        t: (key) => translate(key, language),
        providers: directory,
        setProviders,
        referrals,
        setReferrals,
        organizationId,
        setOrganizationId,
        clearSession,
        emergencyReceipt,
        setEmergencyReceipt,
        authUser,
        authLoading,
        csrfToken,
        setAuthSession,
        refreshAuth,
      }}
    >
      <div key={session}>{children}</div>
    </SafeHerContext.Provider>
  );
}

export function useSafeHer() {
  const value = useContext(SafeHerContext);
  if (!value) throw new Error("SafeHer provider is required");
  return value;
}
