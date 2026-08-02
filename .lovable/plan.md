# Rupsa Smart Chatbot System — Build Plan

A secure SACCO Management Information System with an integrated AI chatbot. Backend uses Lovable Cloud (Postgres + Auth + RLS + server functions). Chatbot answers come from an AWS Bedrock Knowledge Base with an AWS Guardrail applied, and the signed-in member's own data (balance, loans, transactions) is fetched securely from the database.

## What you'll get

1. **Public landing page** — Rupsa Sacco intro, services, sign in / sign up CTAs.
2. **Auth** — email + password with optional MFA (TOTP), password reset. Roles: `admin`, `staff`, `member`.
3. **Member dashboard** — balance card, recent transactions, active loans, quick "Ask Rupsa" chatbot.
4. **Staff dashboard** — member lookup, register member, record deposit/withdrawal, log loan application, mark repayments.
5. **Admin dashboard** — user & role management, audit log viewer, fraud flags, reports (savings totals, loan portfolio, transaction volume, export CSV).
6. **Chatbot ("Ask Rupsa")** — floating panel on member/staff pages. Retrieves policy/FAQ answers from Bedrock Knowledge Base, and for member-scoped questions (my balance, my next repayment) calls a server function that queries the DB under RLS. Guardrail blocks off-topic / unsafe responses.
7. **Audit & fraud** — every write (transaction, loan action, role change, login) is logged; simple rules flag anomalies (large withdrawal, repeated failed logins, off-hours activity).

## Tech & structure

- Frontend: TanStack Start + React + Tailwind + shadcn/ui. Clean fintech look (deep navy + a Rupsa green accent, generous whitespace, rounded cards, Inter/Geist).
- Backend: Lovable Cloud (Postgres, Auth, RLS, server functions). Nothing sensitive on the client.
- AI: AWS Bedrock `RetrieveAndGenerate` (Knowledge Base) with `guardrailConfiguration` on every call. Called from a `createServerFn` — AWS keys never touch the browser.

## Database (Lovable Cloud)

```text
profiles(id=auth.uid, full_name, national_id, phone, member_no, created_at)
user_roles(user_id, role enum: admin|staff|member)   -- separate table, has_role() SECURITY DEFINER
accounts(id, member_id -> profiles, type: savings|shares, balance, opened_at)
transactions(id, account_id, kind: deposit|withdrawal|loan_disb|repayment, amount, ref, created_by, created_at)
loans(id, member_id, principal, rate, term_months, status: pending|approved|disbursed|repaying|closed|rejected, applied_at, decided_by, decided_at)
loan_repayments(id, loan_id, amount, paid_at, txn_id)
audit_log(id, actor_id, action, entity, entity_id, meta jsonb, ip, created_at)
fraud_flags(id, subject_id, reason, severity, resolved, created_at)
```

RLS: members read only their own profile/accounts/transactions/loans; staff read all + write transactions/loans; admin full access. All grants declared per public-schema rules. Roles enforced via `has_role(auth.uid(), 'x')`.

## AWS Bedrock integration

Server function `askRupsa({ question })`:

1. Look up the caller (via `requireSupabaseAuth`).
2. If the question needs member data (regex/keyword: "my balance", "loan", "last transaction"), fetch that row set from Postgres and prepend as context.
3. Call Bedrock Agent Runtime `RetrieveAndGenerate` with:
   - `knowledgeBaseId` = env `BEDROCK_KB_ID`
   - `modelArn` for Claude/Nova on Bedrock
   - `guardrailConfiguration = { guardrailId, guardrailVersion }`
4. Return `{ answer, citations, blocked? }`. Guardrail blocks surface as a friendly refusal.

Secrets stored via `add_secret`: `AWS_ACCESS_KEY_ID`, `AWS_SECRET_ACCESS_KEY`, `AWS_REGION`, `BEDROCK_KB_ID`, `BEDROCK_GUARDRAIL_ID`, `BEDROCK_GUARDRAIL_VERSION`, `BEDROCK_MODEL_ARN`.

**AWS setup guide** shown to you in chat (I'll walk you through it before wiring secrets):

1. Enable Bedrock model access (Claude 3 Haiku or Nova Lite) in your AWS region.
2. Create an S3 bucket, upload Rupsa policy/FAQ PDFs (I'll help you draft these from your uploaded docs).
3. Bedrock console → Knowledge Bases → Create → point at that S3 bucket → sync → copy KB ID.
4. Bedrock console → Guardrails → Create (deny topics: financial advice outside Rupsa scope, personal data of other members; PII filter on; profanity filter on) → publish version → copy Guardrail ID + version.
5. IAM user with `bedrock:InvokeModel`, `bedrock:Retrieve`, `bedrock:RetrieveAndGenerate`, `bedrock:ApplyGuardrail` → access keys.
6. Paste keys/IDs into the secret prompts I'll open.

## Pages / routes

```text
/                              Public landing
/auth                          Sign in / sign up / reset
/dashboard                     Member home (balance, txns, loans, chat)
/dashboard/loans               Apply / view loans
/dashboard/transactions        Full history
/staff                         Staff console (member search)
/staff/members/$id             Member detail + record txn / loan
/admin                         Admin overview (KPIs, fraud flags)
/admin/users                   User & role management
/admin/audit                   Audit log
/admin/reports                 Reports + CSV export
```

## Delivery order

1. Enable Lovable Cloud, migrations for schema + RLS + roles + audit trigger.
2. Auth pages, `_authenticated` gate, role-based redirect after login, MFA opt-in.
3. Member dashboard + transactions + loans (read-only for members).
4. Staff console: member CRUD, record deposit/withdrawal, loan workflow.
5. Admin: users, audit log, reports, fraud flag list.
6. Chatbot UI (floating panel) + `askRupsa` server fn stub returning mock answer.
7. Walk you through AWS setup → collect secrets → swap stub for real Bedrock `RetrieveAndGenerate` with Guardrail.
8. SEO metadata per route, favicon, publish CTA.

## Notes / constraints

- All AI calls stay server-side; AWS keys never leave the server.
- Guardrail is applied on every Bedrock call, not optional per-request.
- Loan approvals remain human — the bot never approves loans, only reports status.
- Reports export as CSV client-side from RLS-scoped queries.
