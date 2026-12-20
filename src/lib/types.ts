export type Stage = {
  id: number;
  name: string;
  color: string;
  is_closed: boolean;
};

export type Profile = {
  id: string;
  email: string;
  full_name: string | null;
  role: "admin" | "agent";
};

export type Customer = {
  id: string;
  company_name: string;
  contact_name: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  stage_id: number;
  owner_id: string | null;
  estimated_value: number | null;
  expected_close: string | null;
  next_step: string | null;
  next_step_date: string | null;
  notes: string | null;
  created_at: string;
  updated_at: string;
  stage_changed_at: string;
};

export type StageHistory = {
  id: number;
  from_stage: number | null;
  to_stage: number;
  changed_by: string | null;
  changed_at: string;
};

export type Activity = {
  id: number;
  author_id: string | null;
  body: string;
  created_at: string;
};
