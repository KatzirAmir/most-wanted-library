import type { FormatId } from "./types";

export function weeksText(weeks: number): string {
  const rounded = Math.round(weeks * 10) / 10;
  return Number.isInteger(rounded) ? String(rounded) : rounded.toFixed(1);
}

export function formatLabel(format: FormatId): string {
  switch (format) {
    case "libby_ebook":
      return "eBook";
    case "libby_audiobook":
      return "Audiobook";
    case "physical_hardcover":
      return "Hardcover";
    case "physical_paperback":
      return "Paperback";
  }
}

export function channelMark(format: FormatId): "Libby" | "Print" {
  return format.startsWith("libby") ? "Libby" : "Print";
}

export function shelfKind(format: FormatId): string {
  if (format === "libby_ebook") return "eBook";
  if (format === "libby_audiobook") return "Audiobook";
  return "Physical shelf";
}

export function waitTone(weeks: number): "long" | "short" | "mid" {
  if (weeks >= 16) return "long";
  if (weeks <= 6) return "short";
  return "mid";
}

export function deltaGlyph(delta: number): string {
  if (delta > 0) return `▲ +${delta}`;
  if (delta < 0) return `▼ ${delta}`;
  return "— 0";
}

export function fold(value: string): string {
  return value.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();
}

export function shelvedLabel(iso: string): string {
  const [, month, day] = iso.split("-").map(Number);
  const year = iso.slice(0, 4);
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${day} ${months[(month ?? 1) - 1]} ${year}`;
}

export function estReturn(iso: string, weeks: number): string {
  const [year, month, day] = iso.split("-").map(Number);
  const date = new Date(Date.UTC(year, (month ?? 1) - 1, day ?? 1));
  date.setUTCDate(date.getUTCDate() + Math.round(weeks * 7));
  const months = ["Jan", "Feb", "Mar", "Apr", "May", "Jun", "Jul", "Aug", "Sep", "Oct", "Nov", "Dec"];
  return `${date.getUTCDate()} ${months[date.getUTCMonth()]} ${date.getUTCFullYear()}`;
}

const CLOTH = ["#244A3D", "#5C4033", "#6E2E2A", "#3E4C3A", "#7A542E", "#3A322C", "#4E5A42", "#8C4A32"];

export function clothColor(title: string): string {
  let hash = 0;
  for (let i = 0; i < title.length; i += 1) hash = (hash * 31 + title.charCodeAt(i)) >>> 0;
  return CLOTH[hash % CLOTH.length];
}
