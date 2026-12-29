const DHAKA_TIMEZONE = "Asia/Dhaka";

function getDhakaParts(date: Date = new Date()): {
  year: string;
  month: string;
  day: string;
  hour: string;
  minute: string;
} {
  const formatter = new Intl.DateTimeFormat("en-GB", {
    timeZone: DHAKA_TIMEZONE,
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  });

  const parts = formatter.formatToParts(date);
  const lookup = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((p) => p.type === type)?.value ?? "00";

  return {
    year: lookup("year"),
    month: lookup("month"),
    day: lookup("day"),
    hour: lookup("hour") === "24" ? "00" : lookup("hour"),
    minute: lookup("minute"),
  };
}

export function getDhakaTodayDate(): string {
  const p = getDhakaParts();
  return `${p.year}-${p.month}-${p.day}`;
}

export function getDhakaCurrentTime(): string {
  const p = getDhakaParts();
  return `${p.hour}:${p.minute}`;
}

export function getDhakaDayOfWeek(dateStr: string): number {
  const [year, month, day] = dateStr.split("-").map(Number);
  const utcDate = new Date(Date.UTC(year, month - 1, day));
  return utcDate.getUTCDay();
}

export function isPastDhakaDate(dateStr: string): boolean {
  return dateStr < getDhakaTodayDate();
}

export function isPastDhakaSlot(dateStr: string, slotTime: string): boolean {
  const today = getDhakaTodayDate();
  if (dateStr < today) return true;
  if (dateStr > today) return false;
  return slotTime <= getDhakaCurrentTime();
}

function toMinutes(timeStr: string): number {
  const [h, m] = timeStr.split(":").map(Number);
  return h * 60 + m;
}

function toTimeString(totalMinutes: number): string {
  const h = Math.floor(totalMinutes / 60);
  const m = totalMinutes % 60;
  return `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}`;
}

export interface GeneratedSlot {
  slotTime: string;
  serialNumber: number;
}

export function generateDoctorSlots(
  workStartTime: string,
  workEndTime: string,
  slotMinutes: number
): GeneratedSlot[] {
  const start = toMinutes(workStartTime);
  const end = toMinutes(workEndTime);
  const slots: GeneratedSlot[] = [];

  let serial = 1;
  for (let current = start; current + slotMinutes <= end; current += slotMinutes) {
    slots.push({
      slotTime: toTimeString(current),
      serialNumber: serial,
    });
    serial += 1;
  }

  return slots;
}
