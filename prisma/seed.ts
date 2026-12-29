import "dotenv/config";
import { PrismaClient, Role } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function upsertDemoUser(params: {
  oldEmail: string;
  newEmail: string;
  password: string;
  name: string;
  phone: string;
  role: Role;
}) {
  const normalizedEmail = params.newEmail.toLowerCase();
  const passwordHash = await bcrypt.hash(params.password, 10);

  const existing = await prisma.user.findFirst({
    where: {
      OR: [
        { email: { equals: normalizedEmail, mode: "insensitive" } },
        { email: { equals: params.oldEmail, mode: "insensitive" } },
      ],
    },
    select: { id: true },
  });

  if (existing) {
    return prisma.user.update({
      where: { id: existing.id },
      data: {
        email: normalizedEmail,
        name: params.name,
        phone: params.phone,
        role: params.role,
        passwordHash,
        isActive: true,
      },
    });
  }

  return prisma.user.create({
    data: {
      email: normalizedEmail,
      name: params.name,
      phone: params.phone,
      role: params.role,
      passwordHash,
      isActive: true,
    },
  });
}

async function main(): Promise<void> {
  // 1. Seed Patient (fictional)
  await upsertDemoUser({
    oldEmail: "patient.demo@medinexus.local",
    newEmail: "Patient@mail.com",
    password: "Patient@mail.com",
    name: "Amina Rahman",
    phone: "+8801700000001",
    role: Role.PATIENT,
  });

  // 2. Seed Receptionist (fictional)
  await upsertDemoUser({
    oldEmail: "receptionist.demo@medinexus.local",
    newEmail: "Receptionist@mail.com",
    password: "Receptionist@mail.com",
    name: "Tariq Hasan",
    phone: "+8801700000002",
    role: Role.RECEPTIONIST,
  });

  // 3. Seed Doctors (fictional)
  const doctors = [
    {
      name: "Dr. Farhana Kabir",
      oldEmail: "doctor.cardiology@medinexus.local",
      newEmail: "Doctor@mail.com",
      password: "Doctor@mail.com",
      phone: "+8801700000003",
      specialty: "Cardiology",
      slotMinutes: 15,
      workStartTime: "09:00",
      workEndTime: "13:00",
      workingDays: [0, 1, 2, 3, 4, 6],
    },
    {
      name: "Dr. Mahmudul Islam",
      oldEmail: "doctor.medicine@medinexus.local",
      newEmail: "doctor.medicine@mail.com",
      password: "Doctor.medicine@mail.com",
      phone: "+8801700000004",
      specialty: "General Medicine",
      slotMinutes: 15,
      workStartTime: "10:00",
      workEndTime: "16:00",
      workingDays: [0, 1, 2, 3, 4, 6],
    },
  ];

  for (const doc of doctors) {
    const user = await upsertDemoUser({
      oldEmail: doc.oldEmail,
      newEmail: doc.newEmail,
      password: doc.password,
      name: doc.name,
      phone: doc.phone,
      role: Role.DOCTOR,
    });

    await prisma.doctorProfile.upsert({
      where: { userId: user.id },
      update: {
        specialty: doc.specialty,
        branchName: "Dhaka Main Branch",
        slotMinutes: doc.slotMinutes,
        workStartTime: doc.workStartTime,
        workEndTime: doc.workEndTime,
        workingDays: doc.workingDays,
        isActive: true,
      },
      create: {
        userId: user.id,
        specialty: doc.specialty,
        branchName: "Dhaka Main Branch",
        slotMinutes: doc.slotMinutes,
        workStartTime: doc.workStartTime,
        workEndTime: doc.workEndTime,
        workingDays: doc.workingDays,
      },
    });
  }

  // 4. Seed Lab Staff (fictional)
  await upsertDemoUser({
    oldEmail: "lab.demo@medinexus.local",
    newEmail: "Lab@mail.com",
    password: "Lab@mail.com",
    name: "Tanvir Ahmed",
    phone: "+8801700000005",
    role: Role.LAB_STAFF,
  });

  // 5. Seed Diagnostic Test Catalog (fictional)
  const tests = [
    {
      code: "CBC-01",
      name: "Complete Blood Count (CBC)",
      category: "Hematology",
      description: "No special prep · 3 mL Venous Blood in EDTA (Lavender) tube.",
      sampleType: "EDTA Whole Blood",
      price: 450,
    },
    {
      code: "LIPID-02",
      name: "Fasting Lipid Profile",
      category: "Biochemistry",
      description: "8–12 hr fasting required prior to sample draw.",
      sampleType: "SST Serum",
      price: 1100,
    },
    {
      code: "HBA1C-03",
      name: "HbA1c (Glycated Hemoglobin)",
      category: "Biochemistry",
      description: "No fasting required.",
      sampleType: "EDTA Whole Blood",
      price: 900,
    },
    {
      code: "ECG-12L",
      name: "12-Lead Digital ECG",
      category: "Cardiology",
      description: "Avoid caffeine 2 hrs prior.",
      sampleType: "Cardiac Tracing",
      price: 600,
    },
  ];

  for (const t of tests) {
    await prisma.diagnosticTest.upsert({
      where: { code: t.code },
      update: {
        name: t.name,
        category: t.category,
        description: t.description,
        sampleType: t.sampleType,
        price: t.price,
        isActive: true,
      },
      create: t,
    });
  }

  console.info("Seed completed successfully (fictional demo accounts upserted).");
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
