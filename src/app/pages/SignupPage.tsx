import { PasswordInput } from "@/app/components/PasswordInput";
import { AccountSuspensionNotice } from "@/app/components/AccountSuspensionNotice";
import { type SuspensionNotice } from "@/app/lib/suspensionNotice";
import { api } from "@/app/lib/api";
import LegalNoticeDialog, { type LegalDocument } from "@/app/components/LegalNoticeDialog";
import GoogleSignIn from "@/app/components/GoogleSignIn";
import { useState, useEffect, useCallback, useRef } from "react";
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

export default function SignupPage() {
  const [suspension, setSuspension] = useState<SuspensionNotice | null>(null);
  const navigate = useNavigate();
  const [programId, setProgramId] = useState("");
  const [yearLevelId, setYearLevelId] = useState("");
  const [options, setOptions] = useState<{
    programs: any[];
    yearLevels: any[];
    registrationPolicy?: { available: boolean; noticeVersion: string | null; approved: boolean };
  }>({ programs: [], yearLevels: [] });
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");

  // Terms and UI States
  const [agreedToTerms, setAgreedToTerms] = useState(false);
  const [legalDocument, setLegalDocument] = useState<LegalDocument | null>(null);
  const [error, setError] = useState("");
  const [createdMessage, setCreatedMessage] = useState("");
  const [isLoading, setIsLoading] = useState(false);
  const [googleOnboarding, setGoogleOnboarding] = useState(false);
  const [optionsLoading, setOptionsLoading] = useState(true);
  const [optionsError, setOptionsError] = useState("");
  const optionsRequest = useRef<AbortController | null>(null);

  const loadAcademicOptions = useCallback(async () => {
    optionsRequest.current?.abort();
    const controller = new AbortController();
    optionsRequest.current = controller;
    setOptionsLoading(true);
    setOptionsError("");
    try {
      const result = await api<{
        programs: any[];
        yearLevels: any[];
        registrationPolicy?: { available: boolean; noticeVersion: string | null; approved: boolean };
      }>("/auth/academic-options", { signal: controller.signal });
      if (
        !Array.isArray(result.programs) ||
        !Array.isArray(result.yearLevels) ||
        !result.programs.length ||
        !result.yearLevels.length
      )
        throw new Error(
          "College programs and year levels have not been configured yet. Please contact the Knoxite administrator.",
        );
      if (!controller.signal.aborted) setOptions(result);
    } catch (e: any) {
      if (!controller.signal.aborted) {
        setOptions({ programs: [], yearLevels: [] });
        setProgramId("");
        setYearLevelId("");
        setOptionsError(
          e instanceof TypeError
            ? "Unable to load college programs and year levels. Check your connection and try again."
            : e.message,
        );
      }
    } finally {
      if (!controller.signal.aborted) setOptionsLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAcademicOptions();
    return () => optionsRequest.current?.abort();
  }, [loadAcademicOptions]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isLoading) return;
    setError("");

    if (optionsLoading || optionsError || !options.programs.length) return;

    if (!agreedToTerms) {
      setError(
        "To continue, you must agree to the Terms of Service & Privacy Policy.",
      );
      const termsEl = document.getElementById(
        "terms",
      ) as HTMLInputElement | null;
      termsEl?.reportValidity();
      return;
    }

    if (!programId || !yearLevelId) {
      setError("Choose your college program and year level.");
      return;
    }
    if (password !== confirmPassword) {
      setError("Passwords do not match!");
      return;
    }

    if (password.length < 12) {
      setError("Password must be at least 12 characters long.");
      return;
    }

    setIsLoading(true);

    try {
      const response = await fetch(`${API_BASE_URL}/auth/register`, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          "bypass-tunnel-reminder": "true",
        },
        body: JSON.stringify({
          name,
          email,
          password,
          programId,
          yearLevelId,
          termsAccepted: agreedToTerms,
          noticeVersion: options.registrationPolicy?.noticeVersion,
        }),
      });

      const data = await response.json();

      if (!response.ok) {
        throw new Error(data.error || "Registration failed.");
      }

      setCreatedMessage(
        data.message ||
          "Your account was created. Sign in to request an institutional email verification link.",
      );
    } catch (err: any) {
      setError(err.message);
    } finally {
      setIsLoading(false);
    }
  };

  if (createdMessage)
    return (
      <main className="min-h-dvh bg-[#F8FAFC] flex items-center justify-center p-4 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
        <Card className="w-full max-w-md rounded-3xl border-slate-200/90 shadow-lg shadow-slate-900/5">
          <CardHeader>
            <CardTitle className="text-slate-900 dark:text-slate-100">
              Account created
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-5">
            <p role="status" className="text-sm leading-relaxed text-slate-700 dark:text-slate-200">
              {createdMessage}
            </p>
            <p className="text-sm text-slate-500 dark:text-slate-400">
              Email ownership must be verified before you can sign in. If you
              need another link, request it on the sign-in page.
            </p>
            <Button
              className="h-12 w-full rounded-xl bg-blue-600 text-white font-semibold hover:bg-blue-700"
              onClick={() => navigate("/login")}
            >
              Continue to Sign In
            </Button>
          </CardContent>
        </Card>
      </main>
    );

  if (suspension)
    return (
      <AccountSuspensionNotice
        notice={suspension}
        onBack={() => {
          setSuspension(null);
          navigate("/login");
        }}
      />
    );

  const fieldClasses =
    "h-12 w-full min-w-0 rounded-xl border border-slate-200 bg-white px-3.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-blue-600 focus:outline-none focus:ring-2 focus:ring-blue-600/15 dark:border-slate-800 dark:bg-slate-900 dark:text-slate-100";

  const labelClasses =
    "text-xs uppercase tracking-wider font-semibold text-slate-900 dark:text-slate-100";

  return (
    <div className="min-h-screen flex items-center justify-center bg-[#F8FAFC] dark:bg-slate-950 p-6 relative">
      <div className="w-full max-w-md sm:max-w-xl">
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
              Sign up
            </CardTitle>
          </CardHeader>

          <CardContent className="sm:px-8 sm:pb-8 space-y-5">
            {!googleOnboarding && (
              <form
                noValidate
                onSubmit={handleSubmit}
                className="min-w-0 w-full space-y-4 rounded-2xl dark:bg-slate-950 dark:p-4"
              >
                {optionsLoading && (
                  <p role="status" className="text-sm text-slate-500">
                    Loading college programs and year levels...
                  </p>
                )}
                {optionsError && (
                  <div
                    role="alert"
                    className="space-y-2 rounded-xl border border-red-200 bg-red-50 p-3 text-sm text-red-700"
                  >
                    <p>{optionsError}</p>
                    <Button
                      type="button"
                      variant="outline"
                      onClick={() => void loadAcademicOptions()}
                    >
                      Retry Academic Options
                    </Button>
                  </div>
                )}
                {error && (
                  <div
                    role="alert"
                    className="p-3 text-xs font-semibold text-red-700 bg-red-50 border border-red-100 rounded-xl text-center dark:border-red-900 dark:bg-red-950 dark:text-red-300"
                  >
                    {error}
                  </div>
                )}

                <div className="space-y-1.5">
                  <Label htmlFor="name" className={labelClasses}>
                    Full Name
                  </Label>
                  <Input
                    id="name"
                    type="text"
                    placeholder="e.g. Justine Jan Bolo Estrada"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    required
                    className={fieldClasses}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="email" className={labelClasses}>
                    Email Address
                  </Label>
                  <Input
                    id="email"
                    type="email"
                    placeholder="e.g. jbestrada1234lag@student.fatima.edu.ph"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    required
                    className={fieldClasses}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="password" className={labelClasses}>
                    Password
                  </Label>
                  <PasswordInput
                    id="password"
                    autoComplete="new-password"
                    placeholder="At least 12 characters"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    required
                    className={fieldClasses}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="confirmPassword" className={labelClasses}>
                    Confirm Password
                  </Label>
                  <PasswordInput
                    id="confirmPassword"
                    fieldName="confirm password"
                    autoComplete="new-password"
                    placeholder="Repeat your password"
                    value={confirmPassword}
                    onChange={(e) => setConfirmPassword(e.target.value)}
                    required
                    className={fieldClasses}
                  />
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="signup-program" className={labelClasses}>
                    College program
                  </Label>
                  <select
                    required
                    id="signup-program"
                    disabled={
                      optionsLoading ||
                      !options.registrationPolicy?.available ||
                      !!optionsError ||
                      !options.programs.length
                    }
                    value={programId}
                    onChange={(e) => {
                      setProgramId(e.target.value);
                      setYearLevelId("");
                    }}
                    className={`${fieldClasses} disabled:bg-slate-50 disabled:text-slate-400`}
                  >
                    <option value="">Choose your program</option>
                    {options.programs.map((program) => (
                      <option key={program.id} value={program.id}>
                        {program.label}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="space-y-1.5">
                  <Label htmlFor="signup-year" className={labelClasses}>
                    Year level
                  </Label>
                  <select
                    required
                    id="signup-year"
                    disabled={optionsLoading || !!optionsError || !programId}
                    value={yearLevelId}
                    onChange={(e) => setYearLevelId(e.target.value)}
                    className={`${fieldClasses} disabled:bg-slate-50 disabled:text-slate-400`}
                  >
                    <option value="">Choose your year level</option>
                    {(
                      options.programs.find((p) => p.id === programId)
                        ?.yearLevels || []
                    ).map((year: any) => (
                      <option key={year.id} value={year.id}>
                        {year.name}
                      </option>
                    ))}
                  </select>
                </div>

                <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                  Use your institutional email. Campus eligibility follows the
                  configured Santa Rosa email rule and email ownership
                  verification.
                </p>

                {/* Terms of Service & Privacy Policy Checkbox */}
                <div className="flex items-start gap-2.5 pt-1">
                  <input
                    type="checkbox"
                    id="terms"
                    checked={agreedToTerms}
                    onChange={(e) => {
                      const isChecked = e.target.checked;
                      setAgreedToTerms(isChecked);
                      if (isChecked) setError("");
                    }}
                    required
                    className="mt-1 size-4 shrink-0 rounded border-slate-300 text-blue-600 focus:ring-blue-500 cursor-pointer accent-blue-600"
                  />
                  <label
                    htmlFor="terms"
                    className="text-xs text-slate-600 dark:text-slate-300 leading-snug cursor-pointer select-none"
                  >
                    I agree to the{" "}
                    <button
                      type="button"
                      onClick={() => setLegalDocument("summary")}
                      className="text-blue-600 dark:text-blue-400 font-semibold underline hover:text-blue-700 dark:hover:text-blue-300"
                    >
                      Terms of Service
                    </button>{" "}
                    and{" "}
                    <button
                      type="button"
                      onClick={() => setLegalDocument("account")}
                      className="text-blue-600 dark:text-blue-400 font-semibold underline hover:text-blue-700 dark:hover:text-blue-300"
                    >
                      Privacy Policy
                    </button>
                  </label>
                </div>

                <p className="text-xs text-slate-500 dark:text-slate-400">
                  {options.registrationPolicy?.available
                    ? `Notice: ${options.registrationPolicy.noticeVersion}${options.registrationPolicy.approved ? "" : " — development draft; not approved for real student registration"}`
                    : "New registration is unavailable until the reviewed notice and consent storage are configured. Existing accounts can still sign in."}
                </p>

                <Button
                  type="submit"
                  disabled={
                    isLoading ||
                    optionsLoading ||
                    !options.registrationPolicy?.available ||
                    !!optionsError ||
                    !options.programs.length
                  }
                  className="w-full bg-blue-600 hover:bg-blue-700 text-white h-12 rounded-xl shadow-md shadow-blue-600/20 dark:shadow-none mt-2 text-base font-bold transition-all active:scale-[0.98]"
                >
                  {isLoading ? (
                    <div className="flex items-center gap-2">
                      <Loader2 className="animate-spin size-5" />
                      <span>Creating account...</span>
                    </div>
                  ) : (
                    "Create Account"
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
                setConfirmPassword("");
                setSuspension(notice);
              }}
              signup
              onOnboardingChange={setGoogleOnboarding}
            />

            <div className="pt-2 text-center space-y-2">
              <p className="text-sm text-slate-500 dark:text-slate-400">
                Already have an account?{" "}
                <button
                  onClick={() => navigate("/login")}
                  className="text-blue-600 font-semibold hover:underline"
                >
                  Sign in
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

      <LegalNoticeDialog
        document={legalDocument}
        onClose={() => setLegalDocument(null)}
      />
    </div>
  );
}