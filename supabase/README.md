# Supabase Database Setup (Phase 3)

## 1. Apply the Initial Migration

1. Open your Supabase project dashboard (`https://supabase.com/dashboard/project/cfywqjgfcevzpyfoigvq`).
2. Go to **SQL Editor → New Query**.
3. Paste the entire contents of `supabase/migrations/202612180001_initial_schema.sql` and click **Run**.

## 2. What This Migration Creates

- **7 Tables** with primary keys, foreign keys, `created_at` / `updated_at` triggers, and indexes:
  - `public.profiles`
  - `public.live_rooms`
  - `public.room_participants`
  - `public.chat_messages`
  - `public.subscriptions`
  - `public.user_trials`
  - `public.reports`
- **Row Level Security (RLS)** enabled on all 7 tables:
  - Users cannot modify `subscriptions` or `user_trials` directly (read-only `SELECT` for owners/admins; trial creation uses the `start_or_get_user_trial()` RPC; subscription activation runs in trusted Edge Functions).
  - Users cannot escalate `profiles.role`, `profiles.is_suspended`, or `profiles.is_verified`.
  - Subscriber-only rooms enforce `has_active_access(auth.uid())` at the database policy layer.
  - Chat inserts enforce a flood rate limit (`15` messages / `10` seconds) and block suspended users.
- **Auth Triggers**:
  - Automatically creates a `public.profiles` row on `auth.users` signup and syncs `is_verified` when `email_confirmed_at` is set.
- **Realtime & Storage**:
  - Publishes `live_rooms`, `room_participants`, `chat_messages`, and `profiles` to `supabase_realtime`.
  - Provisions the `avatars` Storage bucket with per-user folder policies.

## 3. Promote an Admin Account

Because users cannot promote themselves via the frontend or RLS, promote your own account from the Supabase SQL Editor after signing up:

```sql
update public.profiles
set role = 'admin'
where email = 'your-admin-email@example.com';
```

## 4. Deploy Edge Functions (Phase 5 — LiveKit Cloud)

Set your LiveKit Cloud secrets in Supabase (never put `LIVEKIT_API_SECRET` in Angular code):

```bash
supabase secrets set \
  LIVEKIT_URL="wss://your-project.livekit.cloud" \
  LIVEKIT_API_KEY="your-livekit-api-key" \
  LIVEKIT_API_SECRET="your-livekit-api-secret"

supabase functions deploy livekit-token --project-ref cfywqjgfcevzpyfoigvq
```

