import { readFileSync } from 'fs';
import { join } from 'path';
import { buildArrivingSoonMatchCondition, buildBookingRequestMatchCondition } from './booking-filters.utils';

describe('booking filters', () => {
  it('buildBookingRequestMatchCondition excludes success bookings', () => {
    const condition: any = buildBookingRequestMatchCondition();
    expect(condition.bookingStatus).toEqual({ $in: ['created', 'cancelled'] });
    expect(condition.ConfirmationPipeline?.$elemMatch?.requestStatus).toEqual({
      $nin: ['EXPIRED', 'APPROVED', 'CONFIRMED', 'FAILED'],
    });
    expect(condition.ConfirmationPipeline.$elemMatch.requestStatus.$nin).not.toContain('PAYMENT_PENDING');
  });

  it('buildArrivingSoonMatchCondition requires success bookings and checkInDate window', () => {
    const now = new Date('2026-01-01T00:00:00.000Z');
    const in48Hours = new Date('2026-01-03T00:00:00.000Z');
    const condition: any = buildArrivingSoonMatchCondition(now, in48Hours);

    expect(condition.bookingStatus).toBe('success');
    expect(condition.$expr?.$and?.length).toBe(2);
    expect(condition.$expr.$and[0].$gte[0]).toEqual({ $toDate: '$checkInDate' });
    expect(condition.$expr.$and[0].$gte[1]).toEqual(now);
    expect(condition.$expr.$and[1].$lte[1]).toEqual(in48Hours);
  });

  it('booking.repository does not use bookingRequest including success', () => {
    const repositoryPath = join(__dirname, '..', 'booking.repository.ts');
    const file = readFileSync(repositoryPath, 'utf8');
    expect(file).not.toContain("bookingStatus: { $in: ['created', 'cancelled', 'success'] }");
    expect(file).not.toContain("['EXPIRED', 'FAILED', 'PAYMENT_PENDING']");
  });

  it('reservations/list supports status as alias of filter', () => {
    const repositoryPath = join(__dirname, '..', 'booking.repository.ts');
    const file = readFileSync(repositoryPath, 'utf8');
    expect(file).toContain('const effectiveFilter = filter ?? status;');
  });

  it('host-booking-list all includes cancelled in manual and OTA unions', () => {
    const repositoryPath = join(__dirname, '..', 'booking.repository.ts');
    const file = readFileSync(repositoryPath, 'utf8');
    expect(file).toContain("status === 'all'");
    expect(file).toContain("{ $in: ['success', 'cancelled', 'BDC-Removed'] }");
  });
});
