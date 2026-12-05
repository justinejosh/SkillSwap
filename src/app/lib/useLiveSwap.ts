import { useCallback, useEffect, useRef, useState } from "react";
import { api } from "./api";

// Shared read/revalidation only. Polling never calls session-activity or extends
// agreement, session or assessment deadlines.
export function useLiveSwap(swapId?:string|null) {
  const [swap,setSwap]=useState<any>(null),[loading,setLoading]=useState(true),[error,setError]=useState("");
  const sequence=useRef(0);
  const pending = useRef<{ controller: AbortController; promise: Promise<any> } | null>(null);
  const applyMutation = useCallback((snapshot: { id: string } | undefined) => {
    if (!snapshot || snapshot.id !== swapId) return;
    sequence.current++;
    pending.current?.controller.abort();
    pending.current = null;
    setSwap((current: any) => current?.id === snapshot.id ? { ...current, ...snapshot } : current);
    setLoading(false);
    setError("");
  }, [swapId]);
  const refresh=useCallback((quiet=true, afterMutation=false)=>{
    if (!swapId) {
      setError("Choose an exchange to continue.");
      setLoading(false);
      return Promise.resolve(undefined);
    }
    if (pending.current && !afterMutation) return pending.current.promise;
    pending.current?.controller.abort();
    const controller = new AbortController();
    const request = ++sequence.current;
    if (!quiet) setLoading(true);
    const promise = api(`/swaps/${encodeURIComponent(swapId)}`, { cache: "no-store", signal: controller.signal })
      .then(data => {
        if (request !== sequence.current) return;
        setSwap(data);
        setError("");
        return data;
      })
      .catch(error => {
        if (request === sequence.current) setError(error instanceof Error ? error.message : "Unable to load this exchange.");
      })
      .finally(() => {
        if (request === sequence.current) { setLoading(false); pending.current = null; }
      });
    pending.current = { controller, promise };
    return promise;
  },[swapId]);
  useEffect(()=>{
    setSwap(null);void refresh(false);
    const sync=()=>{if(document.visibilityState!=="hidden")void refresh();};
    window.addEventListener("focus",sync);window.addEventListener("pageshow",sync);document.addEventListener("visibilitychange",sync);
    return()=>{
      sequence.current++;
      pending.current?.controller.abort();
      pending.current = null;
      window.removeEventListener("focus",sync);window.removeEventListener("pageshow",sync);document.removeEventListener("visibilitychange",sync);
    };
  },[refresh]);
  useEffect(()=>{
    if(!["PENDING_AGREEMENT","CONFIRMED"].includes(swap?.status))return;
    const timer=window.setInterval(()=>{if(document.visibilityState!=="hidden")void refresh();},10000);
    return()=>window.clearInterval(timer);
  },[swap?.status,refresh]);
  return {swap,loading,error,refresh,applyMutation};
}
