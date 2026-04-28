import { Injectable } from '@nestjs/common';
import { CreateChapterDto } from './dto/create-chapter.dto';
import { ChapterRespository } from './chapter.repository';
import { UpdateChapterDto } from './dto/update-chapter.dto';
import { LanguageType } from './chapter.controller';

@Injectable()
export class ChapterService {
  constructor(private readonly chapterRepository: ChapterRespository) {}

  async create(createChapterDto: CreateChapterDto) {
    const chaptersList = await this.chapterRepository.findAllBySessionId(
      String(createChapterDto.sessionId),
    );

    const sortOrder =
      chaptersList.length > 0
        ? (Math.max(...chaptersList.map((el) => el.sortOrder || 0)) || 0) + 1
        : 1;

    await this.chapterRepository.create({ ...createChapterDto, sortOrder });
    return this.chapterRepository.findAllBySessionId(String(createChapterDto.sessionId));
  }

  findAllBySessionId(sessionId: string) {
    return this.chapterRepository.findAllBySessionId(sessionId);
  }

  findOne(id: string) {
    return this.chapterRepository.findOne({ _id: id });
  }

  async update(id: string, updateChapterDto: UpdateChapterDto) {
    await this.chapterRepository.findOneAndUpdate({ _id: id }, updateChapterDto);
    return this.chapterRepository.findAllBySessionId(String(updateChapterDto.sessionId));
  }

  async remove(id: string) {
    const data = await this.chapterRepository.findOneAndDelete({ _id: id });
    return this.chapterRepository.findAllBySessionId(String(data.sessionId));
  }

  async sessionWiseChapters(lang: LanguageType) {
    const data = await this.chapterRepository.sessionWiseChapters(lang);

    return data;
  }
}
