import { PersonalName } from "@/app/components/PersonalName";
import { LoadingContent } from "@/app/components/PageSkeleton";
import { type FormEvent, type ReactNode, useCallback, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { ArrowLeft, Bell, KeyRound, Link2, MonitorSmartphone, type LucideIcon } from "lucide-react";
import { AccountDeletion } from "@/app/components/AccountDeletion";
import { KnoxiteLogo } from "@/app/components/KnoxiteLogo";
import { ConfirmPasswordInput, NewPasswordInput } from "@/app/components/NewPasswordInput";
import { PasswordInput } from "@/app/components/PasswordInput";
import { Button } from "@/app/components/ui/button";
import { Label } from "@/app/components/ui/label";
import { Switch } from "@/app/components/ui/switch";
import GoogleSignIn from "@/app/components/GoogleSignIn";
import { useStudentNotices } from "@/app/components/StudentNotifications";
import { useVerifiedUser } from "@/app/components/AuthGuard";
import { api, clearConfirmedSession } from "@/app/lib/api";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/app/components/ui/dialog";
import { passwordMismatch, passwordPolicyError } from "@/app/lib/passwordPolicy";
import { AdminShell } from "@/app/components/admin/AdminShell";
import { AdminRecoverySettings } from "@/app/components/admin/AdminRecoverySettings";

const sectionClass = "space-y-3 py-5 first:pt-0 last:pb-0";
const fieldClass = "h-12 rounded-xl border-slate-200 bg-white px-3.5 text-sm dark:border-slate-700 dark:bg-slate-950";
const primaryClass = "bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-600 dark:text-white dark:hover:bg-blue-500";

type Session = { id: string; userAgent: string; current: boolean; createdAt: string; expiresAt: string };

const browsers = [
  [/\b(?:Edg|EdgiOS|EdgA|Edge)\//i, "Microsoft Edge"],
  [/\b(?:OPR|OPiOS|Opera)\//i, "Opera"],
  [/\bSamsungBrowser\//i, "Samsung Internet"],
  [/\b(?:Firefox|FxiOS)\//i, "Firefox"],
  [/\b(?:Chrome|CriOS|HeadlessChrome)\//i, "Chrome"],
  [/\bVersion\/[\d.]+.*\bSafari\//i, "Safari"],
] as const;

const platforms = [
  [/\bWindows Phone\b/i, "Windows Phone"],
  [/\b(?:iPad|iPod|iPhone)\b/i, "iOS"],
  [/\bAndroid\b/i, "Android"],
  [/\bCrOS\b/i, "ChromeOS"],
  [/\bWindows\b/i, "Windows"],
  [/\b(?:Macintosh|Mac OS X)\b/i, "macOS"],
  [/\bLinux\b/i, "Linux"],
] as const;

function deviceLabel(userAgent: string) {
  const browser = browsers.find(([pattern]) => pattern.test(userAgent))?.[1];
  const platform = platforms.find(([pattern]) => pattern.test(userAgent))?.[1];
  if (browser && platform) return `${browser} on ${platform}`;
  if (browser) return browser;
  return platform ? `Unknown browser on ${platform}` : "Unknown device";
}

const sessionTime = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
function formatSessionTime(value: string) {
  const date = new Date(value);
  return Number.isNaN(date.getTime()) ? "Unknown time" : sessionTime.format(date);
}

const passwordFields = [
  ["currentPassword", "Current password", "current-password"],
  ["newPassword", "New password", "new-password"],
  ["confirm", "Confirm new password", "new-password"],
] as const;

type SignInMethods = { hasPassword: boolean; googleEnabled: boolean; googleLinked: boolean | null };
type MethodPanel = "password" | "setup" | "connect" | "manage";
const emptyPasswords = { currentPassword: "", newPassword: "", confirm: "" };
const errorClass = "rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300";
const methodTitles: Record<MethodPanel, string> = {
  password: "Change password",
  setup: "Set up a Knoxite password",
  connect: "Connect Google",
  manage: "Manage Google Sign-In",
};
const methodDescriptions: Record<MethodPanel, string> = {
  password: "Changing your password revokes all active sessions.",
  setup: "We’ll email a one-use link to your verified institutional address. Use it to create a separate Knoxite password. Your Google password stays with Google.",
  connect: "Connect your institutional Google identity to the account you’re signed in to.",
  manage: "Your institutional Google account is connected. Disconnecting it signs you out of all active sessions.",
};

function MethodRow({ icon: Icon, label, status, active, children }: {
  icon: LucideIcon; label: string; status: string; active: boolean; children?: ReactNode;
}) {
  return <div className="flex flex-wrap items-center justify-between gap-2 py-2.5">
    <div className="flex min-w-0 items-center gap-2.5">
      <span className="rounded-lg bg-blue-50 p-2 text-blue-700 dark:bg-blue-950 dark:text-blue-300"><Icon className="size-4" aria-hidden="true" /></span>
      <div>
        <p className="text-sm font-semibold">{label}</p>
        <p className={active ? "text-xs font-medium text-emerald-700 dark:text-emerald-300" : "text-xs text-slate-600 dark:text-slate-300"}>{status}</p>
      </div>
    </div>
    {children}
  </div>;
}

export default function SecurityPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const fromDashboard = location.state?.fromDashboard === true;
  const connectRequested = new URLSearchParams(location.search).get("section") === "google";
  const { sound, toggleSound } = useStudentNotices();
  const user = useVerifiedUser();
  const [sessions, setSessions] = useState<Session[]>();
  const [sessionsError, setSessionsError] = useState("");
  const listedSessions = sessions && [...sessions].sort((a, b) => Number(b.current) - Number(a.current));
  const [methods, setMethods] = useState<SignInMethods | null>(null);
  const [methodsError, setMethodsError] = useState("");
  const [panel, setPanel] = useState<MethodPanel | null>(null);
  const [operationError, setOperationError] = useState("");
  const [notice, setNotice] = useState("");
  const [busy, setBusy] = useState(false);
  const [googleBusy, setGoogleBusy] = useState(false);
  const submitting = useRef(false);
  const source = useRef<HTMLButtonElement | null>(null);
  const methodsHeading = useRef<HTMLHeadingElement>(null);
  const openedIntent = useRef(false);
  const [unlinkPassword, setUnlinkPassword] = useState("");
  const [passwordSubmitted, setPasswordSubmitted] = useState(false);
  const [passwords, setPasswords] = useState(emptyPasswords);

  const loadMethods = useCallback(async (signal?: AbortSignal) => {
    setMethods(null);
    setMethodsError("");
    try {
      const result = await api<SignInMethods>("/auth/methods", { signal });
      if (signal?.aborted) return;
      if (typeof result?.hasPassword !== "boolean" || typeof result.googleEnabled !== "boolean" ||
        (result.googleEnabled && typeof result.googleLinked !== "boolean"))
        throw new Error("Invalid sign-in method status");
      setMethods(result);
    } catch {
      if (!signal?.aborted) setMethodsError("We couldn’t check your sign-in methods. Please try again.");
    }
  }, []);
  const loadSessions = useCallback(async (signal?: AbortSignal) => {
    setSessions(undefined);
    setSessionsError("");
    try {
      const result = await api<Session[]>("/auth/sessions", { signal });
      if (!signal?.aborted && Array.isArray(result)) setSessions(result);
      else if (!signal?.aborted) throw new Error("Invalid session list");
    } catch {
      if (!signal?.aborted) setSessionsError("We couldn’t load your active sessions.");
    }
  }, []);

  useEffect(() => {
    const controller = new AbortController();
    void loadMethods(controller.signal);
    void loadSessions(controller.signal);
    return () => controller.abort();
  }, [loadMethods, loadSessions]);

  useEffect(() => {
    if (!connectRequested || !methods || openedIntent.current) return;
    openedIntent.current = true;
    if (methods.googleEnabled && !methods.googleLinked && methods.hasPassword) setPanel("connect");
    else methodsHeading.current?.focus();
  }, [connectRequested, methods]);

  function openPanel(next: MethodPanel, trigger: HTMLButtonElement) {
    source.current = trigger;
    setOperationError("");
    setNotice("");
    setPanel(next);
  }

  function closePanel() {
    setOperationError("");
    setPasswords(emptyPasswords);
    setPasswordSubmitted(false);
    setUnlinkPassword("");
    setPanel(null);
  }

  async function runMethodAction(action: () => Promise<void>) {
    if (submitting.current) return;
    submitting.current = true;
    setOperationError("");
    setBusy(true);
    try {
      await action();
    } catch (err) {
      setOperationError(err instanceof Error ? err.message : "This request could not be completed. Try again.");
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }

  async function change(event: FormEvent) {
    event.preventDefault();
    setPasswordSubmitted(true);
    if (passwords.newPassword !== passwords.confirm) {
      setOperationError(passwordMismatch);
      return;
    }
    const policyError = passwordPolicyError(passwords.newPassword);
    if (policyError) {
      setOperationError(policyError);
      return;
    }
    const token = localStorage.getItem("knoxite_token");
    await runMethodAction(async () => {
      await api("/auth/password", {
        method: "POST",
        body: JSON.stringify({ currentPassword: passwords.currentPassword, newPassword: passwords.newPassword,
          confirmPassword: passwords.confirm }),
      });
      if (clearConfirmedSession(token)) navigate("/login", { replace: true });
    });
  }

  const googleStatus = !methods?.googleEnabled ? "Unavailable" : methods.googleLinked ? "Connected" : "Not connected";
  const dialogBusy = busy || googleBusy;

  const administrator = user?.role === "ADMIN";
  const content = <>
      {!administrator && <div className="mx-auto max-w-2xl px-4 sm:px-6">
        <header className="knoxite-student-header">
          <div className="flex min-w-0 items-center gap-2.5">
            <Button asChild variant="ghost" size="icon"
              className="knoxite-student-back text-blue-600 hover:bg-blue-50 dark:text-blue-400 dark:hover:bg-slate-800">
              <Link to={fromDashboard ? "/dashboard" : "/profile"} aria-label={fromDashboard ? "Back to Dashboard" : "Back to Profile"}>
                <ArrowLeft className="size-5" aria-hidden="true" />
              </Link>
            </Button>
            <div className="mx-0.5 hidden h-5 w-px bg-slate-200 sm:block dark:bg-slate-800" />
            <KnoxiteLogo className="size-9 shrink-0" />
            <h1 className="text-lg font-black tracking-tight sm:text-xl">Account Security</h1>
          </div>
        </header>
      </div>}

      <div className="mx-auto w-full max-w-2xl space-y-4 px-4 pt-5 sm:px-6">
        {administrator && <section className="admin-panel space-y-1">
          <h2><PersonalName>{user.name}</PersonalName></h2>
          <p className="[overflow-wrap:anywhere]"><strong>Admin login ID</strong> {user.email}</p>
        </section>}
        <div className="divide-y divide-slate-200 rounded-2xl border border-slate-200 bg-white px-4 py-5 dark:divide-slate-800 dark:border-slate-800 dark:bg-slate-900 sm:px-6">
        <section className={sectionClass} aria-labelledby="sign-in-methods">
          <div>
            <h2 id="sign-in-methods" ref={methodsHeading} tabIndex={-1} className="text-base font-bold sm:text-lg">Sign-in Methods</h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">Manage how you sign in to your Knoxite account.</p>
          </div>
          {notice && <p role="status" className="rounded-xl bg-blue-50 p-3 text-sm text-blue-900 dark:bg-blue-950 dark:text-blue-200">{notice}</p>}
          {methodsError ? <div className="space-y-2">
            <p role="alert" className={errorClass}>{methodsError}</p>
            <Button variant="outline" onClick={() => void loadMethods()}>Retry sign-in methods</Button>
          </div> : !methods ? <LoadingContent layout="rows" label="Checking your sign-in methods…" /> : (
            <>
              <div className="divide-y divide-slate-100 dark:divide-slate-800">
                <MethodRow icon={KeyRound} label={administrator ? "Password" : "Email and password"} status={methods.hasPassword ? "Enabled" : "Not set up"} active={methods.hasPassword}>
                  {(methods.hasPassword || user?.role === "USER") && (
                    <Button variant="outline" className="min-h-10" onClick={event => openPanel(methods.hasPassword ? "password" : "setup", event.currentTarget)}>
                      {methods.hasPassword ? "Change password" : "Set up password"}
                    </Button>
                  )}
                </MethodRow>
                {user?.role === "USER" && (
                  <MethodRow icon={Link2} label="Google Sign-In" status={googleStatus} active={googleStatus === "Connected"}>
                    {methods.googleEnabled && (methods.googleLinked || methods.hasPassword) && (
                      <Button variant="outline" className="min-h-10" onClick={event => openPanel(methods.googleLinked ? "manage" : "connect", event.currentTarget)}>
                        {methods.googleLinked ? "Manage Google" : "Connect Google"}
                      </Button>
                    )}
                  </MethodRow>
                )}
              </div>
              {methods.googleEnabled && methods.hasPassword && methods.googleLinked && (
                <p className="rounded-lg bg-emerald-50 px-3 py-2 text-sm text-emerald-800 dark:bg-emerald-950/50 dark:text-emerald-200">You can sign in using either method.</p>
              )}
            </>
          )}
        </section>

        <Dialog open={panel !== null} onOpenChange={open => { if (!open && !dialogBusy) closePanel(); }}>
          {panel && <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto"
            onEscapeKeyDown={event => { if (dialogBusy) event.preventDefault(); }}
            onInteractOutside={event => { if (dialogBusy) event.preventDefault(); }}
            onCloseAutoFocus={event => {
              event.preventDefault();
              const trigger = source.current;
              (trigger?.isConnected ? trigger : methodsHeading.current)?.focus({ preventScroll: true });
              source.current = null;
            }}>
            <DialogHeader>
              <DialogTitle>{methodTitles[panel]}</DialogTitle>
              <DialogDescription>{methodDescriptions[panel]}</DialogDescription>
            </DialogHeader>
            {operationError && <p role="alert" className={errorClass}>{operationError}</p>}
            {panel === "password" && (
              <form onSubmit={change} className="space-y-3">
                {passwordFields.map(([field, label, autoComplete]) => {
                  const props = { id: `security-${field}`, fieldName: label.toLowerCase(), autoComplete, required: true, className: fieldClass,
                    value: passwords[field], onChange: (event: React.ChangeEvent<HTMLInputElement>) => setPasswords(previous => ({ ...previous, [field]: event.target.value })) };
                  return <div className="space-y-1.5" key={field}>
                    <Label htmlFor={props.id}>{label}</Label>
                    {field === "currentPassword" ? <PasswordInput {...props} />
                      : field === "newPassword" ? <NewPasswordInput {...props} submitted={passwordSubmitted} />
                      : <ConfirmPasswordInput {...props} submitted={passwordSubmitted} password={passwords.newPassword} />}
                  </div>;
                })}
                <Button type="submit" disabled={busy} className={`w-full ${primaryClass}`}>{busy ? "Updating..." : "Update Password"}</Button>
              </form>
            )}
            {panel === "setup" && (
              <Button className={primaryClass} disabled={busy} onClick={() => void runMethodAction(async () => {
                const result = await api<{ message: string }>("/auth/request-password-setup", { method: "POST", body: "{}" });
                setNotice(result.message);
                closePanel();
              })}>{busy ? "Requesting link..." : "Send password setup link"}</Button>
            )}
            {panel === "connect" && (
              <GoogleSignIn linking onBusyChange={setGoogleBusy} onLinked={() => {
                setGoogleBusy(false);
                setNotice("Google linked. Your existing account and history are preserved.");
                closePanel();
                void loadMethods();
              }} />
            )}
            {panel === "manage" && (methods?.hasPassword ? (
              <form className="space-y-3" onSubmit={event => {
                event.preventDefault();
                const token = localStorage.getItem("knoxite_token");
                void runMethodAction(async () => {
                  await api("/auth/google/link", {
                    method: "DELETE", body: JSON.stringify({ currentPassword: unlinkPassword }),
                  });
                  if (clearConfirmedSession(token)) navigate("/login", { replace: true });
                });
              }}>
                <div className="space-y-1.5">
                  <Label htmlFor="security-unlink-password">Current password to unlink Google</Label>
                  <PasswordInput id="security-unlink-password" autoComplete="current-password" className={fieldClass}
                    required value={unlinkPassword} onChange={event => setUnlinkPassword(event.target.value)} />
                </div>
                <Button type="submit" variant="outline" disabled={busy} className="h-auto min-h-10 whitespace-normal">
                  {busy ? "Disconnecting..." : "Unlink Google and sign out"}
                </Button>
              </form>
            ) : <p className="text-sm">Set up a Knoxite password before disconnecting Google.</p>)}
          </DialogContent>}
        </Dialog>

        {user?.role === "USER" && (
          <section id="notification-settings" className={`scroll-mt-24 ${sectionClass}`} aria-labelledby="security-notifications">
            <h2 id="security-notifications" className="flex items-center gap-2.5 text-base font-bold sm:text-lg">
              <Bell className="size-4 text-blue-600 dark:text-blue-400" aria-hidden="true" /> Notification settings
            </h2>
            <div className="flex items-center justify-between gap-3">
              <Label htmlFor="security-notification-sound" className="min-h-10 grow cursor-pointer">Notification sound</Label>
              <Switch id="security-notification-sound" checked={sound} onCheckedChange={toggleSound}
                className="data-[state=checked]:bg-blue-600 dark:data-[state=unchecked]:bg-slate-700" />
            </div>
          </section>
        )}

        <section className={sectionClass} aria-labelledby="active-sessions">
          <h2 id="active-sessions" className="flex items-center gap-2.5 text-base font-bold sm:text-lg">
            <MonitorSmartphone className="size-4 text-blue-600 dark:text-blue-400" aria-hidden="true" /> Active sessions
          </h2>
          {sessionsError ? <div className="space-y-2"><p role="alert" className={errorClass}>{sessionsError}</p><Button variant="outline" onClick={() => void loadSessions()}>Retry active sessions</Button></div> :
            !sessions && <LoadingContent layout="rows" label="Loading active sessions..." />}
          {sessions?.length === 0 && <p className="text-sm text-slate-600 dark:text-slate-300">No active sessions to display.</p>}
          {!!listedSessions?.length && (
            <ul className="divide-y divide-slate-100 dark:divide-slate-800">
              {listedSessions.map(session => (
                <li key={session.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 py-3 first:pt-0 last:pb-0">
                  <div className="min-w-0 space-y-1">
                    <p className="text-sm font-semibold">{deviceLabel(session.userAgent)}</p>
                    <p className="flex flex-wrap gap-x-3 gap-y-0.5 text-xs text-slate-600 dark:text-slate-300">
                      <span>Signed in <time dateTime={session.createdAt}>{formatSessionTime(session.createdAt)}</time></span>
                      <span>Expires <time dateTime={session.expiresAt}>{formatSessionTime(session.expiresAt)}</time></span>
                    </p>
                  </div>
                  {session.current && <span className="rounded-full bg-emerald-50 px-2.5 py-1 text-xs font-semibold text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-200">Current session</span>}
                </li>
              ))}
            </ul>
          )}
        </section>

        {user?.role === "USER" && <AccountDeletion key={user.id} className={sectionClass} />}
        </div>
        {administrator && user.email.endsWith("@knoxite.admin") && <AdminRecoverySettings />}
      </div>
    </>;
  return administrator ? <AdminShell title="Account Security">{content}</AdminShell> :
    <main className="knoxite-surface min-h-screen pt-4 pb-12 font-sans text-slate-900 dark:text-slate-100">{content}</main>;
}
