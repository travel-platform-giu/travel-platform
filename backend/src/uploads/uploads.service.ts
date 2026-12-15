import { Injectable, NotFoundException } from '@nestjs/common';
import { InjectModel } from '@nestjs/mongoose';
import { randomUUID } from 'crypto';
import { promises as fs } from 'fs';
import { Model } from 'mongoose';
import { join } from 'path';
import { assertValidImage, UploadedImage } from './image-file';
import { UploadedFile } from './schemas/uploaded-file.schema';

// Files live in backend/uploads (git-ignored) and are served publicly at
// GET /api/uploads/:file. The database keeps a copy of each one, so a server
// that does not have the file (a fresh deployment, another laptop) restores it.
export const UPLOADS_DIR = join(process.cwd(), 'uploads');
export const UPLOADS_URL_PREFIX = '/api/uploads/';

// A name this service generated: a UUID and .jpg or .png. Anything else
// (for example "../.env") is never read or deleted.
const FILE_NAME = /^[0-9a-f-]{36}\.(jpg|png)$/;

@Injectable()
export class UploadsService {
  // Replaced in unit tests with a temporary folder.
  dir = UPLOADS_DIR;

  // Restores in progress, so requests for the same image at the same moment
  // share one.
  private readonly restoring = new Map<string, Promise<boolean>>();

  constructor(
    @InjectModel(UploadedFile.name)
    private readonly fileModel: Model<UploadedFile>,
  ) {}

  // GEN-08: stores the images under random names and returns their URLs, in
  // the same order, for example "/api/uploads/3f2b...e1.png". Store the URLs
  // on your document. Files are checked again here, so a caller that skipped
  // @ImageUpload() still cannot store something else.
  async save(files: UploadedImage[]): Promise<string[]> {
    const named = files.map((file) => ({
      file,
      name: `${randomUUID()}.${assertValidImage(file)}`,
    }));
    await this.fileModel.insertMany(
      named.map(({ file, name }) => ({ _id: name, data: file.buffer })),
    );
    await Promise.all(
      named.map(({ file, name }) => this.writeToDisk(name, file.buffer)),
    );
    return named.map(({ name }) => UPLOADS_URL_PREFIX + name);
  }

  // Deletes a file returned by save(). Unknown or already deleted files are
  // ignored, so it is safe to call when replacing or removing an image.
  async remove(url: string): Promise<void> {
    const name = this.nameFromUrl(url);
    if (!name) return;
    await this.fileModel.deleteOne({ _id: name });
    await fs.unlink(join(this.dir, name)).catch((err) => {
      if (err?.code !== 'ENOENT') throw err;
    });
  }

  // Absolute path of a stored file for GET /api/uploads/:file, or 404. A file
  // missing from this server's disk is restored from the database first.
  async pathOf(name: string): Promise<string> {
    if (FILE_NAME.test(name)) {
      const path = join(this.dir, name);
      const exists = await fs.stat(path).then(
        (s) => s.isFile(),
        () => false,
      );
      if (exists) return path;
      if (await this.restore(name)) return path;
    }
    throw new NotFoundException('File not found');
  }

  // Copies an image from the database to this server's disk. False when the
  // database does not have it either.
  private restore(name: string): Promise<boolean> {
    const running = this.restoring.get(name);
    if (running) return running;
    const restore = (async () => {
      const stored = await this.fileModel.findById(name);
      if (!stored) return false;
      await this.writeToDisk(name, stored.data);
      return true;
    })().finally(() => this.restoring.delete(name));
    this.restoring.set(name, restore);
    return restore;
  }

  // Written under a temporary name first, so a request at the same moment
  // never serves a half-written image.
  private async writeToDisk(name: string, data: Buffer): Promise<void> {
    await fs.mkdir(this.dir, { recursive: true });
    const temporary = join(this.dir, `${randomUUID()}.tmp`);
    await fs.writeFile(temporary, data);
    await fs.rename(temporary, join(this.dir, name));
  }

  private nameFromUrl(url: string): string | null {
    const name = String(url ?? '')
      .split('?')[0]
      .split('/')
      .pop();
    return name && FILE_NAME.test(name) ? name : null;
  }
}
