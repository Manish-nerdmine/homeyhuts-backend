import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { AbstractRepository, UserAgreementDocument } from '@app/common';
import { UserAgreementDto } from './dto/userAgreementDto.dto';
import { UpdateUserAgreementDto } from './dto/updateUserAgreementDto.dto';
import { GetSearchByTitle } from './dto/getUserAgreementDto.dto';

@Injectable()
export class UserAgreeementRespository extends AbstractRepository<UserAgreementDocument> {
  protected readonly logger = new Logger(UserAgreeementRespository.name);

  constructor(
    @InjectModel(UserAgreementDocument.name)
    UserAgreementModel: Model<UserAgreementDocument>,
  ) {
    super(UserAgreementModel);
  }

  async create(userAgreementDto: UserAgreementDto) {
    return await this.model.create(userAgreementDto);
  }

  async getById(_id: Types.ObjectId) {
    return await this.model.findById({ _id: _id });
  }

  async getAll(getSearchByTitle: GetSearchByTitle) {
    const { page, pageSize, search } = getSearchByTitle;

    // Create a regular expression for case-insensitive search
    const searchRegex = new RegExp(search, 'i');

    // Build the query for searching by title
    const titleQuery = { title: { $regex: searchRegex } };

    // Combine the search query with pagination options
    const query = search ? titleQuery : {};

    const options = {
      skip: (page - 1) * pageSize,
      limit: 10,
    };

    // Execute the query and return the results
    const data = await this.model.find(query, null, options).exec();

    // Calculate total count for pagination
    const totalCount = await this.model.countDocuments(query);

    // Calculate total pages
    const totalPages = Math.ceil(totalCount / pageSize);

    return {
      data,
      pageSize,
      totalCount,
      totalPages,
    };
  }

  async delete(_id: Types.ObjectId) {
    await this.model.findOneAndDelete({ _id: _id });
  }

  async getByCode(code: string) {
    return await this.model.findOne({ code: code });
  }

  async updateUserAgreement(_id: Types.ObjectId, updateUserAgreementDto: UpdateUserAgreementDto) {
    return await this.model.findOneAndUpdate(
      { _id: _id },
      {
        ...updateUserAgreementDto,
      },
      {
        new: true,
      },
    );
  }

  async getByTitle(getSearchByTitle: GetSearchByTitle) {
    const { page, pageSize, search } = getSearchByTitle;
    const query = {
      title: { $regex: new RegExp(search, 'i') },
    };

    const options = {
      skip: (page - 1) * pageSize,
      pageSize,
    };

    return this.model.find(query, null, options).exec();
  }
}
