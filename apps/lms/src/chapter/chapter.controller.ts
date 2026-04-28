import {
  Controller,
  Get,
  Post,
  Body,
  Param,
  Delete,
  UseGuards,
  UnauthorizedException,
  Put,
  BadRequestException,
  Inject,
} from '@nestjs/common';
import { ChapterService } from './chapter.service';
import { CreateChapterDto } from './dto/create-chapter.dto';
import { ApiBody, ApiParam, ApiTags } from '@nestjs/swagger';
import { AUTH_SERVICE, CurrentUser, PasscodeAuthGuard, UserDocument } from '@app/common';
import { UpdateChapterDto } from './dto/update-chapter.dto';
import { LmsService } from '../lms.service';
import { ClientProxy } from '@nestjs/microservices';
import { lastValueFrom } from 'rxjs';
//for rerun
export type LanguageType = 'en' | 'hi';

@Controller('chapter')
@ApiTags('Chapter')
export class ChapterController {
  constructor(
    @Inject(AUTH_SERVICE)
    private readonly authClient: ClientProxy,
    private readonly chapterService: ChapterService,
    private readonly lmsService: LmsService,
  ) {}

  @Post()
  @UseGuards(PasscodeAuthGuard)
  @ApiBody({ type: CreateChapterDto })
  create(@CurrentUser() user: UserDocument, @Body() createChapterDto: CreateChapterDto) {
    if (!user.isAdmin) {
      throw new UnauthorizedException();
    }

    return this.chapterService.create(createChapterDto);
  }

  @ApiParam({ type: String, name: 'lang' })
  @Get('/session-wise/:lang')
  @UseGuards(PasscodeAuthGuard)
  async sessionWiseChapters(
    @CurrentUser() user: UserDocument,
    @Param() param: { lang: LanguageType },
  ) {
    const context = this.authClient.send('getUserById', user?._id);
    const userDetails = await lastValueFrom(context);

    const checkUserSubscription = await this.lmsService.checkUserSubscription(user);

    const isUserSubscribed = !!checkUserSubscription;
    const isHostOrOwner = ['HHHost', 'property_owner'].includes(userDetails.userSubType.code);

    if (!isUserSubscribed && !isHostOrOwner) {
      throw new BadRequestException('You are not accessable to this API');
    }

    if (!user.isAdmin && !isUserSubscribed && !isHostOrOwner) {
      throw new UnauthorizedException();
    }

    return await this.chapterService.sessionWiseChapters(param.lang || 'en');
  }

  @ApiParam({ type: String, name: 'sessionId' })
  @Get('/session/:sessionId')
  @UseGuards(PasscodeAuthGuard)
  findAll(@CurrentUser() user: UserDocument, @Param() param: { sessionId: string }) {
    if (!user.isAdmin) {
      throw new UnauthorizedException();
    }

    return this.chapterService.findAllBySessionId(param.sessionId);
  }

  @Get(':id')
  @UseGuards(PasscodeAuthGuard)
  findOne(@CurrentUser() user: UserDocument, @Param('id') id: string) {
    if (!user.isAdmin) {
      throw new UnauthorizedException();
    }

    return this.chapterService.findOne(id);
  }

  @Put(':id')
  @UseGuards(PasscodeAuthGuard)
  update(
    @CurrentUser() user: UserDocument,
    @Param('id') id: string,
    @Body() updateChapterDto: UpdateChapterDto,
  ) {
    if (!user.isAdmin) {
      throw new UnauthorizedException();
    }

    return this.chapterService.update(id, updateChapterDto);
  }

  @Delete(':id')
  @UseGuards(PasscodeAuthGuard)
  remove(@CurrentUser() user: UserDocument, @Param('id') id: string) {
    if (!user.isAdmin) {
      throw new UnauthorizedException();
    }

    return this.chapterService.remove(id);
  }
}
