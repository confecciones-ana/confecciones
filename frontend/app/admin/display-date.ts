const dateFormatter = new Intl.DateTimeFormat("es-CO", {
  day: "2-digit", month: "2-digit", year: "numeric", timeZone: "UTC",
});

export function displayDate(date: string) {
  return dateFormatter.format(new Date(`${date}T00:00:00Z`));
}
