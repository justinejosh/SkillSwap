import { RouterProvider } from "react-router";
import { useEffect } from "react";
import { router } from "@/app/routes";
import { IS_SYNTHETIC_SANDBOX, SYNTHETIC_SANDBOX_PROFILE } from "@/config";

export default function App() {
  useEffect(() => {
    const viewport = window.visualViewport;
    if (!viewport) return;
    const styles = document.documentElement.style;
    const update = () => {
      if (viewport.scale !== 1) {
        styles.removeProperty("--visible-height");
        styles.removeProperty("--visible-top");
        return;
      }
      styles.setProperty("--visible-height", `${viewport.height}px`);
      styles.setProperty("--visible-top", `${viewport.offsetTop}px`);
    };
    update();
    viewport.addEventListener("resize", update);
    viewport.addEventListener("scroll", update);
    return () => {
      viewport.removeEventListener("resize", update);
      viewport.removeEventListener("scroll", update);
      styles.removeProperty("--visible-height");
      styles.removeProperty("--visible-top");
    };
  }, []);
  return (
    <>
      {IS_SYNTHETIC_SANDBOX && (
        <div
          role="note"
          className="relative z-40 bg-amber-100 px-4 py-2 text-center text-sm text-amber-950"
        >
          Synthetic development sandbox ({SYNTHETIC_SANDBOX_PROFILE === "legacy" ? "original" : SYNTHETIC_SANDBOX_PROFILE}) · isolated test data · email captured
          locally · Google disabled
        </div>
      )}
      <RouterProvider router={router} />
    </>
  );
}
