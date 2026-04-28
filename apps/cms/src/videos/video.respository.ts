import { Injectable, Logger } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { Model, Types } from 'mongoose';
import { AbstractRepository, VideoTutorialDocument } from '@app/common';
import { VideosDto } from './dto/videoDto.dto';
import { UpdateVideoDto } from './dto/updateVideoDto.dto';
import { ObjectId } from 'mongodb';

@Injectable()
export class VideosRespository extends AbstractRepository<VideoTutorialDocument> {
  protected readonly logger = new Logger(VideosRespository.name);

  constructor(
    @InjectModel(VideoTutorialDocument.name)
    VideosModel: Model<VideoTutorialDocument>,
  ) {
    super(VideosModel);
  }

  async createVideo(videosDto: VideosDto, videoTutorialTypeId: Types.ObjectId) {
    return await this.model.create({ videoTutorialTypeId, ...videosDto });
  }

  async getAll(getSearchByName) {
    const { page, pageSize, search, slug, videoTutorialTypeId } = getSearchByName;

    const pipeline = [];

    // Match stage for title and videoTutorialTypeId conditions
    if (search || slug) {
      const videoType = new ObjectId(videoTutorialTypeId);
      pipeline.push({
        $match: {
          videoTutorialTypeId: { $eq: videoType },
        },
      });
      // If search is provided, add a $match stage for title
      if (search) {
        pipeline.push({
          $match: {
            name: { $regex: new RegExp(search, 'i') },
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
    } else {
      // If both search and slug are null, find all records
      const videoType = new ObjectId(videoTutorialTypeId);
      pipeline.push({
        $match: {
          videoTutorialTypeId: { $eq: videoType },
        },
      });
    }

    // Add a $skip and $limit stage for pagination
    pipeline.push({
      $facet: {
        paginatedResults: [{ $skip: (page - 1) * pageSize }, { $limit: 10 }],
        totalCount: [{ $count: 'value' }],
      },
    });
    const video = await this.model.aggregate(pipeline);
    const totalCount = video[0].totalCount[0].value;
    const totalPage = totalCount / pageSize;
    return {
      pageSize: pageSize,
      data: video[0].paginatedResults,
      totalCount: totalCount,
      totalPages: Math.ceil(totalPage) || 1,
    };
  }

  async delete(_id: Types.ObjectId) {
    await this.model.findByIdAndDelete({ _id: _id });
  }

  async getById(_id: Types.ObjectId) {
    return await this.model.findById({ _id: _id });
  }

  async update(_id: Types.ObjectId, updateVideoDto: UpdateVideoDto) {
    return await this.model.findByIdAndUpdate(
      { _id: _id },
      {
        ...updateVideoDto,
      },
      {
        new: true,
      },
    );
  }
}
