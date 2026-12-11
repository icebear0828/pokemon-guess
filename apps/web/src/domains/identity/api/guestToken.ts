const GUEST_TOKEN_STORAGE_KEY = 'pokemon_guess_guest_token';

function generateRandomToken(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `guest_${crypto.randomUUID()}`;
  }
  const randomPart = Math.random().toString(36).slice(2) + Date.now().toString(36);
  return `guest_${randomPart}`;
}

export function getOrCreateGuestToken(): string {
  if (typeof window === 'undefined') {
    return generateRandomToken();
  }

  try {
    const existing = window.localStorage.getItem(GUEST_TOKEN_STORAGE_KEY);
    if (existing && existing.trim().length >= 8) {
      return existing;
    }
    const created = generateRandomToken();
    window.localStorage.setItem(GUEST_TOKEN_STORAGE_KEY, created);
    return created;
  } catch {
    return generateRandomToken();
  }
}
