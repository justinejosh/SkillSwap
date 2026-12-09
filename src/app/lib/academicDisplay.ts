// Display order only; never mutate the eligible-year set or backend ordering.
export function descendingAcademicYears<T extends { name: string; order?: number }>(years: T[]): T[] {
  const rank = (year: T) => Number(year.name.match(/\d+/)?.[0] ?? year.order ?? 0);
  return [...years].sort((a, b) => rank(b) - rank(a));
}

export function formatAllowedAcademicYears(years: { name: string; order?: number }[]): string {
  const names = descendingAcademicYears(years).reverse().map(year => year.name);
  if (!names.length) return "Not configured";
  const ordinals = names.map(name => name.match(/^(\d+)(?:st|nd|rd|th) Year$/i));
  if (names.length > 1 && ordinals.every((match, index) =>
    match && Number(match[1]) === Number(ordinals[0]?.[1]) + index,
  )) {
    return `${names[0].slice(0, -5)}–${names[names.length - 1]}`;
  }
  return names.join(", ");
}
