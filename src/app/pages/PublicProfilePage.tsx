import { KnoxiteLogo } from "@/app/components/KnoxiteLogo";
import { studentMessage, unrankedExplanation } from "@/app/lib/studentCopy";
import { ReciprocalExchange } from "@/app/components/ReciprocalExchange";
import type { PeerMatch } from "@/app/components/MatchCard";
import { useVerifiedUser } from "@/app/components/AuthGuard";
import { HelpGuideDialog } from "@/app/components/HelpGuideDialog";
import { Button } from "@/app/components/ui/button";
import { ArrowLeft, GraduationCap, Star, Repeat, Users } from "lucide-react";
import { LoadingContent } from "@/app/components/PageSkeleton";
import { useEffect, useState } from "react";
import { Link, useNavigate, useParams, useLocation } from "react-router";
import { api } from "@/app/lib/api";
import { currentAccountId } from "@/app/lib/theme";
import {
  AssessmentBadge,
  AssessmentTier,
} from "@/app/components/AssessmentBadge";

export interface PublicProfile {
  id: string;
  name: string;
  bio: string | null;
  avatarUrl: string | null;
  program: { id: string; label: string; code: string } | null;
  yearLevel: { id: string; name: string } | null;
  department: { id: string; name: string } | null;
  proposedDepartment?: { name: string } | null;
  offeredSkills: {
    id: string;
    name: string;
    category: string;
    tier: AssessmentTier;
  }[];
  wantedSkills: { id: string; name: string; category: string }[];
  metrics: {
    averageRating: number | null;
    ratingCount: number;
    uniqueRatingPartners?: number;
    completedSwaps: number | null;
  };
}

export function PortfolioContent({ profile }: { profile: PublicProfile }) {
  const academicParts = [
    profile.program?.label,
    profile.yearLevel?.name,
    profile.department?.name,
  ].filter(Boolean);

  return (
    <div className="space-y-7">
      {/* Profile Header */}
      <div className="flex flex-col sm:flex-row sm:items-start gap-4 sm:gap-5">
        {profile.avatarUrl ? (
          <img
            src={profile.avatarUrl}
            referrerPolicy="no-referrer"
            alt=""
            className="size-20 rounded-2xl object-cover ring-1 ring-slate-200 dark:ring-slate-700 shrink-0"
          />
        ) : (
          <span
            aria-hidden="true"
            className="flex size-20 shrink-0 items-center justify-center rounded-2xl bg-[#D1E8FC]/60 border border-[#BDE0FE] text-3xl font-black text-blue-700 dark:bg-blue-950/60 dark:border-blue-800/60 dark:text-blue-300"
          >
            {profile.name[0]}
          </span>
        )}

        <div className="min-w-0 flex-1 space-y-2.5">
          <div>
            <h1 className="break-words text-2xl font-black tracking-tight text-slate-900 dark:text-white">
              {profile.name}
            </h1>
            <p className="mt-1 whitespace-pre-wrap break-words text-sm leading-relaxed text-slate-600 dark:text-slate-300">
              {profile.bio || "No biography provided."}
            </p>
          </div>

          {/* Academic details include only a validated department */}
          {academicParts.length > 0 && (
            <div className="flex flex-wrap items-center gap-2 pt-0.5">
              {academicParts.map((item, idx) => (
                <span
                  key={idx}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200/90 bg-slate-50/90 px-2.5 py-1 text-xs font-semibold text-slate-700 dark:border-slate-800 dark:bg-slate-800/70 dark:text-slate-300"
                >
                  {idx === 0 && (
                    <GraduationCap
                      className="size-3.5 text-blue-600 dark:text-blue-400 shrink-0"
                      aria-hidden="true"
                    />
                  )}
                  {item}
                </span>
              ))}
            </div>
          )}
        </div>
      </div>

      {(!profile.department || !profile.program || !profile.yearLevel) && <details className="text-xs text-slate-600 dark:text-slate-300">
        <summary className="w-fit cursor-pointer rounded-lg py-1 font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:focus-visible:outline-blue-300">Academic information {profile.proposedDepartment && !profile.department ? "pending" : "unavailable"}</summary>
        <div className="space-y-1 pt-2">
          {!profile.department && profile.proposedDepartment && <p>Proposed college: {profile.proposedDepartment.name}. Campus confirmation is pending; this draft does not contribute to academic similarity in recommendation scores.</p>}
          {!profile.department && <p>Department unavailable. Academic similarity requires a validated program-to-department mapping.</p>}
          {!profile.program && <p>Program unavailable.</p>}
          {!profile.yearLevel && <p>Year level unavailable.</p>}
        </div>
      </details>}
      {/* Unified Pipe-Divided Stats Card */}
      <div
        className={`grid grid-cols-1 ${
          profile.metrics.uniqueRatingPartners !== undefined
            ? "sm:grid-cols-3"
            : "sm:grid-cols-2"
        } divide-y sm:divide-y-0 sm:divide-x divide-slate-200/90 dark:divide-slate-800 rounded-2xl border border-slate-200/90 bg-slate-50/75 dark:border-slate-800 dark:bg-slate-800/40`}
      >
        <div className="px-4 py-3.5 text-center sm:text-left">
          <div className="flex items-center justify-center sm:justify-start gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <Star className="size-3.5 text-amber-500" aria-hidden="true" />
            <span>Rating</span>
          </div>
          <p className="mt-1 text-base font-black text-slate-900 dark:text-white">
            {profile.metrics.averageRating === null ? (
              <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                No reviews yet
              </span>
            ) : (
              <>
                {profile.metrics.averageRating.toFixed(1)}
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  {" "}
                  / 5 ({profile.metrics.ratingCount}{" "}
                  {profile.metrics.ratingCount === 1 ? "review" : "reviews"})
                </span>
              </>
            )}
          </p>
        </div>

        <div className="px-4 py-3.5 text-center sm:text-left">
          <div className="flex items-center justify-center sm:justify-start gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
            <Repeat
              className="size-3.5 text-blue-600 dark:text-blue-400"
              aria-hidden="true"
            />
            <span>Swaps</span>
          </div>
          <p className="mt-1 text-base font-black text-slate-900 dark:text-white">
            {profile.metrics.completedSwaps === null ? (
              <span className="text-sm font-medium text-slate-500 dark:text-slate-400">
                Pending validation
              </span>
            ) : (
              <>
                {profile.metrics.completedSwaps}{" "}
                <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                  completed
                </span>
              </>
            )}
          </p>
        </div>

        {profile.metrics.uniqueRatingPartners !== undefined && (
          <div className="px-4 py-3.5 text-center sm:text-left">
            <div className="flex items-center justify-center sm:justify-start gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-500 dark:text-slate-400">
              <Users
                className="size-3.5 text-emerald-600 dark:text-emerald-400"
                aria-hidden="true"
              />
              <span>Partners</span>
            </div>
            <p className="mt-1 text-base font-black text-slate-900 dark:text-white">
              {profile.metrics.uniqueRatingPartners}{" "}
              <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
                {profile.metrics.uniqueRatingPartners === 1
                  ? "student"
                  : "students"}
              </span>
            </p>
          </div>
        )}
      </div>

      {/* Skills Offered */}
      <section aria-labelledby="teaching-heading">
        <h2
          id="teaching-heading"
          className="mb-3 text-base font-bold text-slate-900 dark:text-white"
        >
          Skills offered to teach ({profile.offeredSkills.length})
        </h2>
        {!profile.offeredSkills.length ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No teaching skills listed.
          </p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {profile.offeredSkills.map((skill) => (
              <li
                key={skill.id}
                className="rounded-2xl border border-[#BDE0FE] bg-[#D1E8FC]/55 p-4 hover:bg-[#D1E8FC]/80 dark:border-blue-800/60 dark:bg-blue-950/35 dark:hover:bg-blue-950/55 transition-colors space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center rounded-md border border-[#BDE0FE] bg-white/90 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-blue-800 dark:border-blue-800/60 dark:bg-slate-900/80 dark:text-blue-200">
                    {skill.category}
                  </span>
                  <AssessmentBadge tier={skill.tier} />
                </div>
                <p className="break-words text-base font-bold capitalize text-slate-900 dark:text-white">
                  {skill.name}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>

      {/* Skills Wanted */}
      <section aria-labelledby="learning-heading">
        <h2
          id="learning-heading"
          className="mb-3 text-base font-bold text-slate-900 dark:text-white"
        >
          Skills wanted to learn ({profile.wantedSkills.length})
        </h2>
        {!profile.wantedSkills.length ? (
          <p className="text-sm text-slate-500 dark:text-slate-400">
            No learning goals listed.
          </p>
        ) : (
          <ul className="grid gap-3 sm:grid-cols-2">
            {profile.wantedSkills.map((skill) => (
              <li
                key={skill.id}
                className="rounded-2xl border border-[#B7D29A] bg-[#CFE8B6]/55 p-4 hover:bg-[#CFE8B6]/80 dark:border-emerald-800/60 dark:bg-emerald-950/35 dark:hover:bg-emerald-950/55 transition-colors space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="inline-flex items-center rounded-md border border-[#B7D29A] bg-white/90 px-2 py-0.5 text-[11px] font-bold uppercase tracking-wider text-emerald-800 dark:border-emerald-800/60 dark:bg-slate-900/80 dark:text-emerald-200">
                    {skill.category}
                  </span>
                </div>
                <p className="break-words text-base font-bold capitalize text-slate-900 dark:text-white">
                  {skill.name}
                </p>
              </li>
            ))}
          </ul>
        )}
      </section>
      <HelpGuideDialog />
    </div>
  );
}

function ProfileMatchEvidence({ peer }: { peer: Pick<PeerMatch, "id" | "matchScore" | "matchDetails" | "matchingOfferedSkills" | "matchingWantedSkills"> }) {
  const detail = peer.matchDetails;
  return (
    <details data-match-evidence className="@container mb-4 text-xs text-slate-600 dark:text-slate-300">
          <summary className="w-fit cursor-pointer rounded-lg py-1 font-medium focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:focus-visible:outline-blue-300">Recommendation details</summary>
          <div className="space-y-3 pt-2">
        {!!peer.matchingOfferedSkills?.length && !!peer.matchingWantedSkills?.length && <ReciprocalExchange learn={peer.matchingOfferedSkills} teach={peer.matchingWantedSkills} />}
        {detail && <div className="space-y-2 text-xs leading-relaxed">
          {detail.uniqueRatingPartners === undefined ? <p>Number of rating partners unavailable</p> : <p>Peer feedback from {detail.uniqueRatingPartners} {detail.uniqueRatingPartners === 1 ? "swap partner" : "different swap partners"}</p>}
          <p>Peer rating: {detail.averageRating === null ? "No ratings from verified exchanges yet" : `${detail.averageRating.toFixed(1)}/5 (${detail.ratingCount} reviews)`}</p>
          <p>Exchange completion: {detail.completionRate === null ? "Not enough exchange history yet" : `${(detail.completionRate * 100).toFixed(1)}%`}</p>
          <p>Academic similarity: {detail.proximity.value === null ? "Unavailable" : `${Math.round(detail.proximity.value * 100)}%`}. {detail.proximity.reason}</p>
          {detail.uniqueRatingPartners === 1 && <p>Peer feedback comes from one swap partner so far. The score can change as more verified exchanges are recorded.</p>}
          {peer.matchScore === null && <div className="space-y-1"><p>{unrankedExplanation}</p>{detail.missing.length > 0 && <ul className="list-disc pl-4">{detail.missing.map(reason => <li key={reason}>{studentMessage(reason)}</li>)}</ul>}</div>}
        </div>}
        {!detail && <p>Recommendation details are currently unavailable.</p>}
          </div>
        </details>
  );
}

export default function PublicProfilePage() {
  const { userId } = useParams();
  const { state } = useLocation();
  const viewer = useVerifiedUser();
  const evidence = viewer && state?.matchViewer === viewer.id ? state.matchEvidence : null;
  const navigate = useNavigate();
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [error, setError] = useState("");

  const handleBack = () => {
    const hasInAppHistory =
      typeof window !== "undefined" &&
      ((window.history.state && window.history.state.idx > 0) ||
        (document.referrer &&
          new URL(document.referrer).origin === window.location.origin));

    if (hasInAppHistory) {
      navigate(-1);
    } else {
      navigate("/knox-hub");
    }
  };

  useEffect(() => {
    let live = true;
    setProfile(null);
    setError("");
    api<PublicProfile>(`/users/${userId}/profile`)
      .then((p) => {
        if (live) setProfile(p);
      })
      .catch((e) => {
        if (live) setError(e.message);
      });
    return () => {
      live = false;
    };
  }, [userId]);

  return (
    <div className="min-h-screen knoxite-surface text-slate-900 dark:text-slate-100 font-sans flex flex-col relative overflow-x-hidden transition-colors duration-200">
      {/* Consistent Floating Glass Header */}
      <div className="sticky top-4 z-30 px-4 sm:px-6">
        <header className="knoxite-student-header max-w-4xl mx-auto">
          <div className="flex items-center gap-2.5">
            <Button
              variant="ghost"
              size="icon"
              onClick={handleBack}
              className="knoxite-student-back text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-slate-800 hover:text-blue-700 transition-colors shrink-0"
              title="Go Back"
              aria-label="Go Back"
            >
              <ArrowLeft className="size-5" />
            </Button>

            <div className="h-5 w-[1px] bg-slate-200 dark:bg-slate-800 mx-0.5 hidden sm:block" />

            <Link
              to="/dashboard"
              aria-label="Knoxite dashboard"
              className="flex items-center gap-2.5 rounded-lg"
            >
              <KnoxiteLogo className="size-9" />
              <span className="text-xl font-black text-slate-900 dark:text-white tracking-tight">
                Student Portfolio
              </span>
            </Link>
          </div>
        </header>
      </div>

      <main className="flex-1 mx-auto max-w-4xl w-full px-4 sm:px-6 pt-8 pb-20 space-y-5">
        <div className="rounded-3xl border border-slate-200/90 bg-white p-5 sm:p-8 shadow-xs dark:border-slate-800 dark:bg-slate-900">
          {error ? (
            <p role="alert" className="text-sm text-red-700 dark:text-red-300">
              {error}
            </p>
          ) : profile ? (
            <>
              {evidence?.id === userId && <ProfileMatchEvidence peer={evidence} />}
              <PortfolioContent profile={profile} />
            </>
          ) : (
            <LoadingContent
              layout="profile"
              label="Loading student portfolio..."
            />
          )}
        </div>

        {profile && profile.id !== currentAccountId() && (
          <Link
            to={`/report?userId=${encodeURIComponent(profile.id)}`}
            className="inline-block text-sm text-red-700 underline dark:text-red-300"
          >
            Report a concern about this student
          </Link>
        )}
      </main>
    </div>
  );
}
