import { BadRequestException, Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { AbstractRepository, ArticlesContentDocument } from '@app/common';
import { ArticleDto } from './dto/articleDto.dto';
import { UpdateArticleDto } from './dto/updatearticleDto.dto';
import { GetSearchByTitle } from './dto/getSearchDto.dto';
import { GetArticleSlugDto } from './dto/articleSlugDto.dto';
import { GetArticleTypeId } from './dto/articleTypeDto.dto';
import { ArticleByCode } from './dto/articleCodeDto.dto';
import { ArticleBySlug } from './dto/articleBySlug.dto';

@Injectable()
export class ArticlesRespository extends AbstractRepository<ArticlesContentDocument> {
  protected readonly logger = new Logger(ArticlesRespository.name);

  constructor(
    @InjectModel(ArticlesContentDocument.name)
    ArticlesContenteModel: Model<ArticlesContentDocument>,
  ) {
    super(ArticlesContenteModel);
  }

  async createArticle(articleDto: ArticleDto, slug: string) {
    try {
      return await this.model.create({ ...articleDto, slug });
    } catch (err) {
      throw new BadRequestException(err?.message);
    }
  }

  async getById(_id: Types.ObjectId) {
    return await this.model.findById({ _id: _id });
  }

  async getAll() {
    return await this.model.find();
  }

  async delete(_id: Types.ObjectId) {
    await this.model.findOneAndDelete({ _id: _id });
  }

  async getByslug(getArticleSlugDto: GetArticleSlugDto) {
    const { page, pageSize, search, slug } = getArticleSlugDto;

    const pipeline = [];

    if (search || slug) {
      // If search is provided, add a $match stage for title
      if (search) {
        pipeline.push({
          $match: {
            title: { $regex: new RegExp(search, 'i') },
          },
        });
      }

      // If slug is provided, add a $match stage for slug
      if (slug) {
        pipeline.push({
          $match: {
            slug: slug,
          },
        });
      }

      // Add a $skip and $limit stage for pagination
      pipeline.push(
        {
          $skip: (page - 1) * pageSize,
        },
        {
          $limit: pageSize,
        },
      );
    } else {
      // If both search and slug are null, find all records
      pipeline.push(
        {
          $skip: (page - 1) * pageSize,
        },
        {
          $limit: 5,
        },
      );
    }

    return this.model.aggregate(pipeline).exec();
  }

  async updateArticle(_id: Types.ObjectId, updateArticleDto: UpdateArticleDto) {
    return await this.model.findOneAndUpdate(
      { _id: _id },
      {
        ...updateArticleDto,
      },
      {
        new: true,
      },
    );
  }

  async getTitle(getSearchByTitle: GetSearchByTitle) {
    const { page, pageSize, search, articlesTypeId } = getSearchByTitle;
    const query = {
      title: { $regex: new RegExp(search, 'i') },
      articleTypeId: articlesTypeId,
    };

    const options = {
      skip: (page - 1) * pageSize,
      pageSize,
    };

    return this.model.find(query, null, options).exec();
  }

  async findAll() {
    return await this.model
      .find(
        { status: true },
        { articlesTypeId: true, slug: true, updatedAt: true },
        { populate: ['articlesTypeId'] },
      )
      .lean()
      .exec();
  }

  async getArticleTypeById(getArticleTypeId: GetArticleTypeId) {
    const { page, pageSize, search, slug, articleTypeCode } = getArticleTypeId;

    const pipeline = [];

    pipeline.push({
      $lookup: {
        from: 'articlestypedocuments',
        localField: 'articlesTypeId',
        foreignField: '_id',
        as: 'articleType',
      },
    });

    pipeline.push({
      $unwind: '$articleType',
    });

    if (search || slug) {
      pipeline.push({
        $match: {
          'articleType.code': articleTypeCode,
        },
      });
      // If search is provided, add a $match stage for title
      if (search) {
        pipeline.push({
          $match: {
            title: { $regex: new RegExp(search, 'i') },
          },
        });
      }

      // If slug is provided, add a $match stage for slug
      if (slug) {
        pipeline.push({
          $match: {
            slug: slug,
          },
        });
      }

      if (articleTypeCode) {
        pipeline.push({
          $match: {
            'articleType.code': articleTypeCode,
          },
        });
      }
    } else {
      // If both search and slug are null, find all records
      pipeline.push({
        $match: {
          'articleType.code': articleTypeCode,
        },
      });
    }

    // Add a $skip and $limit stage for pagination
    pipeline.push({
      $facet: {
        paginatedResults: [{ $skip: (page - 1) * pageSize }, { $limit: +pageSize }],
        totalCount: [{ $count: 'count' }],
      },
    });

    const article = await this.model.aggregate(pipeline);
    const totalCount = article[0].totalCount[0] || 0;
    const totalPage = totalCount / pageSize;
    return {
      pageSize: pageSize,
      data: article[0].paginatedResults,
      totalCount: totalCount,
      totalPages: Math.ceil(totalPage) || 1,
    };
  }

  async getArticleByCode(articleByCode: ArticleByCode) {
    const pipeline = [];

    pipeline.push({
      $lookup: {
        from: 'articlestypedocuments',
        localField: 'articlesTypeId',
        foreignField: '_id',
        as: 'articleType',
        pipeline: [
          {
            $match: {
              code: articleByCode.code,
            },
          },
        ],
      },
    });

    pipeline.push({
      $unwind: '$articleType',
    });

    pipeline.push({
      $project: {
        title: 1,
        slug: 1,
        short_description: 1,
        thumb_nail: 1,
        articleType: 1,
      },
    });

    const getArticle = await this.model.aggregate(pipeline);

    return {
      data: getArticle,
    };
  }

  async getArticleByslug(articleBySlug: ArticleBySlug) {
    const article = await this.model.findOne({ slug: articleBySlug.slug });
    return article;
  }
}
