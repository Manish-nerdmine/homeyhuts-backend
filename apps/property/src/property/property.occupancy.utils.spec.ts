import { countSelectedDaysInRange } from './occupancy.utils';

function buildSelectedDates(selectedDays: string[], startDate: string, endDate: string): string[] {
  const dayMap: Record<string, number> = {
    sunday: 0,
    monday: 1,
    tuesday: 2,
    wednesday: 3,
    thursday: 4,
    friday: 5,
    saturday: 6,
  };
  const selectedNums = selectedDays.map((d) => dayMap[d.toLowerCase()]);
  const start = new Date(startDate);
  const end = new Date(endDate);
  start.setHours(0, 0, 0, 0);
  end.setHours(0, 0, 0, 0);
  const out: string[] = [];
  for (let d = new Date(start); d <= end; d.setDate(d.getDate() + 1)) {
    if (selectedNums.includes(d.getDay())) {
      out.push(
        `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(
          d.getDate(),
        ).padStart(2, '0')}`,
      );
    }
  }
  return out;
}

describe('Property occupancy utilities', () => {
  it('countSelectedDaysInRange matches naive selected dates length', () => {
    const selectedDays = ['monday', 'wednesday'];
    const from = '2024-11-01';
    const to = '2024-11-30';

    const arr = buildSelectedDates(selectedDays, from, to);
    const count = countSelectedDaysInRange(selectedDays, from, to);

    expect(count).toBe(arr.length);
  });

  it('countSelectedDaysInRange is significantly faster than building date array', () => {
    const selectedDays = [
      'sunday',
      'monday',
      'tuesday',
      'wednesday',
      'thursday',
      'friday',
      'saturday',
    ];
    const from = '2010-01-01';
    const to = '2030-12-31';

    const t1 = process.hrtime.bigint();
    const arr = buildSelectedDates(selectedDays, from, to);
    const t2 = process.hrtime.bigint();
    const baselineNs = Number(t2 - t1);

    const t3 = process.hrtime.bigint();
    const count = countSelectedDaysInRange(selectedDays, from, to);
    const t4 = process.hrtime.bigint();
    const optimizedNs = Number(t4 - t3);

    expect(count).toBe(arr.length);
    // Allow generous threshold to avoid flakiness across environments
    expect(optimizedNs * 3).toBeLessThan(baselineNs);

    // eslint-disable-next-line no-console
    console.log(
      `Performance: baseline=${baselineNs}ns, optimized=${optimizedNs}ns, improvement=${(
        baselineNs / optimizedNs
      ).toFixed(2)}x`,
    );
  });
});