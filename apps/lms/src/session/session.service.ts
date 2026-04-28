import { Injectable } from '@nestjs/common';
import { CreateSessionDto } from './dto/create-session.dto';
import { SessionRespository } from './session.repository';

@Injectable()
export class SessionService {
  constructor(private readonly sessionRepository: SessionRespository) {}

  async create(createSessionDto: CreateSessionDto) {
    const sessionList = await this.sessionRepository.find({});

    const sortOrder =
      sessionList?.length > 0
        ? (Math.max(...sessionList.map((el) => el.sortOrder || 0)) || 0) + 1
        : 1;

    await this.sessionRepository.create({ ...createSessionDto, sortOrder });

    return await this.sessionRepository.find({});
  }

  findAll() {
    return this.sessionRepository.find({});
  }

  findOne(id: string) {
    return this.sessionRepository.findOne({ _id: id });
  }

  async update(id: string, createSessionDto: CreateSessionDto) {
    await this.sessionRepository.findOneAndUpdate({ _id: id }, createSessionDto);
    return this.sessionRepository.find({});
  }

  async remove(id: string) {
    await this.sessionRepository.findOneAndDelete({ _id: id });

    return this.sessionRepository.find({});
  }
}
