const bogotaDate = new Intl.DateTimeFormat("en-CA", {
  timeZone: "America/Bogota", year: "numeric", month: "2-digit", day: "2-digit",
});

export function workshopDate(now = new Date()) {
  return bogotaDate.format(now);
}

export function requestDateRange(now = new Date()) {
  const today = workshopDate(now);

  function after(days: number) {
    const date = new Date(`${today}T00:00:00Z`);
    date.setUTCDate(date.getUTCDate() + days);
    return date.toISOString().slice(0, 10);
  }

  return { min: after(1), max: after(90) };
}
