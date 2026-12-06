import { useId } from "react";
import { Star } from "lucide-react";

export function ReviewStars({ rating, onChange, disabled }: {
  rating: number;
  onChange: (score: number) => void;
  disabled?: boolean;
}) {
  const name = useId();
  return <fieldset disabled={disabled} className="space-y-2 border-t border-slate-200 pt-3 text-center dark:border-slate-700">
    <legend className="px-2 font-semibold">How was your skill exchange?</legend>
    <div className="flex flex-wrap justify-center gap-0.5 sm:gap-2">
      {[1, 2, 3, 4, 5].map(score => <label key={score} className="cursor-pointer rounded-lg">
        <input type="radio" name={name} required value={score} checked={rating === score} onChange={() => onChange(score)}
          aria-label={`${score} out of 5 stars`} className="peer sr-only" />
        <Star aria-hidden="true" className={`size-11 rounded-md p-1.5 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-blue-600 dark:peer-focus-visible:outline-blue-300 ${
          rating >= score ? "fill-amber-400 text-amber-600 dark:text-amber-300" : "text-slate-500 dark:text-slate-400"
        }`} />
      </label>)}
    </div>
    <p className="text-sm text-slate-600 dark:text-slate-300" aria-live="polite">
      {rating ? `${rating} out of 5 stars selected` : "Select a star to rate your experience."}
    </p>
  </fieldset>;
}
