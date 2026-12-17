import { verifyToken } from "../utils/jwt.utils.js";
import { AUTH_COOKIE_NAME } from "../utils/cookie.utils.js";

// Toma el token del header "Authorization: Bearer <token>" (app movil)
// o de la cookie httpOnly (web).
const extractToken = (req) => {
  const authHeader = req.headers.authorization;
  if (authHeader?.startsWith("Bearer ")) {
    return authHeader.slice("Bearer ".length).trim();
  }
  return req.cookies?.[AUTH_COOKIE_NAME];
};

export const authMiddleWare = (req, res, next) => {
  const token = extractToken(req);

  if (!token) {
    return res
      .status(401)
      .json({ status: "error", message: "No token provided" });
  }

  try {
    req.user = verifyToken(token);
    next();
  } catch (error) {
    return res.status(401).json({
      status: "error",
      message: "Token inválido o expirado",
    });
  }
};
