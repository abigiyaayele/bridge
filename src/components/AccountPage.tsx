import React, { useEffect, useState } from "react";
import { motion } from "motion/react";
import { X, ArrowRight, LogOut, ShieldCheck, Paperclip } from "lucide-react";
import { supabase } from "../lib/supabase";
import { useAuth } from "../lib/auth";
import { STATUS_LABELS, formatDate, type SearchRequest } from "../lib/requests";
import { CONTACT_EMAIL } from "../contact";

interface Props {
  onClose: () => void;
  onNavigate: (page: string) => void;
}

type Mode = "sign-in" | "sign-up" | "forgot";

const inputClass =
  "w-full border-b border-neutral-200 py-3 md:py-4 focus:border-black outline-none transition-colors text-lg md:text-xl bg-transparent";
const labelClass = "text-[10px] uppercase tracking-widest font-bold text-neutral-400 block mb-2";
const primaryButton =
  "w-full bg-black text-white py-4 md:py-5 rounded-full font-bold uppercase tracking-[0.2em] text-[10px] md:text-xs flex items-center justify-center gap-3 hover:bg-neutral-800 transition-colors disabled:opacity-50";

export default function AccountPage({ onClose, onNavigate }: Props) {
  const { session, loading, isAdmin, recovering } = useAuth();

  return (
    <div className="h-full w-full bg-white text-black overflow-y-auto">
      <div className="max-w-4xl mx-auto px-6 md:px-8 py-12 md:py-24">
        <header className="flex justify-between items-start gap-4 mb-12 md:mb-20">
          <div>
            <p className="text-[10px] uppercase tracking-[0.5em] text-neutral-400 font-bold mb-4">Your Account</p>
            <h1 className="text-3xl md:text-6xl font-bold uppercase tracking-tighter">
              {session ? "My Requests" : "Sign In"}
            </h1>
          </div>
          <button onClick={onClose} aria-label="Close" className="shrink-0 p-4 hover:bg-neutral-100 rounded-full transition-colors">
            <X className="w-6 h-6" />
          </button>
        </header>

        {!supabase ? (
          <p className="text-lg text-neutral-600 leading-relaxed max-w-xl">
            Accounts are not switched on yet. To start a search, use the Find My Family form or write to{" "}
            <a href={`mailto:${CONTACT_EMAIL}`} className="underline">{CONTACT_EMAIL}</a>.
          </p>
        ) : loading ? (
          <p className="text-neutral-400">Loading…</p>
        ) : recovering ? (
          <NewPasswordForm />
        ) : session ? (
          <SignedIn userId={session.user.id} email={session.user.email ?? ""} isAdmin={isAdmin} onNavigate={onNavigate} />
        ) : (
          <SignInForm />
        )}
      </div>
    </div>
  );
}

function SignInForm() {
  const [mode, setMode] = useState<Mode>("sign-in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const [notice, setNotice] = useState("");

  const switchMode = (next: Mode) => {
    setMode(next);
    setError("");
    setNotice("");
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    setBusy(true);
    setError("");
    setNotice("");
    const redirectTo = `${window.location.origin}/?page=account`;
    try {
      if (mode === "sign-in") {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error) throw error;
      } else if (mode === "sign-up") {
        if (password.length < 8) throw new Error("Please choose a password of at least 8 characters.");
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: redirectTo },
        });
        if (error) throw error;
        if (!data.session) setNotice("Almost there. We sent you an email: open the link in it to confirm your account, then sign in.");
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo });
        if (error) throw error;
        setNotice("If that email has an account, we sent it a link to choose a new password.");
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : "Something went wrong. Please try again.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="grid md:grid-cols-2 gap-12">
      <div className="space-y-6">
        <p className="text-base md:text-lg text-neutral-600 leading-relaxed">
          Create a free account to send a family search request, add photos and documents, and follow its progress.
        </p>
        <div className="p-6 md:p-8 bg-neutral-50 rounded-2xl space-y-3">
          <h3 className="font-bold uppercase tracking-widest text-[10px] md:text-xs">Your privacy</h3>
          <p className="text-[11px] md:text-xs text-neutral-500 leading-relaxed">
            Only you and The Bridge team can see your requests and the files you upload.
          </p>
        </div>
      </div>

      <form onSubmit={handleSubmit} className="space-y-6">
        {mode !== "forgot" && (
          <div className="flex gap-6 text-[10px] uppercase tracking-widest font-bold">
            {(["sign-in", "sign-up"] as const).map((m) => (
              <button
                key={m}
                type="button"
                onClick={() => switchMode(m)}
                className={`pb-2 border-b-2 transition-colors ${mode === m ? "border-black" : "border-transparent text-neutral-400 hover:text-black"}`}
              >
                {m === "sign-in" ? "Sign in" : "Create account"}
              </button>
            ))}
          </div>
        )}
        <div>
          <label htmlFor="auth-email" className={labelClass}>Email</label>
          <input id="auth-email" type="email" required autoComplete="email" className={inputClass} placeholder="email@example.com" value={email} onChange={(e) => setEmail(e.target.value)} />
        </div>
        {mode !== "forgot" && (
          <div>
            <label htmlFor="auth-password" className={labelClass}>Password</label>
            <input
              id="auth-password"
              type="password"
              required
              autoComplete={mode === "sign-up" ? "new-password" : "current-password"}
              className={inputClass}
              placeholder={mode === "sign-up" ? "At least 8 characters" : "Your password"}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
            />
          </div>
        )}
        {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
        {notice && <p role="status" className="text-sm text-green-700">{notice}</p>}
        <button type="submit" disabled={busy} className={primaryButton}>
          {busy ? "Please wait…" : mode === "sign-in" ? "Sign in" : mode === "sign-up" ? "Create account" : "Send reset link"}
          <ArrowRight className="w-4 h-4" />
        </button>
        <button
          type="button"
          onClick={() => switchMode(mode === "forgot" ? "sign-in" : "forgot")}
          className="text-xs text-neutral-500 underline hover:text-black"
        >
          {mode === "forgot" ? "Back to sign in" : "Forgot your password?"}
        </button>
      </form>
    </motion.div>
  );
}

function NewPasswordForm() {
  const { setRecovering } = useAuth();
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!supabase) return;
    if (password.length < 8) {
      setError("Please choose a password of at least 8 characters.");
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) setError(error.message);
    else setRecovering(false);
  };

  return (
    <form onSubmit={handleSubmit} className="max-w-md space-y-6">
      <p className="text-neutral-600">Choose a new password for your account.</p>
      <div>
        <label htmlFor="new-password" className={labelClass}>New password</label>
        <input id="new-password" type="password" autoComplete="new-password" className={inputClass} value={password} onChange={(e) => setPassword(e.target.value)} />
      </div>
      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
      <button type="submit" disabled={busy} className={primaryButton}>
        Save password <ArrowRight className="w-4 h-4" />
      </button>
    </form>
  );
}

function SignedIn({ userId, email, isAdmin, onNavigate }: { userId: string; email: string; isAdmin: boolean; onNavigate: (page: string) => void }) {
  const [requests, setRequests] = useState<SearchRequest[] | null>(null);
  const [error, setError] = useState("");

  useEffect(() => {
    if (!supabase) return;
    supabase
      .from("search_requests")
      .select("*")
      // Admins can read every request, so ask only for this person's own.
      .eq("user_id", userId)
      .order("created_at", { ascending: false })
      .then(({ data, error }) => {
        if (error) setError("Could not load your requests. Please refresh the page.");
        else setRequests(data as SearchRequest[]);
      });
  }, [userId]);


  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} className="space-y-12">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-6 pb-8 border-b border-neutral-100">
        <p className="text-neutral-500 text-sm break-all">Signed in as <span className="text-black font-medium">{email}</span></p>
        <div className="flex flex-wrap gap-3">
          {isAdmin && (
            <button onClick={() => onNavigate("admin")} className="flex items-center gap-2 border border-black px-5 py-3 rounded-full text-[10px] uppercase tracking-[0.2em] font-bold hover:bg-neutral-50">
              <ShieldCheck className="w-4 h-4" /> Admin dashboard
            </button>
          )}
          <button onClick={() => supabase?.auth.signOut()} className="flex items-center gap-2 border border-neutral-200 px-5 py-3 rounded-full text-[10px] uppercase tracking-[0.2em] font-bold hover:bg-neutral-50">
            <LogOut className="w-4 h-4" /> Sign out
          </button>
        </div>
      </div>

      {error && <p role="alert" className="text-sm text-red-600">{error}</p>}

      {requests && requests.length === 0 && (
        <p className="text-lg text-neutral-600">You haven't sent a search request yet.</p>
      )}

      {requests && requests.length > 0 && (
        <ul className="space-y-4">
          {requests.map((r) => (
            <li key={r.id} className="p-6 bg-neutral-50 rounded-2xl flex flex-col sm:flex-row sm:items-center justify-between gap-4">
              <div className="min-w-0">
                <p className="font-bold text-lg truncate">
                  {r.sought_name || r.relationship || "Family search"}
                  {r.sought_name && r.relationship && <span className="font-normal text-neutral-500"> · {r.relationship}</span>}
                </p>
                <p className="text-xs text-neutral-500 mt-1 flex items-center gap-3">
                  Sent {formatDate(r.created_at)}
                  {r.files.length > 0 && (
                    <span className="flex items-center gap-1"><Paperclip className="w-3 h-3" /> {r.files.length}</span>
                  )}
                </p>
              </div>
              <span className="self-start sm:self-auto shrink-0 px-4 py-2 rounded-full bg-black text-white text-[10px] uppercase tracking-widest font-bold">
                {STATUS_LABELS[r.status]}
              </span>
            </li>
          ))}
        </ul>
      )}

      <button onClick={() => onNavigate("find-family")} className={`${primaryButton} sm:w-auto sm:px-12`}>
        Start a new search request <ArrowRight className="w-4 h-4" />
      </button>
    </motion.div>
  );
}
