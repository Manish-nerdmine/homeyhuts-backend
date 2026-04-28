import { Module } from '@nestjs/common';
import { RequestContextService } from './requestContext.service';

@Module({
  providers: [RequestContextService],
  exports: [RequestContextService],
})
export class RequestContextModule {}
