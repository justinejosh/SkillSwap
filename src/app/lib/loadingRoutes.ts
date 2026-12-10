import { matchPath } from "react-router";
import type { SkeletonLayout, SkeletonWidth } from "@/app/components/PageSkeleton";

export type RouteLoading = {
  layout: SkeletonLayout;
  width?: SkeletonWidth;
  headerWidth?: SkeletonWidth;
  shell?: "admin" | "dashboard" | "plain";
  tight?: boolean;
};

export const adminDashboardSections = ["overview", "ongoing", "analytics", "students", "forum", "leaderboard", "evaluations"] as const;
export const adminAssessmentSections = ["directory", "academic", "reports", "import"] as const;

export function resolveSection<T extends string>(search: URLSearchParams, sections: readonly T[], fallback: T): T {
  return sections.find(section => section === search.get("section")) ?? fallback;
}

const dashboardLayouts = {
  overview: "admin-overview",
  ongoing: "admin-exchanges",
  analytics: "admin-analytics",
  students: "table",
  forum: "table",
  leaderboard: "table",
  evaluations: "table",
} as const;

const assessmentLayouts = {
  directory: "table",
  academic: "table",
  reports: "table",
  import: "form",
} as const;

const routes: ReadonlyArray<readonly [string, RouteLoading]> = [
  ["/onboarding", { layout: "form", width: "profile", shell: "plain" }],
  ["/dashboard", { layout: "dashboard", shell: "dashboard" }],
  ["/knox-hub", { layout: "hub" }],
  ["/my-skills", { layout: "skills", width: "leaderboard", tight: true }],
  ["/chat", { layout: "messages", tight: true }],
  ["/swap-details/:swapId", { layout: "exchange", width: "exchange", tight: true }],
  ["/swap-agreement/:swapId", { layout: "agreement", width: "agreement", tight: true }],
  ["/profile", { layout: "profile", width: "profile", headerWidth: "discussion", tight: true }],
  ["/students/:userId", { layout: "portfolio", width: "discussion" }],
  ["/assessments/offerings/:offeringId", { layout: "assessment", width: "medium", tight: true }],
  ["/assessments/:attemptId", { layout: "questions", width: "medium", tight: true }],
  ["/community-forum", { layout: "forum", width: "leaderboard" }],
  ["/community-forum/:id", { layout: "thread", width: "discussion" }],
  ["/leaderboard", { layout: "ranking", width: "leaderboard" }],
  ["/calendar", { layout: "calendar", width: "exchange", shell: "plain" }],
  ["/notification", { layout: "notifications", width: "discussion", tight: true }],
  ["/achievements", { layout: "cards", width: "medium", shell: "plain" }],
  ["/activity-timeline", { layout: "list", width: "medium", shell: "plain" }],
  ["/report", { layout: "form", width: "profile" }],
  ["/security", { layout: "security", width: "profile", tight: true }],
  ["/reputation", { layout: "review", width: "exchange", tight: true }],
  ["/practice/skill-swap", { layout: "exchange", width: "leaderboard", tight: true }],
  ["/admin/integrity", { layout: "table", shell: "admin" }],
  ["/analytics", { layout: "admin-analytics", shell: "admin" }],
];

export function resolveLoadingRoute(pathname: string, search: string, state?: { savedAgreement?: boolean } | null): RouteLoading {
  const params = new URLSearchParams(search);
  if (matchPath("/admin-dashboard", pathname)) {
    return { layout: dashboardLayouts[resolveSection(params, adminDashboardSections, "overview")], shell: "admin" };
  }
  if (matchPath("/admin/assessments", pathname)) {
    return { layout: assessmentLayouts[resolveSection(params, adminAssessmentSections, "directory")], shell: "admin" };
  }
  const surface = routes.find(([pattern]) => matchPath(pattern, pathname))?.[1];
  if (surface?.layout === "messages" && (params.has("partnerId") || params.has("swapId"))) {
    return { ...surface, layout: "conversation" };
  }
  if (surface?.layout === "agreement" && (params.get("view") === "saved" || state?.savedAgreement === true)) {
    return { ...surface, layout: "saved-agreement" };
  }
  return surface ?? { layout: "neutral" };
}
