import { PrismaClient } from '@prisma/client';
import * as bcrypt from 'bcryptjs';

const prisma = new PrismaClient();

async function main() {
    const { ADMIN_EMAIL: email, ADMIN_PASSWORD: password } = process.env;
    if (!email || !password) {
        throw new Error('Define ADMIN_EMAIL y ADMIN_PASSWORD antes de crear un administrador');
    }
    const hashedPassword = await bcrypt.hash(password, 10);

    const admin = await prisma.usuario.upsert({
        where: { email },
        update: {},
        create: {
            email,
            password: hashedPassword,
            nombre: 'Administrador Elite',
            rol: 'ADMIN'
        }
    });

    console.log('✅ Admin creado/verificado:');
    console.log(`Email: ${email}`);
}

main()
    .catch((error) => {
        console.error(error);
        process.exitCode = 1;
    })
    .finally(() => prisma.$disconnect());
