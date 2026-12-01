import { del, put } from "@vercel/blob";
import type { RequestHandler } from "express";

const EXTENSIONS_BY_MIME: Record<string, string> = {
  "image/jpeg": ".jpg",
  "image/png": ".png",
  "image/webp": ".webp",
};

export const isLegacyLocalUpload = (value: string): boolean => {
  try {
    return /(?:^|\/)uploads\//i.test(new URL(value).pathname);
  } catch {
    return /^(?:\/?uploads)\//i.test(value.trim());
  }
};

const isVercelBlobUrl = (value: string): boolean => {
  try {
    return new URL(value).hostname.endsWith(".blob.vercel-storage.com");
  } catch {
    return false;
  }
};

export async function deleteStoredImages(imageUrls: string[]): Promise<void> {
  const token = process.env.BLOB_READ_WRITE_TOKEN?.trim();
  const blobUrls = [...new Set(imageUrls)].filter(isVercelBlobUrl);

  if (!token || blobUrls.length === 0) return;

  const results = await Promise.allSettled(
    blobUrls.map((url) => del(url, { token }))
  );

  results.forEach((result) => {
    if (result.status === "rejected") {
      console.error("Unable to remove an unused La Villa image:", result.reason);
    }
  });
}

export const persistUploadedImages: RequestHandler = async (
  req,
  _res,
  next
) => {
  const files = (req.files as Express.Multer.File[] | undefined) ?? [];

  if (files.length === 0) {
    next();
    return;
  }

  const token = process.env.BLOB_READ_WRITE_TOKEN?.trim();

  if (!token) {
    next(
      new Error(
        "Permanent image storage is not configured. Add BLOB_READ_WRITE_TOKEN to the backend service environment."
      )
    );
    return;
  }

  const uploadedUrls: string[] = [];

  try {
    for (const file of files) {
      const extension = EXTENSIONS_BY_MIME[file.mimetype];

      if (!extension) {
        throw new Error("Only JPEG, PNG, and WebP images are allowed.");
      }

      const safeName =
        file.originalname
          .replace(/\.[^.]+$/, "")
          .normalize("NFKD")
          .replace(/[^a-zA-Z0-9_-]+/g, "-")
          .replace(/^-+|-+$/g, "")
          .slice(0, 50) || "property-image";

      const blob = await put(
        `accommodations/${Date.now()}-${safeName}${extension}`,
        file.buffer,
        {
          access: "public",
          token,
          addRandomSuffix: true,
          contentType: file.mimetype,
          cacheControlMaxAge: 31536000,
        }
      );

      file.filename = blob.url;
      uploadedUrls.push(blob.url);
    }

    next();
  } catch (error) {
    await deleteStoredImages(uploadedUrls);
    next(error);
  }
};
