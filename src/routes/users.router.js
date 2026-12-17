import { Router } from "express";
import UserController from "../controllers/user.controller.js";
import { authMiddleWare } from "../middlewares/auth.middleware.js";
import {
  loginLimiter,
  registerLimiter,
} from "../middlewares/rateLimit.middleware.js";

const router = Router();

const userController = new UserController();

router.post("/register", registerLimiter, userController.register);

router.post("/login", loginLimiter, userController.logIn);

router.get("/current", authMiddleWare, userController.getCurrent);

router.get("/search", authMiddleWare, userController.searchUsers);

router.get("/search/:userId", authMiddleWare, userController.searchUserById);

// Logout no exige token valido: si la sesion expiro igual hay que poder borrar la cookie
router.post("/logout", userController.logOut);

export default router;
