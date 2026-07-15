export function getErrorMessage(error: unknown): string {
  if (error instanceof Error) return error.message;
  if (error && typeof error === 'object' && 'message' in error && typeof error.message === 'string') {
    return error.message;
  }
  return 'Tuntematon virhe. Yritä hetken kuluttua uudelleen.';
}

export function formatDate(timestamp: number) {
  return new Date(timestamp).toLocaleDateString('fi-FI', { day: 'numeric', month: 'numeric' });
}

export function formatTime(timestamp: number) {
  return new Date(timestamp).toLocaleTimeString('fi-FI', { hour: '2-digit', minute: '2-digit' });
}

export function formatDateTime(timestamp: number) {
  return `${formatDate(timestamp)} klo ${formatTime(timestamp)}`;
}
