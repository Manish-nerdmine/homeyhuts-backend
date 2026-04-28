import { CircuitBreakerService } from './circuit-breaker.service';

describe('CircuitBreakerService', () => {
  let service: CircuitBreakerService;

  beforeEach(() => {
    service = new CircuitBreakerService();
  });

  it('should start with circuit closed', () => {
    expect(service.isOpen('test')).toBe(false);
  });

  it('should remain closed after fewer than 5 failures', () => {
    for (let i = 0; i < 4; i++) {
      service.recordFailure('test');
    }
    expect(service.isOpen('test')).toBe(false);
  });

  it('should open after 5 failures', () => {
    for (let i = 0; i < 5; i++) {
      service.recordFailure('test');
    }
    expect(service.isOpen('test')).toBe(true);
  });

  it('should reset failure count on success', () => {
    for (let i = 0; i < 4; i++) {
      service.recordFailure('test');
    }
    service.recordSuccess('test');
    service.recordFailure('test'); // Only 1 failure now
    expect(service.isOpen('test')).toBe(false);
  });

  it('should track separate circuits independently', () => {
    for (let i = 0; i < 5; i++) {
      service.recordFailure('meta-capi');
    }
    expect(service.isOpen('meta-capi')).toBe(true);
    expect(service.isOpen('ga4-mp')).toBe(false);
  });

  it('should close after recovery period (half-open)', () => {
    jest.useFakeTimers();

    for (let i = 0; i < 5; i++) {
      service.recordFailure('test');
    }
    expect(service.isOpen('test')).toBe(true);

    // Advance past recovery period (60s)
    jest.advanceTimersByTime(61_000);
    expect(service.isOpen('test')).toBe(false);

    jest.useRealTimers();
  });

  it('should re-open immediately on one failure after half-open', () => {
    jest.useFakeTimers();

    for (let i = 0; i < 5; i++) {
      service.recordFailure('test');
    }
    expect(service.isOpen('test')).toBe(true);

    // Advance past recovery period → half-open
    jest.advanceTimersByTime(61_000);
    expect(service.isOpen('test')).toBe(false);

    // One more failure should re-open the circuit
    service.recordFailure('test');
    expect(service.isOpen('test')).toBe(true);

    jest.useRealTimers();
  });

  it('should fully close after half-open + success', () => {
    jest.useFakeTimers();

    for (let i = 0; i < 5; i++) {
      service.recordFailure('test');
    }
    expect(service.isOpen('test')).toBe(true);

    // Advance past recovery period → half-open
    jest.advanceTimersByTime(61_000);
    expect(service.isOpen('test')).toBe(false);

    // Success resets to fully closed
    service.recordSuccess('test');

    // Now it should take 5 failures to open again
    for (let i = 0; i < 4; i++) {
      service.recordFailure('test');
    }
    expect(service.isOpen('test')).toBe(false);

    jest.useRealTimers();
  });

  it('should not close before recovery period', () => {
    jest.useFakeTimers();

    for (let i = 0; i < 5; i++) {
      service.recordFailure('test');
    }

    jest.advanceTimersByTime(30_000); // Only 30s
    expect(service.isOpen('test')).toBe(true);

    jest.useRealTimers();
  });
});
