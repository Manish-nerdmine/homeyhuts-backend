import {
  Controller,
  Get,
  Post,
  Patch,
  Param,
  Body,
  Query,
} from '@nestjs/common';
import { ApiTags, ApiOperation, ApiParam, ApiQuery } from '@nestjs/swagger';
import { Types } from 'mongoose';
import { PropertySeoService } from './propertySeo.service';
import { GenerateSeoDto, GenerateBulkSeoDto, UpdateSeoDto } from './dto/propertySeo.dto';

@ApiTags('Property SEO')
@Controller('property-seo')
export class PropertySeoController {
  constructor(private readonly propertySeoService: PropertySeoService) {}

  @Post('generate')
  @ApiOperation({ summary: 'Generate SEO for a single property by serialId' })
  async generateSeo(@Body() dto: GenerateSeoDto) {
    return this.propertySeoService.generateSeoBySerialId(dto.propertySerialId);
  }

  @Post('generate-bulk')
  @ApiOperation({ summary: 'Generate SEO for all active properties in DB' })
  async generateBulkSeo(@Body() dto: GenerateBulkSeoDto) {
    return this.propertySeoService.generateBulkSeo(dto.limit);
  }

  @Get('by-slug/:slug')
  @ApiOperation({ summary: 'Get SEO data by slug' })
  @ApiParam({ name: 'slug', description: 'SEO slug e.g. book-villa-with-private-pool-in-hyderabad-1023' })
  async getSeoBySlug(@Param('slug') slug: string) {
    return this.propertySeoService.getSeoBySlug(slug);
  }

  @Get('list')
  @ApiOperation({ summary: 'Get all SEO records (paginated)' })
  @ApiQuery({ name: 'page', required: false, type: Number })
  @ApiQuery({ name: 'limit', required: false, type: Number })
  async getAllSeo(
    @Query('page') page: number = 1,
    @Query('limit') limit: number = 20,
  ) {
    return this.propertySeoService.getAllSeo(Number(page), Number(limit));
  }

  @Get(':propertyId')
  @ApiOperation({ summary: 'Get SEO data for a property' })
  @ApiParam({ name: 'propertyId', description: 'Property ObjectId' })
  async getSeo(@Param('propertyId') propertyId: string) {
    return this.propertySeoService.getSeoByPropertyId(new Types.ObjectId(propertyId));
  }

  @Patch(':propertyId')
  @ApiOperation({ summary: 'Manually override SEO fields for a property' })
  @ApiParam({ name: 'propertyId', description: 'Property ObjectId' })
  async updateSeo(
    @Param('propertyId') propertyId: string,
    @Body() updateSeoDto: UpdateSeoDto,
  ) {
    return this.propertySeoService.updateSeo(new Types.ObjectId(propertyId), updateSeoDto);
  }

  @Post('regenerate/:propertyId')
  @ApiOperation({ summary: 'Regenerate SEO for a property (skips manual overrides)' })
  @ApiParam({ name: 'propertyId', description: 'Property ObjectId' })
  async regenerateSeo(@Param('propertyId') propertyId: string) {
    return this.propertySeoService.generateSeoForProperty(new Types.ObjectId(propertyId));
  }
}
