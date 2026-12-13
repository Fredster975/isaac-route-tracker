/*
  Isaac route tracker: settings for running your own copy.

  1. Create a free Supabase project at https://supabase.com
  2. Run supabase/schema.sql in its SQL Editor
  3. Paste your project's URL and its anon (public) key below.
     Find both in Supabase: Project Settings > API.

  The anon key is meant to be public: it only allows what the database
  rules in schema.sql allow, so it is safe to commit. Never put the
  service_role key here.

  Leave both empty to run a preview with sample data.
*/
window.ISAAC_CONFIG = {
  supabaseUrl: "",
  supabaseKey: ""
};
