import { Router } from "express";
import UserController from "../controllers/user.controller.js";
import { authMiddleWare } from "../middlewares/auth.middleware.js";
import {
  loginLimiter,
  registerLimiter,
  sensitiveLimiter,
  forgotPasswordLimiter,
  resetPasswordLimiter,
} from "../middlewares/rateLimit.middleware.js";
import { asyncHandler } from "../utils/errors.js";

const router = Router();
const userController = new UserController();

router.post("/register", registerLimiter, asyncHandler(userController.register));
router.post("/login", loginLimiter, asyncHandler(userController.logIn));

// Recuperar contraseña por email (sin sesion)
router.post(
  "/forgot-password",
  forgotPasswordLimiter,
  asyncHandler(userController.forgotPassword)
);
router.post(
  "/reset-password",
  resetPasswordLimiter,
  asyncHandler(userController.resetPassword)
);

router.get("/current", authMiddleWare, asyncHandler(userController.getCurrent));

// Perfil y cuenta del usuario logueado
router.put("/profile", authMiddleWare, asyncHandler(userController.updateProfile));
router.post("/terms", authMiddleWare, asyncHandler(userController.acceptTerms));
router.put(
  "/password",
  authMiddleWare,
  sensitiveLimiter,
  asyncHandler(userController.changePassword)
);
router.delete(
  "/account",
  authMiddleWare,
  sensitiveLimiter,
  asyncHandler(userController.deleteAccount)
);

router.get("/search", authMiddleWare, asyncHandler(userController.searchUsers));
router.get("/search/:userId", authMiddleWare, asyncHandler(userController.searchUserById));

// Logout no exige token valido: si la sesion expiro igual hay que poder borrar la cookie
router.post("/logout", userController.logOut);

export default router;
