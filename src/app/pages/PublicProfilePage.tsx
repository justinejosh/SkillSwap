import { Button } from "@/app/components/ui/button";
import { ArrowLeft } from "lucide-react";
import { LoadingContent } from "@/app/components/PageSkeleton";
import { useEffect, useState } from "react";
import { Link, useParams } from "react-router";
import { api } from "@/app/lib/api";
import { MetricPolicyNotice } from "@/app/components/MetricPolicyNotice";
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
  return (
    <div className="space-y-7">
      <MetricPolicyNotice />
      {!profile.department && profile.proposedDepartment && (
        <p className="rounded-lg border border-amber-300 p-3 text-sm">
          Proposed college: {profile.proposedDepartment.name}. Campus
          confirmation is pending; this draft does not contribute to academic
          similarity in match scores.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-4">
        {profile.avatarUrl ? (
          <img
            src={profile.avatarUrl}
            referrerPolicy="no-referrer"
            alt=""
            className="size-20 rounded-full object-cover"
          />
        ) : (
          <span
            aria-hidden="true"
            className="flex size-20 items-center justify-center rounded-full bg-blue-100 text-3xl text-blue-800"
          >
            {profile.name[0]}
          </span>
        )}
        <div className="min-w-0 flex-1">
          <h1 className="break-words text-2xl font-bold">{profile.name}</h1>
          <p className="mt-2 whitespace-pre-wrap break-words">
            {profile.bio || "No biography provided."}
          </p>
        </div>
      </div>

      <div className="space-y-2 text-sm text-slate-600 dark:text-slate-300">
        <p className="flex flex-wrap items-center gap-y-1">
          <span>OLFU Santa Rosa</span>
          <span aria-hidden="true" className="mx-2 text-slate-300 dark:text-slate-700">|</span>
          <span>College</span>
          <span aria-hidden="true" className="mx-2 text-slate-300 dark:text-slate-700">|</span>
          <span>{profile.program?.label || "Program not provided"}</span>
          <span aria-hidden="true" className="mx-2 text-slate-300 dark:text-slate-700">|</span>
          <span>{profile.yearLevel?.name || "Year level not provided"}</span>
          <span aria-hidden="true" className="mx-2 text-slate-300 dark:text-slate-700">|</span>
          <span>
            {profile.department
              ? profile.department.name
              : "Department unavailable"}
          </span>
        </p>

        <div className="flex flex-wrap items-center gap-y-1">
          {profile.metrics.uniqueRatingPartners !== undefined && (
            <>
              <span>
                Feedback from {profile.metrics.uniqueRatingPartners} distinct
                partners
              </span>
              <span aria-hidden="true" className="mx-2 text-slate-300 dark:text-slate-700">|</span>
            </>
          )}
          <span>
            {profile.metrics.averageRating === null
              ? "No reviews yet"
              : `${profile.metrics.averageRating.toFixed(1)}/5 from ${profile.metrics.ratingCount} validated review${profile.metrics.ratingCount === 1 ? "" : "s"}`}
          </span>
          <span aria-hidden="true" className="mx-2 text-slate-300 dark:text-slate-700">|</span>
          <span>
            {profile.metrics.completedSwaps === null
              ? "Completed swap total awaiting historical validation"
              : `${profile.metrics.completedSwaps} completed swaps`}
          </span>
        </div>
      </div>

      <section aria-labelledby="teaching-heading">
        <h2 id="teaching-heading" className="mb-3 text-xl font-semibold">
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
                className="overflow-hidden rounded-2xl border border-slate-200/90 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/40"
              >
                <div className="flex items-center justify-between gap-2 bg-blue-600 px-4 py-2 text-white">
                  <span className="text-[11px] font-extrabold uppercase tracking-widest">
                    {skill.category}
                  </span>
                  <AssessmentBadge tier={skill.tier} />
                </div>
                <div className="px-4 py-3.5">
                  <p className="break-words text-base font-bold capitalize text-slate-900 dark:text-white">
                    {skill.name}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-labelledby="learning-heading">
        <h2 id="learning-heading" className="mb-3 text-xl font-semibold">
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
                className="overflow-hidden rounded-2xl border border-slate-200/90 bg-slate-50/70 dark:border-slate-800 dark:bg-slate-800/40"
              >
                <div className="bg-emerald-600 px-4 py-2 text-white">
                  <span className="text-[11px] font-extrabold uppercase tracking-widest">
                    {skill.category}
                  </span>
                </div>
                <div className="px-4 py-3.5">
                  <p className="break-words text-base font-bold capitalize text-slate-900 dark:text-white">
                    {skill.name}
                  </p>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}

export default function PublicProfilePage() {
  const { userId } = useParams();
  const [profile, setProfile] = useState<PublicProfile | null>(null);
  const [error, setError] = useState("");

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
    <main className="min-h-screen knoxite-surface p-4 text-slate-900 dark:text-slate-100">
      <div className="mx-auto max-w-4xl space-y-5">
        <Button
          asChild
          variant="outline"
          size="sm"
          className="rounded-lg border-blue-200 bg-blue-50/80 text-blue-700 hover:bg-blue-100 hover:text-blue-800 dark:border-blue-800/80 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/60 dark:hover:text-blue-200"
        >
          <Link to="/knox-hub">
            <ArrowLeft className="size-4" aria-hidden="true" />
            Back to KnoxHub
          </Link>
        </Button>

        <div className="rounded-2xl border bg-white p-5 sm:p-8 dark:border-slate-800 dark:bg-slate-900">
          {error ? (
            <p role="alert">{error}</p>
          ) : profile ? (
            <PortfolioContent profile={profile} />
          ) : (
            <LoadingContent layout="profile" label="Loading student portfolio..." />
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
      </div>
    </main>
  );
}