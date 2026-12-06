import { KnoxiteLogo } from "@/app/components/KnoxiteLogo";
import { bothConfirmed, confirmationsBySession, exchangeNoticeClass, ExchangeSummary } from "@/app/components/ExchangeSummary";
import { Progress } from "@/app/components/ui/progress";
import { LoadingContent } from "@/app/components/PageSkeleton";
import { FormEvent, useEffect, useState } from "react";
import { Link, useSearchParams } from "react-router";
import { api } from "@/app/lib/api";
import { useLiveSwap } from "@/app/lib/useLiveSwap";
import { Button } from "@/app/components/ui/button";
import { ArrowLeft, CheckCircle2, Star, Loader2 } from "lucide-react";

const primary = "min-h-11 bg-blue-600 font-semibold text-white hover:bg-blue-700 dark:bg-blue-600 dark:text-white dark:hover:bg-blue-500";

export default function ReputationPage() {
  const [params] = useSearchParams();
  const swapId=params.get("swapId");
  const {swap,loading,error:loadError,refresh}=useLiveSwap(swapId);
  const [rating,setRating]=useState(0),[comment,setComment]=useState("");
  const [busy,setBusy]=useState(false),[error,setError]=useState(""),[saved,setSaved]=useState<any>(null);
  useEffect(()=>{setSaved(null);setRating(0);setComment("");setError("");},[swapId]);
  const ownReview=swap?.reviewSummary?.myReview || saved;
  const completed=swap?.status==="COMPLETED";
  const confirmedSessions = confirmationsBySession(swap?.sessionConfirmations).filter(([, rows]) =>
    bothConfirmed(rows, swap.requesterId, swap.receiverId)).length;
  const reviewsRecorded = Number(!!ownReview && ownReview.isValidated === true) +
    Number(swap?.reviewSummary?.partnerSubmitted === true);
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
          <h1 className="min-w-0 text-lg font-black sm:text-xl">{completed ? "Exchange Completed" : ownReview ? "Your Review" : "Rate Your Swap Partner"}</h1>
        </div>
      </header>
      <section className="rounded-3xl border border-slate-200 bg-white p-5 shadow-sm dark:border-slate-700 dark:bg-slate-900 sm:p-8">
        {(error || loadError) && <p role="alert" className="mb-4 rounded-xl border border-red-300 bg-red-50 p-3 text-sm text-red-800 dark:border-red-800 dark:bg-red-950 dark:text-red-200">{error || loadError}</p>}
        {loading ? <LoadingContent layout="review" label="Loading your review status..." /> :
          ownReview || completed ? <div className="space-y-4">
            <div className="space-y-2 text-center">
              <CheckCircle2 className="mx-auto size-10 rounded-full bg-emerald-50 p-2 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300" aria-hidden="true" />
              <h2 className="text-lg font-bold">{completed ? "Your exchange is complete" : "Your review submitted"}</h2>
              <p className="text-sm text-slate-600 dark:text-slate-300">
                {completed ? "Your completed exchange is recorded in your exchange history." : "Your feedback has been saved."}
              </p>
            </div>
            {swap && <ExchangeSummary swap={swap} compact showStatus={completed} />}
            <div className="space-y-3 rounded-xl bg-slate-50 p-3 dark:bg-slate-800/60">
              {swap && <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-2 text-sm">
                <dt>Sessions confirmed by both students</dt>
                <dd className="font-semibold">{confirmedSessions}/{swap.sessions}</dd>
                <dt>Valid reviews recorded</dt>
                <dd className="font-semibold">{reviewsRecorded}/2</dd>
              </dl>}
              {ownReview && <>
                <div className="border-t border-slate-200 pt-3 dark:border-slate-700">
                  <p className="mb-1 text-sm font-semibold">Rating you submitted</p>
                  <div className="flex flex-wrap items-center gap-2">
                    <span aria-hidden="true" className="flex gap-1 text-amber-600 dark:text-amber-300">
                      {[1, 2, 3, 4, 5].map(value => <Star key={value} className={`size-5 ${value <= ownReview.rating ? "fill-amber-400" : ""}`} />)}
                    </span>
                    <span className="text-sm">{ownReview.rating}/5 stars</span>
                  </div>
                </div>
                {ownReview.comment && <div>
                  <p className="text-sm font-semibold">Your comment</p>
                  <p className="whitespace-pre-wrap break-words text-sm">{ownReview.comment}</p>
                </div>}
              </>}
            </div>
            {!completed && <div role="status" className={`space-y-2 rounded-xl border p-3 text-sm ${exchangeNoticeClass.blue}`}>
              <p>{loadError ? "Your review is saved. The latest exchange status is temporarily unavailable." :
                swap?.status === "CONFIRMED" ? swap.reviewSummary?.partnerSubmitted ?
                  "Both reviews are recorded. Completion is awaiting confirmation." :
                  "Waiting for your partner's review. Your review is saved." : "Your review is saved. This exchange is closed."}</p>
              {swap && <Progress aria-label="Valid reviews recorded" value={reviewsRecorded * 50}
                className="h-2 bg-blue-100 dark:bg-slate-700 [&>div]:bg-blue-600 dark:[&>div]:bg-blue-400" />}
            </div>}
            {ownReview?.isValidated === false && <p className="text-sm">This historical review is awaiting validation. Contact an administrator if you need help.</p>}
            {!ownReview && <p className="text-sm">No review from you is recorded for this historical exchange.</p>}
            <div className="grid gap-2">
              {completed && <Button asChild className={primary}><Link to="/dashboard">Back to Dashboard</Link></Button>}
              {swapId && <div className="grid gap-2 min-[400px]:grid-cols-2">
                <Button asChild variant={completed ? "outline" : "default"} className={completed ? "" : primary}>
                  <Link to={`/swap-details/${encodeURIComponent(swapId)}`}>View Exchange</Link>
                </Button>
                <Button asChild variant="outline"><Link to={`/swap-agreement/${encodeURIComponent(swapId)}`} state={{ savedAgreement: true }}>View Agreement</Link></Button>
              </div>}
              {!completed && <Button asChild variant="outline"><Link to="/dashboard">Back to Dashboard</Link></Button>}
            </div>
          </div> : canReview ? <form onSubmit={submit} className="space-y-4">
          <div role="status" className={`rounded-xl border p-3 text-sm ${exchangeNoticeClass.green}`}>
            <p className="font-semibold">All sessions confirmed</p>
            <p>Both students confirmed all required sessions. You can now review your exchange.</p>
          </div>
          <ExchangeSummary swap={swap} compact />
          <fieldset disabled={busy} className="space-y-2 border-t border-slate-200 pt-3 text-center dark:border-slate-700">
            <legend className="px-2 font-semibold">How was your skill exchange?</legend>
            <div className="flex flex-wrap justify-center gap-0.5 sm:gap-2">
              {[1,2,3,4,5].map(num=><label key={num} className="cursor-pointer rounded-lg">
                <input type="radio" name="rating" required value={num} checked={rating===num} onChange={()=>setRating(num)} aria-label={`${num} out of 5 stars`} className="peer sr-only" />
                <Star aria-hidden="true" className={`size-11 rounded-md p-1.5 peer-focus-visible:outline-2 peer-focus-visible:outline-offset-2 peer-focus-visible:outline-blue-600 dark:peer-focus-visible:outline-blue-300 ${rating>=num?"fill-amber-400 text-amber-600 dark:text-amber-300":"text-slate-500 dark:text-slate-400"}`} />
              </label>)}
            </div>
            <p className="text-sm text-slate-600 dark:text-slate-300" aria-live="polite">{rating ? `${rating} out of 5 stars selected` : "Select a star to rate your experience."}</p>
          </fieldset>
          <div className="space-y-2">
            <label htmlFor="evaluation-comment" className="block font-semibold">Comment <span className="font-normal">(optional)</span></label>
            <textarea id="evaluation-comment" maxLength={2000} disabled={busy} aria-describedby="evaluation-limit" value={comment} onChange={e=>setComment(e.target.value)} placeholder="What went well? What could be improved?" className="min-h-28 w-full rounded-xl border border-slate-300 bg-slate-50 p-4 text-sm text-slate-900 placeholder:text-slate-500 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:border-slate-600 dark:bg-slate-950 dark:text-slate-100 dark:placeholder:text-slate-400 dark:focus-visible:outline-blue-300" />
            <p id="evaluation-limit" className="text-xs text-slate-600 dark:text-slate-400">{comment.length}/2,000 characters</p>
          </div>
          <p className={`rounded-xl border p-3 text-sm ${exchangeNoticeClass.blue}`}>The exchange is complete after both students submit a valid review.</p>
          <Button type="submit" disabled={busy||rating<1} className={`w-full ${primary}`}>{busy?<><Loader2 aria-hidden="true" className="mr-2 size-4 animate-spin" />Saving review...</>:"Submit Review"}</Button>
        </form>:<p role="status" className="mt-5">{completed?"Exchange completed. No review from you is recorded for this historical exchange.":swap?.status==="CONFIRMED"?"Reviews become available after both students confirm all required sessions.":swap?.status==="PENDING_AGREEMENT"?"Approve the agreement and complete your sessions before reviewing.":"Reviews are closed for this exchange."}</p>}
        {loadError&&<Button variant="outline" className="mt-5" onClick={()=>void refresh()}>Retry status check</Button>}
      </section>
    </div>
  </main>;
}
