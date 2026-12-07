import { KnoxiteLogo } from "@/app/components/KnoxiteLogo";
import { ReactNode, useEffect, useRef, useState } from "react";
import { Link, useLocation, useNavigate } from "react-router";
import { Menu, Moon, Sun, LogOut, LayoutDashboard, ChartNoAxesCombined, Star, Users, BookOpenCheck, MessagesSquare, Flag, Trophy, ShieldCheck, GraduationCap, UserRound } from "lucide-react";
import { useAccountTheme } from "@/app/lib/theme";
import { logoutSession } from "@/app/lib/api";
import { Button } from "@/app/components/ui/button";
import { useVerifiedUser } from "@/app/components/AuthGuard";
import { Sheet, SheetContent, SheetDescription, SheetTitle, SheetTrigger } from "@/app/components/ui/sheet";
import { Popover, PopoverContent, PopoverTrigger } from "@/app/components/ui/popover";
import { AlertDialog, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/app/components/ui/alert-dialog";

export const adminNavigation = [
  ["Overview", "/admin-dashboard"], ["Analytics & Trends", "/admin-dashboard?section=analytics"],
  ["Student Evaluations", "/admin-dashboard?section=evaluations"],
  ["Student Management", "/admin-dashboard?section=students"], ["Assessment Management", "/admin/assessments"],
  ["Forum Moderation", "/admin-dashboard?section=forum"], ["Reports", "/admin/assessments?section=reports"],
  ["Leaderboard Audit", "/admin-dashboard?section=leaderboard"], ["Integrity Review", "/admin/integrity"],
  ["Academic Configuration", "/admin/assessments?section=academic"],
] as const;
const navigationIcons = [LayoutDashboard, ChartNoAxesCombined, Star, Users, BookOpenCheck, MessagesSquare, Flag, Trophy, ShieldCheck, GraduationCap];
export function AdminShell({title,children}:{title:string;children:ReactNode}) {
  const administrator = useVerifiedUser();
  const [open,setOpen]=useState(false),[error,setError]=useState("");
  const [accountOpen, setAccountOpen] = useState(false);
  const [confirmSignOut, setConfirmSignOut] = useState(false);
  const [signingOut, setSigningOut] = useState(false);
  const accountTrigger = useRef<HTMLButtonElement>(null);
  const [dark,toggle]=useAccountTheme();const location=useLocation(),navigate=useNavigate();
  const section=new URLSearchParams(location.search).get("section");
  useEffect(() => {
    const wide = window.matchMedia("(min-width: 64rem)");
    const closeOnWide = () => { if (wide.matches) setOpen(false); };
    wide.addEventListener("change", closeOnWide);
    return () => wide.removeEventListener("change", closeOnWide);
  }, []);
  const navigation = () => <nav aria-label="Admin navigation" className="space-y-1">
    {adminNavigation.map(([label,href],index)=>{const Icon=navigationIcons[index];const target=new URL(href,"http://admin.local"),active=location.pathname===target.pathname&&((section||"")===(target.searchParams.get("section")||"")||(href==="/admin/assessments"&&section==="import"));return <Link key={href} to={href} tabIndex={0} onClick={()=>setOpen(false)} aria-current={active?"page":undefined} className="admin-nav-link flex items-center gap-3 rounded-xl"><Icon className="size-[18px] shrink-0" aria-hidden="true"/><span>{label}</span></Link>;})}
  </nav>;
  return <div className="admin-console knoxite-surface min-h-screen bg-slate-50 text-slate-900 dark:bg-slate-950 dark:text-slate-100">
    <div className="mx-auto grid max-w-[1600px] lg:grid-cols-[220px_minmax(0,1fr)]">
      <aside className="admin-sidebar hidden border-r lg:sticky lg:top-0 lg:block lg:h-dvh lg:overflow-y-auto">
        <Link to="/admin-dashboard" className="admin-brand flex items-center gap-3 font-bold"><KnoxiteLogo className="size-10" />Knoxite<span className="sr-only"> administration</span></Link>
        <div className="mt-5">{navigation()}</div>
      </aside>
      <div className="min-w-0">
        <header className="admin-header grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-3 border-b px-4 sm:px-6 lg:grid-cols-[minmax(0,1fr)_auto]">
          <Sheet open={open} onOpenChange={setOpen}>
            <SheetTrigger asChild><Button variant="outline" size="icon" className="size-11 lg:hidden" aria-label="Administrator navigation"><Menu className="size-5"/></Button></SheetTrigger>
            <SheetContent side="left" className="admin-console admin-detail-panel w-[min(20rem,100%)] overflow-y-auto p-4" onCloseAutoFocus={event=>{if(window.matchMedia("(min-width: 64rem)").matches){event.preventDefault();document.getElementById("admin-page-title")?.focus({preventScroll:true});}}}>
              <SheetTitle className="pr-12 text-lg">Knoxite administration</SheetTitle>
              <SheetDescription className="sr-only">Choose an admin page.</SheetDescription>
              {navigation()}
            </SheetContent>
          </Sheet>
          <h1 id="admin-page-title" tabIndex={-1} className="min-w-0 [overflow-wrap:anywhere]">{title}</h1>
          <Popover open={accountOpen} onOpenChange={setAccountOpen}>
            <PopoverTrigger asChild><Button ref={accountTrigger} type="button" variant="outline" aria-label="Administrator account" className="size-11 px-2 sm:w-auto sm:max-w-48"><UserRound aria-hidden="true"/><span className="hidden truncate sm:inline">{administrator?.name || "Account"}</span></Button></PopoverTrigger>
            <PopoverContent onCloseAutoFocus={event=>{if(confirmSignOut)event.preventDefault();}} align="end" className="admin-console admin-account-popover w-64 max-w-[calc(100vw-2rem)] space-y-2">
              <p className="text-sm [overflow-wrap:anywhere]">Signed in as <strong>{administrator?.name}</strong></p>
              <Link to="/security" tabIndex={0} className="flex min-h-11 items-center gap-2 rounded-md text-sm text-blue-700 hover:underline dark:text-blue-300"><ShieldCheck size={16} aria-hidden="true"/>Account Security</Link>
              <div className="flex flex-wrap gap-2"><Button type="button" variant="outline" size="sm" className="min-h-11" aria-pressed={dark} onClick={toggle}>{dark?<Sun className="size-4"/>:<Moon className="size-4"/>}Dark Mode</Button><Button type="button" variant="outline" size="sm" className="min-h-11" onClick={()=>{setAccountOpen(false);setConfirmSignOut(true);}}><LogOut className="size-4"/>Sign Out</Button></div>
            </PopoverContent>
          </Popover>
          <AlertDialog open={confirmSignOut} onOpenChange={open=>{if(!signingOut)setConfirmSignOut(open);}}>
            <AlertDialogContent className="admin-dialog" onCloseAutoFocus={event=>{event.preventDefault();accountTrigger.current?.focus({preventScroll:true});}}>
              <AlertDialogHeader><AlertDialogTitle>Sign out of Knoxite?</AlertDialogTitle><AlertDialogDescription>Your current session will be revoked by the server.</AlertDialogDescription></AlertDialogHeader>
              <AlertDialogFooter><AlertDialogCancel disabled={signingOut}>Cancel</AlertDialogCancel><Button disabled={signingOut} onClick={async()=>{
                setSigningOut(true);setError("");
                try{await logoutSession();navigate("/login");}catch(e){setError(e instanceof Error?e.message:"Sign out was not confirmed. Please retry.");}
                finally{setSigningOut(false);setConfirmSignOut(false);}
              }}>{signingOut?"Working...":"Confirm"}</Button></AlertDialogFooter>
            </AlertDialogContent>
          </AlertDialog>
        </header>
        <main id="admin-content" className="admin-content min-w-0 space-y-5 p-4 sm:p-6">{error&&<p role="alert" className="admin-error">{error}</p>}{children}</main>
      </div>
    </div>
  </div>;
}
