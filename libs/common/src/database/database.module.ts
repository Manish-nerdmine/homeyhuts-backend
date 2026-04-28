import { Module } from '@nestjs/common';
import { ConfigService } from '@nestjs/config';
import { ModelDefinition, MongooseModule } from '@nestjs/mongoose';

@Module({
  imports: [
    MongooseModule.forRootAsync({
      useFactory: (configService: ConfigService) => {

        return {
          uri: configService.get<string>('MONGODB_URI'),
          retryWrites: true,
          w: 'majority',
          readConcern: { level: 'majority' },
          writeConcern: { w: 'majority', j: true },
          
          // Conservative pool settings to prevent memory issues
          maxPoolSize: 10, // Reduced from default 100
          minPoolSize: 2,  // Small minimum pool
          maxIdleTimeMS: 60000, // 1 minute idle timeout
          
          // Prevent memory leaks with timeouts
          socketTimeoutMS: 45000,
          serverSelectionTimeoutMS: 10000,
          
          // Enable auto-retry for transient failures
          retryReads: true,
        };
      },
      inject: [ConfigService],
    }),
    MongooseModule.forRootAsync({
      connectionName: 'hostItYourself',
      useFactory: (configService: ConfigService) => ({
        uri: configService.get('MONGODB_HOST_IT_YOURSELF_URI'),
        retryWrites: true,
        w: 'majority',
        readConcern: { level: 'majority' },
        writeConcern: { w: 'majority', j: true },
        
        // Same conservative settings
        maxPoolSize: 10,
        minPoolSize: 2,
        maxIdleTimeMS: 60000,
        socketTimeoutMS: 45000,
        serverSelectionTimeoutMS: 10000,
        retryReads: true,
      }),
      inject: [ConfigService],
    }),
  ],
})
export class DatabaseModule {
  static forFeature(models: ModelDefinition[], connectionName?: string) {
    return MongooseModule.forFeature(models, connectionName);
  }
}
