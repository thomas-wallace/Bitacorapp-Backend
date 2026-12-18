import { Router } from "express";
import voyageController from "../controllers/voyage.controller.js";
import { asyncHandler } from "../utils/errors.js";

// Todas las rutas requieren sesion (authMiddleWare se aplica en app.js)
const router = Router();

router.get("/detail/:id", asyncHandler(voyageController.getVoyageById));
router.get("/:userId", asyncHandler(voyageController.getVoyagesByUser));

router.post("/create", asyncHandler(voyageController.createVoyage));
router.put("/:voyageId", asyncHandler(voyageController.updateVoyage));
router.delete("/del/:id", asyncHandler(voyageController.deleteVoyage));

export default router;
