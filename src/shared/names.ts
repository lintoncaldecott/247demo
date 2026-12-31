const FIRST_NAME = /^(?=.*\p{L})[\p{L}\p{M} '’-]{1,20}$/u;

export function cleanFirstName(input: unknown): string | null {
  if (typeof input !== "string") return null;
  // NFC joins an accent sent separately to its letter, so it counts as one character.
  const name = input.trim().normalize("NFC");
  return FIRST_NAME.test(name) ? name : null;
}
