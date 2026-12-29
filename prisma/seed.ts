import "dotenv/config";
import { PrismaClient, Role } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function upsertUserAccount(params: {
  email: string;
  password: string;
  name: string;
  phone: string;
  role: Role;
  resetProfile?: boolean;
}) {
  const normalizedEmail = params.email.toLowerCase();
  const passwordHash = await bcrypt.hash(params.password, 10);
  const resetProfile = params.resetProfile ?? true;

  const existing = await prisma.user.findFirst({
    where: { email: { equals: normalizedEmail, mode: "insensitive" } },
    select: { id: true },
  });

  if (existing) {
    // Reset credentials, role and active state. Keep existing profile details
    // (name/phone) untouched for legacy renamed accounts.
    return prisma.user.update({
      where: { id: existing.id },
      data: {
        ...(resetProfile ? { name: params.name, phone: params.phone } : {}),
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

async function upsertDoctorWithProfile(params: {
  email: string;
  password: string;
  name: string;
  phone: string;
  specialty: string;
  slotMinutes: number;
  workStartTime: string;
  workEndTime: string;
  workingDays: number[];
  resetProfile?: boolean;
}) {
  const user = await upsertUserAccount({
    email: params.email,
    password: params.password,
    name: params.name,
    phone: params.phone,
    role: Role.DOCTOR,
    resetProfile: params.resetProfile,
  });

  await prisma.doctorProfile.upsert({
    where: { userId: user.id },
    update: {
      specialty: params.specialty,
      isActive: true,
    },
    create: {
      userId: user.id,
      specialty: params.specialty,
      branchName: "Dhaka Main Branch",
      slotMinutes: params.slotMinutes,
      workStartTime: params.workStartTime,
      workEndTime: params.workEndTime,
      workingDays: params.workingDays,
      isActive: true,
    },
  });
}

async function main(): Promise<void> {
  // 1. Examiner Test Accounts (Password: Demo@1234)
  await upsertUserAccount({
    email: "patient.demo@medinexus.local",
    password: "Demo@1234",
    name: "Amina Rahman",
    phone: "+8801700000001",
    role: Role.PATIENT,
  });

  await upsertUserAccount({
    email: "receptionist.demo@medinexus.local",
    password: "Demo@1234",
    name: "Tariq Hasan",
    phone: "+8801700000002",
    role: Role.RECEPTIONIST,
  });

  await upsertDoctorWithProfile({
    email: "doctor.cardiology@medinexus.local",
    password: "Demo@1234",
    name: "Dr. Farhana Kabir",
    phone: "+8801700000003",
    specialty: "Cardiology",
    slotMinutes: 15,
    workStartTime: "09:00",
    workEndTime: "13:00",
    workingDays: [0, 1, 2, 3, 4, 6],
  });

  await upsertUserAccount({
    email: "lab.demo@medinexus.local",
    password: "Demo@1234",
    name: "Tanvir Ahmed",
    phone: "+8801700000005",
    role: Role.LAB_STAFF,
  });

  // 2. Keep legacy @mail.com accounts (and their data) working.
  // Passwords match the original demo convention: email with capital first letter.
  await upsertUserAccount({
    email: "patient@mail.com",
    password: "Patient@mail.com",
    name: "Amina Rahman",
    phone: "+8801700000011",
    role: Role.PATIENT,
    resetProfile: false,
  });

  await upsertUserAccount({
    email: "receptionist@mail.com",
    password: "Receptionist@mail.com",
    name: "Tariq Hasan",
    phone: "+8801700000012",
    role: Role.RECEPTIONIST,
    resetProfile: false,
  });

  await upsertDoctorWithProfile({
    email: "doctor@mail.com",
    password: "Doctor@mail.com",
    name: "Dr. Farhana Kabir",
    phone: "+8801700000013",
    specialty: "Cardiology",
    slotMinutes: 15,
    workStartTime: "09:00",
    workEndTime: "13:00",
    workingDays: [0, 1, 2, 3, 4, 6],
    resetProfile: false,
  });

  await upsertDoctorWithProfile({
    email: "doctor.medicine@mail.com",
    password: "Doctor.medicine@mail.com",
    name: "Dr. Mahmudul Islam",
    phone: "+8801700000004",
    specialty: "General Medicine",
    slotMinutes: 15,
    workStartTime: "10:00",
    workEndTime: "16:00",
    workingDays: [0, 1, 2, 3, 4, 6],
    resetProfile: false,
  });

  await upsertUserAccount({
    email: "lab@mail.com",
    password: "Lab@mail.com",
    name: "Tanvir Ahmed",
    phone: "+8801700000015",
    role: Role.LAB_STAFF,
    resetProfile: false,
  });

  // 3. Seed Diagnostic Test Catalog (fictional)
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

  console.info("Seed completed successfully (all examiner and demo accounts upserted).");
}

main()
  .catch((error) => {
    console.error("Seed failed:", error);
    process.exit(1);
  })
  .finally(async () => {
    await prisma.$disconnect();
  });
