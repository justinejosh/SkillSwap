import { KnoxiteLogo } from "@/app/components/KnoxiteLogo";
import { LoadingContent } from "@/app/components/PageSkeleton";
import { FormEvent, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { api } from "@/app/lib/api";
import { useLiveSwap } from "@/app/lib/useLiveSwap";
import { Button } from "@/app/components/ui/button";
import { ArrowLeft, Star, Loader2 } from "lucide-react";
import { Avatar, AvatarFallback, AvatarImage } from "@/app/components/ui/avatar";

export default function ReputationPage() {
  const [params] = useSearchParams();
  const swapId=params.get("swapId");
  const {swap,loading,error:loadError,refresh}=useLiveSwap(swapId);
  const [rating,setRating]=useState(0),[comment,setComment]=useState("");
  const [busy,setBusy]=useState(false),[error,setError]=useState(""),[saved,setSaved]=useState<any>(null);
  useEffect(()=>{setSaved(null);setRating(0);setComment("");setError("");},[swapId]);
  const ownReview=swap?.reviewSummary?.myReview || saved;
  const completed=swap?.status==="COMPLETED";
  const canReview=swap?.canReview===true && !ownReview && !loadError;
  async function submit(event:FormEvent){
    event.preventDefault();if(busy||!canReview)return;
    setError("");
    if(!Number.isInteger(rating)||rating<1||rating>5){setError("Choose a rating from one to five.");return;}
    if(comment.trim().length>2000){setError("Keep your comment within 2,000 characters.");return;}
    setBusy(true);
    try{
      const latest=await refresh();
      if(!latest){setError("Unable to check the latest review status. Please retry.");return;}
      if(!latest.canReview){setError(latest.reviewSummary?.myReview?"Your review has already been submitted.":"This exchange is not ready for a review.");return;}
      const result=await api("/reputation/submit",{method:"POST",body:JSON.stringify({swapId,rating,comment,partnerId:latest.partner.id})});
      setSaved(result);await refresh(true, true);
    }catch(e){setError(e instanceof Error?e.message:"Your review could not be saved.");await refresh();}
    finally{setBusy(false);}
  }
  return <main className="min-h-screen knoxite-surface p-4 text-slate-900 dark:text-slate-100">
    <div className="mx-auto max-w-[800px] space-y-5">
      <header className="knoxite-student-header">
        <div className="flex min-w-0 items-center gap-2">
          <Button asChild variant="ghost" size="icon" className="knoxite-student-back text-blue-600 dark:text-blue-300">
            <Link to={swapId ? `/swap-details/${encodeURIComponent(swapId)}` : "/dashboard"} aria-label="Back to Exchange"><ArrowLeft aria-hidden="true" className="size-5" /></Link>
          </Button>
          <KnoxiteLogo className="size-9" />
          <h1 className="text-lg font-black sm:text-xl">Rate Your Swap Partner</h1>
        </div>
      </header>
      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900 sm:p-8">
        {swap?.partner && <div className="flex min-w-0 items-center gap-2">
          <Avatar className="size-9">
            <AvatarImage src={swap.partner.avatarUrl ?? undefined} alt="" referrerPolicy="no-referrer" />
            <AvatarFallback>{swap.partner.name?.[0]}</AvatarFallback>
          </Avatar>
          <p className="break-words text-sm font-semibold">{swap.partner.name}</p>
        </div>}
        {(error||loadError)&&<p role="alert" className="my-4 rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200">{error||loadError}</p>}
        {loading?<LoadingContent className="mt-5" layout="form" label="Loading your review status..." />:ownReview?<div className="mt-5 space-y-4">
          <h2 className="text-lg font-semibold">{completed ? "Exchange Completed" : "Your review submitted"}</h2>
          <div className="flex flex-wrap items-center gap-2">
            <span aria-hidden="true" className="flex gap-1 text-amber-600 dark:text-amber-300">
              {[1, 2, 3, 4, 5].map(value => <Star key={value} className={`size-5 ${value <= ownReview.rating ? "fill-amber-400" : ""}`} />)}
            </span>
            <span className="text-sm">{ownReview.rating}/5 stars</span>
          </div>
          {ownReview.comment&&<p className="whitespace-pre-wrap break-words rounded-xl bg-slate-50 p-4 dark:bg-slate-800">{ownReview.comment}</p>}
          <p role="status">{loadError?"Your review is saved. The latest exchange status is temporarily unavailable.":completed?"Exchange completed. Both students have submitted their reviews.":swap?.status==="CONFIRMED"?swap.reviewSummary?.partnerSubmitted?"Both reviews are recorded. Completion is awaiting confirmation.":"Waiting for your partner's review. Your review is saved.":"Your review is saved. This exchange is closed."}</p>
          <Button asChild><Link to={completed || !swapId ? "/dashboard" : `/swap-details/${encodeURIComponent(swapId)}`}>{completed ? "Back to Dashboard" : "View Exchange"}</Link></Button>
          {ownReview.isValidated===false&&<p className="text-sm">This historical review is awaiting validation. Contact an administrator if you need help.</p>}
        </div>:canReview?<form onSubmit={submit} className="mt-6 space-y-5">
          <p className="text-sm text-slate-600 dark:text-slate-300">Both students have confirmed their sessions. Submit your own review; the exchange completes after both reviews are recorded.</p>
          <fieldset disabled={busy} className="space-y-3">
            <legend className="font-semibold">Your rating (1–5)</legend>
            <div className="flex flex-wrap gap-3">
              {[1,2,3,4,5].map(num=><label key={num} className="cursor-pointer rounded-lg">
                <input type="radio" name="rating" required value={num} checked={rating===num} onChange={()=>setRating(num)} aria-label={`${num} out of 5 stars`} className="peer sr-only" />
                <Star aria-hidden="true" className={`size-10 rounded-md p-1 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-blue-600 dark:peer-focus-visible:outline-blue-300 ${rating>=num?"fill-amber-400 text-amber-600 dark:text-amber-300":"text-slate-500 dark:text-slate-400"}`} />
              </label>)}
            </div>
          </fieldset>
          <div className="space-y-2">
            <label htmlFor="evaluation-comment" className="block font-semibold">Comment <span className="font-normal">(optional)</span></label>
            <textarea id="evaluation-comment" maxLength={2000} disabled={busy} aria-describedby="evaluation-limit" value={comment} onChange={e=>setComment(e.target.value)} placeholder="What went well? What could be improved?" className="min-h-36 w-full rounded-xl border border-slate-300 bg-slate-50 p-4 text-sm text-slate-900 placeholder:text-slate-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus-visible:outline-blue-300" />
            <p id="evaluation-limit" className="text-xs text-slate-600 dark:text-slate-400">{comment.length}/2,000 characters</p>
          </div>
          <Button type="submit" disabled={busy||rating<1} className="w-full bg-blue-600 text-white hover:bg-blue-700">{busy?<><Loader2 aria-hidden="true" className="mr-2 size-4 animate-spin" />Saving review...</>:"Submit Review"}</Button>
        </form>:<p role="status" className="mt-5">{completed?"Exchange completed. No review from you is recorded for this historical exchange.":swap?.status==="CONFIRMED"?"Reviews become available after both students confirm all required sessions.":swap?.status==="PENDING_AGREEMENT"?"Approve the agreement and complete your sessions before reviewing.":"Reviews are closed for this exchange."}</p>}
        {loadError&&<Button variant="outline" className="mt-5" onClick={()=>void refresh()}>Retry status check</Button>}
      </section>
    </div>
  </main>;
}
