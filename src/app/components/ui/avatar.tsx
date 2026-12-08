"use client";

import * as React from "react";
import * as AvatarPrimitive from "@radix-ui/react-avatar";

import { cn } from "./utils";
import { UserRound } from "lucide-react";

function Avatar({
  className,
  ...props
}: React.ComponentProps<typeof AvatarPrimitive.Root>) {
  return (
    <AvatarPrimitive.Root
      data-slot="avatar"
      className={cn(
        "relative flex size-10 shrink-0 overflow-hidden rounded-full",
        className,
      )}
      {...props}
    />
  );
}

function AvatarImage({
  className,
  ...props
}: React.ComponentProps<typeof AvatarPrimitive.Image>) {
  return (
    <AvatarPrimitive.Image
      data-slot="avatar-image"
      className={cn("aspect-square size-full", className)}
      {...props}
    />
  );
}

function AvatarFallback({
  className,
  ...props
}: React.ComponentProps<typeof AvatarPrimitive.Fallback>) {
  return (
    <AvatarPrimitive.Fallback
      data-slot="avatar-fallback"
      className={cn(
        "bg-muted flex size-full items-center justify-center rounded-full",
        className,
      )}
      {...props}
    />
  );
}

function initialsFor(name?: string | null) {
  const parts = (name ?? "").match(/[\p{L}\p{N}][\p{L}\p{M}\p{N}]*/gu) ?? [];
  return (parts.length > 1 ? [parts[0], parts.at(-1)!] : parts)
    .map(part => part?.match(/^\P{M}\p{M}*/u)?.[0] ?? "")
    .join("").toLocaleUpperCase();
}

function photoSource(value?: string | null) {
  if (!value) return undefined;
  if (/^data:image\/(jpeg|png|webp);base64,[A-Za-z0-9+/=]+$/i.test(value)) return value;
  try {
    const url = new URL(value);
    return url.protocol === "https:" && !url.username && !url.password ? url.href : undefined;
  } catch {
    return undefined;
  }
}

function PersonAvatar({ name, src, className, onUnavailable, ...props }: Omit<React.ComponentProps<typeof Avatar>, "children"> & {
  name?: string | null;
  src?: string | null;
  onUnavailable?: () => void;
}) {
  const initials = initialsFor(name);
  const photo = photoSource(src);
  return <Avatar aria-hidden="true" className={cn(className, "rounded-full")} {...props}>
    {photo && <AvatarImage src={photo} alt="" className="object-cover" referrerPolicy="no-referrer" onLoadingStatusChange={status => { if (status === "error") onUnavailable?.(); }} />}
    <AvatarFallback className="bg-blue-100 font-semibold text-blue-800 dark:bg-blue-950 dark:text-blue-100">
      {initials || <UserRound className="size-1/2" />}
    </AvatarFallback>
  </Avatar>;
}

export { Avatar, AvatarImage, AvatarFallback, PersonAvatar };
