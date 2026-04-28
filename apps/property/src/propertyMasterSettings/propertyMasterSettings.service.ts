import { Injectable } from '@nestjs/common';
import { PropertyMasterSettingsRepository } from './propertyMasterSettings.repository';

@Injectable()
export class PropertyMasterSettingsService {
  constructor(
    private readonly propertyMasterSettingsRepository: PropertyMasterSettingsRepository,
  ) {}

  async getPropertyMasterSettingsList() {
    return await this.propertyMasterSettingsRepository.getPropertyMasterSettingsList();
  }

  async getMasterSettingsSearchFilter() {
    return await this.propertyMasterSettingsRepository.getMasterSettingsSearchFilter();
  }

  async getMasterSettingsByOptions(options: any) {
    return await this.propertyMasterSettingsRepository.getMasterSettingsByOptions(options);
  }

  async getCancellationPolicyType(options: any) {
    const { code, termCode } = options;
    const policyType = await this.propertyMasterSettingsRepository.aggregate([
      {
        $unwind: {
          path: '$policyType',
        },
      },
      {
        $match: {
          isCancellationPolicy: true,
          'policyType.code': code,
          ...(termCode ? { code: termCode } : {}),
        },
      },
      {
        $project: {
          policyType: 1,
          _id: 0,
        },
      },
    ]);

    return policyType?.[0]?.policyType;
  }
}
