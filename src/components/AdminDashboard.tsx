import { useEffect, useMemo, useState } from "react";
import { X, ArrowLeft, Search, FileText, Mail, Phone, MessageCircle, Download, RefreshCw } from "lucide-react";
import { supabase, FILES_BUCKET } from "../lib/supabase";
import { useAuth } from "../lib/auth";
import { STATUSES, STATUS_LABELS, formatDate, formatSize, type SearchRequest, type Status } from "../lib/requests";

interface Props {
  onClose: () => void;
  onNavigate: (page: string) => void;
}

const STATUS_COLORS: Record<Status, string> = {
  new: "bg-black text-white",
  in_review: "bg-amber-100 text-amber-900",
  searching: "bg-sky-100 text-sky-900",
  found: "bg-green-100 text-green-900",
  closed: "bg-neutral-200 text-neutral-600",
};

export default function AdminDashboard({ onClose, onNavigate }: Props) {
  const { session, loading, isAdmin } = useAuth();
  const [requests, setRequests] = useState<SearchRequest[]>([]);
  const [fetching, setFetching] = useState(false);
  const [error, setError] = useState("");
  const [filter, setFilter] = useState<Status | "all">("all");
  const [query, setQuery] = useState("");
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const load = async () => {
    if (!supabase) return;
    setFetching(true);
    const { data, error } = await supabase.from("search_requests").select("*").order("created_at", { ascending: false });
    setFetching(false);
    if (error) setError("Could not load requests.");
    else {
      setError("");
      setRequests(data as SearchRequest[]);
    }
  };

  useEffect(() => {
    if (isAdmin) load();
  }, [isAdmin]);

  const counts = useMemo(() => {
    const c: Record<string, number> = { all: requests.length };
    for (const r of requests) c[r.status] = (c[r.status] ?? 0) + 1;
    return c;
  }, [requests]);

  const visible = useMemo(() => {
    const q = query.trim().toLowerCase();
    return requests.filter(
      (r) =>
        (filter === "all" || r.status === filter) &&
        (!q ||
          [r.requester_name, r.contact_email, r.sought_name, r.birth_place, r.last_known_location, r.orphanage]
            .some((v) => v?.toLowerCase().includes(q))),
    );
  }, [requests, filter, query]);

  const selected = requests.find((r) => r.id === selectedId) ?? null;

  const updateRequest = (updated: SearchRequest) =>
    setRequests((list) => list.map((r) => (r.id === updated.id ? updated : r)));

  let body;
  if (!supabase) {
    body = <p className="text-neutral-600">Accounts are not switched on yet. Add the Supabase keys first (see the README).</p>;
  } else if (loading) {
    body = <p className="text-neutral-400">Loading…</p>;
  } else if (!session) {
    body = (
      <div className="space-y-6">
        <p className="text-neutral-600">Please sign in with an admin account.</p>
        <button onClick={() => onNavigate("account")} className="bg-black text-white px-8 py-4 rounded-full text-[10px] uppercase tracking-[0.2em] font-bold">
          Sign in
        </button>
      </div>
    );
  } else if (!isAdmin) {
    body = <p className="text-neutral-600">This account doesn't have admin access.</p>;
  } else {
    body = (
      <div className="grid lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)] gap-8">
        {/* List */}
        <div className={`${selected ? "hidden lg:block" : ""} min-w-0 space-y-4`}>
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 absolute left-4 top-1/2 -translate-y-1/2 text-neutral-400" />
              <input
                type="search"
                aria-label="Search requests"
                placeholder="Search name, email, place…"
                className="w-full pl-11 pr-4 py-3 rounded-full border border-neutral-200 focus:border-black outline-none text-sm"
                value={query}
                onChange={(e) => setQuery(e.target.value)}
              />
            </div>
            <button onClick={load} aria-label="Refresh" className="p-3 rounded-full border border-neutral-200 hover:bg-neutral-50">
              <RefreshCw className={`w-4 h-4 ${fetching ? "animate-spin" : ""}`} />
            </button>
          </div>
          <div className="flex flex-wrap gap-2">
            {(["all", ...STATUSES] as const).map((s) => (
              <button
                key={s}
                onClick={() => setFilter(s)}
                className={`px-3 py-1.5 rounded-full text-[10px] uppercase tracking-widest font-bold border transition-colors ${
                  filter === s ? "bg-black text-white border-black" : "border-neutral-200 text-neutral-500 hover:border-black"
                }`}
              >
                {s === "all" ? "All" : STATUS_LABELS[s]} {counts[s] ?? 0}
              </button>
            ))}
          </div>
          {error && <p role="alert" className="text-sm text-red-600">{error}</p>}
          {!fetching && visible.length === 0 && <p className="text-sm text-neutral-500 py-8 text-center">No requests here.</p>}
          <ul className="space-y-2">
            {visible.map((r) => (
              <li key={r.id}>
                <button
                  onClick={() => setSelectedId(r.id)}
                  className={`w-full text-left p-4 rounded-2xl border transition-colors ${
                    r.id === selectedId ? "border-black bg-neutral-50" : "border-neutral-100 hover:border-neutral-300"
                  }`}
                >
                  <div className="flex justify-between items-start gap-3">
                    <p className="font-bold truncate">{r.requester_name}</p>
                    <span className={`shrink-0 px-2 py-1 rounded-full text-[9px] uppercase tracking-widest font-bold ${STATUS_COLORS[r.status]}`}>
                      {STATUS_LABELS[r.status]}
                    </span>
                  </div>
                  <p className="text-xs text-neutral-500 mt-1 truncate">
                    {[r.sought_name, r.relationship].filter(Boolean).join(" · ") || "No name given"}
                  </p>
                  <p className="text-[11px] text-neutral-400 mt-1">
                    {formatDate(r.created_at)}
                    {r.files.length > 0 && ` · ${r.files.length} file${r.files.length > 1 ? "s" : ""}`}
                  </p>
                </button>
              </li>
            ))}
          </ul>
        </div>

        {/* Detail */}
        <div className={`${selected ? "" : "hidden lg:block"} min-w-0`}>
          {selected ? (
            <RequestDetail key={selected.id} request={selected} onBack={() => setSelectedId(null)} onUpdated={updateRequest} />
          ) : (
            <div className="h-full min-h-64 rounded-2xl border border-dashed border-neutral-200 flex items-center justify-center text-sm text-neutral-400">
              Choose a request to see its details.
            </div>
          )}
        </div>
      </div>
    );
  }

  return (
    <div className="h-full w-full bg-white text-black overflow-y-auto">
      <div className="max-w-7xl mx-auto px-6 md:px-8 py-10 md:py-16">
        <header className="flex justify-between items-start gap-4 mb-10 md:mb-14">
          <div>
            <p className="text-[10px] uppercase tracking-[0.5em] text-neutral-400 font-bold mb-4">Admin</p>
            <h1 className="text-3xl md:text-5xl font-bold uppercase tracking-tighter">Search Requests</h1>
          </div>
          <button onClick={onClose} aria-label="Close" className="shrink-0 p-4 hover:bg-neutral-100 rounded-full transition-colors">
            <X className="w-6 h-6" />
          </button>
        </header>
        {body}
      </div>
    </div>
  );
}

function RequestDetail({
  request: r, onBack, onUpdated,
}: { request: SearchRequest; onBack: () => void; onUpdated: (r: SearchRequest) => void }) {
  const [fileUrls, setFileUrls] = useState<Record<string, string>>({});
  const [notes, setNotes] = useState("");
  const [savedNotes, setSavedNotes] = useState("");
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");

  useEffect(() => {
    if (!supabase) return;
    // Files are private: make short-lived links (1 hour) for viewing them.
    if (r.files.length) {
      supabase.storage
        .from(FILES_BUCKET)
        .createSignedUrls(r.files.map((f) => f.path), 3600)
        .then(({ data }) => {
          const urls: Record<string, string> = {};
          data?.forEach((d) => { if (d.path && d.signedUrl) urls[d.path] = d.signedUrl; });
          setFileUrls(urls);
        });
    }
    supabase
      .from("request_notes")
      .select("notes")
      .eq("request_id", r.id)
      .maybeSingle()
      .then(({ data }) => {
        setNotes(data?.notes ?? "");
        setSavedNotes(data?.notes ?? "");
      });
  }, [r.id]);

  const changeStatus = async (status: Status) => {
    if (!supabase) return;
    setMessage("");
    const { data, error } = await supabase.from("search_requests").update({ status }).eq("id", r.id).select().single();
    if (error) setMessage("Could not change the status.");
    else onUpdated(data as SearchRequest);
  };

  const saveNotes = async () => {
    if (!supabase) return;
    setSaving(true);
    const { error } = await supabase
      .from("request_notes")
      .upsert({ request_id: r.id, notes, updated_at: new Date().toISOString() });
    setSaving(false);
    if (error) setMessage("Could not save the notes.");
    else {
      setSavedNotes(notes);
      setMessage("Notes saved.");
    }
  };

  const phoneDigits = r.contact_phone?.replace(/[^\d]/g, "") ?? "";
  const rows: [string, string | null][] = [
    ["Looking for", r.sought_name],
    ["Relationship", r.relationship],
    ["Date of birth", r.birth_date],
    ["Place of birth / region", r.birth_place],
    ["Last known location", r.last_known_location],
    ["Orphanage", r.orphanage],
    ["Adoptive parents", r.adoptive_parents],
  ];

  return (
    <div className="rounded-2xl border border-neutral-200 p-6 md:p-8 space-y-8">
      <button onClick={onBack} className="lg:hidden flex items-center gap-2 text-xs uppercase tracking-widest font-bold text-neutral-500">
        <ArrowLeft className="w-4 h-4" /> All requests
      </button>

      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
        <div className="min-w-0">
          <h2 className="text-2xl font-bold break-words">{r.requester_name}</h2>
          <p className="text-xs text-neutral-400 mt-1">Sent {formatDate(r.created_at)} · Updated {formatDate(r.updated_at)}</p>
        </div>
        <label className="shrink-0">
          <span className="sr-only">Status</span>
          <select
            value={r.status}
            onChange={(e) => changeStatus(e.target.value as Status)}
            className={`px-4 py-2 rounded-full text-[10px] uppercase tracking-widest font-bold cursor-pointer outline-none ${STATUS_COLORS[r.status]}`}
          >
            {STATUSES.map((s) => <option key={s} value={s}>{STATUS_LABELS[s]}</option>)}
          </select>
        </label>
      </div>

      <div className="flex flex-wrap gap-2">
        <a href={`mailto:${r.contact_email}`} className="flex items-center gap-2 px-4 py-2 rounded-full border border-neutral-200 text-sm hover:border-black break-all">
          <Mail className="w-4 h-4 shrink-0" /> {r.contact_email}
        </a>
        {phoneDigits && (
          <>
            <a href={`tel:+${phoneDigits}`} className="flex items-center gap-2 px-4 py-2 rounded-full border border-neutral-200 text-sm hover:border-black">
              <Phone className="w-4 h-4" /> {r.contact_phone}
            </a>
            <a href={`https://wa.me/${phoneDigits}`} target="_blank" rel="noreferrer" className="flex items-center gap-2 px-4 py-2 rounded-full border border-neutral-200 text-sm hover:border-black">
              <MessageCircle className="w-4 h-4" /> WhatsApp
            </a>
          </>
        )}
      </div>

      <dl className="grid sm:grid-cols-2 gap-x-8 gap-y-4">
        {rows.map(([label, value]) => (
          <div key={label}>
            <dt className="text-[10px] uppercase tracking-widest font-bold text-neutral-400">{label}</dt>
            <dd className="mt-1 break-words">{value || <span className="text-neutral-300">Not given</span>}</dd>
          </div>
        ))}
      </dl>

      {r.details && (
        <div>
          <p className="text-[10px] uppercase tracking-widest font-bold text-neutral-400 mb-2">Additional information</p>
          <p className="whitespace-pre-wrap break-words text-neutral-700 leading-relaxed">{r.details}</p>
        </div>
      )}

      <div>
        <p className="text-[10px] uppercase tracking-widest font-bold text-neutral-400 mb-3">Photos and documents</p>
        {r.files.length === 0 ? (
          <p className="text-sm text-neutral-400">None attached.</p>
        ) : (
          <ul className="grid sm:grid-cols-2 gap-3">
            {r.files.map((f) => {
              const url = fileUrls[f.path];
              return (
                <li key={f.path} className="rounded-xl border border-neutral-100 overflow-hidden">
                  {url && f.type.startsWith("image/") && !f.type.includes("hei") ? (
                    <a href={url} target="_blank" rel="noreferrer">
                      <img src={url} alt={f.name} className="w-full h-40 object-cover bg-neutral-100" />
                    </a>
                  ) : (
                    <div className="h-20 flex items-center justify-center bg-neutral-50">
                      <FileText className="w-8 h-8 text-neutral-300" />
                    </div>
                  )}
                  <div className="flex items-center gap-2 px-3 py-2 text-xs">
                    <span className="truncate flex-1">{f.name}</span>
                    <span className="text-neutral-400 shrink-0">{formatSize(f.size)}</span>
                    {url && (
                      <a href={url} target="_blank" rel="noreferrer" aria-label={`Open ${f.name}`} className="p-1 hover:text-black text-neutral-500">
                        <Download className="w-4 h-4" />
                      </a>
                    )}
                  </div>
                </li>
              );
            })}
          </ul>
        )}
      </div>

      <div>
        <label htmlFor="admin-notes" className="text-[10px] uppercase tracking-widest font-bold text-neutral-400 block mb-2">
          Team notes (only admins see these)
        </label>
        <textarea
          id="admin-notes"
          rows={4}
          className="w-full border border-neutral-200 p-4 rounded-2xl focus:border-black outline-none text-sm resize-y"
          placeholder="Calls made, agents assigned, leads…"
          value={notes}
          onChange={(e) => { setNotes(e.target.value); setMessage(""); }}
        />
        <div className="flex items-center gap-4 mt-3">
          <button
            onClick={saveNotes}
            disabled={saving || notes === savedNotes}
            className="bg-black text-white px-6 py-3 rounded-full text-[10px] uppercase tracking-[0.2em] font-bold disabled:opacity-40"
          >
            {saving ? "Saving…" : "Save notes"}
          </button>
          {message && <p role="status" className="text-xs text-neutral-500">{message}</p>}
        </div>
      </div>
    </div>
  );
}
