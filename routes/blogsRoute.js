// routes/blogsRoute.js
const router = require("express").Router();
const mongoose = require("mongoose");
const Blog = require("../models/blogModel");
const Activity = require("../models/activityModel");
const authMiddleware = require("../middlewares/authMiddleware");
const adminMiddleware = require("../middlewares/adminMiddleware");
const cloudinary = require("../config/cloudinaryConfig");

const slugify = (text = "") =>
  text
    .toString()
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");

const uploadCoverImage = async (file) => {
  if (!file) return "";
  if (process.env.CLOUDINARY_CLOUD_NAME && process.env.CLOUDINARY_API_KEY) {
    const res = await new Promise((resolve, reject) => {
      cloudinary.uploader
        .upload_stream({ folder: "fashion-hubsession/blogs" }, (err, result) => {
          if (err) reject(err);
          else resolve(result);
        })
        .end(file.buffer);
    });
    return res.secure_url;
  }
  const mime = file.mimetype || "image/jpeg";
  return `data:${mime};base64,${file.buffer.toString("base64")}`;
};

module.exports = (upload) => {
  // Public: list published blog posts
  router.get("/", async (req, res) => {
    try {
      const { category, search, featured } = req.query;
      const filter = { published: true };
      if (category && category !== "All") filter.category = category;
      if (featured === "true") filter.featured = true;
      if (search) {
        filter.$or = [
          { title: { $regex: search, $options: "i" } },
          { excerpt: { $regex: search, $options: "i" } },
          { category: { $regex: search, $options: "i" } },
        ];
      }
      const blogs = await Blog.find(filter).sort({ publishedAt: -1, createdAt: -1 });
      res.json({ success: true, data: blogs });
    } catch (error) {
      res.status(500).json({ success: false, message: error.message });
    }
  });

  // Admin: list all blog posts (including drafts)
  router.get("/admin/all", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const blogs = await Blog.find().sort({ createdAt: -1 });
      res.json({ success: true, data: blogs });
    } catch (error) {
      res.status(500).json({ success: false, message: error.message });
    }
  });

  // Public: single published blog post by slug or id
  router.get("/:slugOrId", async (req, res) => {
    try {
      const { slugOrId } = req.params;
      const query = mongoose.Types.ObjectId.isValid(slugOrId)
        ? { _id: slugOrId, published: true }
        : { slug: slugOrId.toLowerCase(), published: true };

      const blog = await Blog.findOne(query);
      if (!blog) {
        return res.status(404).json({ success: false, message: "Article not found" });
      }
      res.json({ success: true, data: blog });
    } catch (error) {
      res.status(500).json({ success: false, message: error.message });
    }
  });

  // Admin: create blog post
  router.post(
    "/",
    authMiddleware,
    adminMiddleware,
    upload.single("coverImage"),
    async (req, res) => {
      try {
        const {
          title,
          slug,
          excerpt,
          content,
          category,
          coverImage,
          authorName,
          authorRole,
          readTime,
          tags,
          published,
          featured,
        } = req.body;

        if (!title || !excerpt || !content) {
          return res.status(400).json({
            success: false,
            message: "Title, excerpt, and content are required",
          });
        }

        const baseSlug = slugify(slug || title);
        const existing = await Blog.findOne({ slug: baseSlug });
        const finalSlug = existing ? `${baseSlug}-${Date.now().toString().slice(-4)}` : baseSlug;

        const uploadedCover = req.file ? await uploadCoverImage(req.file) : coverImage || "";

        const parsedTags = Array.isArray(tags)
          ? tags
          : typeof tags === "string" && tags.trim()
            ? tags.split(",").map((t) => t.trim()).filter(Boolean)
            : [];

        const blog = new Blog({
          title,
          slug: finalSlug,
          excerpt,
          content,
          category: category || "Style Guide",
          coverImage: uploadedCover,
          authorName: authorName || "Omodunni Alawale",
          authorRole: authorRole || "Creative Director",
          readTime: readTime || "4 min read",
          tags: parsedTags,
          published: published === "false" ? false : Boolean(published ?? true),
          featured: featured === "true" || featured === true,
          publishedAt: new Date(),
        });

        await blog.save();

        await new Activity({
          user: req.user.userId,
          action: "BLOG_CREATED",
          details: `Created blog post: ${blog.title}`,
          ipAddress: req.ip,
        }).save();

        res.status(201).json({
          success: true,
          message: "Blog post created successfully",
          data: blog,
        });
      } catch (error) {
        res.status(500).json({ success: false, message: error.message });
      }
    }
  );

  // Admin: update blog post
  router.put(
    "/:id",
    authMiddleware,
    adminMiddleware,
    upload.single("coverImage"),
    async (req, res) => {
      try {
        const blog = await Blog.findById(req.params.id);
        if (!blog) {
          return res.status(404).json({ success: false, message: "Article not found" });
        }

        const {
          title,
          slug,
          excerpt,
          content,
          category,
          coverImage,
          authorName,
          authorRole,
          readTime,
          tags,
          published,
          featured,
        } = req.body;

        if (title) blog.title = title;
        if (slug) blog.slug = slugify(slug);
        if (excerpt) blog.excerpt = excerpt;
        if (content) blog.content = content;
        if (category) blog.category = category;
        if (authorName) blog.authorName = authorName;
        if (authorRole) blog.authorRole = authorRole;
        if (readTime) blog.readTime = readTime;
        if (published !== undefined) {
          blog.published = published === "false" ? false : Boolean(published);
        }
        if (featured !== undefined) {
          blog.featured = featured === "true" || featured === true;
        }
        if (tags !== undefined) {
          blog.tags = Array.isArray(tags)
            ? tags
            : typeof tags === "string"
              ? tags.split(",").map((t) => t.trim()).filter(Boolean)
              : [];
        }
        if (req.file) {
          blog.coverImage = await uploadCoverImage(req.file);
        } else if (coverImage !== undefined) {
          blog.coverImage = coverImage;
        }

        await blog.save();

        res.json({
          success: true,
          message: "Blog post updated successfully",
          data: blog,
        });
      } catch (error) {
        res.status(500).json({ success: false, message: error.message });
      }
    }
  );

  // Admin: delete blog post
  router.delete("/:id", authMiddleware, adminMiddleware, async (req, res) => {
    try {
      const blog = await Blog.findByIdAndDelete(req.params.id);
      if (!blog) {
        return res.status(404).json({ success: false, message: "Article not found" });
      }
      res.json({ success: true, message: "Blog post deleted successfully" });
    } catch (error) {
      res.status(500).json({ success: false, message: error.message });
    }
  });

  return router;
};

