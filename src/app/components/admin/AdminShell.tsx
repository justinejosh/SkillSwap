import { PersonalName } from "@/app/components/PersonalName";
import { KnoxiteLogo } from "@/app/components/KnoxiteLogo";
import { type KeyboardEvent, ReactNode, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { Menu, Moon, Sun, LogOut, LayoutDashboard, ChartNoAxesCombined, Star, Users, ArrowLeftRight, BookOpenCheck, MessagesSquare, Flag, Trophy, ShieldCheck, GraduationCap } from "lucide-react";
import { useAccountTheme } from "@/app/lib/theme";
import { SignOutDialog } from "@/app/components/SignOutDialog";
import { Button } from "@/app/components/ui/button";
import { useVerifiedUser } from "@/app/components/AuthGuard";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/app/components/ui/sheet";

export const adminNavigation = [
  ["Overview", "/admin-dashboard"], ["Ongoing Exchanges", "/admin-dashboard?section=ongoing"], ["Analytics & Trends", "/admin-dashboard?section=analytics"],
  ["Student Evaluations", "/admin-dashboard?section=evaluations"],
  ["Student Management", "/admin-dashboard?section=students"], ["Assessment Management", "/admin/assessments"],
  ["Forum Moderation", "/admin-dashboard?section=forum"], ["Reports", "/admin/assessments?section=reports"],
  ["Leaderboard Audit", "/admin-dashboard?section=leaderboard"], ["Integrity Review", "/admin/integrity"],
  ["Academic Configuration", "/admin/assessments?section=academic"],
] as const;
const navigationIcons = [LayoutDashboard, ArrowLeftRight, ChartNoAxesCombined, Star, Users, BookOpenCheck, MessagesSquare, Flag, Trophy, ShieldCheck, GraduationCap];
export function AdminShell({title,children}:{title:string;children:ReactNode}) {
  const administrator = useVerifiedUser();
  const [open,setOpen]=useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const menuTrigger = useRef<HTMLButtonElement>(null);
  const desktopSignOut = useRef<HTMLButtonElement>(null);
  const [dark,toggle]=useAccountTheme();const location=useLocation(),navigate=useNavigate();
  const section=new URLSearchParams(location.search).get("section");
  useEffect(() => {
    const wide = window.matchMedia("(min-width: 64rem)");
    const closeOnWide = () => { if (wide.matches) setOpen(false); };
    wide.addEventListener("change", closeOnWide);
    return () => wide.removeEventListener("change", closeOnWide);
  }, []);
  function dismissOnEscape(event: KeyboardEvent<HTMLElement>) {
    // Focus can move before Radix registers this drawer as the active layer.
    if (!open || event.key !== "Escape" || event.defaultPrevented || !event.currentTarget.contains(event.target as Node)) return;
    event.preventDefault();
    event.stopPropagation();
    setOpen(false);
  }
  const navigation = () => <nav aria-label="Admin navigation" className="space-y-1">
    {adminNavigation.map(([label,href],index)=>{const Icon=navigationIcons[index];const target=new URL(href,"http://admin.local"),active=location.pathname===target.pathname&&((section||"")===(target.searchParams.get("section")||"")||(href==="/admin/assessments"&&section==="import"));return <Link key={href} to={href} tabIndex={0} onClick={()=>setOpen(false)} aria-current={active?"page":undefined} className="admin-nav-link flex items-center gap-3 rounded-xl"><Icon className="size-[18px] shrink-0" aria-hidden="true"/><span>{label}</span></Link>;})}
  </nav>;
  const brand = <Link to="/admin-dashboard" tabIndex={0} onClick={() => setOpen(false)} className="admin-brand flex items-center gap-3 font-bold">
    <KnoxiteLogo className="size-10" />Knoxite<span className="sr-only"> administration</span>
  </Link>;
  const account = (mobile: boolean) => <section aria-label="Administrator account" className="mt-4 space-y-2 border-t border-[var(--admin-line)] pt-4">
    <p className="text-sm [overflow-wrap:anywhere]">Signed in as <strong><PersonalName>{administrator?.name}</PersonalName></strong></p>
    <Link to="/security" tabIndex={0} onClick={() => setOpen(false)} className="flex min-h-11 items-center gap-2 rounded-md text-sm text-blue-700 hover:underline dark:text-blue-300">
      <ShieldCheck size={16} aria-hidden="true" />Account Security
    </Link>
    <div className="grid grid-cols-1 gap-2">
      <Button type="button" variant="outline" className="min-h-11 justify-start" aria-pressed={dark} onClick={toggle}>{dark ? <Sun /> : <Moon />}Dark Mode</Button>
      <Button ref={mobile ? undefined : desktopSignOut} type="button" variant="outline" className="min-h-11 justify-start" onClick={() => {
        if (mobile) setOpen(false);
        setConfirmSignOut(true);
      }}><LogOut />Sign Out</Button>
    </div>
  </section>;
  return <div className="admin-console knoxite-surface min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
    <div className="mx-auto grid max-w-[1600px] lg:grid-cols-[220px_minmax(0,1fr)]">
      <aside className="admin-sidebar hidden border-r lg:sticky lg:top-0 lg:block lg:h-dvh lg:overflow-y-auto">
        {brand}
        <div className="mt-5">{navigation()}</div>
        {account(false)}
      </aside>
      <div className="min-w-0">
        <header className="admin-header grid grid-cols-[auto_minmax(0,1fr)] items-center gap-3 border-b px-4 sm:px-6 lg:grid-cols-1">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild><Button ref={menuTrigger} variant="outline" size="icon" className="size-11 lg:hidden" aria-label="Administrator navigation" onKeyDown={dismissOnEscape}><Menu className="size-5"/></Button></SheetTrigger>
            <SheetContent side="left" onKeyDown={dismissOnEscape} className="admin-console admin-detail-panel w-[min(20rem,100%)] !overflow-hidden p-4 transition-none motion-reduce:data-[state=open]:animate-none motion-reduce:data-[state=closed]:animate-none" onCloseAutoFocus={event=>{if (confirmSignOut) event.preventDefault(); else if (window.matchMedia("(min-width: 64rem)").matches) { event.preventDefault(); document.getElementById("admin-page-title")?.focus({preventScroll:true}); }}}>
              <SheetTitle className="sr-only">Knoxite administration</SheetTitle>
              <div className="shrink-0 pr-12">{brand}</div>
              <SheetDescription className="sr-only">Choose an admin page.</SheetDescription>
              <div className="min-h-0 overflow-y-auto overscroll-contain pb-1">
                {navigation()}
                {account(true)}
              </div>
            </SheetContent>
          </Sheet>
          <h1 id="admin-page-title" tabIndex={-1} className="min-w-0 [overflow-wrap:anywhere]">{title}</h1>
          <SignOutDialog open={confirmSignOut} onOpenChange={setConfirmSignOut} onSignedOut={() => navigate("/login")}
            className="admin-dialog"
            restoreFocus={() => (window.matchMedia("(min-width: 64rem)").matches ? desktopSignOut : menuTrigger).current?.focus({ preventScroll: true })} />
        </header>
        <main id="admin-content" className="admin-content min-w-0 space-y-5 p-4 sm:p-6">{children}</main>
      </div>
    </div>
  </div>;
}
