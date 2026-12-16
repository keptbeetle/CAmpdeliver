// An empty saved array is the server's default of all active canteens.
// Always expand it before toggling so the first tap removes that canteen.
export function watchedIds(
  canteens: { id: string }[],
  saved: readonly string[],
) {
  return canteens
    .filter((c) => !saved.length || saved.includes(c.id))
    .map((c) => c.id);
}

export function toggleWatched(ids: string[], id: string) {
  return ids.includes(id) ? ids.filter((value) => value !== id) : [...ids, id];
}
