import { useId } from "react";

type Skill = { id: string; name: string };

export function ReciprocalExchange({
  learn,
  teach,
  hideIcons = false,
  cardClassName = "rounded-xl bg-slate-50 p-4 dark:bg-slate-800/70",
  learnLabelClassName = "text-slate-700 dark:text-slate-300",
  teachLabelClassName = "text-slate-700 dark:text-slate-300",
}: {
  learn: Skill[];
  teach: Skill[];
  hideIcons?: boolean;
  cardClassName?: string;
  learnLabelClassName?: string;
  teachLabelClassName?: string;
}) {
  const id = useId();

  const entries = [
    {
      label: "Learning",
      skills: learn,
      labelClass: learnLabelClassName,
    },
    {
      label: "Teaching",
      skills: teach,
      labelClass: teachLabelClassName,
    },
  ];

  return (
    <section aria-labelledby={`${id}-exchange`} className="@container">
      <h4 id={`${id}-exchange`} className="sr-only">
        Your Skill Exchange
      </h4>
      <dl className="grid grid-cols-1 gap-2 @[22rem]:grid-cols-2">
        {entries.map(({ label, skills, labelClass }) => (
          <div
            key={label}
            role="group"
            aria-label={label}
            className={`min-w-0 ${cardClassName}`}
          >
            <dt className={`mb-1.5 text-xs font-semibold ${labelClass}`}>
              {!hideIcons && null}
              {label}
            </dt>
            <dd className="space-y-1 text-sm font-semibold text-slate-900 dark:text-slate-100">
              {skills.map((skill) => (
                <p key={skill.id} className="break-words">
                  {skill.name}
                </p>
              ))}
            </dd>
          </div>
        ))}
      </dl>
    </section>
  );
}