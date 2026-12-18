# Taller de Doña Ana · versión Express

```text
version-express/
├── database/        # Esquema PostgreSQL y datos de demostración
├── backend/         # API Express, autenticación, fotos y operaciones del taller
├── frontend/        # Next.js, catálogo público, PWA y panel administrativo
├── render.yaml
└── package.json
```

El catálogo se puede explorar desde la portada sin iniciar sesión. El cliente inicia sesión para enviar solicitudes con fotos y consultar su estado. El taller recibe las solicitudes en el panel, puede contactar al cliente por WhatsApp y puede convertir cada solicitud en un pedido. El panel actualiza su bandeja y sus indicadores cada 10 segundos mientras la pestaña está visible.

## Desarrollo local

Requiere Node.js 24 y PostgreSQL. Crea una base vacía para esta versión. Si tu instalación ofrece `createdb` y usas el usuario `postgres`:

```powershell
createdb -U postgres dona_ana
cd version-express
npm.cmd ci
Copy-Item backend/.env.example backend/.env
Copy-Item frontend/.env.example frontend/.env.local
node -e "console.log(require('node:crypto').randomBytes(32).toString('hex'))"
```

En `backend/.env`, configura `DATABASE_URL` con la base nueva, guarda el valor aleatorio como `JWT_SECRET` y usa `FRONTEND_URL=http://localhost:3100`. El servidor local guarda fotos reales en `backend/uploads/`. Completa `SMTP_URL` y `SMTP_FROM` si vas a probar el correo de recuperación.

```powershell
npm.cmd run db:setup --workspace backend
```

Para una demostración **local**, define `DEMO_ADMIN_PASSWORD=Admin123*` y `DEMO_CUSTOMER_PASSWORD=Cliente123*` en `backend/.env` y ejecuta:

```powershell
npm.cmd run db:seed --workspace backend
```

Se cargan seis categorías, ocho prendas de ejemplo con fotos y las cuentas locales `admin@donaana.com` y `cliente@correo.com`. En dos terminales, desde `version-express`, ejecuta:

```powershell
npm.cmd run dev:api
```

```powershell
npm.cmd run dev:web
```

Abre [la tienda en el puerto 3100](http://localhost:3100) o [el panel](http://localhost:3100/admin). La API responde en [el puerto 4000](http://localhost:4000/api/health). `npm.cmd run build` compila la API y el frontend. La PWA se instala desde un navegador compatible cuando se sirve por HTTPS o en localhost. Las páginas privadas se consultan en línea.

Con ambos servidores ejecutándose y los datos de demostración cargados, verifica el recorrido completo:

```powershell
$env:TALLER_SMOKE_LOCAL = '1'
npm.cmd run test:integration
```

La comprobación crea una cuenta de cliente, una solicitud con fotos y pedidos de prueba en la base local. Comprueba el acceso por rol, el contador, la conversión sin duplicados, los abonos y la reposición de stock al cancelar.

## Render y Vercel

Para una demostración académica temporal, usa `version-express/render.demo.yaml`. Crea recursos gratuitos, aplica el esquema y carga el catálogo de ejemplo al arrancar. Configura `FRONTEND_URL` con el dominio de Vercel y define dos contraseñas nuevas y distintas de al menos 16 caracteres para `DEMO_ADMIN_PASSWORD` y `DEMO_CUSTOMER_PASSWORD`. La base gratuita expira a los 30 días y las referencias subidas se guardan temporalmente en el servidor. Usa datos de prueba y abre `/api/health` antes de la exposición para despertar la API si está inactiva.

Para operar el taller con datos reales, usa el Blueprint de producción:

1. Publica `version-express/` en una rama de revisión de tu repositorio. En Render, crea un Blueprint usando esa rama y la ruta `version-express/render.yaml`. El Blueprint declara un servicio web y una instancia PostgreSQL de pago conectados por la red privada. El paso anterior al despliegue ejecuta `npm run db:setup --workspace backend`. [Referencia de Render](https://render.com/docs/blueprint-spec)
2. En Vercel, importa la misma rama, selecciona `version-express/frontend` como directorio raíz y habilita incluir archivos fuera de ese directorio para leer el archivo de dependencias del monorepo. Usa `cd .. && npm ci --include=dev` como comando de instalación y `npm run build` como comando de compilación. Guarda `API_BASE_URL` con la URL HTTPS de Render. [Configuración de monorepos en Vercel](https://vercel.com/docs/monorepos)
3. En Render, configura `FRONTEND_URL` con el dominio final de Vercel, `CLOUDINARY_CLOUD_NAME`, `CLOUDINARY_API_KEY`, `CLOUDINARY_API_SECRET`, `SMTP_URL` y `SMTP_FROM`. Render genera `JWT_SECRET` y conecta `DATABASE_URL` automáticamente. El envío de enlaces de recuperación depende del SMTP y las imágenes de producción se conservan en Cloudinary.
4. Crea la cuenta de propietaria en producción con `ADMIN_EMAIL`, `ADMIN_PASSWORD`, `ADMIN_NAME` y, opcionalmente, `ADMIN_PHONE`, usando los valores del negocio y una contraseña propia de al menos 10 caracteres. Desde la Shell de Render, en el directorio de la aplicación, ejecuta:

```bash
npm run db:admin --workspace backend
```

5. Verifica `/api/health`, entra por `/admin`, carga las prendas reales usando el panel y registra un cliente de prueba. Envía una solicitud con foto y verifica que aparezca en la bandeja, que se convierta una sola vez y que un abono actualice el saldo. Usa una base independiente para `db:seed`.

Para trasladar datos desde TallerConfecciones, primero prepara una exportación y revisa equivalencias de usuarios, pedidos, pagos y archivos. Esta versión usa sus propias tablas y su propia autenticación.

## Perfil y recuperación de clientes

Para actualizar una instalación local ejecuta `npm run db:setup --workspace backend` desde `version-express`. La migración 003 agrega una columna para guardar el hash del código de recuperación. La demo también la aplica al iniciar.

En **Mi perfil** el cliente confirma los cambios con su contraseña actual. Cambiar el correo o la contraseña cierra las demás sesiones e invalida los códigos y enlaces anteriores. El nuevo correo se usa de inmediato para iniciar sesión.

Sin SMTP, el cliente debe generar y guardar previamente un código en **Mi perfil → Recuperación**. En **¿Olvidaste tu contraseña?** puede usarlo una sola vez junto con su correo. Generar otro invalida el anterior. Tras recuperar el acceso, debe generar un código nuevo. Sin código previo ni correo habilitado, la recuperación automática no está disponible.
