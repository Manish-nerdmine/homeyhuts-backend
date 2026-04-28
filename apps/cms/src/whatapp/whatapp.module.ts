import { Module } from '@nestjs/common';
import { DatabaseModule, WhataapContentDocument, WhataapContentSchema } from '@app/common';

import { WhatappContentService } from './whatapp.service';
import { WhatappContentControllers } from './whatpapp.controller';
import { WhatappRespository } from './whatapp.respository';

@Module({
  imports: [
    DatabaseModule,
    DatabaseModule.forFeature([
      {
        name: WhataapContentDocument.name,
        schema: WhataapContentSchema,
      },
    ]),
  ],
  controllers: [WhatappContentControllers],
  providers: [WhatappContentService, WhatappRespository],
  exports: [WhatappContentService],
})
export class WhatappContentModels {}
