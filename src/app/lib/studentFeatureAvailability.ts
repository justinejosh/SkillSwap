import { useEffect, useState } from "react";
import { api } from "./api";

export type StudentFeature = "evidence" | "deletion";
export type FeatureAvailability = "checking" | "enabled" | "disabled" | "cannotVerifyIdentity" | "unknown";

const endpoints: Record<StudentFeature, string> = {
  evidence: "/reports/capabilities",
  deletion: "/account/deletion",
};

function availability(feature: StudentFeature, result: Record<string, unknown>): FeatureAvailability {
  if (feature === "evidence") {
    return result.imageEvidenceEnabled === true ? "enabled" : result.imageEvidenceEnabled === false ? "disabled" : "unknown";
  }
  if (result.enabled === false) return "disabled";
  if (result.enabled !== true) return "unknown";
  if (result.method === "password" || (result.method === "google" && typeof result.clientId === "string" && result.clientId)) return "enabled";
  return result.method === "unavailable" ? "cannotVerifyIdentity" : "unknown";
}

export function useStudentFeatureAvailability(feature: StudentFeature, active = true): FeatureAvailability {
  const [result, setResult] = useState<FeatureAvailability>("checking");
  useEffect(() => {
    if (!active) return;
    const controller = new AbortController();
    setResult("checking");
    void api<Record<string, unknown>>(endpoints[feature], { signal: controller.signal })
      .then(data => {
        if (!controller.signal.aborted) setResult(availability(feature, data));
      })
      .catch(() => {
        if (!controller.signal.aborted) setResult("unknown");
      });
    return () => controller.abort();
  }, [feature, active]);
  return result;
}
