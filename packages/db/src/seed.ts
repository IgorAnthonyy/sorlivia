import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { eq } from 'drizzle-orm';
import { createDbClient } from './client.js';
import {
  appUsers,
  availabilityRules,
  clinicServices,
  clinics,
  professionals
} from './schema/index.js';
import { hashPassword } from './security/passwordHash.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
dotenv.config({ path: path.resolve(__dirname, '../../../.env') });
dotenv.config();

const DEFAULT_DEMO_SERVICES = [
  {
    name: 'Avaliação Geral',
    description: 'Consulta de avaliação odontológica completa com planejamento individualizado.',
    minPriceCents: 25000,
    durationMinutes: 45
  },
  {
    name: 'Limpeza e Profilaxia',
    description: 'Profilaxia dental completa e orientação preventiva.',
    minPriceCents: 22000,
    durationMinutes: 45
  },
  {
    name: 'Clareamento Dental',
    description: 'Avaliação e protocolo de clareamento dental supervisionado.',
    minPriceCents: 90000,
    durationMinutes: 60
  },
  {
    name: 'Lentes de Contato Dental',
    description: 'Planejamento estético com lentes em porcelana.',
    minPriceCents: 180000,
    durationMinutes: 60
  },
  {
    name: 'Implante Dentário',
    description: 'Avaliação e planejamento de reabilitação com implantes.',
    minPriceCents: 250000,
    durationMinutes: 60
  }
];

async function runSeed() {
  const databaseUrl = process.env.DIRECT_DATABASE_URL ?? process.env.DATABASE_URL;
  if (!databaseUrl) {
    throw new Error('Defina DATABASE_URL ou DIRECT_DATABASE_URL no .env antes de rodar o seed.');
  }

  const { db, close } = createDbClient(databaseUrl);

  try {
    const slug = 'clinica-sorlivia-demo';
    const existing = await db.select().from(clinics).where(eq(clinics.slug, slug)).limit(1);

    let clinic = existing[0];

    if (!clinic) {
      const [created] = await db
        .insert(clinics)
        .values({
          name: 'Clínica Sorlivia Demo',
          slug,
          technicalResponsibleName: 'Dr. Carlos Mendes',
          technicalResponsibleCro: 'CRO-SP 123456',
          evaluationPriceCents: 25000,
          evaluationPolicyText:
            'Consulta de avaliação particular completa com planejamento individualizado (R$ 250,00). Emitimos recibo/nota fiscal para reembolso.',
          timezone: 'America/Sao_Paulo',
          emergencyPhone: '(11) 99999-0000',
          businessHoursJson: {
            monday: { start: '08:30', end: '18:30' },
            tuesday: { start: '08:30', end: '18:30' },
            wednesday: { start: '08:30', end: '18:30' },
            thursday: { start: '08:30', end: '18:30' },
            friday: { start: '08:30', end: '18:00' },
            saturday: { start: '08:30', end: '12:30' }
          }
        })
        .returning();

      clinic = created;

      const [drCarlos, draAna] = await db
        .insert(professionals)
        .values([
          {
            clinicId: clinic.id,
            name: 'Dr. Carlos Mendes',
            cro: 'CRO-SP 123456',
            specialties: ['Implantes', 'Reabilitação Oral', 'Avaliação Geral'],
            defaultEvaluationMinutes: 45
          },
          {
            clinicId: clinic.id,
            name: 'Dra. Ana Beatriz Silva',
            cro: 'CRO-SP 654321',
            specialties: ['Estética', 'Lentes de Contato Dental', 'Clareamento', 'Avaliação Geral'],
            defaultEvaluationMinutes: 45
          }
        ])
        .returning();

      await db.insert(availabilityRules).values([
        { clinicId: clinic.id, professionalId: drCarlos.id, dayOfWeek: 2, startTimeLocal: '09:00', endTimeLocal: '12:00' },
        { clinicId: clinic.id, professionalId: drCarlos.id, dayOfWeek: 2, startTimeLocal: '14:00', endTimeLocal: '18:00' },
        { clinicId: clinic.id, professionalId: drCarlos.id, dayOfWeek: 4, startTimeLocal: '09:00', endTimeLocal: '12:00' },
        { clinicId: clinic.id, professionalId: drCarlos.id, dayOfWeek: 4, startTimeLocal: '14:00', endTimeLocal: '18:00' },
        { clinicId: clinic.id, professionalId: draAna.id, dayOfWeek: 1, startTimeLocal: '09:00', endTimeLocal: '12:00' },
        { clinicId: clinic.id, professionalId: draAna.id, dayOfWeek: 1, startTimeLocal: '14:00', endTimeLocal: '18:00' },
        { clinicId: clinic.id, professionalId: draAna.id, dayOfWeek: 3, startTimeLocal: '09:00', endTimeLocal: '12:00' },
        { clinicId: clinic.id, professionalId: draAna.id, dayOfWeek: 3, startTimeLocal: '14:00', endTimeLocal: '18:00' },
        { clinicId: clinic.id, professionalId: draAna.id, dayOfWeek: 5, startTimeLocal: '09:00', endTimeLocal: '12:00' }
      ]);

      console.log(`Clínica criada: ${clinic.name} (${clinic.id})`);
      console.log(`Dr. Carlos (.ics token): ${drCarlos.calendarToken}`);
      console.log(`Dra. Ana (.ics token): ${draAna.calendarToken}`);
    } else {
      console.log(`Clínica Demo já existe: ${clinic.name} (${clinic.id}) — verificando serviços e usuários...`);
    }

    const existingServices = await db
      .select()
      .from(clinicServices)
      .where(eq(clinicServices.clinicId, clinic.id));
    const existingServiceNames = new Set(existingServices.map((s) => s.name.trim().toLowerCase()));

    let addedServices = 0;
    for (const svc of DEFAULT_DEMO_SERVICES) {
      if (!existingServiceNames.has(svc.name.trim().toLowerCase())) {
        await db.insert(clinicServices).values({
          clinicId: clinic.id,
          name: svc.name,
          description: svc.description,
          minPriceCents: svc.minPriceCents,
          durationMinutes: svc.durationMinutes,
          active: true
        });
        addedServices += 1;
      }
    }

    const defaultUsers = [
      {
        email: 'admin@sorlivia.com',
        fullName: 'Gestor Sorlivia',
        password: 'sorlivia123',
        role: 'SORLIVIA_ADMIN' as const,
        clinicId: null as string | null
      },
      {
        email: 'gestor@sorlivia.com',
        fullName: 'Gestor Clínica Demo',
        password: 'clinica123',
        role: 'CLINIC_MANAGER' as const,
        clinicId: clinic.id
      }
    ];

    let addedUsers = 0;
    for (const u of defaultUsers) {
      const found = await db
        .select({ id: appUsers.id })
        .from(appUsers)
        .where(eq(appUsers.email, u.email))
        .limit(1);

      if (found.length === 0) {
        await db.insert(appUsers).values({
          email: u.email,
          fullName: u.fullName,
          passwordHash: hashPassword(u.password),
          role: u.role,
          clinicId: u.clinicId,
          active: true
        });
        addedUsers += 1;
      }
    }

    console.log(
      `Seed concluído! Serviços adicionados: ${addedServices} | Usuários adicionados: ${addedUsers}`
    );
    console.log('Logins demo: admin@sorlivia.com / sorlivia123 (SORLIVIA_ADMIN) | gestor@sorlivia.com / clinica123 (CLINIC_MANAGER)');
  } finally {
    await close();
  }
}

runSeed().catch((err) => {
  console.error('Erro ao executar seed:', err);
  process.exit(1);
});
