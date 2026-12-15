import { Prop, Schema, SchemaFactory } from '@nestjs/mongoose';
import { HydratedDocument } from 'mongoose';

// GEN-08: the lasting copy of an uploaded image. The files in
// backend/uploads belong to one machine and are lost when a hosted server
// restarts; this copy lets any server show the image again. At most 5 MB
// each (MAX_IMAGE_BYTES), far below MongoDB's 16 MB document limit.
@Schema({ timestamps: true, collection: 'uploaded_files' })
export class UploadedFile {
  // The generated file name, "<uuid>.jpg" or "<uuid>.png".
  @Prop({ type: String, required: true })
  _id: string;

  @Prop({ type: Buffer, required: true })
  data: Buffer;
}

export type UploadedFileDocument = HydratedDocument<UploadedFile>;
export const UploadedFileSchema = SchemaFactory.createForClass(UploadedFile);
