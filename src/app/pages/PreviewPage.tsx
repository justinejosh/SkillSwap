import { useNavigate } from "react-router";
import { Button } from "@/app/components/ui/button";

export default function PreviewPage() {
  const navigate = useNavigate();

  const scrollToSection = (id: string) => {
    const el = document.getElementById(id);
    if (el) el.scrollIntoView({ behavior: "smooth" });
  };

  return (
    <div className="min-h-screen bg-white text-slate-900 selection:bg-blue-600 selection:text-white overflow-x-hidden relative">

      <svg
        aria-hidden="true"
        viewBox="0 0 1440 1600"
        preserveAspectRatio="none"
        className="hidden md:block pointer-events-none absolute inset-0 h-full w-full z-0"
      >
        <path
          d="M 1340 0
             C 1290 250, 1255 435, 920 495
             C 600 550, 110 515, 65 815
             C 20 1090, 340 1135, 960 1135
             C 1315 1135, 1365 1210, 1385 1600
             L 1440 1600
             L 1440 0 Z"
          fill="#80ade8"
        />
      </svg>

      {/*for mobile */}
      <svg
        aria-hidden="true"
        viewBox="0 0 390 2200"
        preserveAspectRatio="none"
        className="md:hidden pointer-events-none absolute inset-0 h-full w-full z-0"
      >
        <path
          d="M 365 0
             C 350 320, 330 560, 220 635
             C 110 710, 22 720, 16 1120
             C 10 1510, 110 1560, 250 1575
             C 345 1585, 365 1700, 375 2200
             L 390 2200
             L 390 0 Z"
          fill="#80ade8"
        />
      </svg>


      <div className="sticky top-4 z-50 px-4 sm:px-6">
        <nav className="max-w-5xl mx-auto flex items-center justify-between px-5 py-3.5 rounded-2xl bg-white/90 backdrop-blur-md border border-slate-200/80 shadow-xs">
          <div
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
            className="flex items-center gap-2.5 cursor-pointer"
          >
            <div className="size-9 bg-blue-600 rounded-xl flex items-center justify-center text-white font-black text-lg shadow-xs shadow-blue-600/20">
              K
            </div>
            <span className="text-xl font-black text-slate-900 tracking-tight">
              Knoxite
            </span>
          </div>

          <div className="flex items-center gap-2.5">
            <Button
              variant="ghost"
              onClick={() => scrollToSection("how-it-works")}
              className="hidden sm:inline-flex mr-2 text-slate-700 hover:text-blue-600 font-semibold rounded-xl"
            >
              How It Works
            </Button>

            <div
              className="hidden sm:block h-5 w-px bg-slate-200 mx-1"
              aria-hidden="true"
            />

            <Button
              variant="ghost"
              onClick={() => navigate("/login")}
              className="text-slate-700 hover:text-blue-600 font-semibold rounded-xl"
            >
              Log in
            </Button>
            <Button
              onClick={() => navigate("/signup")}
              className="h-9 px-4 text-sm font-bold bg-blue-600 hover:bg-blue-700 text-white rounded-xl shadow-xs transition-colors"
            >
              Join Now
            </Button>
          </div>
        </nav>
      </div>


      <header className="relative z-10 pt-16 pb-20 md:pt-24 md:pb-28 px-6 max-w-4xl mx-auto text-center">
        <div className="space-y-6">
          <h1 className="font-serif text-5xl sm:text-6xl md:text-7xl font-normal text-slate-950 leading-[1.08] tracking-tight">
            Don't just learn.{" "}
            <span className="block italic text-blue-600">Exchange.</span>
          </h1>

          <p className="text-lg sm:text-xl text-slate-600 max-w-2xl mx-auto leading-relaxed">
            Learn new skills from fellow students without spending money. Just
            simply swap what you know with what you want to learn.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3 pt-2">
            <Button
              size="lg"
              onClick={() => navigate("/signup")}
              className="h-11 sm:h-13 px-6 sm:px-8 w-full max-w-[260px] sm:max-w-none sm:w-auto text-sm sm:text-base font-bold bg-blue-600 hover:bg-blue-700 text-white rounded-xl sm:rounded-2xl shadow-md shadow-blue-600/20 transition-colors"
            >
              Start Swapping Skills
            </Button>
            <Button
              size="lg"
              variant="outline"
              onClick={() => navigate("/login")}
              className="h-11 sm:h-13 px-6 sm:px-7 w-full max-w-[260px] sm:max-w-none sm:w-auto text-sm sm:text-base font-semibold bg-white/95 hover:bg-slate-50 text-slate-700 border-slate-200 rounded-xl sm:rounded-2xl transition-colors"
            >
              Explore KnoxHub
            </Button>
          </div>
        </div>
      </header>


      <section id="how-it-works" className="relative z-10 pt-16 pb-28 md:pt-24 md:pb-36 px-6 max-w-4xl mx-auto text-center">
        <div className="max-w-5xl mx-auto space-y-10 sm:space-y-12">
          <div className="text-center max-w-xl mx-auto">
            <h2 className="text-3xl sm:text-4xl font-black text-slate-900 tracking-tight">
              Start swapping skills in three steps.
            </h2>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 sm:gap-6 max-w-sm mx-auto md:max-w-none">
            {[
              {
                step: "01",
                title: "Set Up Your Skill Profile",
                desc: "List the technical or academic topics you can teach alongside the skills you want to learn.",
              },
              {
                step: "02",
                title: "Match & Start Swapping",
                desc: "Let the system automatically match your preferred skills with others, or browse KnoxHub to explore more skills.",
              },
              {
                step: "03",
                title: "Complete & Leave Feedback",
                desc: "Wrap up your session, confirm completion with the other student, and leave a review on their profile.",
              },
            ].map((item) => (
              <div
                key={item.step}
                className="p-5 sm:p-7 rounded-2xl sm:rounded-3xl bg-white/95 backdrop-blur-xs border border-blue-100/90 shadow-2xs space-y-2.5 sm:space-y-3"
              >
                <div className="flex items-center gap-3">
                  <span className="text-2xl sm:text-3xl font-black text-blue-600 leading-none shrink-0">
                    {item.step}
                  </span>
                  <h3 className="text-base sm:text-lg font-bold text-slate-900 leading-snug">
                    {item.title}
                  </h3>
                </div>
                <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      </section>


      <section className="relative z-10 pt-36 pb-14 sm:pt-44 sm:pb-20 md:pt-56 px-6 max-w-5xl mx-auto">
        <div className="max-w-sm mx-auto md:max-w-none rounded-2xl sm:rounded-3xl bg-slate-900 text-white p-7 sm:p-10 md:p-14 text-center md:text-left flex flex-col md:flex-row items-center justify-between gap-6 sm:gap-8 shadow-lg">
          <div className="space-y-2 max-w-lg">
            <h2 className="text-xl sm:text-3xl font-black tracking-tight">
              Find a study partner on Knoxite today.
            </h2>
            <p className="text-slate-300 text-xs sm:text-base leading-relaxed">
              Create your student account, post your first skill swap on
              KnoxHub, and start learning with classmates.
            </p>
          </div>
          <div className="w-full md:w-auto shrink-0 flex justify-center">
            <Button
              size="lg"
              onClick={() => navigate("/signup")}
              className="h-11 sm:h-13 px-6 sm:px-7 w-full max-w-[240px] md:max-w-none md:w-auto justify-center bg-blue-600 hover:bg-blue-500 text-white font-bold rounded-xl sm:rounded-2xl text-sm sm:text-base shadow-md shadow-blue-600/25"
            >
              Create Your Account
            </Button>
          </div>
        </div>
      </section>


      <footer className="relative z-10 pb-12 pt-8 px-6 max-w-5xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-4 text-xs text-slate-500">
        <div className="flex items-center gap-2">
          <div className="size-6 bg-blue-600 rounded-lg flex items-center justify-center text-white font-black text-xs">
            K
          </div>
          <span className="font-bold text-slate-800">Knoxite</span>
          <span>Knowledge Exchange Site</span>
        </div>
        <div className="flex items-center gap-4">
          <span className="font-mono text-slate-400">v1.2.0</span>
          <span>© {new Date().getFullYear()} Knoxite</span>
        </div>
      </footer>
    </div>
  );
}