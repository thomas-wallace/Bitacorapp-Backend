import { Router } from "express";
import boatController from "../controllers/boat.controller.js";
import { asyncHandler } from "../utils/errors.js";

// Todas las rutas requieren sesion (authMiddleWare se aplica en app.js)
const router = Router();

router.get("/:userId", asyncHandler(boatController.getBoatsByUser));
router.post("/create", asyncHandler(boatController.createBoat));

export default router;
