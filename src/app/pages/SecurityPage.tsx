import { FormEvent, useEffect, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { ArrowLeft, Bell, KeyRound, MonitorSmartphone } from "lucide-react";
import { AccountDeletion } from "@/app/components/AccountDeletion";
import { KnoxiteLogo } from "@/app/components/KnoxiteLogo";
import { PasswordInput } from "@/app/components/PasswordInput";
import { Button } from "@/app/components/ui/button";
import { Label } from "@/app/components/ui/label";
import { Switch } from "@/app/components/ui/switch";
import GoogleSignIn from "@/app/components/GoogleSignIn";
import { useStudentNotices } from "@/app/components/StudentNotifications";
import { useVerifiedUser } from "@/app/components/AuthGuard";
import { api } from "@/app/lib/api";
import { passwordGuidance, passwordPolicyError } from "@/app/lib/passwordPolicy";

const panelClass = "space-y-4 rounded-3xl border border-slate-200/90 bg-white p-5 shadow-xs sm:p-6 dark:border-slate-800 dark:bg-slate-900";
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

export default function SecurityPage() {
  const navigate = useNavigate();
  const fromDashboard = useLocation().state?.fromDashboard === true;
  const { sound, toggleSound } = useStudentNotices();
  const user = useVerifiedUser();
  const [sessions, setSessions] = useState<Session[] | null>();
  const listedSessions = sessions && [...sessions].sort((a, b) => Number(b.current) - Number(a.current));
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [methods, setMethods] = useState({
    hasPassword: true,
    email: "",
    googleEnabled: false,
    googleLinked: false,
  });
  const [notice, setNotice] = useState("");
  const [unlinkPassword, setUnlinkPassword] = useState("");
  const [passwords, setPasswords] = useState({ currentPassword: "", newPassword: "", confirm: "" });

  async function loadMethods() {
    const value = await api<typeof methods>("/auth/methods");
    if (typeof value.hasPassword === "boolean") setMethods(value);
  }

  useEffect(() => {
    void loadMethods().catch(() => {
      /* Existing password UI remains usable if the API is unavailable. */
    });
    api<Session[]>("/auth/sessions")
      .then(setSessions)
      .catch(error => { setSessions(null); setError(error.message); });
  }, []);

  async function change(event: FormEvent) {
    event.preventDefault();
    setError("");
    if (passwords.newPassword !== passwords.confirm) {
      setError("New passwords do not match.");
      return;
    }
    const policyError = passwordPolicyError(passwords.newPassword);
    if (policyError) {
      setError(policyError);
      return;
    }
    setBusy(true);
    try {
      await api("/auth/password", {
        method: "POST",
        body: JSON.stringify({ currentPassword: passwords.currentPassword, newPassword: passwords.newPassword }),
      });
      localStorage.removeItem("knoxite_token");
      localStorage.removeItem("knoxite_user");
      navigate("/login");
    } catch (error: any) {
      setError(error.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="knoxite-surface min-h-screen pt-4 pb-12 font-sans text-slate-900 dark:text-slate-100">
      <div className="sticky top-4 z-30 px-4 sm:px-6">
        <header className="knoxite-student-header mx-auto max-w-2xl">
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
      </div>

      <div className="mx-auto w-full max-w-2xl space-y-4 px-4 pt-5 sm:px-6">
        {error && <p role="alert" className="rounded-xl border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-300">{error}</p>}
        {notice && <p role="status" className="rounded-xl border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900 dark:border-blue-900 dark:bg-blue-950/60 dark:text-blue-200">{notice}</p>}

        {methods.hasPassword && (
          <form onSubmit={change} className={panelClass} aria-labelledby="change-password">
            <h2 id="change-password" className="flex items-center gap-2.5 text-base font-bold sm:text-lg">
              <KeyRound className="size-4 text-blue-600 dark:text-blue-400" aria-hidden="true" /> Change password
            </h2>
            {passwordFields.map(([field, label, autoComplete]) => (
              <div className="space-y-1.5" key={field}>
                <Label htmlFor={`security-${field}`}>{label}</Label>
                <PasswordInput id={`security-${field}`} fieldName={label.toLowerCase()} autoComplete={autoComplete}
                  required minLength={field === "currentPassword" ? undefined : 12}
                  aria-describedby={field === "currentPassword" ? undefined : "security-password-policy"} className={fieldClass}
                  value={passwords[field]} onChange={event => setPasswords(previous => ({ ...previous, [field]: event.target.value }))} />
              </div>
            ))}
            <p id="security-password-policy" className="text-xs leading-relaxed text-slate-600 dark:text-slate-300">
              {passwordGuidance} Changing your password revokes all active sessions.
            </p>
            <Button type="submit" disabled={busy} className={`h-10 w-full rounded-xl font-bold ${primaryClass}`}>
              {busy ? "Updating..." : "Update Password"}
            </Button>
          </form>
        )}

        {methods.googleEnabled && (
          <section className={panelClass}>
            <h2 className="text-base font-bold sm:text-lg">Google sign-in</h2>
            {methods.googleLinked ? (
              <div className="space-y-3 text-sm">
                <p>Your institutional Google identity is linked to this account.</p>
                {methods.hasPassword ? (
                  <form className="space-y-3" onSubmit={async event => {
                    event.preventDefault();
                    setBusy(true);
                    setError("");
                    try {
                      await api("/auth/google/link", {
                        method: "DELETE", body: JSON.stringify({ currentPassword: unlinkPassword }),
                      });
                      localStorage.removeItem("knoxite_token");
                      localStorage.removeItem("knoxite_user");
                      navigate("/login");
                    } catch (error: any) {
                      setError(error.message);
                    } finally {
                      setUnlinkPassword("");
                      setBusy(false);
                    }
                  }}>
                    <div className="space-y-1.5">
                      <Label htmlFor="security-unlink-password">Current password to unlink Google</Label>
                      <PasswordInput id="security-unlink-password" autoComplete="current-password" className={fieldClass}
                        required value={unlinkPassword} onChange={event => setUnlinkPassword(event.target.value)} />
                    </div>
                    <Button type="submit" variant="outline" disabled={busy} className="h-auto min-h-10 whitespace-normal rounded-xl">
                      Unlink Google and sign out
                    </Button>
                  </form>
                ) : <p>Set up your email/password fallback before unlinking Google.</p>}
              </div>
            ) : (
              <GoogleSignIn linking onLinked={() => {
                setNotice("Google linked. Your existing account and history are preserved.");
                void loadMethods();
              }} />
            )}
          </section>
        )}
        {!methods.hasPassword && (
          <section className={panelClass}>
            <h2 className="text-base font-bold sm:text-lg">Set up email/password fallback</h2>
            <p className="text-sm text-slate-600 dark:text-slate-300">
              Use an institutional email link to set your Knoxite password.
            </p>
            <Button type="button" className={`rounded-xl ${primaryClass}`} disabled={busy} onClick={async () => {
              setBusy(true);
              setError("");
              setNotice("");
              try {
                const result = await api<{ message: string }>("/auth/request-password-reset", {
                  method: "POST", body: JSON.stringify({ email: methods.email }),
                });
                setNotice(result.message);
              } catch (error: any) {
                setError(error.message);
              } finally {
                setBusy(false);
              }
            }}>Send password setup link</Button>
          </section>
        )}

        {user?.role === "USER" && (
          <section id="notification-settings" className={`scroll-mt-24 ${panelClass}`} aria-labelledby="security-notifications">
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

        <section className={panelClass} aria-labelledby="active-sessions">
          <h2 id="active-sessions" className="flex items-center gap-2.5 text-base font-bold sm:text-lg">
            <MonitorSmartphone className="size-4 text-blue-600 dark:text-blue-400" aria-hidden="true" /> Active sessions
          </h2>
          {sessions === undefined && <p role="status" className="text-sm text-slate-600 dark:text-slate-300">Loading active sessions...</p>}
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

        {user?.role === "USER" && <AccountDeletion key={user.id} />}
      </div>
    </main>
  );
}
