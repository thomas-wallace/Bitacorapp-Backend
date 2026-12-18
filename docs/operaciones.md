# Operación: errores, backups y emails

## 1. Reporte de errores (Sentry)

El código ya está integrado en el back y en el front. Mientras no haya DSN configurado no se envía nada.

### Activarlo

1. Crear una cuenta en [sentry.io](https://sentry.io) (el plan gratuito alcanza para empezar) y dos proyectos:
   - **bitacorapp-api**, plataforma *Node.js / Express*.
   - **bitacorapp-web**, plataforma *React*.
2. Copiar el DSN de cada proyecto (*Settings → Client Keys (DSN)*).
3. **Render** (back): variable `SENTRY_DSN` con el DSN de bitacorapp-api (Environment del servicio). Render redespliega solo al guardar.
4. **Vercel** (front): variable `VITE_SENTRY_DSN` con el DSN de bitacorapp-web, en el entorno *Production* (y en *Preview* si se quiere). Hay que **redesplegar**, porque Vite la incorpora al compilar.
5. En Sentry, revisar *Alerts* para recibir un email cuando aparece un error nuevo (viene activado por defecto).

### Qué se reporta

- **Back:** solo los errores no controlados, los que terminan en un 500. Los errores esperados (validaciones, 401, 403, 404, 409) no se reportan.
- **Front:** errores de JavaScript no capturados y fallas de pantalla. Las fallas de pantalla también muestran un aviso con el botón "Volver al inicio" en lugar de dejar la pantalla en blanco.
- Cada evento lleva el entorno y el commit desplegado (Render y Vercel lo informan solos).

### Qué NO se envía (privacidad)

Ver `scrubEvent` en `src/monitoring.js` (back) y en `src/utils/monitoring.js` (front):

- **Usuario:** ni ID, ni email, ni IP.
- **Datos sensibles de la request:** cookies, header `Authorization`, cuerpos de las requests y query strings.
- **Logs de consola:** en el front se descartan los breadcrumbs de consola, porque pueden incluir datos de formularios.
- **Grabación de sesión:** no se usa (*session replay*).

En el back el evento se agrupa por la ruta patrón (`/api/voyages/:userId`). La URL guardada no tiene query string, pero conserva los IDs que van en el path.

La Política de privacidad ya menciona a Sentry como proveedor.

## 2. Backups de la base

### 2.1 Backups de MongoDB Atlas (lo primero a revisar)

En Atlas: *Clusters → (el cluster) → Backup*. Lo que hay depende del tipo de cluster:

| Tipo de cluster | Backups automáticos |
|---|---|
| **M0 (gratis)** | No tiene. Hay que usar el script de la sección 2.2. |
| **Flex** | Snapshots automáticos diarios. Revisar en la consola la retención y cómo restaurar. |
| **Dedicado (M10 o mayor)** | *Cloud Backup* configurable, con restauración a un punto en el tiempo opcional. Recomendado cuando haya usuarios reales. |

Aunque Atlas haga backups, conviene tener también una copia propia fuera de Atlas (sección 2.2): sirve si se pierde el acceso a la cuenta o si hace falta migrar.

### 2.2 Backup propio con el script

Copia cada colección (usuarios, navegadas, barcos) con sus índices. Si `BACKUP_PASSPHRASE` está definida, cifra los archivos con AES-256-GCM.

> Los backups contienen **datos personales y hashes de contraseñas**. Hacelos siempre cifrados, guardalos fuera del repositorio (la carpeta `backups/` está en `.gitignore`) y guardá la frase en un gestor de contraseñas: **sin la frase no se pueden restaurar**.

En PowerShell, desde `bitacorapp-back`:

```powershell
$env:BACKUP_PASSPHRASE = "<frase larga del gestor de contraseñas>"
npm run backup -- --env-file .env.prod
```

Esto crea `backups/<base>-<fecha>/` con un archivo por colección y un `manifest.json` con las cantidades. La URI de la base nunca se imprime completa.

**Cuándo hacerlo:**

- Una vez por semana.
- Siempre antes de un deploy que cambie modelos de datos.
- Antes de cualquier operación manual sobre la base.

### 2.3 Restaurar

Probá la restauración **en una base aparte**, nunca directo en producción:

```powershell
$env:BACKUP_PASSPHRASE = "<la misma frase>"
npm run restore -- backups/<carpeta> --uri mongodb://localhost:27017/bitacorapp_restore
```

Protecciones del script:

- **Verificación previa:** antes de escribir nada, verifica todos los archivos (descifrado, integridad y cantidad de documentos). Si algo falla, no modifica la base.
- **No pisa datos existentes:** si la base destino ya tiene datos, se niega. Para reemplazarlos hay que pasar `--drop --confirm <nombre-de-la-base>`.
- **Índices:** recrea los índices, incluidos los únicos de usuario, email y teléfono.

Conviene hacer un **simulacro de restauración** cada tanto (por ejemplo, una vez por mes): restaurar el último backup en una base local y abrir la app contra ella.

## 3. Monitoreo y servicio siempre encendido

`GET https://bitacorapp-backend-p3sc.onrender.com/health` responde `{"status":"ok","db":"ok"}`, o un 503 si la base no responde. UptimeRobot (plan gratuito) consulta esa dirección cada 5 minutos y avisa por email si deja de responder. Esas visitas además evitan que Render duerma el servicio gratuito, que se apaga a los 15 minutos sin tráfico.

Límite: el plan gratuito de Render da 750 horas por mes por workspace. Un servicio encendido todo el mes usa hasta 744, así que alcanza solo si es el único servicio gratuito del workspace. Para usuarios reales conviene el plan Starter de Render, que no se duerme.

## 4. Emails (recuperar contraseña)

"¿Olvidaste tu contraseña?" manda un email con un enlace de un solo uso que vence a los 60 minutos. Mientras no haya un proveedor de email configurado, en producción esa pantalla responde que la función no está disponible. En desarrollo, el email se imprime en la consola del back y la pantalla muestra el enlace.

Se usa la API HTTP del proveedor y no SMTP, porque el plan gratuito de Render bloquea los puertos SMTP salientes.

### Activarlo con Brevo (gratis, hasta 300 emails por día)

1. Crear una cuenta en [brevo.com](https://www.brevo.com).
2. *Senders, Domains & Dedicated IPs → Senders → Add a sender*: cargar el email remitente (por ejemplo, una casilla de Gmail creada para la app) y confirmarlo desde el email que manda Brevo.
3. *SMTP & API → API Keys → Generate a new API key*.
4. En **Render** (*Environment* del servicio):
   - `BREVO_API_KEY`: la API key.
   - `MAIL_FROM`: `BitacorApp <el-remitente-verificado@gmail.com>`.
   - `FRONT_URL` (o `APP_URL`): `https://bitacapp.vercel.app`, para armar el enlace del email.
5. Probar "¿Olvidaste tu contraseña?" con una cuenta propia. Si el email no llega, el error queda en los logs de Render (y en Sentry, si está activo).

Con un remitente de Gmail, algunos emails pueden terminar en spam. Para mejorar la entrega, a futuro conviene usar un dominio propio y verificarlo en Brevo (registros SPF y DKIM).

### Alternativa: Resend

También funciona con [Resend](https://resend.com): poner `RESEND_API_KEY` en lugar de `BREVO_API_KEY`. Resend exige un dominio propio verificado para mandar emails a cualquier destinatario.

### Detalles de seguridad

- En la base se guarda solo el hash SHA-256 del token, nunca el token.
- Pedir un enlace nuevo invalida el anterior. Usar el enlace lo invalida.
- La respuesta es la misma exista o no una cuenta con ese email.
- Límites: 5 pedidos por hora por email y 10 por persona; 20 intentos de uso de enlace cada 15 minutos por persona. Ver la sección 5.
- El token viaja en el fragmento de la URL (`#token=`), así que no queda en los logs del servidor, y la web lo quita de la barra de direcciones al abrir la página.
- Las sesiones abiertas antes del cambio siguen valiendo hasta que vencen (24 horas).

## 5. Límites de intentos e IPs

El back limita los intentos para frenar abusos: login, por cuenta; cambiar la contraseña o borrar la cuenta, por usuario logueado; y registro y recuperación de contraseña, por IP.

Ojo: en Render, `req.ip` es siempre un proxy interno, igual para todos. La IP real sale de los headers (ver `src/utils/clientIp.js`):

- **Por la web** (navegador → Vercel → Cloudflare → Render): `x-vercel-forwarded-for` trae la IP del navegador. `cf-connecting-ip` trae la IP de salida de Vercel, compartida por muchos usuarios.
- **Directo al back** (app móvil, curl): `cf-connecting-ip` trae la IP del cliente. Cloudflare la pone y no se puede falsificar.

Cada límite por IP tiene dos niveles: uno por persona (`x-vercel-forwarded-for` o, si falta, `cf-connecting-ip`) y un tope más alto por `cf-connecting-ip`. El tope frena a quien entra directo a Render inventando `x-vercel-forwarded-for`.

| Acción | Por persona | Tope por IP de origen |
|---|---|---|
| Registro | 10 por hora | 300 por hora |
| Pedir email de recuperación | 10 por hora (y 5 por email) | 100 por hora |
| Usar el enlace de recuperación | 20 cada 15 min | 200 cada 15 min |

Los contadores viven en memoria: se reinician con cada deploy o reinicio, y no se comparten si algún día hay más de una instancia.
