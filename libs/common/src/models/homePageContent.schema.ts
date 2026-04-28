import { Schema, Prop, SchemaFactory } from '@nestjs/mongoose';
import { ObjectId } from 'mongodb';
import { SchemaTypes, Types } from 'mongoose';
import { AbstractAdminDocument } from '@app/common';

@Schema({ timestamps: true, versionKey: false })
export class Offer {
  @Prop({ type: SchemaTypes.ObjectId, default: () => new ObjectId() })
  _id?: Types.ObjectId;

  @Prop({ type: String, required: false, maxlength: 10000 })
  link: string;

  @Prop({ type: String, required: false, maxlength: 10000 })
  imageUrl: string;
}

@Schema({ timestamps: true, versionKey: false })
export class Destination {
  @Prop({ type: SchemaTypes.ObjectId, default: () => new ObjectId() })
  _id?: Types.ObjectId;

  @Prop({ type: String, required: true, maxlength: 10000 })
  title: string;

  @Prop({ type: String, required: true, maxlength: 10000 })
  imageUrl: string;

  @Prop({ type: String, required: true, maxlength: 10000 })
  pathUrl: string;
  
}

export class HeroSection {
  @Prop({ type: String, maxlength: 100 })
  heading: string;

  @Prop({ type: String, maxlength: 100 })
  paragraph: string;

  @Prop({ type: String, maxlength: 100 })
  imageUrl: string;

  @Prop({ type: String, maxlength: 100 })
  link: string;
}

@Schema({ timestamps: true, versionKey: false })
export class HomePageContentDocument extends AbstractAdminDocument {
  @Prop({ type: HeroSection })
  heroSection: HeroSection;

  @Prop({ type: Array, default: [] })
  offers: Offer[];

  @Prop({ type: Array, default: [] })
  destinations: Destination[];
}

export const HomePageContentSchema = SchemaFactory.createForClass(HomePageContentDocument);
