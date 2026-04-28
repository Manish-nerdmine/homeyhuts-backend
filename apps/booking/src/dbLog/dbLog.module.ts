import { Module } from '@nestjs/common';
import { DatabaseModule, DbLogDocument, DbLogSchema } from '@app/common';
import { DbLogService } from './dbLog.service';

@Module({
    imports: [
        DatabaseModule.forFeature([{ name: DbLogDocument.name, schema: DbLogSchema }]),
    ],
    providers: [DbLogService],
    exports: [DbLogService],
})
export class DbLogModule { }
