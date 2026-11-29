const { PrismaClient } = require('@prisma/client');
const bcrypt = require('bcryptjs');

const prisma = new PrismaClient();

async function main() {
  const { ADMIN_EMAIL: email, ADMIN_PASSWORD: password } = process.env;
  if (!email || !password) {
    throw new Error('Define ADMIN_EMAIL y ADMIN_PASSWORD antes de crear un administrador');
  }
  const hashedPassword = await bcrypt.hash(password, 10);

  const admin = await prisma.usuario.upsert({
    where: { email },
    update: {
      password: hashedPassword,
      rol: 'ADMIN',
    },
    create: {
      email,
      password: hashedPassword,
      nombre: 'Administrador',
      rol: 'ADMIN',
    },
  });

  console.log('✅ Usuario Administrador listo en la base de datos:');
  console.log(`   Email:    ${email}`);
  console.log(`   Rol:      ${admin.rol}`);
}

main()
  .catch((err) => {
    console.error('❌ Error creando admin:', err);
    process.exit(1);
  })
  .finally(() => prisma.$disconnect());
