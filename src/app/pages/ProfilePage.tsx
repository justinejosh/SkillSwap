import { PersonalName } from "@/app/components/PersonalName";
import { normalizePersonalName, personalNameError } from "@/app/lib/personalName";
import { NameFieldFeedback } from "@/app/components/NameFieldFeedback";
import { previewProfilePhoto } from "@/app/lib/profilePhoto";
import { KnoxiteLogo } from "@/app/components/KnoxiteLogo";
import { LoadingContent } from "@/app/components/PageSkeleton";
import LegalNoticeDialog from "@/app/components/LegalNoticeDialog";
import GoogleSignIn from "@/app/components/GoogleSignIn";
import { authenticatedFetch } from "@/app/lib/api";
import { api } from "@/app/lib/api";
import { PortfolioContent } from "@/app/pages/PublicProfilePage";
import { useState, useEffect, useRef } from "react";
import { Link, useNavigate } from "react-router";
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle, DialogTrigger } from "@/app/components/ui/dialog";
import { Button } from "@/app/components/ui/button";
import { Input } from "@/app/components/ui/input";
import { Label } from "@/app/components/ui/label";
import { Card, CardContent } from "@/app/components/ui/card";
import { PersonAvatar } from "@/app/components/ui/avatar";
import {
  ArrowLeft,
  Star,
  Loader2,
  Save,
  Repeat,
  Users,
  FileText,
} from "lucide-react";
import { API_BASE_URL } from "@/config";

const primaryButtonClass =
  "bg-blue-600 text-white hover:bg-blue-700 dark:bg-blue-600 dark:text-white dark:hover:bg-blue-500";

const secondaryButtonClass =
  "border-blue-200 bg-blue-50/80 text-blue-700 hover:bg-blue-100 hover:text-blue-800 dark:border-blue-800/80 dark:bg-blue-950/60 dark:text-blue-300 dark:hover:bg-blue-900/60 dark:hover:text-blue-200";

export default function ProfilePage() {
  const navigate = useNavigate();

  const [profile, setProfile] = useState<any>(null);
  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [showTermsModal, setShowTermsModal] = useState(false);

  const [name, setName] = useState("");
  const [nameError, setNameError] = useState("");
  const [bio, setBio] = useState("");
  const [gender, setGender] = useState("Prefer not to say");
  const [avatarUrl, setAvatarUrl] = useState("");
  const [unavailableAvatar, setUnavailableAvatar] = useState<string>();
  const [googleLinked, setGoogleLinked] = useState(false);
  const [showGooglePhoto, setShowGooglePhoto] = useState(false);
  const [photoBusy, setPhotoBusy] = useState(false);
  const [photoError, setPhotoError] = useState("");
  const [photoNotice, setPhotoNotice] = useState("");

  const [programId, setProgramId] = useState("");
  const [yearLevelId, setYearLevelId] = useState("");
  const [academicOptions, setAcademicOptions] = useState<{
    programs: any[];
    yearLevels: any[];
  }>({ programs: [], yearLevels: [] });
  const [profileError, setProfileError] = useState("");
  const [profileNotice, setProfileNotice] = useState("");
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [photoOpen, setPhotoOpen] = useState(false);
  const [photoDraft, setPhotoDraft] = useState<{ url: string; bytes?: ArrayBuffer; save?: () => Promise<{ avatarUrl: string }> } | null>(null);
  const photoSaving = useRef(false);

  function changePhotoDialog(open: boolean) {
    if (photoBusy || photoSaving.current) return;
    setPhotoOpen(open);
    setPhotoDraft(null);
    setPhotoError("");
    setShowGooglePhoto(false);
    if (open) setPhotoNotice("");
  }

  useEffect(() => {
    fetchUserProfile();
    api("/academic-options")
      .then(setAcademicOptions)
      .catch((e) => setProfileError(e.message));
    const controller = new AbortController();
    void api<{ googleLinked?: boolean }>("/auth/methods", { signal: controller.signal })
      .then(methods => setGoogleLinked(methods.googleLinked === true))
      .catch(() => { /* Upload and initials remain available. */ });
    return () => controller.abort();
  }, []);

  const fetchUserProfile = async () => {
    try {
      const token = localStorage.getItem("knoxite_token");
      if (!token) {
        navigate("/");
        return;
      }

      const response = await authenticatedFetch(`${API_BASE_URL}/profile/`, {
        headers: {
          Authorization: `Bearer ${token}`,
          "bypass-tunnel-reminder": "true",
        },
      });

      if (response.ok) {
        const data = await response.json();
        if (localStorage.getItem("knoxite_token") === token) {
          try {
            const current = JSON.parse(
              localStorage.getItem("knoxite_user") || "{}",
            );
            if (current.id === data.id) {
              localStorage.setItem(
                "knoxite_user",
                JSON.stringify({
                  ...current,
                  name: data.name,
                  email: data.email,
                  avatarUrl: data.avatarUrl,
                }),
              );
            }
          } catch {}
        }
        setProfile(data);
        setProgramId(data.programId || "");
        setYearLevelId(data.yearLevelId || "");
        setName(data.name || "");
        setBio(data.bio || "");
        setGender(data.gender || "Prefer not to say");
        setAvatarUrl(data.avatarUrl || "");
      } else {
        const data = await response.json();
        setProfileError(data.error || "Unable to fetch profile.");
      }
    } catch (error) {
      setProfileError("Unable to fetch profile. Please retry.");
      console.error("Error fetching profile:", error);
    } finally {
      setIsLoading(false);
    }
  };

  function showSavedPhoto(avatar: string) {
    setAvatarUrl(avatar);
    setProfile((current: typeof profile) => current ? { ...current, avatarUrl: avatar } : current);
    setPhotoNotice(avatar ? "Profile photo saved." : "Your avatar now uses initials.");
    setShowGooglePhoto(false);
    try {
      const current = JSON.parse(localStorage.getItem("knoxite_user") || "{}");
      if (current.id === profile?.id) localStorage.setItem("knoxite_user", JSON.stringify({ ...current, avatarUrl: avatar }));
    } catch {}
  }

  async function savePhoto() {
    if (!photoDraft || photoBusy || photoSaving.current) return;
    photoSaving.current = true;
    setPhotoBusy(true);
    setPhotoError("");
    try {
      if (photoDraft.save) {
        const result = await photoDraft.save();
        showSavedPhoto(result.avatarUrl);
      } else if (photoDraft.bytes) {
        const result = await api<{ avatarUrl: string }>("/profile/photo", {
          method: "POST",
          headers: { "Content-Type": "application/octet-stream" },
          body: photoDraft.bytes,
        });
        showSavedPhoto(result.avatarUrl);
      } else {
        await api("/profile/update", { method: "PUT", body: JSON.stringify({ avatarUrl: photoDraft.url }) });
        showSavedPhoto(photoDraft.url);
      }
      setPhotoOpen(false);
      setPhotoDraft(null);
    } catch (error) {
      setPhotoError(error instanceof Error ? error.message : "Could not save your profile photo.");
    } finally {
      photoSaving.current = false;
      setPhotoBusy(false);
    }
  }

  const handleImageChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = "";
    if (!file) return;

    setPhotoBusy(true);
    setPhotoError("");
    setPhotoNotice("");
    setPhotoDraft(null);
    try {
      setPhotoDraft(await previewProfilePhoto(file));
    } catch (error) {
      setPhotoError(error instanceof Error ? error.message : "This photo could not be opened. Choose another image.");
    } finally {
      setPhotoBusy(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setProfileError("");
    setProfileNotice("");
    const nameChanged = name !== (profile?.name ?? "");
    const normalizedName = nameChanged ? normalizePersonalName(name) : undefined;
    if (nameChanged && !normalizedName) { setNameError(personalNameError); return; }
    setNameError("");
    setIsSaving(true);
    try {
      const token = localStorage.getItem("knoxite_token");
      const url = `${API_BASE_URL}/profile/update`;

      const response = await authenticatedFetch(url, {
        method: "PUT",
        headers: {
          "Content-Type": "application/json",
          Authorization: `Bearer ${token}`,
          "bypass-tunnel-reminder": "true",
        },
        body: JSON.stringify({
          ...(nameChanged && { name: normalizedName }),
          bio,
          gender,
          programId,
          yearLevelId,
        }),
      });

      if (response.ok) {
        setProfileNotice("Profile updated.");
        fetchUserProfile();
      } else {
        const data = await response.json();
        setProfileError(data.error || "Profile update failed.");
      }
    } catch (error) {
      setProfileError(
        error instanceof Error
          ? error.message
          : "Unable to save your profile. Please retry.",
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <div className="min-h-screen knoxite-surface text-slate-900 dark:text-slate-100 font-sans flex flex-col relative transition-colors duration-200">
      <div className="sticky top-3 z-30 px-4 sm:px-6">
        <header className="knoxite-student-header max-w-4xl mx-auto">
          <div className="flex items-center gap-2.5">
            <Button
              variant="ghost"
              size="icon"
              onClick={() => navigate("/dashboard")}
              className="knoxite-student-back text-blue-600 dark:text-blue-400 hover:bg-blue-50 dark:hover:bg-slate-800 hover:text-blue-700 transition-colors shrink-0"
              title="Back to Dashboard"
            >
              <ArrowLeft className="size-4" />
            </Button>

            <div className="h-4 w-[1px] bg-slate-200 dark:bg-slate-800 mx-0.5 hidden sm:block" />

            <Link
              to="/dashboard"
              aria-label="Knoxite dashboard"
              className="flex min-w-0 items-center gap-2 rounded-lg focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 dark:focus-visible:outline-blue-300"
            >
              <KnoxiteLogo className="size-9" />
              <span className="text-lg font-black text-slate-900 dark:text-white tracking-tight">
                Account Settings
              </span>
            </Link>
          </div>
        </header>
      </div>

      <main className="max-w-2xl mx-auto w-full px-4 sm:px-6 pt-5 pb-12 space-y-4 relative z-10">
        {isLoading ? (
          <LoadingContent layout="profile" label="Loading your profile..." />
        ) : (
          <>
            <div className="space-y-0.5 text-center sm:text-left">
              <h1 className="text-2xl font-black text-slate-900 dark:text-white tracking-tight">
                Profile Configuration
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Update your campus identity, avatar, and academic biography.
              </p>
            </div>

            <Card className="border-slate-200/90 dark:border-slate-800 shadow-sm rounded-3xl overflow-hidden bg-white dark:bg-slate-900">
              <CardContent className="pt-6 px-5 sm:px-8 pb-6">
                <div className="flex flex-col items-center text-center mb-5 pb-5 border-b border-slate-100 dark:border-slate-800">
                  <div className="mb-3">
                    <PersonAvatar className="size-24 border-4 border-white dark:border-slate-800 shadow-md ring-1 ring-slate-200 dark:ring-slate-700" name={name} src={avatarUrl} onUnavailable={() => setUnavailableAvatar(avatarUrl)} />

                  </div>

                  <h2 className="text-xl font-black text-slate-900 dark:text-white">
                    <PersonalName>{profile?.name}</PersonalName>
                  </h2>
                  <p className="text-slate-500 dark:text-slate-400 text-xs font-medium mt-0.5 max-w-full [overflow-wrap:anywhere]">
                    {profile?.email}
                  </p>
                  <Dialog open={photoOpen} onOpenChange={changePhotoDialog}>
                    <DialogTrigger asChild>
                      <Button type="button" variant="outline" className="mt-3 min-h-11">Change photo</Button>
                    </DialogTrigger>
                    <DialogContent className="max-h-[calc(100dvh-2rem)] overflow-y-auto">
                      <DialogHeader>
                        <DialogTitle>Profile photo</DialogTitle>
                        <DialogDescription>Preview your choice before saving.</DialogDescription>
                      </DialogHeader>
                      <div className="flex items-center gap-3">
                        <PersonAvatar className="size-16" name={name} src={photoDraft?.url ?? (unavailableAvatar === avatarUrl ? "" : avatarUrl)} />
                        <div className="min-w-0 text-sm">
                          <p>Saved: {/^https:\/\/lh[3-6]\.googleusercontent\.com\//.test(avatarUrl)
                            ? "Google photo" : avatarUrl ? "Uploaded photo" : "Initials"}</p>
                          {photoDraft && <p className="text-muted-foreground">Preview: {photoDraft.save ? "Google photo" : photoDraft.url ? "Uploaded photo" : "Initials"}</p>}
                        </div>
                      </div>
                      <input type="file" ref={fileInputRef} onChange={handleImageChange} accept="image/png, image/jpeg, image/webp" className="hidden" />
                      <div className="flex flex-wrap gap-2">
                        <Button type="button" variant="outline" className="min-h-11" aria-describedby="profile-photo-formats" disabled={photoBusy} onClick={() => { setShowGooglePhoto(false); fileInputRef.current?.click(); }}>Upload photo</Button>
                        {googleLinked && <Button type="button" variant="outline" className="min-h-11" disabled={photoBusy} aria-expanded={showGooglePhoto}
                          onClick={() => { setPhotoError(""); setShowGooglePhoto(value => !value); }}>Use Google photo</Button>}
                        <Button type="button" variant="outline" className="min-h-11" disabled={photoBusy} onClick={() => {
                          setShowGooglePhoto(false);
                          setPhotoError("");
                          setPhotoDraft({ url: "" });
                        }}>Use initials</Button>
                      </div>
                      <p id="profile-photo-formats" className="text-sm text-muted-foreground">JPG, PNG or WebP. Maximum file size: 5 MB.</p>
                      {showGooglePhoto && <GoogleSignIn onPhoto={(url, save) => {
                        setPhotoDraft({ url, save });
                        setShowGooglePhoto(false);
                      }} />}
                      {photoError && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{photoError}</p>}
                      <DialogFooter>
                        <DialogClose asChild><Button type="button" variant="outline" className="min-h-11" disabled={photoBusy}>Cancel</Button></DialogClose>
                        <Button type="button" className="min-h-11" disabled={!photoDraft || photoBusy} onClick={() => void savePhoto()}>{photoSaving.current ? "Saving…" : "Save changes"}</Button>
                      </DialogFooter>
                    </DialogContent>
                  </Dialog>


                  {/* Unified 3-Column Pipe-Divided Scoreboard */}
                  <div
                    role="group"
                    aria-label="Exchange statistics"
                    className="grid grid-cols-3 divide-x divide-slate-200/80 dark:divide-slate-700 mt-4 py-3 px-0 sm:px-2 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/70 dark:border-slate-800 w-full max-w-md"
                  >
                    <div className="min-w-0 text-center px-0 sm:px-2">
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 uppercase font-bold tracking-widest block mb-0.5">
                        Rating
                      </span>
                      <div className="flex items-center justify-center gap-1">
                        <Star className="hidden sm:block size-3.5 fill-amber-400 text-amber-400 shrink-0" />
                        <span
                          className={`${
                            profile?.metrics?.averageRating == null
                              ? "text-xs font-semibold leading-normal"
                              : "text-lg font-black"
                          } text-slate-900 dark:text-white`}
                        >
                          {profile?.metrics?.averageRating == null
                            ? "No reviews yet"
                            : Number(profile.metrics.averageRating).toFixed(1)}
                        </span>
                      </div>
                    </div>

                    <div className="min-w-0 text-center px-1 sm:px-2">
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 uppercase font-bold tracking-widest block mb-0.5">
                        Swaps
                      </span>
                      <div className="flex items-center justify-center gap-1">
                        <Repeat className="size-3.5 text-blue-600 dark:text-blue-400 shrink-0" />
                        <span
                          className={`${
                            profile?.metrics?.completedSwaps == null
                              ? "text-xs font-semibold"
                              : "text-lg font-black"
                          } text-slate-900 dark:text-white`}
                        >
                          {profile?.metrics?.completedSwaps == null
                            ? "Awaiting validation"
                            : profile.metrics.completedSwaps}
                        </span>
                      </div>
                    </div>

                    <div className="min-w-0 text-center px-1 sm:px-2">
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 uppercase font-bold tracking-widest block mb-0.5">
                        Partners
                      </span>
                      <div className="flex items-center justify-center gap-1">
                        <Users className="size-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span
                          className={`${
                            profile?.metrics?.uniqueRatingPartners == null
                              ? "text-xs font-semibold"
                              : "text-lg font-black"
                          } text-slate-900 dark:text-white`}
                        >
                          {profile?.metrics?.uniqueRatingPartners == null
                            ? "Unavailable"
                            : profile.metrics.uniqueRatingPartners}
                        </span>
                      </div>
                    </div>
                  </div>
                  <div className="mt-1 min-h-5 text-sm text-emerald-700 dark:text-emerald-300">{photoNotice && <p role="status">{photoNotice}</p>}</div>
                </div>

                <form
                  onSubmit={handleSave}
                  className="space-y-4 max-w-2xl mx-auto"
                >
                  {profileNotice && (
                    <p
                      role="status"
                      className="text-sm text-green-800 dark:text-green-300"
                    >
                      {profileNotice}
                    </p>
                  )}
                  {profileError && (
                    <p
                      role="alert"
                      className="text-sm text-red-700 dark:text-red-300"
                    >
                      {profileError}
                    </p>
                  )}
                  <div className="space-y-2"><Label htmlFor="gender">Gender Identity</Label><select id="gender" value={gender} onChange={e=>setGender(e.target.value)} className="w-full rounded-lg border bg-white p-2 dark:bg-slate-800"><option>Prefer not to say</option><option>Male</option><option>Female</option></select></div>
                  <div className="space-y-2">
                    <Label htmlFor="program">College program</Label>
                    <select
                      required
                      id="program"
                      value={programId}
                      onChange={(e) => {
                        setProgramId(e.target.value);
                        setYearLevelId("");
                      }}
                      className="w-full rounded-lg border p-2 dark:bg-slate-800"
                    >
                      <option value="">Choose college program</option>
                      {academicOptions.programs.map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.label}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-2">
                    <Label htmlFor="year-level">Year level</Label>
                    <select
                      required
                      id="year-level"
                      value={yearLevelId}
                      onChange={(e) => setYearLevelId(e.target.value)}
                      className="w-full rounded-lg border p-2 dark:bg-slate-800"
                    >
                      <option value="">Choose year level</option>
                      {(
                        academicOptions.programs.find((p) => p.id === programId)
                          ?.yearLevels || []
                      ).map((y: any) => (
                        <option key={y.id} value={y.id}>
                          {y.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-300">
                    Program and year level are self-reported. Department is
                    derived from your program after official mapping
                    confirmation. Academic similarity compares department and
                    year level, never physical distance.
                  </p>
                  {academicOptions.programs.find((p) => p.id === programId)
                    ?.proposedDepartment && (
                    <p className="text-xs text-amber-700 dark:text-amber-300">
                      Proposed college:{" "}
                      {
                        academicOptions.programs.find((p) => p.id === programId)
                          ?.proposedDepartment.name
                      }
                      . Campus confirmation is pending; this draft is excluded
                      from academic similarity in recommendation scores.
                    </p>
                  )}
                  {(!academicOptions.programs.length ||
                    !academicOptions.yearLevels.length) && (
                    <p className="text-xs">
                      Official academic choices are awaiting administrator
                      configuration.
                    </p>
                  )}

                  <div className="space-y-1">
                    <Label
                      htmlFor="name"
                      className="text-[10px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider"
                    >
                      Display Name
                    </Label>
                    <Input
                      id="name"
                      value={name}
                      autoComplete="name"
                      aria-invalid={!!nameError}
                      aria-describedby="profile-name-feedback"
                      onChange={(e) => { setName(e.target.value); setNameError(""); }}
                      onBlur={() => setNameError(name !== profile?.name && !normalizePersonalName(name) ? personalNameError : "")}
                      className="border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 text-slate-900 dark:text-white focus-visible:ring-blue-600 h-10 font-semibold rounded-xl text-xs"
                    />
                    <NameFieldFeedback id="profile-name-feedback" error={nameError} />
                  </div>

                  <div className="space-y-1">
                    <Label
                      htmlFor="bio"
                      className="text-[10px] font-bold text-slate-600 dark:text-slate-300 uppercase tracking-wider"
                    >
                      Academic Biography
                    </Label>
                    <textarea
                      id="bio"
                      rows={3}
                      value={bio}
                      onChange={(e) => setBio(e.target.value)}
                      placeholder="Summarize your academic strengths and learning goals..."
                      className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 p-3 text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-blue-600 min-h-[75px] resize-none"
                    />
                  </div>

                  <div className="pt-1 space-y-3">
                    <Button
                      type="submit"
                      disabled={isSaving}
                      className="w-full bg-blue-600 hover:bg-blue-700 text-white h-10 rounded-xl font-bold text-xs shadow-sm shadow-blue-600/20 active:scale-[0.99] transition-all"
                    >
                      {isSaving ? (
                        <Loader2 className="animate-spin mr-2 size-3.5" />
                      ) : (
                        <Save className="mr-2 size-3.5" />
                      )}
                      Save Profile Configuration
                    </Button>

                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex justify-center">
                      <button
                        type="button"
                        onClick={() => setShowTermsModal(true)}
                        className="inline-flex min-h-11 items-center gap-1.5 text-sm font-semibold text-blue-700 dark:text-blue-300 hover:underline"
                      >
                        <FileText className="size-3.5" />
                        <span>View Terms of Service & Privacy Policy</span>
                      </button>

                    </div>
                  </div>
                </form>
              </CardContent>
            </Card>

            {profile && profile.role !== "ADMIN" && (
              <div className="mx-auto mt-6 max-w-4xl rounded-3xl border border-slate-200/90 bg-white p-5 sm:p-6 shadow-sm dark:border-slate-800 dark:bg-slate-900">
                <h2 className="mb-4 text-lg font-bold">My Skill Portfolio</h2>
                <PortfolioContent profile={profile} />
                <div className="mt-5 flex flex-wrap gap-3 border-t border-slate-100 pt-4 dark:border-slate-800">
                  <Button
                    className={primaryButtonClass}
                    onClick={() => navigate(`/students/${profile.id}`)}
                  >
                    View Public Profile
                  </Button>
                  <Button
                    variant="outline"
                    className={secondaryButtonClass}
                    onClick={() => navigate("/my-skills")}
                  >
                    Manage Skills
                  </Button>
                </div>
              </div>
            )}

          </>
        )}
      </main>

      <LegalNoticeDialog
        document={showTermsModal ? "summary" : null}
        onClose={() => setShowTermsModal(false)}
      />
    </div>
  );
}
