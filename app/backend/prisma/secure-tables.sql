-- Supabase publica el esquema public en su Data API. AJDREW solo accede desde el backend,
-- que es dueño de las tablas, así que RLS sin políticas cierra el acceso con claves públicas.
-- Se ejecuta en cada arranque para cubrir también las tablas nuevas.
DO $$
DECLARE
  tabla record;
BEGIN
  FOR tabla IN
    SELECT c.oid::regclass AS nombre
    FROM pg_class c
    WHERE c.relnamespace = 'public'::regnamespace
      AND c.relkind IN ('r', 'p')
      AND NOT c.relrowsecurity
      AND pg_get_userbyid(c.relowner) = current_user
  LOOP
    EXECUTE format('ALTER TABLE %s ENABLE ROW LEVEL SECURITY', tabla.nombre);
  END LOOP;
END
$$;
