import { Injectable, Logger } from '@nestjs/common';

interface CircuitState {
  failures: number;
  lastFailureAt: number;
  isOpen: boolean;
}

/**
 * Simple in-memory circuit breaker for external API calls.
 *
 * Prevents hammering an API when it's down.
 * Opens after 5 consecutive failures, auto-closes (half-open) after 60s.
 */
@Injectable()
export class CircuitBreakerService {
  private readonly logger = new Logger(CircuitBreakerService.name);
  private readonly circuits = new Map<string, CircuitState>();

  private readonly FAILURE_THRESHOLD = 5;
  private readonly RECOVERY_MS = 60_000;

  /**
   * Check if circuit is open (should skip the request).
   */
  isOpen(serviceName: string): boolean {
    const state = this.circuits.get(serviceName);
    if (!state || !state.isOpen) return false;

    // Check if recovery period has elapsed
    if (Date.now() - state.lastFailureAt >= this.RECOVERY_MS) {
      this.logger.log(`Circuit ${serviceName}: HALF-OPEN (attempting recovery)`);
      state.isOpen = false;
      state.failures = this.FAILURE_THRESHOLD - 1; // half-open: one more failure re-opens
      return false;
    }

    return true;
  }

  /**
   * Record a successful request — reset failure count.
   */
  recordSuccess(serviceName: string): void {
    const state = this.circuits.get(serviceName);
    if (state) {
      state.failures = 0;
      state.isOpen = false;
    }
  }

  /**
   * Record a failed request — potentially open the circuit.
   */
  recordFailure(serviceName: string): void {
    let state = this.circuits.get(serviceName);
    if (!state) {
      state = { failures: 0, lastFailureAt: 0, isOpen: false };
      this.circuits.set(serviceName, state);
    }

    state.failures++;
    state.lastFailureAt = Date.now();

    if (state.failures >= this.FAILURE_THRESHOLD && !state.isOpen) {
      state.isOpen = true;
      this.logger.error(
        `Circuit ${serviceName}: OPEN after ${state.failures} failures. ` +
          `Will retry in ${this.RECOVERY_MS / 1000}s.`,
      );
    }
  }
}
