import "dotenv/config";
import { PrismaClient, Role } from "@prisma/client";
import bcrypt from "bcryptjs";

const prisma = new PrismaClient();

async function main(): Promise<void> {
  const defaultPassword = await bcrypt.hash("Demo@1234", 10);

  // 1. Seed Patient (fictional)
  await prisma.user.upsert({
    where: { email: "patient.demo@medinexus.local" },
    update: {
      name: "Amina Rahman",
      phone: "+8801700000001",
      role: Role.PATIENT,
      isActive: true,
    },
    create: {
      name: "Amina Rahman",
      email: "patient.demo@medinexus.local",
      phone: "+8801700000001",
      passwordHash: defaultPassword,
      role: Role.PATIENT,
    },
  });

  // 2. Seed Receptionist (fictional)
  await prisma.user.upsert({
    where: { email: "receptionist.demo@medinexus.local" },
    update: {
      name: "Tariq Hasan",
      phone: "+8801700000002",
      role: Role.RECEPTIONIST,
      isActive: true,
    },
    create: {
      name: "Tariq Hasan",
      email: "receptionist.demo@medinexus.local",
      phone: "+8801700000002",
      passwordHash: defaultPassword,
      role: Role.RECEPTIONIST,
    },
  });

  // 3. Seed Doctors (fictional)
  const doctors = [
    {
      name: "Dr. Farhana Kabir",
      email: "doctor.cardiology@medinexus.local",
      phone: "+8801700000003",
      specialty: "Cardiology",
      slotMinutes: 15,
      workStartTime: "09:00",
      workEndTime: "13:00",
      workingDays: [0, 1, 2, 3, 4, 6],
    },
    {
      name: "Dr. Mahmudul Islam",
      email: "doctor.medicine@medinexus.local",
      phone: "+8801700000004",
      specialty: "General Medicine",
      slotMinutes: 15,
      workStartTime: "10:00",
      workEndTime: "16:00",
      workingDays: [0, 1, 2, 3, 4, 6],
    },
  ];

  for (const doc of doctors) {
    const user = await prisma.user.upsert({
      where: { email: doc.email },
      update: {
        name: doc.name,
        phone: doc.phone,
        role: Role.DOCTOR,
        isActive: true,
      },
      create: {
        name: doc.name,
        email: doc.email,
        phone: doc.phone,
        passwordHash: defaultPassword,
        role: Role.DOCTOR,
      },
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
