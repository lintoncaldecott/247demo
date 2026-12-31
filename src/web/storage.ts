// Browsers can block localStorage. The site must still work, so a failure just means forgetting.
export function readSaved(key: string): string | null {
  try {
    return localStorage.getItem(key);
  } catch {
    return null;
  }
}

export function save(key: string, value: string): void {
  try {
    localStorage.setItem(key, value);
  } catch {
    // Nothing to do: the visitor has chosen not to store anything.
  }
}
