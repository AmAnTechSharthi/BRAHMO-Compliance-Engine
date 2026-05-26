export type UserRole = "partner" | "associate" | "paralegal";
export type PermissionLevel = "full" | "read_only";
export type QueryType = "draft" | "research" | "review";
export type ReviewStatus = "pending" | "reviewed" | "rejected";
export type ReviewDecision =
  | "approved"
  | "approved_with_edits"
  | "rejected"
  | "changes_requested";

export type FirmUser = {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  sra_number: string | null;
};

export type Client = {
  id: string;
  name: string;
  created_at?: string;
};

export type Matter = {
  id: string;
  client_id: string;
  matter_name: string;
  practice_area: string;
  court: string | null;
  status: string;
  clients?: Pick<Client, "id" | "name"> | null;
};

export type MatterPermission = {
  user_id: string;
  matter_id: string;
  permission_level: PermissionLevel;
  granted_at: string;
  granted_by: string;
};

export type AiSession = {
  id: string;
  user_id: string;
  matter_id: string;
  session_start: string;
  session_end: string | null;
  query_type: QueryType;
  output_token_count: number | null;
  output_hash: string | null;
  review_status: ReviewStatus;
  reviewer_id: string | null;
  review_timestamp: string | null;
  review_decision: ReviewDecision | null;
  review_notes: string | null;
  privilege_class?: string | null;
  users?: Pick<FirmUser, "id" | "name" | "role"> | null;
  reviewer?: Pick<FirmUser, "id" | "name" | "role"> | null;
  matters?: (Pick<Matter, "id" | "matter_name" | "practice_area"> & {
    clients?: Pick<Client, "id" | "name"> | null;
  }) | null;
};

export type BlockedAccessEvent = {
  event_id: string;
  user_id: string;
  attempted_matter_id: string;
  reason: string;
  details: string | null;
  timestamp: string;
  alert_tier?: "info" | "warning" | "critical";
  previous_hash?: string | null;
  record_hash?: string | null;
  users?: Pick<FirmUser, "id" | "name" | "role"> | null;
  matters?: (Pick<Matter, "id" | "matter_name" | "practice_area"> & {
    clients?: Pick<Client, "id" | "name"> | null;
  }) | null;
};

export type DashboardData = {
  users: FirmUser[];
  currentUser: FirmUser;
  matters: Matter[];
  sessions: AiSession[];
  blockedEvents: BlockedAccessEvent[];
  allMatters: Matter[];
  metrics: {
    totalSessions: number;
    reviewedSessions: number;
    pendingSessions: number;
    blockedEvents: number;
    reviewRate: number;
    exportableRecords: number;
  };
};
