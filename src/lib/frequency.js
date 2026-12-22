export function periodStart(frequency, date = new Date()) {
  const start = new Date(date)
  start.setHours(0, 0, 0, 0)
  if (frequency === 'weekly') {
    const day = (start.getDay() + 6) % 7
    start.setDate(start.getDate() - day)
  }
  if (frequency === 'monthly') {
    start.setDate(1)
  }
  return start
}

export function isDue(frequency, lastCompletedAt) {
  if (!lastCompletedAt) return true
  return new Date(lastCompletedAt) < periodStart(frequency)
}
