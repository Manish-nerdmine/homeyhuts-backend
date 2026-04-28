import { AdminAuthGuard, PasscodeAuthGuard, Permissions } from '@app/common';
import { Controller, Get, UseGuards, Query } from '@nestjs/common';
import { PropertyOwnerUserService } from './propertyOwnerUser.service';
import { PropertyOwnerListDto } from './dto/propertyOwnerList.dto';

@Controller('property-owner-user')
export class PropertyOwnerUserAdminController {
  constructor(private readonly propertyOwnerUserService: PropertyOwnerUserService) {}

  @Get()
  @UseGuards(PasscodeAuthGuard, AdminAuthGuard)
  @Permissions('propertyOwnerList:read')
  getPropertyOwnerList(@Query() propertyOwnerListDto: PropertyOwnerListDto) {
    return this.propertyOwnerUserService.getPropertyOwnerList(propertyOwnerListDto);
  }
}
