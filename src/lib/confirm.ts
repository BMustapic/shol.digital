/** Asks before something that can't be undone. */
export function confirmDelete(title: string, message: string): boolean {
  return window.confirm(`${title}\n${message}`);
}

export function showError(title: string, message: string): void {
  window.alert(`${title}\n${message}`);
}
