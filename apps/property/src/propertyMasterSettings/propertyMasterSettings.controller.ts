import { MessagePattern } from '@nestjs/microservices';

import { PropertyMasterSettingsService } from './propertyMasterSettings.service';
import { PasscodeAuthGuard } from '@app/common';
import { ApiTags } from '@nestjs/swagger';
import { Controller, Get, UseGuards } from '@nestjs/common';

@ApiTags('Property Master Settings')
@Controller('property-master-settings')
export class PropertyMasterSettingsController {
  constructor(private readonly propertyMasterSettingsService: PropertyMasterSettingsService) {}

  @Get('/list')
  @UseGuards(PasscodeAuthGuard)
  async getMasterSettingsData() {
    return this.propertyMasterSettingsService.getPropertyMasterSettingsList();
  }

  @MessagePattern('getCancellationPolicyType')
  async getCancellationPolicyType(options: any) {
    return this.propertyMasterSettingsService.getCancellationPolicyType(options);
  }
}
