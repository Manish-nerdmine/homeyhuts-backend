import { Injectable } from '@nestjs/common';
import { AgreementTypeModel } from '@app/common/models/travelAgent';

@Injectable()
export class AgreementTypeRepository {
  constructor(private readonly agreementTypeModel: AgreementTypeModel) {}

  async getActiveAgrmentType() {
    return await this.agreementTypeModel.getActive();
  }
}
