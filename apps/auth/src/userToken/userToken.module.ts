import { Module } from '@nestjs/common';
import { DatabaseModule, UserTokenDocument, UserTokenSchema } from '@app/common';
import { UserTokenRespository } from './userToken.respository';
import { UserTokenService } from './userToken.service';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([{ name: UserTokenDocument.name, schema: UserTokenSchema }]),
  ],
  providers: [UserTokenService, UserTokenRespository],
  exports: [UserTokenService],
})
export class UserTokenModule {}
