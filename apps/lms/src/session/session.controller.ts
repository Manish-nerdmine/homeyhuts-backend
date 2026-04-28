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
} from '@nestjs/common';
import { SessionService } from './session.service';
import { CreateSessionDto } from './dto/create-session.dto';
import { ApiBody, ApiTags } from '@nestjs/swagger';
import { CurrentUser, PasscodeAuthGuard, UserDocument } from '@app/common';

@Controller('session')
@ApiTags('Session')
export class SessionController {
  constructor(private readonly sessionService: SessionService) {}

  @Post()
  @UseGuards(PasscodeAuthGuard)
  @ApiBody({ type: CreateSessionDto })
  create(@CurrentUser() user: UserDocument, @Body() createSessionDto: CreateSessionDto) {
    if (!user.isAdmin) {
      throw new UnauthorizedException();
    }

    return this.sessionService.create(createSessionDto);
  }

  @Get()
  @UseGuards(PasscodeAuthGuard)
  findAll(@CurrentUser() user: UserDocument) {
    if (!user.isAdmin) {
      throw new UnauthorizedException();
    }

    return this.sessionService.findAll();
  }

  @Get(':id')
  @UseGuards(PasscodeAuthGuard)
  findOne(@CurrentUser() user: UserDocument, @Param('id') id: string) {
    if (!user.isAdmin) {
      throw new UnauthorizedException();
    }

    return this.sessionService.findOne(id);
  }

  @Put(':id')
  @UseGuards(PasscodeAuthGuard)
  update(
    @CurrentUser() user: UserDocument,
    @Param('id') id: string,
    @Body() createSessionDto: CreateSessionDto,
  ) {
    if (!user.isAdmin) {
      throw new UnauthorizedException();
    }

    return this.sessionService.update(id, createSessionDto);
  }

  @Delete(':id')
  @UseGuards(PasscodeAuthGuard)
  remove(@CurrentUser() user: UserDocument, @Param('id') id: string) {
    if (!user.isAdmin) {
      throw new UnauthorizedException();
    }

    return this.sessionService.remove(id);
  }
}
