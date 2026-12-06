import { useEffect, useId, useRef, useState } from "react";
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

export function ReportImageInput({ selection, disabled }: { selection: ReturnType<typeof useReportImage>; disabled: boolean }) {
  const id = useId();
  return <div className="space-y-2">
    <label htmlFor={id} className="block text-sm font-semibold">Supporting Evidence (Optional)</label>
    <input ref={selection.fileInput} id={id} type="file" accept={accepted.join(",")} disabled={disabled}
      aria-describedby={id + "-help"} className="block w-full min-w-0 text-sm"
      onChange={event => void selection.select(event.target.files?.[0])} />
    <p id={id + "-help"} className="text-xs text-slate-600 dark:text-slate-300">
      One JPG, PNG or WebP image, up to 5 MiB. Only authorized administrators can view it.
    </p>
    {selection.checking && <p role="status" className="text-sm">Checking image...</p>}
    {selection.error && <p role="alert" className="text-sm text-red-700 dark:text-red-300">{selection.error}</p>}
    {selection.preview && <img src={selection.preview} alt="Selected supporting evidence preview"
      className="max-h-48 max-w-full rounded-xl object-contain" />}
    {(selection.image || selection.error) && <Button type="button" size="sm" variant="outline" disabled={disabled}
      onClick={selection.remove}>Remove Image</Button>}
  </div>;
}

export async function submitReportImage(path: string, form: FormData) {
  const response = await authenticatedFetch(API_BASE_URL + path, { method: "POST", body: form });
  if (!response.ok) {
    const data = await response.json().catch(() => ({}));
    throw new Error(data.error || "Image upload failed. Your selected image has been retained.");
  }
}
