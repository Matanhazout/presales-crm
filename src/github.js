// Data layer: the CRM lives in GitHub Issues of a private repository.
//   customer        = issue with the "לקוח" label
//   status          = one "סטטוס: …" label (won/lost also close the issue)
//   owner           = issue assignee (a GitHub user with access to the repo)
//   notes & history = issue comments (status changes add a 🔄 comment, which also triggers GitHub notifications)
//   extra fields    = JSON kept in an HTML comment at the top of the issue body
import { CUSTOMER_LABEL, DATA_REPO, STATUSES, STATUS_PREFIX } from "./config.js";

const API = "https://api.github.com";
const R = `/repos/${DATA_REPO}`;
const TOKEN_KEY = "crm_github_token";

export const getToken = () => localStorage.getItem(TOKEN_KEY);
export const setToken = (t) => localStorage.setItem(TOKEN_KEY, t);
export const clearToken = () => localStorage.removeItem(TOKEN_KEY);

export class GitHubError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}

async function request(path, { method = "GET", body, token = getToken() } = {}) {
  const res = await fetch(path.startsWith("http") ? path : API + path, {
    method,
    headers: {
      Accept: "application/vnd.github+json",
      Authorization: `Bearer ${token}`,
      "X-GitHub-Api-Version": "2022-11-28",
      ...(body ? { "Content-Type": "application/json" } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
    cache: "no-store",
  });
  if (res.status === 204) return { data: null, res };
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new GitHubError(res.status, data?.message || `GitHub ${res.status}`);
  return { data, res };
}

const gh = async (path, opts) => (await request(path, opts)).data;

async function getAll(path) {
  let url = path;
  const out = [];
  while (url) {
    const { data, res } = await request(url);
    out.push(...data);
    url = res.headers.get("link")?.match(/<([^>]+)>;\s*rel="next"/)?.[1] ?? null;
  }
  return out;
}

// ---------- session ----------
/** Checks a token: returns the GitHub user and their permissions on the data repo. */
export async function login(token) {
  const user = await gh("/user", { token });
  let repo;
  try {
    repo = await gh(R, { token });
  } catch (e) {
    if (e.status === 404) throw new GitHubError(404, "NO_REPO_ACCESS");
    throw e;
  }
  return {
    login: user.login,
    name: user.name || user.login,
    avatar: user.avatar_url,
    twoFactor: user.two_factor_authentication, // undefined when the token cannot see it
    canWrite: !!repo.permissions?.push,
    isAdmin: !!repo.permissions?.admin,
  };
}

/** Creates the labels the CRM needs (first run, or after the status list changes). */
export async function ensureLabels() {
  const existing = new Set((await getAll(`${R}/labels?per_page=100`)).map((l) => l.name));
  const wanted = [
    { name: CUSTOMER_LABEL, color: "4f46e5", description: "Presales CRM customer" },
    ...STATUSES.map((s) => ({ name: STATUS_PREFIX + s.name, color: s.color })),
  ];
  for (const l of wanted) if (!existing.has(l.name)) await gh(`${R}/labels`, { method: "POST", body: l });
}

// ---------- customers ----------
const FIELD_KEYS = ["contact_name", "phone", "email", "value", "next_step", "next_step_date", "notes", "status_changed_at"];
const FIELD_LABELS = {
  contact_name: "איש קשר",
  phone: "טלפון",
  email: "מייל",
  value: "שווי משוער (₪)",
  next_step: "הצעד הבא",
  next_step_date: "תאריך לצעד הבא",
};

function readFields(body = "") {
  const m = body?.match(/<!-- crm-data (.*?) -->/s);
  if (!m) return {};
  try {
    return JSON.parse(m[1]);
  } catch {
    return {};
  }
}

function writeBody(fields) {
  const clean = Object.fromEntries(FIELD_KEYS.filter((k) => fields[k] != null && fields[k] !== "").map((k) => [k, fields[k]]));
  // Escape < and > so the JSON can never close the HTML comment.
  const json = JSON.stringify(clean).replace(/</g, "\\u003c").replace(/>/g, "\\u003e");
  const cell = (v) => String(v).replace(/\|/g, "\\|").replace(/\n/g, " ");
  const rows = Object.entries(FIELD_LABELS)
    .filter(([k]) => clean[k] != null)
    .map(([k, label]) => `| ${label} | ${cell(clean[k])} |`);
  return [
    `<!-- crm-data ${json} -->`,
    rows.length ? `| שדה | ערך |\n|---|---|\n${rows.join("\n")}` : "",
    clean.notes ? `\n**הערות**\n\n${clean.notes}` : "",
    "\n---\n_מנוהל דרך Presales CRM_",
  ].join("\n");
}

export function toCustomer(issue) {
  const f = readFields(issue.body);
  const statusLabel = issue.labels.map((l) => l.name).find((n) => n.startsWith(STATUS_PREFIX));
  return {
    number: issue.number,
    company: issue.title,
    status: statusLabel ? statusLabel.slice(STATUS_PREFIX.length) : STATUSES[0].name,
    owner: issue.assignees?.[0]?.login ?? null,
    ownerAvatar: issue.assignees?.[0]?.avatar_url ?? null,
    createdBy: issue.user?.login,
    created_at: issue.created_at,
    updated_at: issue.updated_at,
    url: issue.html_url,
    labels: issue.labels.map((l) => l.name),
    ...Object.fromEntries(FIELD_KEYS.map((k) => [k, f[k] ?? null])),
    value: f.value != null && f.value !== "" ? Number(f.value) : null,
    status_changed_at: f.status_changed_at || issue.created_at,
  };
}

export async function listCustomers() {
  const issues = await getAll(`${R}/issues?labels=${encodeURIComponent(CUSTOMER_LABEL)}&state=all&per_page=100&sort=updated`);
  return issues.filter((i) => !i.pull_request).map(toCustomer);
}

export async function getCustomer(number) {
  const [issue, comments] = await Promise.all([gh(`${R}/issues/${number}`), getAll(`${R}/issues/${number}/comments?per_page=100`)]);
  return { customer: toCustomer(issue), comments };
}

const isClosedStatus = (s) => !!STATUSES.find((x) => x.name === s)?.closed;
const stateFor = (status) =>
  isClosedStatus(status)
    ? { state: "closed", state_reason: status.includes("זכייה") ? "completed" : "not_planned" }
    : { state: "open" };

export async function createCustomer(form) {
  const status = form.status || STATUSES[0].name;
  const issue = await gh(`${R}/issues`, {
    method: "POST",
    body: {
      title: form.company.trim(),
      body: writeBody({ ...form, status_changed_at: new Date().toISOString() }),
      labels: [CUSTOMER_LABEL, STATUS_PREFIX + status],
      assignees: form.owner ? [form.owner] : [],
    },
  });
  if (isClosedStatus(status)) await gh(`${R}/issues/${issue.number}`, { method: "PATCH", body: stateFor(status) });
  return toCustomer(issue);
}

export async function updateCustomer(customer, form) {
  return toCustomer(await gh(`${R}/issues/${customer.number}`, {
    method: "PATCH",
    body: {
      title: form.company.trim(),
      body: writeBody({ ...form, status_changed_at: customer.status_changed_at }),
      assignees: form.owner ? [form.owner] : [],
    },
  }));
}

export async function changeStatus(customer, status) {
  if (status === customer.status) return customer;
  const labels = customer.labels.filter((l) => !l.startsWith(STATUS_PREFIX)).concat(STATUS_PREFIX + status);
  const issue = await gh(`${R}/issues/${customer.number}`, {
    method: "PATCH",
    body: {
      labels,
      body: writeBody({ ...customer, status_changed_at: new Date().toISOString() }),
      ...stateFor(status),
    },
  });
  // The comment is the audit trail, and it is what makes GitHub send a push notification.
  await gh(`${R}/issues/${customer.number}/comments`, {
    method: "POST",
    body: { body: `🔄 **שינוי סטטוס:** ${customer.status} ← **${status}**` },
  });
  return toCustomer(issue);
}

export const addNote = (number, text) =>
  gh(`${R}/issues/${number}/comments`, { method: "POST", body: { body: text } });

/** Latest comments across all customers, newest first (for the updates board). */
export async function recentComments() {
  const list = await gh(`${R}/issues/comments?sort=created&direction=desc&per_page=100`);
  return list.map((c) => ({
    id: c.id,
    number: Number(c.issue_url.split("/").pop()),
    author: c.user?.login,
    avatar: c.user?.avatar_url,
    body: c.body,
    created_at: c.created_at,
    url: c.html_url,
  }));
}

export const isStatusComment = (body) => body?.startsWith("🔄");

// ---------- team ----------
export const listCollaborators = () => getAll(`${R}/collaborators?per_page=100`);
export const listInvitations = () => getAll(`${R}/invitations?per_page=100`);
export const inviteCollaborator = (username) =>
  gh(`${R}/collaborators/${encodeURIComponent(username)}`, { method: "PUT", body: { permission: "push" } });
export const removeCollaborator = (username) =>
  gh(`${R}/collaborators/${encodeURIComponent(username)}`, { method: "DELETE" });
export const cancelInvitation = (id) => gh(`${R}/invitations/${id}`, { method: "DELETE" });

export const repoUrl = `https://github.com/${DATA_REPO}`;
