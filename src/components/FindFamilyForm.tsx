import React, { useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { X, ArrowRight, Check, Upload, FileText, Trash2 } from "lucide-react";
import { CONTACT_EMAIL, openEmail } from "../contact";
import { supabase, FILES_BUCKET } from "../lib/supabase";
import { useAuth } from "../lib/auth";
import { MAX_FILES, MAX_FILE_BYTES, RELATIONSHIPS, formatSize, type RequestFile } from "../lib/requests";

interface Props {
  onClose: () => void;
  onNavigate: (page: string) => void;
}

const inputClass =
  "w-full border-b border-neutral-200 py-3 md:py-4 focus:border-black outline-none transition-colors text-lg md:text-xl bg-transparent";
const labelClass = "text-[10px] uppercase tracking-widest font-bold text-neutral-400 block mb-2";
const primaryButton =
  "bg-black text-white py-4 md:py-6 rounded-full font-bold uppercase tracking-[0.2em] text-[10px] md:text-xs flex items-center justify-center gap-3 hover:bg-neutral-800 transition-colors disabled:opacity-50";
const secondaryButton =
  "border border-neutral-200 py-4 md:py-6 rounded-full font-bold uppercase tracking-[0.2em] text-[10px] md:text-xs hover:bg-neutral-50 transition-colors";

const ACCEPTED_TYPES = ["image/jpeg", "image/png", "image/webp", "image/heic", "image/heif", "application/pdf"];

const emptyForm = {
  requesterName: "",
  contactEmail: "",
  contactPhone: "",
  soughtName: "",
  relationship: "",
  birthDate: "",
  birthPlace: "",
  lastKnownLocation: "",
  orphanage: "",
  adoptiveParents: "",
  details: "",
};
type FormData = typeof emptyForm;

function Field({
  id, label, value, onChange, placeholder, type = "text",
}: { id: string; label: string; value: string; onChange: (v: string) => void; placeholder?: string; type?: string }) {
  return (
    <div>
      <label htmlFor={id} className={labelClass}>{label}</label>
      <input id={id} type={type} className={inputClass} placeholder={placeholder} value={value} onChange={(e) => onChange(e.target.value)} />
    </div>
  );
}

export default function FindFamilyForm({ onClose, onNavigate }: Props) {
  const { session, loading } = useAuth();
  const [step, setStep] = useState(1);
  const [form, setForm] = useState<FormData>({ ...emptyForm, contactEmail: session?.user.email ?? "" });
  const [files, setFiles] = useState<File[]>([]);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [progress, setProgress] = useState("");
  const fileInput = useRef<HTMLInputElement>(null);

  const accountEmail = session?.user.email;
  useEffect(() => {
    if (accountEmail) setForm((f) => (f.contactEmail ? f : { ...f, contactEmail: accountEmail }));
  }, [accountEmail]);

  // With accounts switched on, requests are saved to the database and need a
  // signed-in person. Without them, the form opens the visitor's email app.
  const online = supabase !== null;
  const lastStep = 3;

  const set = (field: keyof FormData) => (value: string) => setForm({ ...form, [field]: value });

  const validateStep = (n: number) => {
    if (n === 1) {
      if (!form.requesterName.trim()) return "Please enter your name.";
      if (!/^\S+@\S+\.\S+$/.test(form.contactEmail.trim())) return "Please enter a valid email so we can reach you.";
    }
    if (n === 2 && !form.soughtName.trim() && !form.relationship && !form.birthPlace.trim()) {
      return "Please tell us at least who you are looking for or where they were last known to be.";
    }
    return "";
  };

  const goNext = () => {
    const problem = validateStep(step);
    setError(problem);
    if (!problem) setStep(step + 1);
  };

  const addFiles = (list: FileList | null) => {
    if (!list) return;
    const next = [...files];
    for (const file of Array.from(list)) {
      if (!ACCEPTED_TYPES.includes(file.type)) {
        setError(`"${file.name}" is not a photo or PDF, so it can't be added.`);
        continue;
      }
      if (file.size > MAX_FILE_BYTES) {
        setError(`"${file.name}" is larger than 10 MB.`);
        continue;
      }
      if (next.length >= MAX_FILES) {
        setError(`You can attach up to ${MAX_FILES} files.`);
        break;
      }
      next.push(file);
    }
    setFiles(next);
    if (fileInput.current) fileInput.current.value = "";
  };

  const submitByEmail = () => {
    openEmail(`Find My Family request: ${form.requesterName.trim()}`, {
      "Your name": form.requesterName,
      "Contact email": form.contactEmail,
      "Phone / WhatsApp": form.contactPhone,
      "Person you are looking for": form.soughtName,
      "Relationship": form.relationship,
      "Date of birth": form.birthDate,
      "Place of birth / region": form.birthPlace,
      "Last known location": form.lastKnownLocation,
      "Orphanage": form.orphanage,
      "Adoptive parents": form.adoptiveParents,
      "Additional information": form.details,
    });
    setStep(lastStep + 1);
  };

  const submitOnline = async () => {
    if (!supabase || !session) return;
    setBusy(true);
    setError("");
    const requestId = crypto.randomUUID();
    try {
      const uploaded: RequestFile[] = [];
      for (const [i, file] of files.entries()) {
        setProgress(`Uploading file ${i + 1} of ${files.length}…`);
        const safeName = file.name.replace(/[^\w.\-]+/g, "_").slice(-80);
        const path = `${session.user.id}/${requestId}/${i + 1}-${safeName}`;
        const { error } = await supabase.storage.from(FILES_BUCKET).upload(path, file, { contentType: file.type });
        if (error) throw new Error(`Could not upload "${file.name}". Please try again.`);
        uploaded.push({ path, name: file.name, size: file.size, type: file.type });
      }

      setProgress("Sending your request…");
      const text = (v: string) => v.trim() || null;
      const { error } = await supabase.from("search_requests").insert({
        id: requestId,
        requester_name: form.requesterName.trim(),
        contact_email: form.contactEmail.trim(),
        contact_phone: text(form.contactPhone),
        sought_name: text(form.soughtName),
        relationship: text(form.relationship),
        birth_date: text(form.birthDate),
        birth_place: text(form.birthPlace),
        last_known_location: text(form.lastKnownLocation),
        orphanage: text(form.orphanage),
        adoptive_parents: text(form.adoptiveParents),
        details: text(form.details),
        files: uploaded,
      });
      if (error) throw new Error("Could not send your request. Please try again.");

      // Alert the team. The request is already saved, so a failure here
      // doesn't need to stop the person.
      fetch("/api/notify", {
        method: "POST",
        headers: { "Content-Type": "application/json", Authorization: `Bearer ${session.access_token}` },
        body: JSON.stringify({ requestId }),
      }).catch(() => {});

      setStep(lastStep + 1);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
      setProgress("");
    }
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (step < lastStep) return goNext();
    if (online) submitOnline();
    else submitByEmail();
  };

  const errorMessage = error && <p role="alert" className="text-sm text-red-600">{error}</p>;

  const navButtons = (
    <div className="flex gap-4">
      {step > 1 && (
        <button type="button" onClick={() => { setError(""); setStep(step - 1); }} className={`flex-1 ${secondaryButton}`}>
          Back
        </button>
      )}
      <button type="submit" disabled={busy} className={`flex-[2] ${primaryButton}`}>
        {busy ? progress || "Sending…" : step < lastStep ? "Next Step" : <>Submit <span className="hidden sm:inline">Request</span></>}
        <ArrowRight className="w-4 h-4" />
      </button>
    </div>
  );

  const needsSignIn = online && !loading && !session;

  return (
    <div className="h-full w-full bg-white text-black overflow-y-auto">
      <div className="max-w-4xl mx-auto px-6 md:px-8 py-12 md:py-24">
        <header className="flex justify-between items-start gap-4 mb-12 md:mb-24">
          <div>
            <p className="text-[10px] uppercase tracking-[0.5em] text-neutral-400 font-bold mb-4">
              {step <= lastStep ? `Step ${step} of ${lastStep} / Search Request` : "Search Request"}
            </p>
            <h1 className="text-3xl md:text-6xl font-bold uppercase tracking-tighter">Find My Family</h1>
          </div>
          <button onClick={onClose} aria-label="Close" className="shrink-0 p-4 hover:bg-neutral-100 rounded-full transition-colors">
            <X className="w-6 h-6" />
          </button>
        </header>

        {needsSignIn ? (
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="max-w-xl space-y-8">
            <p className="text-base md:text-lg text-neutral-600 leading-relaxed">
              To keep your information safe, please sign in or create a free account first. You'll be able to
              add photos and documents, and follow the progress of your search.
            </p>
            <button onClick={() => onNavigate("account")} className={`w-full sm:w-auto sm:px-12 ${primaryButton}`}>
              Sign in or create account <ArrowRight className="w-4 h-4" />
            </button>
          </motion.div>
        ) : step <= lastStep ? (
          <motion.form key={step} onSubmit={handleSubmit} noValidate initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }}>
            <div className="grid md:grid-cols-2 gap-8 md:gap-12">
              {step === 1 && (
                <>
                  <div className="space-y-6 md:space-y-8">
                    <p className="text-base md:text-lg text-neutral-600 leading-relaxed">
                      Beginning the journey to find a family member is a significant step. Please provide as much
                      detail as possible to help our local agents in Ethiopia conduct a thorough and sensitive search.
                    </p>
                    <div className="p-6 md:p-8 bg-neutral-50 rounded-2xl space-y-4">
                      <h3 className="font-bold uppercase tracking-widest text-[10px] md:text-xs">Confidentiality Notice</h3>
                      <p className="text-[11px] md:text-xs text-neutral-500 leading-relaxed">
                        All information provided is strictly confidential. We only share details with verified local
                        agents and biological family members once a connection is confirmed and both parties consent.
                      </p>
                    </div>
                  </div>
                  <div className="space-y-4 md:space-y-6">
                    <Field id="ff-name" label="Your Full Name" value={form.requesterName} onChange={set("requesterName")} placeholder="Enter your name" />
                    <Field id="ff-email" label="Your Contact Email" type="email" value={form.contactEmail} onChange={set("contactEmail")} placeholder="email@example.com" />
                    <Field id="ff-phone" label="Phone or WhatsApp (optional)" type="tel" value={form.contactPhone} onChange={set("contactPhone")} placeholder="+251 …" />
                    {errorMessage}
                    {navButtons}
                  </div>
                </>
              )}

              {step === 2 && (
                <>
                  <div className="space-y-4 md:space-y-6">
                    <p className="text-sm text-neutral-500 leading-relaxed">About the person you are looking for. Approximate details are fine.</p>
                    <Field id="ff-sought" label="Their Name (if known)" value={form.soughtName} onChange={set("soughtName")} placeholder="Full name or any name you know" />
                    <div>
                      <label htmlFor="ff-rel" className={labelClass}>They are my…</label>
                      <select id="ff-rel" className={`${inputClass} cursor-pointer`} value={form.relationship} onChange={(e) => set("relationship")(e.target.value)}>
                        <option value="">Choose one</option>
                        {RELATIONSHIPS.map((r) => <option key={r} value={r}>{r}</option>)}
                      </select>
                    </div>
                    <Field id="ff-dob" label="Date of Birth (yours or theirs)" value={form.birthDate} onChange={set("birthDate")} placeholder="DD / MM / YYYY" />
                    <Field id="ff-place" label="Place of Birth / Region" value={form.birthPlace} onChange={set("birthPlace")} placeholder="e.g. Addis Ababa, Wollo" />
                  </div>
                  <div className="space-y-4 md:space-y-6">
                    <Field id="ff-last" label="Last Known Location" value={form.lastKnownLocation} onChange={set("lastKnownLocation")} placeholder="Town, kebele or area" />
                    <Field id="ff-orph" label="Orphanage Name (if any)" value={form.orphanage} onChange={set("orphanage")} placeholder="Name of the institution" />
                    <Field id="ff-adopt" label="Adoptive Parents' Names (if any)" value={form.adoptiveParents} onChange={set("adoptiveParents")} placeholder="For verification purposes" />
                    {errorMessage}
                    {navButtons}
                  </div>
                </>
              )}

              {step === 3 && (
                <>
                  <div>
                    <label htmlFor="ff-details" className={labelClass}>Anything Else That Might Help</label>
                    <textarea
                      id="ff-details"
                      rows={8}
                      className="w-full border border-neutral-200 p-4 md:p-6 rounded-2xl focus:border-black outline-none transition-colors text-base md:text-lg resize-none"
                      placeholder="Names of siblings, physical descriptions, stories you were told, dates…"
                      value={form.details}
                      onChange={(e) => set("details")(e.target.value)}
                    />
                  </div>
                  <div className="space-y-4 md:space-y-6">
                    {online ? (
                      <div>
                        <p className={labelClass}>Photos and Documents (optional)</p>
                        <p className="text-xs text-neutral-500 mb-4">
                          Old photos, adoption papers, birth certificates. Photos or PDFs, up to {MAX_FILES} files of 10 MB each.
                          Only our team can see them.
                        </p>
                        <input
                          ref={fileInput}
                          id="ff-files"
                          type="file"
                          multiple
                          accept={ACCEPTED_TYPES.join(",")}
                          className="sr-only"
                          onChange={(e) => { setError(""); addFiles(e.target.files); }}
                        />
                        <label
                          htmlFor="ff-files"
                          className="flex items-center justify-center gap-3 border-2 border-dashed border-neutral-200 rounded-2xl py-6 cursor-pointer hover:border-black transition-colors text-sm text-neutral-600"
                        >
                          <Upload className="w-5 h-5" /> Choose files
                        </label>
                        {files.length > 0 && (
                          <ul className="mt-4 space-y-2">
                            {files.map((f, i) => (
                              <li key={`${f.name}-${i}`} className="flex items-center gap-3 text-sm bg-neutral-50 rounded-xl px-4 py-3">
                                <FileText className="w-4 h-4 shrink-0 text-neutral-400" />
                                <span className="truncate flex-1">{f.name}</span>
                                <span className="text-xs text-neutral-400 shrink-0">{formatSize(f.size)}</span>
                                <button type="button" aria-label={`Remove ${f.name}`} onClick={() => setFiles(files.filter((_, j) => j !== i))} className="p-1 hover:text-red-600">
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </li>
                            ))}
                          </ul>
                        )}
                      </div>
                    ) : (
                      <p className="text-xs text-neutral-500 leading-relaxed">
                        When your email app opens, you can attach photos or documents to the message before sending.
                      </p>
                    )}
                    {errorMessage}
                    {navButtons}
                  </div>
                </>
              )}
            </div>
          </motion.form>
        ) : (
          <motion.div initial={{ opacity: 0, scale: 0.95 }} animate={{ opacity: 1, scale: 1 }} className="flex flex-col items-center justify-center py-24 text-center">
            <div className="w-24 h-24 bg-black text-white rounded-full flex items-center justify-center mb-12">
              <Check className="w-12 h-12" />
            </div>
            {online ? (
              <>
                <h2 className="text-3xl md:text-4xl font-bold uppercase tracking-tighter mb-6">Request Received</h2>
                <p className="text-lg md:text-xl text-neutral-500 max-w-lg leading-relaxed mb-12">
                  Thank you. Our team in Addis Ababa will review your information and contact you within 3-5 business
                  days. You can follow its progress under My Requests.
                </p>
              </>
            ) : (
              <>
                <h2 className="text-3xl md:text-4xl font-bold uppercase tracking-tighter mb-6">Almost Done</h2>
                <p className="text-lg md:text-xl text-neutral-500 max-w-lg leading-relaxed mb-6">
                  Your email app should now be open with your request filled in. Press send, and our team in Addis
                  Ababa will review your information and contact you within 3-5 business days.
                </p>
                <p className="text-sm text-neutral-400 max-w-lg leading-relaxed mb-12">
                  If no email window opened, please write to{" "}
                  <a href={`mailto:${CONTACT_EMAIL}`} className="underline">{CONTACT_EMAIL}</a>.
                </p>
              </>
            )}
            <div className="flex flex-col sm:flex-row gap-4">
              {online && (
                <button onClick={() => onNavigate("account")} className={`px-8 md:px-12 ${secondaryButton}`}>
                  My Requests
                </button>
              )}
              <button onClick={onClose} className={`px-8 md:px-12 ${primaryButton}`}>
                Return to Home
              </button>
            </div>
          </motion.div>
        )}
      </div>
    </div>
  );
}
