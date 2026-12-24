import { createClient } from "@supabase/supabase-js";

const url = import.meta.env.VITE_SUPABASE_URL;
const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY;

// Until the Supabase keys are added, the site keeps working without sign-in:
// the Find My Family form falls back to opening the visitor's email app.
export const supabase = url && anonKey ? createClient(url, anonKey) : null;

// Private storage bucket for photos and documents attached to requests.
export const FILES_BUCKET = "request-files";
