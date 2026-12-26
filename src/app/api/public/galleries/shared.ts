import { z } from "zod";

/** Route params and response headers shared by the public gallery routes. */
export const galleryParamsSchema = z.strictObject({ token: z.string().max(100) });
export const GALLERY_HEADERS = { "Referrer-Policy": "no-referrer", "X-Robots-Tag": "noindex" };
export type GalleryContext = { params: Promise<{ token: string }> };
