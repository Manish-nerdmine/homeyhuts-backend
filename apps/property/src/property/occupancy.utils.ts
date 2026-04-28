// Lightweight, dependency-free utility for counting selected weekdays in a date range
// Uses native Date for portability in tests and runtime.
//
// IMPORTANT: This function treats the date range as INCLUSIVE on both ends.
// - "15 Mar to 22 Mar" means 15, 16, 17, 18, 19, 20, 21, 22 (8 days)
// - For weekends (Sat/Sun), this would count: 15 Mar (Sun), 21 Mar (Sat), 22 Mar (Sun) = 3 days

const DAY_NAME_TO_NUMBER: Record<string, number> = {
  sunday: 0,
  monday: 1,
  tuesday: 2,
  wednesday: 3,
  thursday: 4,
  friday: 5,
  saturday: 6,
};

export function countSelectedDaysInRange(
  selectedDays: string[],
  startDate: string,
  endDate: string,
): number {
  const start = new Date(startDate);
  const end = new Date(endDate);
  // Normalize time component to midnight
  start.setHours(0, 0, 0, 0);
  end.setHours(0, 0, 0, 0);
  // Guard against invalid dates
  if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime())) return 0;
  if (end < start) return 0;

  // Range is INCLUSIVE on both ends: from=March 15, to=March 22 means 15,16,...,22
  const totalDays = Math.floor((end.getTime() - start.getTime()) / (24 * 3600 * 1000)) + 1;
  if (totalDays <= 0) return 0;

  // Map day names to numbers, ignoring unknown tokens
  const selectedNums = selectedDays
    .map((d) => DAY_NAME_TO_NUMBER[d.toLowerCase()])
    .filter((n) => typeof n === 'number');
  if (!selectedNums.length) return 0;
  const startDow = start.getDay(); // 0..6

  let count = 0;
  for (const dow of selectedNums) {
    const dist = (dow - startDow + 7) % 7;
    const first = new Date(start);
    first.setDate(first.getDate() + dist);
    if (first > end) continue;
    const diffDays = Math.floor((end.getTime() - first.getTime()) / (24 * 3600 * 1000));
    count += Math.floor(diffDays / 7) + 1;
  }

  return count;
}