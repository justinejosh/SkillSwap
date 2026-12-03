import { PasswordInput } from "@/app/components/PasswordInput";
import { AccountSuspensionNotice } from "@/app/components/AccountSuspensionNotice";
import { suspensionNotice, type SuspensionNotice } from "@/app/lib/suspensionNotice";
import { saveSession } from "@/app/lib/session";
import { api } from "@/app/lib/api";
import GoogleSignIn from "@/app/components/GoogleSignIn";
import { useState, useEffect, useRef } from "react";
import { useNavigate } from "react-router";
import { Button } from "@/app/components/ui/button";
import { Input } from "@/app/components/ui/input";
import { Label } from "@/app/components/ui/label";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
} from "@/app/components/ui/card";
import { Loader2 } from "lucide-react";
import { API_BASE_URL } from "@/config";

export default function LoginPage() {
  const navigate = useNavigate();
  const [suspension, setSuspension] = useState<SuspensionNotice | null>(null);
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [googleOnboarding, setGoogleOnboarding] = useState(false);
  const [notice, setNotice] = useState("");
  const [verificationBusy, setVerificationBusy] = useState(false);
  const [deliveryAvailable, setDeliveryAvailable] = useState<boolean | null>(
    null,
  );
  const signInForm = useRef<HTMLFormElement>(null);
  const submitting = useRef(false);
  const [retryUntil, setRetryUntil] = useState(0);
  const [clock, setClock] = useState(Date.now);
  const retrySeconds = Math.max(0, Math.ceil((retryUntil - clock) / 1000));
  const retryLabel = `${Math.floor(retrySeconds / 60)}:${String(retrySeconds % 60).padStart(2, "0")}`;

  useEffect(() => {
    if (!retryUntil) return;
    const tick = () => {
      const now = Date.now();
      setClock(now);
      if (now >= retryUntil) setRetryUntil(0);
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [retryUntil]);

  useEffect(() => {
    let active = true;
    api<{ emailDeliveryAvailable: boolean }>("/auth/recovery-options")
      .then((result) => {
        if (active) setDeliveryAvailable(result.emailDeliveryAvailable);
      })
      .catch(() => {
        /* Individual actions still show request failures. */
      });
    return () => {
      active = false;
    };
  }, []);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (submitting.current || retryUntil > Date.now()) return;
    submitting.current = true;
    setError("");
    setNotice("");
    setIsLoading(true);

    try {
      const response = await fetch(`${API_BASE_URL}/auth/login`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "bypass-tunnel-reminder": "true",
        },
        body: JSON.stringify({ email, password }),
      });

      const data = await response.json();

      if (!response.ok) {
        const notice = response.status === 403 ? suspensionNotice(data.details) : null;
        if (notice) {
          setPassword("");
          setSuspension(notice);
          return;
        }
        if (response.status === 429) {
          const seconds = Number(
            data.details?.retryAfterSeconds ?? response.headers.get("Retry-After"),
          );
          if (Number.isFinite(seconds) && seconds > 0) {
            const now = Date.now();
            setClock(now);
            setRetryUntil(now + Math.ceil(seconds) * 1000);
            return;
          }
        }
        throw new Error(data.error || "Failed to login. Please try again.");
      }

      navigate(saveSession(data));
    } catch (err: any) {
      setError(err.message);
    } finally {
      submitting.current = false;
      setIsLoading(false);
    }
  };

  if (suspension)
    return (
      <AccountSuspensionNotice
        notice={suspension}
        onBack={() => {
          setSuspension(null);
          setError("");
        }}
      />
    );

  const fieldClasses =
    "h-12 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100";

  const labelClasses =
    "text-xs uppercase tracking-wider font-semibold text-slate-900 dark:text-slate-100";

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] dark:bg-slate-950 p-6 relative">
      <div className="w-full max-w-md sm:max-w-lg">
        <Card className="shadow-lg shadow-slate-900/5 border-slate-200/90 bg-white dark:border-slate-800 dark:bg-slate-900 rounded-3xl overflow-hidden">
          <CardHeader className="space-y-3 pt-8 pb-4 text-center">
            <button
              type="button"
              onClick={() => navigate("/")}
              aria-label="Back to Knoxite home"
              className="mx-auto inline-flex items-center gap-2 group cursor-pointer"
            >
              <div className="size-8 bg-blue-600 rounded-xl flex items-center justify-center text-white font-black text-base shadow-xs shadow-blue-600/20 group-hover:bg-blue-700 transition-colors">
                K
              </div>
            </button>

            <CardTitle className="text-3xl sm:text-4xl font-black text-slate-900 dark:text-slate-100 tracking-tight">
              Sign in
            </CardTitle>
          </CardHeader>

          <CardContent className="sm:px-8 sm:pb-8 space-y-5">
            {!googleOnboarding && (
              <form
                ref={signInForm}
                onSubmit={handleSubmit}
                className="min-w-0 w-full space-y-4 rounded-2xl dark:bg-slate-950 dark:p-4"
              >
                {(error || retrySeconds > 0) && (
                  <div
                    role="alert"
                    className="p-3 text-xs font-semibold text-red-700 bg-red-50 border border-red-100 rounded-xl text-center dark:border-red-900 dark:bg-red-950 dark:text-red-300"
                  >
                    {retrySeconds > 0 ? (
                      <>
                        Too many unsuccessful sign-in attempts.{" "}
                        <span aria-live="off">Try again in {retryLabel}.</span>
                      </>
                    ) : (
                      error
                    )}
                  </div>
                )}

                {notice && (
                  <p
                    role="status"
                    className="p-3 text-xs font-medium text-blue-900 bg-blue-50 border border-blue-100 rounded-xl text-center dark:border-blue-900 dark:bg-blue-950 dark:text-blue-200"
                  >
                    {notice}
                  </p>
                )}

                {deliveryAvailable === false && (
                  <p className="p-3 text-xs text-amber-900 bg-amber-50 border border-amber-200/80 rounded-xl leading-relaxed dark:border-amber-900/60 dark:bg-amber-950/60 dark:text-amber-200">
                    Email delivery is unavailable. Verification links and
                    emailed password resets cannot be sent. Contact your Knoxite
                    administrator for help.
                  </p>
                )}

                <div className="space-y-1.5">
                  <Label htmlFor="email" className={labelClasses}>
                    Email Address
                  </Label>
                  <Input
                    id="email"
                    name="email"
                    type="email"
                    autoComplete="username"
                    placeholder="e.g. jbestrada1234lag@student.fatima.edu.ph"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className={fieldClasses}
                  />
                </div>

                <div className="space-y-1.5">
                  <div className="flex items-center justify-between">
                    <Label htmlFor="password" className={labelClasses}>
                      Password
                    </Label>
                    <button
                      type="button"
                      className="text-xs text-blue-600 hover:text-blue-700 font-semibold hover:underline transition-colors"
                      onClick={() =>
                        navigate("/recover-account", { state: { email } })
                      }
                    >
                      Forgot password?
                    </button>
                  </div>
                  <PasswordInput
                    id="password"
                    autoComplete="current-password"
                    placeholder="Enter your password"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    className={fieldClasses}
                  />
                </div>

                <Button
                  type="submit"
                  disabled={isLoading || retrySeconds > 0}
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white h-12 rounded-xl shadow-md shadow-blue-600/20 dark:shadow-none mt-2 text-base font-bold transition-all active:scale-[0.98]"
                >
                  {isLoading ? (
                    <div className="flex items-center gap-2">
                      <Loader2 className="animate-spin size-5" />
                      <span>Signing in...</span>
                    </div>
                  ) : retrySeconds > 0 ? (
                    `Try again in ${retryLabel}`
                  ) : (
                    "Sign in"
                  )}
                </Button>
              </form>
            )}

            {!googleOnboarding && (
              <div className="relative flex items-center py-1">
                <div className="w-full border-t border-slate-200 dark:border-slate-800" />
                <span className="px-3 text-xs font-medium uppercase tracking-wider text-slate-400 bg-white dark:bg-slate-900">
                  or
                </span>
                <div className="w-full border-t border-slate-200 dark:border-slate-800" />
              </div>
            )}

            <GoogleSignIn
              onSuspended={(notice) => {
                setPassword("");
                setSuspension(notice);
              }}
              onOnboardingChange={setGoogleOnboarding}
            />

            {!googleOnboarding && (
              <div className="text-center">
                <button
                  type="button"
                  className="text-xs text-blue-600 hover:text-blue-700 font-semibold hover:underline disabled:text-slate-400 disabled:no-underline transition-colors"
                  disabled={verificationBusy || deliveryAvailable === false}
                  onClick={async () => {
                    const input = signInForm.current?.elements.namedItem(
                      "email",
                    ) as HTMLInputElement | null;
                    if (!input?.reportValidity()) return;
                    setError("");
                    setNotice("");
                    setVerificationBusy(true);
                    try {
                      const result = await api("/auth/request-verification", {
                        method: "POST",
                        body: JSON.stringify({ email }),
                      });
                      setNotice(result.message);
                    } catch (e: any) {
                      setError(e.message);
                    } finally {
                      setVerificationBusy(false);
                    }
                  }}
                >
                  {verificationBusy
                    ? "Requesting verification..."
                    : "Request institutional email verification"}
                </button>
              </div>
            )}

            <div className="pt-2 text-center space-y-2">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Don't have an account?{" "}
                <button
                  onClick={() => navigate("/signup")}
                  className="text-blue-600 font-semibold hover:underline"
                >
                  Sign up
                </button>
              </p>

              <p className="text-xs">
                <button
                  onClick={() => navigate("/")}
                  className="text-slate-500 hover:text-blue-600 font-medium hover:underline transition-colors"
                >
                  Back to Home
                </button>
              </p>
            </div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}