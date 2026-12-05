import {useCallback, useEffect, useRef} from "react";
import {driver, type Driver, type DriveStep} from "driver.js";

const TOUR_KEY = "knoxite:onboarding:v1:";
const steps:DriveStep[]=[
  {element:"#tour-knoxhub",popover:{title:"KnoxHub",description:"Browse skill exchange requests and find students you can learn with.",side:"right"}},
  {element:"#tour-my-skills",popover:{title:"My Skills",description:"Add skills you can teach and skills you want to learn.",side:"right"}},
  {element:"#tour-community-forum",popover:{title:"Community Forum",description:"Join student discussions and share useful ideas.",side:"right"}},
  {element:"#tour-leaderboard",popover:{title:"Leaderboard",description:"See eligible students ranked by student feedback and exchange activity.",side:"right"}},
  {element:"#tour-nav-messages",popover:{title:"Messages",description:"Open conversations with your swap partners.",side:"bottom",align:"end"}},
  {element:"#tour-nav-notifications",popover:{title:"Notifications",description:"Check swap requests and updates about your exchanges.",side:"bottom",align:"end"}},
  {element:"#tour-nav-profile",popover:{title:"Your Account",description:"Open your profile, account settings and theme preferences.",side:"bottom",align:"end"}},
];
function renderedTarget(selector:string){
  const target=document.querySelector<HTMLElement>(selector);
  if(!target||!target.isConnected)return null;
  const rect=target.getBoundingClientRect(),style=getComputedStyle(target);
  return rect.width>0&&rect.height>0&&style.visibility!=="hidden"&&style.display!=="none"?target:null;
}

export function useOnboardingTour(studentId: string | undefined, onInitialFinish?: () => void){
  const active=useRef<Driver|null>(null);
  const completed=useRef(new Set<string>());
  const key=studentId ? TOUR_KEY + encodeURIComponent(studentId) : null;
  const startTour=useCallback((force=false)=>{
    if(!key || active.current?.isActive() || document.querySelector(".driver-overlay, [role='dialog'][data-state='open']"))return;
    if(!force && completed.current.has(key))return;
    try{if(!force && localStorage.getItem(key)==="true")return;}catch{/* Storage restrictions must not prevent dismissal. */}
    // Never start a blocking tour with a dummy/missing/hidden initial target.
    const available=steps.filter(step=>renderedTarget(step.element as string)).map(step=>({
      ...step,
      // Resolve again on navigation so native skipMissingElement also skips
      // targets hidden after startup. Driver treats a null resolver as missing.
      element:()=>renderedTarget(step.element as string)!,
    }));
    if(!available.length)return;
    const motion=window.matchMedia("(prefers-reduced-motion: reduce)");
    let transitioning=false;
    const rememberCompletion = () => {
      completed.current.add(key);
      try { localStorage.setItem(key, "true"); } catch { /* In-memory dismissal still applies. */ }
    };
    const syncControls=()=>{
      const popover=tour.getState().popover;
      if(!popover)return;
      popover.nextButton.disabled=transitioning;
      popover.previousButton.disabled=transitioning||!tour.hasPreviousStep();
    };
    const syncMotion=()=>{
      tour.setConfig({...tour.getConfig(),animate:!motion.matches,smoothScroll:!motion.matches});
      // Driver hides the outgoing popover until halfway through its animation.
      // Restart this same step without movement when the preference changes,
      // rather than ending that animation before its new popover was created.
      if(motion.matches&&transitioning)tour.moveTo(tour.getActiveIndex()??0);
    };
    const detach = () => {
      motion.removeEventListener("change", syncMotion);
      if (active.current === tour) active.current = null;
    };
    const tour=driver({
      steps:available,
      animate:!motion.matches,
      duration:300,
      smoothScroll:!motion.matches,
      allowClose:true,
      allowKeyboardControl:true,
      skipMissingElement:true,
      overlayClickBehavior:"close",
      overlayOpacity:0.4,
      stagePadding:8,
      stageRadius:10,
      showProgress:true,
      showButtons:["previous","next","close"],
      nextBtnText:"Next",
      prevBtnText:"Previous",
      doneBtnText:"Finish",
      closeBtnLabel:"Skip tutorial",
      popoverClass:"knoxite-tour-popover",
      onHighlightStarted:()=>{transitioning=true;syncControls();},
      // A viewport change during Driver's first animation can precede its
      // settled target state. Re-measure once through Driver's own RAF queue.
      onHighlighted:()=>{tour.refresh();transitioning=false;syncControls();},
      onNextClick: () => {
        if (transitioning) return;
        if (!tour.isLastStep()) { tour.moveNext(); return; }
        tour.destroy();
        if (!force) onInitialFinish?.();
      },
      onPrevClick:()=>{if(!transitioning)tour.movePrevious();},
      onPopoverRender:popover=>{popover.closeButton.textContent="Skip";syncControls();},
      onDestroyStarted: () => {
        // Escape can dismiss during the first spotlight transition, before Driver has an active step.
        rememberCompletion();
        tour.destroy();
        detach();
      },
      onDestroyed:()=>{
        detach();
        rememberCompletion();
      },
    });
    motion.addEventListener("change",syncMotion);
    active.current=tour;
    tour.drive();
  },[key, onInitialFinish]);
  useEffect(()=>()=>{
    // Route changes, browser Back and session expiry must not leave an overlay behind.
    active.current?.destroy();active.current=null;
  },[key]);
  return{startTour};
}
