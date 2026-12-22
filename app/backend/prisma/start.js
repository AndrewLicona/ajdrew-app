// Prepara la base de datos y arranca el backend.
// Con SUPABASE_DATABASE_URL, la primera vez copia los datos de DATABASE_URL a Supabase y
// desde entonces trabaja solo con Supabase. La base original nunca se borra.
const { spawnSync } = require('node:child_process');
const { PrismaClient } = require('@prisma/client');

const original = process.env.DATABASE_URL;
const supabase = process.env.SUPABASE_DATABASE_URL;

function prisma(url, ...args) {
  const result = spawnSync('npx', ['prisma', ...args], {
    stdio: 'inherit',
    env: { ...process.env, DATABASE_URL: url },
  });
  if (result.status !== 0) throw new Error(`Falló prisma ${args.slice(0, 2).join(' ')}`);
}

function prepare(url) {
  prisma(url, 'db', 'push', '--skip-generate');
  for (const file of ['secure-tables.sql', 'catalog-football.sql']) {
    prisma(url, 'db', 'execute', '--schema', 'prisma/schema.prisma', '--file', `prisma/${file}`);
  }
}

async function withClient(url, action) {
  const client = new PrismaClient({ datasources: { db: { url } }, log: [] });
  try {
    return await action(client);
  } finally {
    await client.$disconnect();
  }
}

const countUsers = (url) => withClient(url, (client) => client.usuario.count());

// Una marca en la base original recuerda que Supabase ya la reemplazó.
const markMoved = () => withClient(original, (client) =>
  client.$executeRawUnsafe(`COMMENT ON TABLE "Usuario" IS 'ajdrew:supabase'`));

async function alreadyMoved() {
  try {
    const [row] = await withClient(original, (client) => client.$queryRaw`
      SELECT obj_description(to_regclass('public."Usuario"'), 'pg_class') = 'ajdrew:supabase' AS moved`);
    return row.moved === true;
  } catch {
    return true; // Sin poder comprobarlo, es más seguro no volver a datos antiguos.
  }
}

/** Tablas de la aplicación, con las referenciadas antes que las que dependen de ellas. */
async function tablesInOrder(client) {
  const tables = await client.$queryRaw`
    SELECT c.relname::text AS name,
      ARRAY(SELECT DISTINCT p.relname::text FROM pg_constraint k JOIN pg_class p ON p.oid = k.confrelid
        WHERE k.conrelid = c.oid AND k.contype = 'f' AND k.confrelid <> c.oid) AS parents
    FROM pg_class c
    WHERE c.relnamespace = 'public'::regnamespace AND c.relkind = 'r' AND c.relname <> '_prisma_migrations'
    ORDER BY c.relname`;
  const ordered = [];
  let pending = tables;
  while (pending.length) {
    const ready = pending.filter(({ parents }) => parents.every((name) => ordered.includes(name)));
    if (!ready.length) throw new Error('Las tablas tienen referencias circulares');
    ordered.push(...ready.map(({ name }) => name));
    pending = pending.filter((table) => !ready.includes(table));
  }
  return ordered;
}

async function copyData() {
  await withClient(original, (source) => withClient(supabase, async (target) => {
    const tables = await tablesInOrder(target);
    const summary = [];
    // Todo o nada: si una tabla falla, Supabase queda como estaba.
    await target.$transaction(async (database) => {
      await database.$queryRaw`SELECT 1 FROM pg_advisory_xact_lock(hashtext('ajdrew:copy'))`;
      if (await database.usuario.count()) return;
      const all = tables.map((name) => `"${name}"`).join(', ');
      await database.$executeRawUnsafe(`TRUNCATE ${all}`);
      for (const name of tables) {
        const [{ rows, total }] = await source.$queryRawUnsafe(
          `SELECT coalesce(json_agg(t), '[]')::text AS rows, count(*)::int AS total FROM "${name}" t`,
        );
        const copied = await database.$executeRawUnsafe(
          `INSERT INTO "${name}" SELECT * FROM json_populate_recordset(null::"${name}", $1::text::json)`,
          rows,
        );
        if (copied !== total) throw new Error(`${name}: se copiaron ${copied} de ${total} filas`);
        if (total) summary.push(`${name} ${total}`);
      }
    }, { maxWait: 20_000, timeout: 300_000 });
    console.log(`Datos copiados a Supabase: ${summary.join(', ') || 'ninguno'}`);
  }));
}

async function chooseDatabase() {
  if (!supabase || supabase === original) {
    prepare(original);
    return original;
  }
  try {
    prepare(supabase);
    if (await countUsers(supabase)) return supabase;
  } catch (error) {
    if (await alreadyMoved()) throw error;
    console.error(`Supabase no está disponible. AJDREW sigue con la base original. ${error.message}`);
    prepare(original);
    return original;
  }
  // Supabase aún no está en uso: hasta completar la copia, la base original sigue siendo válida.
  prepare(original);
  if (!(await countUsers(original))) return supabase;
  try {
    await copyData();
  } catch (error) {
    console.error(`No se pudo copiar a Supabase. AJDREW sigue con la base original. ${error.message}`);
    return original;
  }
  await markMoved().catch((error) => console.error(`No se pudo marcar la base original. ${error.message}`));
  return supabase;
}

chooseDatabase().then(
  (url) => {
    console.log(`Base de datos en uso: ${url === supabase ? 'Supabase' : 'PostgreSQL local'}`);
    process.env.DATABASE_URL = url;
    require('../dist/main.js');
  },
  (error) => {
    console.error(error.message);
    process.exit(1);
  },
);
