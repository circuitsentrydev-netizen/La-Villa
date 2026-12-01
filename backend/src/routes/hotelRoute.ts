import { Router } from "express";
import multer from "multer";

import {
  getAllAccommodations,
  getAccommodationById,
  createAccommodation,
  updateAccommodation,
  deleteAccommodation,
  addRoomInventory,
  getRoomInventory,
  getDashboardSnapshot,
} from "../controllers/hotelController";
import { authMiddleware } from "../middleware/authMiddleware";
import { persistUploadedImages } from "../services/imageStorageService";

const router = Router();

const imageFilter: multer.Options["fileFilter"] = (_req, file, callback) => {
  if (!["image/jpeg", "image/png", "image/webp"].includes(file.mimetype)) {
    callback(new Error("Only JPEG, PNG, and WebP images are allowed."));
    return;
  }

  callback(null, true);
};

// Buffer uploads temporarily; persistUploadedImages sends them to durable
// cloud storage before the accommodation controller writes the URLs to Neon.
const upload = multer({
  storage: multer.memoryStorage(),
  fileFilter: imageFilter,
  limits: { files: 10, fileSize: 5 * 1024 * 1024 },
});

router.get("/snapshot", getDashboardSnapshot);
router.get("/accommodations", getAllAccommodations);
router.get("/accommodations/:accommodationId", getAccommodationById);
router.get("/accommodations/:accommodationId/rooms", getRoomInventory);

router.post(
  "/accommodations",
  authMiddleware.requireAuth,
  authMiddleware.requireAdmin,
  upload.array("images", 10),
  persistUploadedImages,
  createAccommodation
);

router.put(
  "/accommodations/:accommodationId",
  authMiddleware.requireAuth,
  authMiddleware.requireAdmin,
  upload.array("images", 10),
  persistUploadedImages,
  updateAccommodation
);

router.delete(
  "/accommodations/:accommodationId",
  authMiddleware.requireAuth,
  authMiddleware.requireAdmin,
  deleteAccommodation
);

router.post(
  "/accommodations/:accommodationId/rooms",
  authMiddleware.requireAuth,
  authMiddleware.requireAdmin,
  addRoomInventory
);

export default router;
