// Prepara las tablas en Supabase y arranca el backend.
const { spawnSync } = require('node:child_process');

const url = process.env.SUPABASE_DATABASE_URL || process.env.DATABASE_URL;
if (!url) {
  console.error('Falta SUPABASE_DATABASE_URL en las variables de entorno.');
  process.exit(1);
}
process.env.DATABASE_URL = url;

function prisma(...args) {
  const { status } = spawnSync('npx', ['prisma', ...args], { stdio: 'inherit' });
  if (status !== 0) {
    console.error(`Falló prisma ${args.slice(0, 2).join(' ')}`);
    process.exit(1);
  }
}

prisma('db', 'push', '--skip-generate');
for (const file of ['secure-tables.sql', 'catalog-football.sql']) {
  prisma('db', 'execute', '--schema', 'prisma/schema.prisma', '--file', `prisma/${file}`);
}

require('../dist/main.js');
