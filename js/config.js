/* Forbindelse til Supabase.
   Find værdierne i Supabase → Project Settings → API (eller "Connect"):
     supabaseUrl      = Project URL,   fx 'https://abcdefgh.supabase.co'
     supabaseAnonKey  = den offentlige nøgle ("anon public" eller "publishable")
   Nøglen er lavet til at stå i en offentlig app – brug ALDRIG "service_role"/"secret"-nøglen her.
   Står felterne tomme, kører appen som før: uden login, med fremgang gemt i browseren. */
window.FUSHA_CONFIG = {
  supabaseUrl: 'https://afzngpqppigfnnlohxho.supabase.co',
  supabaseAnonKey: 'sb_publishable_V0t2q17YMeaKL7blJfESaw_6cTK79iP'
};
