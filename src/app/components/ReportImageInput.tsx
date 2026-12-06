import { useEffect, useId, useRef, useState } from "react";
import { ImagePlus, LockKeyhole } from "lucide-react";
import { Button } from "@/app/components/ui/button";
import { api, authenticatedFetch } from "@/app/lib/api";
import { API_BASE_URL } from "@/config";

const accepted = ["image/jpeg", "image/png", "image/webp"];

export function useReportImage(enabled = true) {
  const [available, setAvailable] = useState(false);
  const [image, setImage] = useState<File | null>(null);
  const [preview, setPreview] = useState("");
  const [error, setError] = useState("");
  const [checking, setChecking] = useState(false);
  const sequence = useRef(0);
  const fileInput = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!enabled) return;
    let live = true;
    const controller = new AbortController();
    void api("/reports/capabilities", { signal: controller.signal })
      .then(value => { if (live) setAvailable(value.imageEvidenceEnabled === true); })
      .catch(() => { if (live) setAvailable(false); });
    return () => { live = false; sequence.current++; controller.abort(); };
  }, [enabled]);

  useEffect(() => {
    setPreview("");
    if (!image) return;
    const url = URL.createObjectURL(image);
    setPreview(url);
    return () => URL.revokeObjectURL(url);
  }, [image]);

  function remove() {
    sequence.current++;
    setImage(null);
    setError("");
    setChecking(false);
    if (fileInput.current) fileInput.current.value = "";
  }

  async function select(file?: File) {
    if (!file) return;
    const request = ++sequence.current;
    setError("");
    setChecking(false);
    if (!accepted.includes(file.type) || file.size === 0 || file.size > 5 * 1024 * 1024) {
      setImage(null);
      setError("Choose one JPG, PNG or WebP image no larger than 5 MiB, or remove the selection.");
      return;
    }
    setChecking(true);
    try {
      const bitmap = await createImageBitmap(file);
      const valid = bitmap.width <= 8000 && bitmap.height <= 8000 && bitmap.width * bitmap.height <= 16000000;
      bitmap.close();
      if (!valid) throw new Error();
      if (request === sequence.current) setImage(file);
    } catch {
      if (request === sequence.current) {
        setImage(null);
        setError("Choose a valid image up to 8,000 pixels per side and 16 megapixels, or remove the selection.");
      }
    } finally {
      if (request === sequence.current) setChecking(false);
    }
  }
  return { available, image, preview, error, checking, fileInput, select, remove };
}

function fileSize(bytes: number) {
  if (bytes >= 1024 * 1024) return `${(bytes / (1024 * 1024)).toFixed(1)} MiB`;
  if (bytes >= 1024) return `${(bytes / 1024).toFixed(1)} KiB`;
  return `${bytes} bytes`;
}

export function ReportImageInput({ selection, disabled }: { selection: ReturnType<typeof useReportImage>; disabled: boolean }) {
  const id = useId();
  const action = useRef<HTMLButtonElement>(null);
  const selected = !!selection.image;
  const actionLabel = selected ? "Replace Image" : "Attach photo";
  return <div className="space-y-2.5">
    <label id={id + "-label"} htmlFor={id} className="block text-sm font-semibold">Supporting Evidence (Optional)</label>
    <input ref={selection.fileInput} id={id} type="file" accept={accepted.join(",")} disabled={disabled} tabIndex={-1}
      aria-describedby={`${id}-help ${id}-privacy${selection.error ? ` ${id}-error` : ""}`}
      aria-invalid={!!selection.error} className="sr-only"
      onChange={event => {
        const file = event.currentTarget.files?.[0];
        event.currentTarget.value = "";
        void selection.select(file);
      }} />

    <div className={selected ? "space-y-3 rounded-xl border border-slate-200 bg-slate-50 p-3 dark:border-slate-700 dark:bg-slate-800/60" : "space-y-2"}>
      {selection.image && (
        <div className="flex min-w-0 items-center gap-3">
          {selection.preview && <img src={selection.preview} alt="Selected supporting evidence preview"
            className="size-16 shrink-0 rounded-lg border border-slate-200 bg-white object-contain dark:border-slate-700 dark:bg-slate-900" />}
          <div className="min-w-0 space-y-0.5">
            <p className="text-sm font-semibold [overflow-wrap:anywhere]">{selection.image.name}</p>
            <p className="text-xs text-slate-600 dark:text-slate-300">{fileSize(selection.image.size)}</p>
          </div>
        </div>
      )}
      <div className={selected ? "flex flex-wrap gap-2" : "space-y-2"}>
        <Button ref={action} type="button" size={selected ? "sm" : "default"} variant="outline" disabled={disabled}
          aria-label={actionLabel} aria-describedby={id + "-help"} onClick={() => selection.fileInput.current?.click()}
          className={selected
            ? "rounded-lg border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-200"
            : "h-auto min-h-24 w-full flex-col gap-1 whitespace-normal rounded-xl border-dashed border-blue-200 bg-slate-50 px-3 py-4 text-blue-700 hover:bg-blue-50 hover:text-blue-800 dark:border-blue-900 dark:bg-slate-800/60 dark:text-blue-300 dark:hover:bg-blue-950/50 dark:hover:text-blue-200"}>
          <ImagePlus className={selected ? "size-4" : "mb-1 size-5"} aria-hidden="true" />
          <span className="font-semibold">{actionLabel}</span>
          {!selected && <span id={id + "-help"} className="text-xs font-normal text-slate-600 dark:text-slate-300">JPEG, PNG or WebP · Max 5 MiB</span>}
        </Button>
        {(selected || selection.error) && <Button type="button" size="sm" variant="outline" disabled={disabled}
          className="rounded-lg border-slate-200 text-slate-700 dark:border-slate-700 dark:text-slate-200"
          onClick={() => { selection.remove(); action.current?.focus(); }}>Remove Image</Button>}
      </div>
    </div>
    {selected && <span id={id + "-help"} className="sr-only">JPEG, PNG or WebP · Max 5 MiB</span>}
    <p id={id + "-privacy"} className="flex items-start gap-1.5 text-xs text-slate-600 dark:text-slate-300">
      <LockKeyhole className="mt-0.5 size-3.5 shrink-0" aria-hidden="true" />
      Only authorized administrators reviewing the report can see the attachment.
    </p>
    {selection.checking && <p role="status" className="text-sm">Checking image...</p>}
    {selection.error && <p id={id + "-error"} role="alert" className="text-sm text-red-700 dark:text-red-300">{selection.error}</p>}
  </div>;
}

export async function submitReportImage(path: string, form: FormData) {
  const response = await authenticatedFetch(API_BASE_URL + path, { method: "POST", body: form });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Image upload failed. Your selected image has been retained.");
  }
}
