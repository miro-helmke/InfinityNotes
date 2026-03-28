export function cn(...values: Array<string | undefined | null | false>): string {
  return values.filter(Boolean).join(" ");
}

export function formatDateLabel(value?: string | null): string {
  if (!value) return "Kein Datum";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Ungültiges Datum";

  return new Intl.DateTimeFormat("de-DE", {
    day: "2-digit",
    month: "short",
    year: "numeric",
  }).format(date);
}

export function formatRelativeTime(value?: string | null): string {
  if (!value) return "Gerade eben";

  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "Gerade eben";

  const diffMs = date.getTime() - Date.now();
  const absMinutes = Math.round(Math.abs(diffMs) / 60000);

  if (absMinutes < 1) return "Gerade eben";
  if (absMinutes < 60) return diffMs < 0 ? `vor ${absMinutes} Min.` : `in ${absMinutes} Min.`;

  const absHours = Math.round(absMinutes / 60);
  if (absHours < 24) return diffMs < 0 ? `vor ${absHours} Std.` : `in ${absHours} Std.`;

  const absDays = Math.round(absHours / 24);
  return diffMs < 0 ? `vor ${absDays} Tagen` : `in ${absDays} Tagen`;
}

