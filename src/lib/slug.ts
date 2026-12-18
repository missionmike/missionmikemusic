export function albumSlug(
  album: { year: number; title: string },
  usedSlugs: Set<string>,
): string {
  const base =
    `${album.year || "release"}-${album.title}`
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "") || "release";
  let slug = base;
  let suffix = 2;
  while (usedSlugs.has(slug)) slug = `${base}-${suffix++}`;
  usedSlugs.add(slug);
  return slug;
}

export function plural(count: number, word: string): string {
  return count === 1 ? word : `${word}s`;
}

export function uniqueTags(
  albums: { songs: { tags: string[] }[] }[],
): string[] {
  const tags = new Set<string>();
  for (const album of albums) {
    for (const song of album.songs) {
      for (const tag of song.tags) {
        if (tag.trim()) tags.add(tag.trim());
      }
    }
  }
  return [...tags].sort((a, b) => a.localeCompare(b));
}

export function uniqueYears(albums: { year: number }[]): number[] {
  const years: number[] = [];
  for (const album of albums) {
    if (years.at(-1) !== album.year) years.push(album.year);
  }
  return years;
}
