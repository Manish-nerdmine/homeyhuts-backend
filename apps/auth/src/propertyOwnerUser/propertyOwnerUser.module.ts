import {
  DatabaseModule,
  HostUserDocument,
  HostUserSchema,
  PropertyOwnerUserDocument,
  PropertyOwnerUserSchema,
} from '@app/common';
import { Module } from '@nestjs/common';

import { PropertyOwnerUserAdminController } from './propertyOwnerUser.admin.controller';
import { PropertyOwnerUserService } from './propertyOwnerUser.service';
import { PropertyOwnerUserRepository } from './propertyOwnerUser.repository';

import { HostUserModule } from '../hostUser/hostUser.module';
import { HostUserService } from '../hostUser/hostUser.service';
import { HostUserRepository } from '../hostUser/hostUser.repository';
import { UserModule } from '../users/users.module';
import { CompanyModule } from '../company/company.module';
import { UserSubTypeModule } from '../userSubType/userSubType.module';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([
      { name: PropertyOwnerUserDocument.name, schema: PropertyOwnerUserSchema },
    ]),
    DatabaseModule.forFeature([{ name: HostUserDocument.name, schema: HostUserSchema }]),
    HostUserModule,
    UserModule,
    UserSubTypeModule,
    CompanyModule,
  ],
  controllers: [PropertyOwnerUserAdminController],
  providers: [
    PropertyOwnerUserService,
    PropertyOwnerUserRepository,
    HostUserService,
    HostUserRepository,
  ],
  exports: [PropertyOwnerUserService, PropertyOwnerUserRepository],
})
export class PropertyOwnerUserModule {}
