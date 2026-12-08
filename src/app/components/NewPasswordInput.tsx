import { Check, Circle, X } from "lucide-react";
import { useState, type ComponentProps } from "react";
import { PasswordInput } from "./PasswordInput";
import { newPasswordRequirements, passwordMismatch } from "@/app/lib/passwordPolicy";

type Props = ComponentProps<typeof PasswordInput> & { value: string; submitted: boolean };

export function NewPasswordInput({ submitted, value, onBlur, ...props }: Props) {
  const [touched, setTouched] = useState(false);
  const rules = newPasswordRequirements(value);
  const showErrors = touched || submitted;
  const listId = `${props.id}-requirements`;
  return <>
    <PasswordInput {...props} autoComplete="new-password" value={value}
      aria-describedby={listId} aria-invalid={showErrors && rules.some(rule => !rule.met) || undefined}
      onBlur={event => { setTouched(true); onBlur?.(event); }} />
    <ul id={listId} aria-label="Password requirements" className="grid gap-x-4 gap-y-1 rounded-lg bg-slate-50 p-3 text-xs leading-relaxed sm:grid-cols-2 dark:bg-slate-800/70">
      {rules.map(rule => {
        const state = rule.met && value ? "met" : showErrors || value ? "unmet" : "pending";
        const Icon = state === "met" ? Check : state === "unmet" ? X : Circle;
        return <li key={rule.label} className={`flex items-start gap-2 ${state === "met" ? "text-emerald-700 dark:text-emerald-300" : state === "unmet" && showErrors ? "text-red-700 dark:text-red-300" : "text-slate-600 dark:text-slate-300"}`}>
          <Icon size={15} className="mt-0.5 shrink-0" aria-hidden="true" />
          <span><span className="sr-only">{state === "met" ? "Met: " : state === "unmet" ? "Unmet: " : "Required: "}</span>{rule.label}</span>
        </li>;
      })}
    </ul>
  </>;
}

export function ConfirmPasswordInput({ password, value, submitted, ...props }: Props & { password: string }) {
  const match = !!value && value === password;
  const mismatch = (!!value || submitted) && !match;
  const statusId = `${props.id}-match`;
  return <>
    <PasswordInput {...props} autoComplete="new-password" value={value} aria-describedby={statusId} aria-invalid={mismatch || undefined} />
    <p id={statusId} aria-live="polite" className={`flex min-h-5 items-center gap-2 text-xs ${match ? "text-emerald-700 dark:text-emerald-300" : "text-red-700 dark:text-red-300"}`}>
      {match ? <><Check size={15} aria-hidden="true" />Passwords match.</>
        : mismatch ? <><X size={15} aria-hidden="true" />{value ? passwordMismatch : "Re-enter your password."}</> : null}
    </p>
  </>;
}
