# Adaptive 1–4–7 GATE Revision Planner

Mobile-first React + Vite + Supabase web application for daily learning capture, completion-dependent 1–4–7 active recall revisions, self-tests, and long-term mastery verification.

## Setup

1. **Install dependencies**
   ```bash
   npm install
   ```

2. **Configure Supabase**
   - Create a Supabase project.
   - Open the **SQL Editor** in Supabase and run the entire [`supabase/schema.sql`](supabase/schema.sql) file.
   - Copy `.env.example` to `.env` and fill in your Supabase project URL and publishable/anon key:
     ```env
     VITE_SUPABASE_URL=https://your-project-id.supabase.co
     VITE_SUPABASE_ANON_KEY=your-publishable-or-anon-key
     ```

3. **Run tests & development server**
   ```bash
   npm test
   npm run dev
   ```

4. **Production build**
   ```bash
   npm run build
   ```
