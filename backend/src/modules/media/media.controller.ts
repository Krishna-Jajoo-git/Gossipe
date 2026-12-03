import { NextFunction, Response } from 'express';
import fs from 'fs/promises';
import { AuthenticatedRequest } from '../../middleware/auth';
import { objectStorage } from '../../config/r2';
import { prisma } from '../../config/prisma';
import { BadRequestError, ForbiddenError, GoneError, NotFoundError } from '../../utils/errors';
import * as mediaService from './media.service';

export async function presign(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await mediaService.createPresignedUpload(req.user!.id, req.body);
    res.status(201).json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function confirm(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await mediaService.confirmMediaUpload(
      req.user!.id,
      req.params.id as string
    );
    res.json({ success: true, data: { media: result } });
  } catch (err) {
    next(err);
  }
}

export async function access(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const disposition =
      req.query.disposition === 'attachment' ? 'attachment' : 'inline';
    const result = await mediaService.getNormalMediaAccessUrl(
      req.user!.id,
      req.params.id as string,
      disposition
    );
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function viewOnce(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const result = await mediaService.consumeViewOnceMedia(
      req.user!.id,
      req.params.id as string
    );
    res.json({ success: true, data: result });
  } catch (err) {
    next(err);
  }
}

export async function stats(
  _req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    const data = await mediaService.getAdminMediaStats();
    res.json({ success: true, data });
  } catch (err) {
    next(err);
  }
}

export async function localUpload(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (objectStorage.isRemote) {
      throw new BadRequestError('Local upload disabled when R2 is configured');
    }
    const key = decodeURIComponent(req.params.key as string);
    const media = await prisma.media.findUnique({ where: { storageKey: key } });
    if (!media || media.uploaderId !== req.user!.id) {
      throw new ForbiddenError('Unauthorized upload target');
    }
    const body = req.body as Buffer;
    if (!Buffer.isBuffer(body) || body.length === 0) {
      throw new BadRequestError('Empty upload body');
    }
    await objectStorage.putBuffer(key, body, media.mimeType);
    res.status(200).json({ success: true });
  } catch (err) {
    next(err);
  }
}

export async function localDownload(
  req: AuthenticatedRequest,
  res: Response,
  next: NextFunction
): Promise<void> {
  try {
    if (objectStorage.isRemote) {
      throw new BadRequestError('Local download disabled when R2 is configured');
    }
    const key = decodeURIComponent(req.params.key as string);
    const media = await prisma.media.findUnique({ where: { storageKey: key } });
    if (!media) throw new NotFoundError('Media not found');
    if (media.expiresAt <= new Date() || media.status === 'EXPIRED' || media.status === 'DELETED') {
      throw new GoneError('Media expired');
    }

    const filePath = objectStorage.getLocalFilePath(key);
    const data = await fs.readFile(filePath);
    const disposition = req.query.disposition === 'attachment' ? 'attachment' : 'inline';
    res.setHeader('Content-Type', media.mimeType);
    res.setHeader('Cache-Control', 'private, no-store, max-age=0');
    res.setHeader(
      'Content-Disposition',
      `${disposition}; filename="${media.originalFilename}"`
    );
    res.send(data);
  } catch (err) {
    next(err);
  }
}

