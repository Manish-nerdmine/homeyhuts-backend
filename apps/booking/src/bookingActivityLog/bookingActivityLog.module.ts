import { Module } from '@nestjs/common';
import { MongooseModule } from '@nestjs/mongoose';
import {
    BookingActivityLogDocument,
    BookingActivityLogSchema
} from '@app/common';
import { BookingActivityLogService } from './bookingActivityLog.service';

@Module({
    imports: [
        MongooseModule.forFeature([
            { name: BookingActivityLogDocument.name, schema: BookingActivityLogSchema },
        ]),
    ],
    providers: [BookingActivityLogService],
    exports: [BookingActivityLogService],
})
export class BookingActivityLogModule { }
