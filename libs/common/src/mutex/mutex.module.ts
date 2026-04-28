import { Global, Module } from '@nestjs/common';
import { ConfigModule } from '@nestjs/config';
import { MutexService } from './mutex.service';

/**
 * Global module for distributed mutex functionality.
 * Import this module once in your root module to make MutexService
 * available throughout the application.
 * 
 * @example
 * ```typescript
 * @Module({
 *   imports: [MutexModule],
 * })
 * export class AppModule {}
 * ```
 */
@Global()
@Module({
    imports: [ConfigModule],
    providers: [MutexService],
    exports: [MutexService],
})
export class MutexModule { }
