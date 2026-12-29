/* eslint-disable object-curly-newline */
import multer from "multer";
import Sequelize from "sequelize";

import Photo from "../models/Photo";
import Comment from "../models/Comment";
import multerConfig, { cloudinary } from "../config/multerConfig";

const upload = multer(multerConfig).single("src");

class PhotoController {
  async index(req, res) {
    try {
      const photos = await Photo.findAll({
        attributes: {
          exclude: ["created_at", "updated_at"],
          include: [
            [
              Sequelize.fn("COUNT", Sequelize.col("Comments.id")),
              "comment_count",
            ],
          ],
        },
        order: [["id", "DESC"]],
        include: {
          model: Comment,
          attributes: [],
        },
        group: [
          "Photo.id",
          "Photo.author",
          "Photo.title",
          "Photo.date",
          "Photo.src",
          "Photo.weight",
          "Photo.age",
          "Photo.views",
        ],
      });
      return res.json(photos);
    } catch (e) {
      return res.status(400).json({
        errors: e,
      });
    }
  }

  async show(req, res) {
    try {
      if (!req.params.id) {
        return res.status(400).json({
          errors: ["Missing ID"],
        });
      }

      const photo = await Photo.findByPk(req.params.id, {
        attributes: [
          "id",
          "author",
          "title",
          "date",
          "src",
          "url",
          "weight",
          "age",
          "views",
        ],
        order: [
          ["id", "DESC"],
          [Comment, "id", "DESC"],
        ],
        include: {
          model: Comment,
          attributes: { exclude: ["created_at", "updated_at"] },
        },
      });

      if (!photo) {
        return res.status(404).json({
          errors: ["Photo does not exist."],
        });
      }

      return res.json(photo);
    } catch (e) {
      return res.status(400).json({
        errors: e.errors.map((err) => err.message),
      });
    }
  }

  async delete(req, res) {
    try {
      if (!req.params.id) {
        return res.status(400).json({
          errors: ["Missing ID"],
        });
      }

      const photo = await Photo.findByPk(req.params.id);

      if (!photo) {
        return res.status(404).json({
          errors: ["Photo does not exist."],
        });
      }

      if (photo.author !== req.userUsername) {
        return res.status(400).json({
          errors: ["Login required."],
        });
      }

      await photo.destroy();

      return res.json({ message: "Photo deleted successfully" });
    } catch (e) {
      return res.status(400).json({
        errors: e.errors.map((err) => err.message),
      });
    }
  }

  store(req, res) {
    const username = req.userUsername;
    if (!username) {
      return res.status(400).json({ errors: ["Login required."] });
    }

    return upload(req, res, async (error) => {
      if (error) {
        return res.status(400).json({
          errors: [error.code],
        });
      }
      if (!req.file) {
        return res.status(400).json({ errors: ["Missing photo."] });
      }

      const { title, weight, age } = req.body;
      let photo;
      try {
        photo = await Photo.create({
          author: username,
          date: Date.now(),
          title,
          src: req.file.path,
          weight,
          age,
        });
      } catch (e) {
        // Only validation failures tell us the photo was not saved.
        if (!(e instanceof Sequelize.ValidationError)) {
          return res.status(500).json({ errors: ["Unable to save photo."] });
        }

        // Multer's Cloudinary storage sets filename to the upload's public ID.
        if (req.file.filename) {
          try {
            await cloudinary.uploader.destroy(req.file.filename, {
              invalidate: true,
            });
          } catch (cleanupError) {
            console.error("Failed to remove rejected photo", cleanupError.message);
          }
        }
        return res.status(400).json({
          errors: e.errors.map((err) => err.message),
        });
      }

      const { id, author, date, views, url } = photo;
      return res.json({ id, author, title, weight, age, url, date, views });
    });
  }
}

export default new PhotoController();
