import { Children, useLayoutEffect, useRef, type ReactNode } from "react";

/** Keep the input order for keyboard and screen readers while each column stacks independently. */
export function MatchCardColumns({
  children,
  preserveVisualOrder = false,
}: {
  children: ReactNode[];
  preserveVisualOrder?: boolean;
}) {
  const container = useRef<HTMLDivElement>(null);

  useLayoutEffect(() => {
    const root = container.current;
    if (!root || typeof ResizeObserver === "undefined") return;
    const cards = Array.from(root.children) as HTMLElement[];

    const nameRows = cards.map(card => card.querySelector<HTMLElement>("[data-match-name]"));
    const skillRows = cards.map(card => card.querySelector<HTMLElement>("[data-match-skills]"));
    const positionCards = () => {
      for (const [rows, property] of [[nameRows, "--match-name-height"], [skillRows, "--match-skills-height"]] as const) {
        const heights = rows.map(row => row?.getBoundingClientRect().height ?? 0);
        cards.forEach((card, index) => {
          const neighbor = index % 2 === 0 ? index + 1 : index - 1;
          card.style.setProperty(property, `${Math.max(heights[index], heights[neighbor] ?? 0)}px`);
        });
      }
      const computedGap = Number.parseFloat(getComputedStyle(root).rowGap);
      const gap = Number.isFinite(computedGap) ? computedGap : 16;
      const bottoms = [0, 0];
      const heights = cards.map((card) => card.getBoundingClientRect().height);

      cards.forEach((card, index) => {
        // Ranked cards must start in score order when scanned from top to bottom.
        const column = preserveVisualOrder
          ? bottoms[0] <= bottoms[1]
            ? 0
            : 1
          : index % 2;
        card.style.setProperty(
          "--match-card-start",
          column === 0 ? "0px" : "calc((100% + var(--match-card-gap)) / 2)",
        );
        card.style.setProperty("--match-card-top", `${bottoms[column]}px`);
        bottoms[column] += heights[index] + gap;
      });

      root.style.setProperty(
        "--match-card-stack-height",
        `${Math.max(0, Math.max(...bottoms) - gap)}px`,
      );
    };

    // Fallback is a normal grid. Once measured, the same nodes stay mounted and
    // only their vertical offsets change as cards expand or content wraps.
    positionCards();
    root.dataset.packed = "true";
    const observer = new ResizeObserver(positionCards);
    cards.forEach(card => observer.observe(card));
    for (const row of [...nameRows, ...skillRows]) if (row) observer.observe(row);
    return () => observer.disconnect();
  }, [children, preserveVisualOrder]);

  return (
    <div
      ref={container}
      className="group/match-columns relative grid grid-cols-1 items-start gap-[var(--match-card-gap)] [--match-card-gap:calc(var(--spacing)*4)] sm:grid-cols-2 sm:data-[packed=true]:h-[var(--match-card-stack-height)]"
    >
      {Children.map(children, (child) => (
        <div className="min-w-0 sm:group-data-[packed=true]/match-columns:absolute sm:group-data-[packed=true]/match-columns:top-[var(--match-card-top)] sm:group-data-[packed=true]/match-columns:w-[calc((100%_-_var(--match-card-gap))/2)] sm:group-data-[packed=true]/match-columns:[inset-inline-start:var(--match-card-start)]">
          {child}
        </div>
      ))}
    </div>
  );
}
