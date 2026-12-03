// helpers/imageOptimizer.js
const sharp = require("sharp");

/**
 * Optimizes an image buffer if it exceeds a certain size or dimension.
 * Resizes down to a maximum dimension (default: 2400px) and compresses to high-quality JPEG.
 * Keeps file sizes well under Cloudinary's 10MB limit while preserving crisp product photography.
 */
const optimizeImageBuffer = async (buffer, maxDimension = 2400, quality = 85) => {
  if (!buffer || !Buffer.isBuffer(buffer)) {
    return buffer;
  }

  try {
    const metadata = await sharp(buffer).metadata();
    if (metadata && (metadata.width || metadata.height)) {
      if (
        buffer.length > 2 * 1024 * 1024 ||
        (metadata.width && metadata.width > maxDimension) ||
        (metadata.height && metadata.height > maxDimension)
      ) {
        return await sharp(buffer)
          .rotate()
          .resize({
            width: maxDimension,
            height: maxDimension,
            fit: "inside",
            withoutEnlargement: true,
          })
          .jpeg({ quality, progressive: true })
          .toBuffer();
      }
    }
  } catch {
    return buffer;
  }

  return buffer;
};

module.exports = { optimizeImageBuffer };
