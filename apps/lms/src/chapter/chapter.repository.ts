import { Model } from 'mongoose';
import { InjectModel } from '@nestjs/mongoose';
import { AbstractRepository, ChapterDocument } from '@app/common';
import { Injectable, Logger } from '@nestjs/common';
import { LanguageType } from './chapter.controller';

@Injectable()
export class ChapterRespository extends AbstractRepository<ChapterDocument> {
  protected readonly logger = new Logger(ChapterDocument.name);

  constructor(@InjectModel(ChapterDocument.name) chapterModel: Model<ChapterDocument>) {
    super(chapterModel);
  }

  findAllBySessionId(sessionId: string) {
    return this.model.find({ sessionId });
  }

  async sessionWiseChapters(lang: LanguageType) {
    const data = await this.model.find({}).populate('sessionId').lean();

    const alteredData = data?.reduce((acc, cur: any) => {
      const i = acc.findIndex((f) => f.id === cur.sessionId._id);

      const chapterData = { id: cur._id, ...cur[lang], sortOrder: cur?.sortOrder };

      if (!chapterData.title) return acc;

      if (i === -1) {
        acc.push({
          id: cur.sessionId._id,
          title: cur.sessionId[lang].title,
          chapters: [{ ...chapterData }],
          sortOrder: cur?.sessionId?.sortOrder,
        });
      } else {
        acc[i]?.chapters.push({ id: cur._id, ...cur[lang], sortOrder: cur?.sortOrder });
      }

      return acc;
    }, []);

    // add Prev and Next chapter Id
    alteredData.forEach((session) => {
      const { chapters } = session;
      chapters
        ?.sort((a, b) => a.sortOrder - b.sortOrder)
        ?.forEach((chapter, i) => {
          const prevId = i > 0 ? chapters[i - 1].id : null;
          const nextId = i < chapters.length - 1 ? chapters[i + 1].id : null;
          chapter.prevId = prevId;
          chapter.nextId = nextId;
        });
    });

    return alteredData;
  }
}
