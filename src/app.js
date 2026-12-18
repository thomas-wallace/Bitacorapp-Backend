// Monitoreo de errores: se inicializa antes que el resto
import "./monitoring.js";
// Dependencias
import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
import mongoose from "mongoose";
// Database
import "./database.js";
import usersRouter from "./routes/users.router.js";
import voyagesRouter from "./routes/voyages.router.js";
import boatsRouter from "./routes/boats.router.js";
import { authMiddleWare } from "./middlewares/auth.middleware.js";
import { errorHandler, routeNotFound } from "./middlewares/error.middleware.js";
// Config
import configObject from "./config/config.js";
const { PORT, FRONT_URLS, IS_PROD } = configObject;

const app = express();

// Render pone un proxy delante: necesario para cookies "secure". La IP real del
// cliente NO es req.ip: ver utils/clientIp.js
app.set("trust proxy", 1);
app.disable("x-powered-by");

/*////////////////////

MIDDLEWARE

////////////////////*/
// Headers de seguridad
app.use(helmet());
// JSON con limite de tamaño
app.use(express.json({ limit: "100kb" }));
app.use(express.urlencoded({ extended: true, limit: "100kb" }));
// usar las cookies
app.use(cookieParser());
// CORS: la web llega por proxy (mismo dominio), asi que solo aplica a origenes listados en FRONT_URL.
// "*" solo se acepta en desarrollo.
const allowAnyOrigin = !IS_PROD && FRONT_URLS.includes("*");
app.use(
  cors({
    origin: (origin, callback) => {
      // Sin Origin (app movil, curl, proxy server-side) o en la lista: se permite
      if (!origin || allowAnyOrigin || FRONT_URLS.includes(origin)) {
        return callback(null, true);
      }
      return callback(null, false);
    },
    credentials: true,
  })
);

/*//////////////////////////

Rutas

//////////////////////////*/
app.get("/", (req, res) => {
  res.json({ status: "ok", service: "bitacorapp-api" });
});

// Chequeo de salud para el monitor externo (UptimeRobot): responde 503 si la
// base no esta conectada o no contesta, asi el aviso cubre tambien a Atlas.
// Las visitas periodicas ademas evitan que Render duerma el servicio gratuito.
app.get("/health", async (req, res) => {
  res.set("Cache-Control", "no-store");
  try {
    if (mongoose.connection.readyState !== 1) throw new Error("sin conexión");
    await Promise.race([
      mongoose.connection.db.admin().ping(),
      new Promise((_, reject) => setTimeout(() => reject(new Error("timeout")), 3000)),
    ]);
    return res.json({ status: "ok", db: "ok" });
  } catch {
    return res.status(503).json({ status: "error", db: "down" });
  }
});

app.use("/api/sessions", usersRouter);
// Todo lo de navegadas y barcos requiere sesion
app.use("/api/voyages", authMiddleWare, voyagesRouter);
app.use("/api/boats", authMiddleWare, boatsRouter);

app.use(routeNotFound);
app.use(errorHandler);

/*//////////////////////////

Servidor

//////////////////////////*/
app.listen(PORT, () => {
  console.log(`Escuchando en el puerto: http://localhost:${PORT}`);
});
