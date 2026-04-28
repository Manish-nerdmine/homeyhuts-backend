import { BadRequestException, Inject, Injectable } from '@nestjs/common';
import slugify from 'slugify';
import { Types } from 'mongoose';
import { AUTH_SERVICE, LMS_SERVICE, UserDocument, sendResponse } from '@app/common';
import { ArticlesRespository } from './article.respository';
import { ArticleDto } from './dto/articleDto.dto';
import { UpdateArticleDto } from './dto/updatearticleDto.dto';
import { GetSearchByTitle } from './dto/getSearchDto.dto';
import { GetArticleSlugDto } from './dto/articleSlugDto.dto';
import { GetArticleTypeId } from './dto/articleTypeDto.dto';
import { ArticleByCode } from './dto/articleCodeDto.dto';
import { ArticleBySlug } from './dto/articleBySlug.dto';
import axios from 'axios';
import { ConfigService } from '@nestjs/config';
import { ArticleTypeService } from '../articleType/articleType.service';
import { ClientProxy } from '@nestjs/microservices';
import { lastValueFrom } from 'rxjs';

@Injectable()
export class ArticleService {
  constructor(
    @Inject(AUTH_SERVICE)
    private readonly authClient: ClientProxy,
    @Inject(LMS_SERVICE)
    private readonly lmsClient: ClientProxy,
    private readonly articlesRespository: ArticlesRespository,
    private readonly configService: ConfigService,
    private readonly aticleTypeService: ArticleTypeService,
  ) {}

  async create(articleDto: ArticleDto) {
    const slug = slugify(`${articleDto.title}`);
    const checkTitle = await this.articlesRespository.findOne({ title: articleDto.title });
    const articleType = await this.aticleTypeService.getById(articleDto?.articlesTypeId);
    if (checkTitle) {
      return sendResponse('title should be unique');
    }
    const article = await this.articlesRespository.createArticle(articleDto, slug);

    await this.articlesRespository.findOneAndUpdate(
      { _id: article._id },
      {
        slug: article.slug,
      },
    );
    await axios.get(
      `${this.configService.get('FRONTEND_DOMAIN')}api/revalidate/?token=${this.configService.get(
        'FRONTEND_API_TOKEN',
      )}&path=/article/${articleType?.code}`,
    );
    await axios.get(
      `${this.configService.get('FRONTEND_DOMAIN')}api/revalidate/?token=${this.configService.get(
        'FRONTEND_API_TOKEN',
      )}&path=/article/${articleType?.code}/${article.slug}`,
    );
    return sendResponse('', article);
  }

  async getAll() {
    const article = await this.articlesRespository.getAll();
    return sendResponse('', article);
  }

  async getById(_id: Types.ObjectId) {
    const article = await this.articlesRespository.getById(_id);
    return sendResponse('', article);
  }

  async getBySlug(getArticleSlugDto: GetArticleSlugDto) {
    const article = await this.articlesRespository.getByslug(getArticleSlugDto);
    return sendResponse(' ', article);
  }

  async delete(_id: Types.ObjectId) {
    const article = await this.articlesRespository.findOne({ _id: _id });
    const articleType = await this.aticleTypeService.getById(article?.articlesTypeId);
    await this.articlesRespository.findOneAndDelete({ _id: _id });
    await axios.get(
      `${this.configService.get('FRONTEND_DOMAIN')}api/revalidate/?token=${this.configService.get(
        'FRONTEND_API_TOKEN',
      )}&path=/article/${articleType?.code}`,
    );
    await axios.get(
      `${this.configService.get('FRONTEND_DOMAIN')}api/revalidate/?token=${this.configService.get(
        'FRONTEND_API_TOKEN',
      )}&path=/article/${articleType?.code}/${article.slug}`,
    );
    return sendResponse('articles is deleted');
  }

  async updateArticle(_id: Types.ObjectId, updateArticleDto: UpdateArticleDto) {
    const article = await this.articlesRespository.updateArticle(_id, updateArticleDto);
    const articleType = await this.aticleTypeService.getById(article?.articlesTypeId);
    await axios.get(
      `${this.configService.get('FRONTEND_DOMAIN')}api/revalidate/?token=${this.configService.get(
        'FRONTEND_API_TOKEN',
      )}&path=/article/${articleType?.code}`,
    );
    await axios.get(
      `${this.configService.get('FRONTEND_DOMAIN')}api/revalidate/?token=${this.configService.get(
        'FRONTEND_API_TOKEN',
      )}&path=/article/${articleType?.code}/${article.slug}`,
    );
    return sendResponse('', article);
  }

  async getTitle(getSearchByTitle: GetSearchByTitle) {
    const article = await this.articlesRespository.getTitle(getSearchByTitle);
    return sendResponse('', article);
  }

  async getAllAtricles() {
    return await this.articlesRespository.findAll();
  }

  async findByArticleId(getArticleTypeId: GetArticleTypeId) {
    return await this.articlesRespository.getArticleTypeById(getArticleTypeId);
  }

  async getArticleByCode(articleByCode: ArticleByCode) {
    // const context1 = this.lmsClient.send('checkSubscription', user?._id);
    // const checkUserSubscription = await lastValueFrom(context1);

    // const context = this.authClient.send('getUserById', user?._id);
    // const userDetails = await lastValueFrom(context);

    // if (checkUserSubscription === false && userDetails.userSubType.code != 'HHHost') {
    //   throw new BadRequestException("You're not allow to access this api");
    // } else {
    const article = await this.articlesRespository.getArticleByCode(articleByCode);
    return article;
    // }
  }

  async getArticleByslug(articleBySlug: ArticleBySlug) {
    return await this.articlesRespository.getArticleByslug(articleBySlug);
  }
}
