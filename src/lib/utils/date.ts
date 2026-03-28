export const isSameDay = (left: Date, right: Date) =>
  left.getFullYear() === right.getFullYear() &&
  left.getMonth() === right.getMonth() &&
  left.getDate() === right.getDate();

export const isToday = (iso: string | null) => {
  if (!iso) {
    return false;
  }

  return isSameDay(new Date(iso), new Date());
};

export const formatRelativeDate = (iso: string | null) => {
  if (!iso) {
    return 'Kein Datum';
  }

  const date = new Date(iso);
  return new Intl.DateTimeFormat('de-DE', {
    day: '2-digit',
    month: 'short',
    hour: '2-digit',
    minute: '2-digit',
  }).format(date);
};

export const formatDateOnly = (iso: string | null) => {
  if (!iso) {
    return 'Kein Datum';
  }

  return new Intl.DateTimeFormat('de-DE', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  }).format(new Date(iso));
};

export const toDateInputValue = (iso: string | null) => {
  if (!iso) {
    return '';
  }

  return new Date(iso).toISOString().slice(0, 16);
};

