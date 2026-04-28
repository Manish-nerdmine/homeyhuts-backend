import { BadRequestException, Injectable, UnprocessableEntityException } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import AWS from 'aws-sdk';
import sharp from 'sharp';
import { uploadFilesWithSizeDto } from './dto/uploadFiles.dto';

@Injectable()
export class FilesService {
  private readonly region: string;
  private readonly bucketName: string;
  private readonly accessKeyId: string;
  private readonly secretAccessKey: string;
  private readonly s3: AWS.S3;

  constructor(private readonly config: ConfigService) {
    this.bucketName = this.config.get<string>('AWS_BUCKET_NAME');
    this.region = this.config.get<string>('AWS_REGION');
    this.accessKeyId = this.config.get<string>('AWS_ACCESS_KEY_ID');
    this.secretAccessKey = this.config.get<string>('AWS_SECRET_ACCESS_KEY');

    AWS.config.update({
      accessKeyId: this.accessKeyId,
      secretAccessKey: this.secretAccessKey,
      region: this.region,
    });

    this.s3 = new AWS.S3();
  }

  async uploadFiles(fileList: Array<Express.Multer.File>) {
    if (!fileList || !fileList.length) {
      throw new UnprocessableEntityException('File not found');
    }

    const uploadPromises = fileList.map(async (file) => {
      const originalFileName = file.originalname;
      let fileExtension = originalFileName?.split('.')?.pop();
      let fileType = file.mimetype;

      const isImage = fileType.startsWith('image/');
      let fileBuffer = file.buffer;
      let fileKey = originalFileName;

      if (isImage) {
        try {
          fileBuffer = await sharp(file.buffer).webp().toBuffer();
          fileKey = `${originalFileName.split('.')[0]}.webp`;
          fileType = 'image/webp';
          fileExtension = 'webp';
        } catch (error: any) {
          // Check if this is an unsupported format error (HEIC, HEVC, AVIF, etc.)
          if (error.message?.includes('No decoding plugin') || error.message?.includes('compression format')) {
            console.log(`Unsupported image format for ${originalFileName}, uploading original file`);
            // Keep original file buffer, type, and extension - no conversion
          } else {
            console.log('Error converting image to WebP', error);
            throw new UnprocessableEntityException('Error converting image to WebP');
          }
        }
      }

      const params = {
        Bucket: this.bucketName,
        Key: fileKey,
        Body: fileBuffer,
        ACL: 'public-read',
        ContentType: fileType,
      };

      try {
        const uploadResult = await this.s3
          .upload(params, {
            partSize: 50 * 1024 * 1024,
          })
          .promise();
        const fileUrl = uploadResult.Location;
        return {
          name: fileKey,
          extension: fileExtension,
          fileUrl: fileUrl,
          type: fileType,
        };
      } catch (error) {
        throw error;
      }
    });

    const results = await Promise.all(uploadPromises);

    return results;
  }

  async uploadToS3(
    params: { Bucket: string; Key: string; Body: Buffer; ACL: string; ContentType: string },
    fileExtension: string, uploadType: string
  ): Promise<{ uploadType: string, name: string; extension: string; fileUrl: string; type: string }> {
    return this.s3
      .upload(params, {
        partSize: 50 * 1024 * 1024,
      })
      .promise()
      .then((uploadResult) => {
        return {
          name: params.Key,
          extension: fileExtension,
          fileUrl: uploadResult.Location,
          type: params.ContentType,
          uploadType: uploadType,
        };
      });
  }

  async fileNamer(isImage: boolean) {
    let substr = (Math.random() + 1).toString(36).substring(7);
    let timestamp = new Date()
      .toLocaleString()
      .split('/')
      .join('_')
      .split(' ')
      .join('_')
      .replace(',', '');
    let addonString = isImage ? 'image_' : 'file_';
    return `${addonString}${substr}_${timestamp}`;
  }

  async uploadFilesWithCustomSize(
    fileList: Array<Express.Multer.File>,
    sizes: Array<{ width: number; height: number }>,
    data: uploadFilesWithSizeDto,
  ): Promise<{ file_response: any[]; various_size_file_response: any[] }> {
    if (!fileList || !fileList.length) {
      throw new BadRequestException('File not found');
    }

    let fileResponse = [];
    let variousSizeFileResponse = [];
    let filePath = '';

    if (data.propertyId) {
      filePath = `${data.propertyId.toString()}/`;
    }

    for (const file of fileList) {
      const image_name = await this.fileNamer(true);
      const file_name = await this.fileNamer(false);

      const originalFileName = file.originalname;
      let fileExtension = originalFileName?.split('.')?.pop();
      let fileType = file.mimetype;

      const isImage = fileType.startsWith('image/');

      if (isImage) {
        try {
          fileResponse.push(
            this.uploadToS3(
              {
                Bucket: this.bucketName,
                Key: `${filePath}${image_name}.webp`,
                Body: await sharp(file.buffer).withMetadata().rotate().webp({
                  quality: 20,
                  lossless: false,
                  nearLossless: false,
                  alphaQuality: 100
                }).toBuffer(),
                ACL: 'public-read',
                ContentType: 'image/webp',
              },
              'webp',
              'file'
            ),
          );
          if (data.itsPropertyImage && data.propertyId) {
            for (const size of sizes) {
              variousSizeFileResponse.push(
                this.uploadToS3(
                  {
                    Bucket: this.bucketName,
                    Key: `${filePath}${image_name}_${size.width}_${size.height}.webp`,
                    Body: await sharp(file.buffer).withMetadata().rotate().resize(size).webp({ quality: 100 }).toBuffer(),
                    ACL: 'public-read',
                    ContentType: 'image/webp',
                  },
                  'webp',
                  'fileResized'
                ),
              );
            }
          }
        } catch (error: any) {
          // Check if this is an unsupported format error (HEIC, HEVC, AVIF, etc.)
          if (error.message?.includes('No decoding plugin') || error.message?.includes('compression format')) {
            console.log(`Unsupported image format for ${originalFileName}, uploading original file without conversion`);
            // Upload original file without conversion
            fileResponse.push(
              this.uploadToS3(
                {
                  Bucket: this.bucketName,
                  Key: `${filePath}${file_name}.${fileExtension}`,
                  Body: file.buffer,
                  ACL: 'public-read',
                  ContentType: fileType,
                },
                fileExtension,
                'file'
              ),
            );
          } else {
            throw new BadRequestException(`Error converting image to WebP. ${error}`);
          }
        }
      } else {
        try {
          fileResponse.push(
            this.uploadToS3(
              {
                Bucket: this.bucketName,
                Key: `${filePath}${file_name}.${fileExtension}`,
                Body: file.buffer,
                ACL: 'public-read',
                ContentType: fileType,
              },
              fileExtension,
              'file'
            ),
          );
        } catch (error) {
          throw error;
        }
      }
    }

    const filesData = await Promise.all(fileResponse.concat(variousSizeFileResponse))

    return {
      file_response: filesData.filter(file => file.uploadType === 'file'),
      various_size_file_response: filesData.filter(file => file.uploadType === 'fileResized'),
    };
  }
}
