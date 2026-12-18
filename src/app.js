// Monitoreo de errores: se inicializa antes que el resto
import "./monitoring.js";
// Dependencias
import express from "express";
import cors from "cors";
import helmet from "helmet";
import cookieParser from "cookie-parser";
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

// Railway/Vercel ponen un proxy delante: necesario para cookies "secure" e IPs reales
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

// TEMPORAL (diagnostico de proxies): estructura de los headers de reenvio,
// con cada IP reemplazada por un hash corto. Se elimina en el proximo commit.
app.get("/api/debug-forwarding", async (req, res) => {
  const { createHash } = await import("node:crypto");
  const h = (ip) => createHash("sha256").update(String(ip).trim()).digest("hex").slice(0, 10);
  const names = ["x-forwarded-for", "x-real-ip", "x-vercel-forwarded-for", "cf-connecting-ip", "true-client-ip", "forwarded", "x-forwarded-host", "x-vercel-id", "cf-ray", "rndr-id"];
  const out = {};
  for (const name of names) {
    const value = req.headers[name];
    if (value === undefined) continue;
    out[name] = ["x-forwarded-host", "x-vercel-id", "cf-ray", "rndr-id", "forwarded"].includes(name)
      ? "(presente)"
      : String(value).split(",").map(h);
  }
  res.set("Cache-Control", "no-store").json({ reqIp: h(req.ip), ips: (req.ips || []).map(h), headers: out });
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
