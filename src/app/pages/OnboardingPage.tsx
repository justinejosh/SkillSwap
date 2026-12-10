import { useCallback } from "react";
import { useNavigate } from "react-router";
import { useVerifiedUser } from "@/app/components/AuthGuard";
import { KnoxiteLogo } from "@/app/components/KnoxiteLogo";
import { SkillOnboardingContent } from "@/app/components/SkillOnboardingDialog";

export default function OnboardingPage() {
  const navigate = useNavigate();
  const user = useVerifiedUser();

  const handleComplete = useCallback(() => {
    navigate("/dashboard", { replace: true });
  }, [navigate]);

  return (
    <main className="min-h-dvh flex flex-col items-center justify-center bg-slate-50 px-4 py-8 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
      <div className="w-full max-w-2xl space-y-5">
        <div className="flex items-center justify-center gap-2.5">
          <KnoxiteLogo className="size-8" />
          <span className="text-xl font-black tracking-tight text-slate-900 dark:text-white">
            Knoxite
          </span>
        </div>

        <section
          aria-label="Skill onboarding"
          className="rounded-2xl border border-slate-200 bg-white p-4 sm:p-8 dark:border-slate-800 dark:bg-slate-900"
        >
          <SkillOnboardingContent
            active
            user={user ?? undefined}
            userName={user?.name}
            onComplete={handleComplete}
          />
        </section>
      </div>
    </main>
  );
}
