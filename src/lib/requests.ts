export const STATUSES = ["new", "in_review", "searching", "found", "closed"] as const;
export type Status = (typeof STATUSES)[number];

export const STATUS_LABELS: Record<Status, string> = {
  new: "New",
  in_review: "In review",
  searching: "Searching",
  found: "Family found",
  closed: "Closed",
};

export const RELATIONSHIPS = [
  "Birth mother",
  "Birth father",
  "Both birth parents",
  "Brother or sister",
  "Son or daughter",
  "Other relative",
  "Other",
];

export interface RequestFile {
  path: string;
  name: string;
  size: number;
  type: string;
}

export interface SearchRequest {
  id: string;
  user_id: string;
  created_at: string;
  updated_at: string;
  status: Status;
  requester_name: string;
  contact_email: string;
  contact_phone: string | null;
  sought_name: string | null;
  relationship: string | null;
  birth_date: string | null;
  birth_place: string | null;
  last_known_location: string | null;
  orphanage: string | null;
  adoptive_parents: string | null;
  details: string | null;
  files: RequestFile[];
}

export const MAX_FILES = 10;
export const MAX_FILE_BYTES = 10 * 1024 * 1024;

export function formatDate(iso: string) {
  return new Date(iso).toLocaleDateString(undefined, { day: "numeric", month: "short", year: "numeric" });
}

export function formatSize(bytes: number) {
  return bytes < 1024 * 1024 ? `${Math.max(1, Math.round(bytes / 1024))} KB` : `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
