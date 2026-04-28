import { Model } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { Injectable, Logger } from '@nestjs/common';
import { AbstractRepository, OTAMasterDocument } from '@app/common';

@Injectable()
export class OtherOtaMasterRepository extends AbstractRepository<OTAMasterDocument> {
  protected readonly logger = new Logger(OtherOtaMasterRepository.name);

  constructor(
    @InjectModel(OTAMasterDocument.name)
    OTAMasterModel: Model<OTAMasterDocument>,
  ) {
    super(OTAMasterModel);
  }


  async getOtherOtaList(){
    return await this.model.find({}).exec();
  }

}
