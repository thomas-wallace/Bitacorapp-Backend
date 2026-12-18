// Reporte de errores a Sentry. Si SENTRY_DSN no esta definido no hace nada,
// asi el desarrollo local y los tests no envian eventos.
//
// Privacidad: no se envian cookies, headers de autorizacion, cuerpos de las
// requests, query strings ni datos del usuario (ver scrubEvent).
import * as Sentry from "@sentry/node";
import configObject from "./config/config.js";

const { SENTRY_DSN, IS_PROD } = configObject;

export const monitoringEnabled = Boolean(SENTRY_DSN);

const KEPT_HEADERS = ["user-agent", "content-type"];

const stripQuery = (url) => (typeof url === "string" ? url.split("?")[0] : url);

export const scrubEvent = (event) => {
  delete event.user;
  if (event.request) {
    delete event.request.cookies;
    delete event.request.data;
    delete event.request.query_string;
    event.request.url = stripQuery(event.request.url);
    const headers = event.request.headers || {};
    event.request.headers = Object.fromEntries(
      Object.entries(headers).filter(([name]) => KEPT_HEADERS.includes(name.toLowerCase()))
    );
  }
  for (const crumb of event.breadcrumbs || []) {
    if (crumb.data?.url) crumb.data.url = stripQuery(crumb.data.url);
  }
  return event;
};

if (monitoringEnabled) {
  Sentry.init({
    dsn: SENTRY_DSN,
    environment: IS_PROD ? "production" : "development",
    // Render (o Railway) expone el commit desplegado: permite ver en que version aparecio un error
    release: process.env.RENDER_GIT_COMMIT || process.env.RAILWAY_GIT_COMMIT_SHA || undefined,
    sendDefaultPii: false,
    tracesSampleRate: 0,
    beforeSend: scrubEvent,
  });
}

// Reporta un error no controlado ocurrido durante una request
export const reportError = (err, req) => {
  if (!monitoringEnabled) return;
  Sentry.withScope((scope) => {
    if (req) {
      // Ruta "patron" (/api/voyages/:userId) en vez de la URL con ids reales
      const route = req.route?.path ? `${req.baseUrl}${req.route.path}` : "desconocida";
      scope.setTag("route", route);
      scope.setTag("method", req.method);
    }
    Sentry.captureException(err);
  });
};

// Espera a que se envien los eventos pendientes (para scripts o un apagado ordenado)
export const flushMonitoring = (timeout = 2000) =>
  monitoringEnabled ? Sentry.flush(timeout) : Promise.resolve(true);
