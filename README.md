# Atilen · Frontend

SPA de **Atilen**, la plataforma con la que un club de fútbol de categoría absoluta (amateur, regional y
nacional) se gestiona entero, del vestuario a la taquilla: sus técnicos y sus plantillas, los entrenamientos y las
convocatorias, el acta de cada partido con su vídeo y la nota de cada jugador, la taquilla, los pases entre clubes y la
nota a los árbitros. Sin cuenta, cualquiera consulta las ligas (calendario, clasificación y actas oficiales), el
previsor de resultados y las notas de los árbitros.

- **Club**: vincula sus equipos y nombra a sus técnicos cada temporada con un código de acceso; lleva su licencia y su
  espacio de vídeo, la **taquilla** de sus partidos en casa (también en directo desde la puerta), los **pases** (los da,
  los vende y cobra su saldo), la nota al equipo arbitral de sus partidos y los **cambios de horario** con el rival
  (hasta mandarlos a la federación); consulta todo lo de sus plantillas, sin escribirlo, cada una o todas juntas en la
  agenda del club.
- **Cuerpo técnico**: gestiona la plantilla de su equipo (fichas, lesiones, entrenamientos con sus ejercicios y su
  asistencia, convocatorias), genera un código personal para cada jugador y, tras cada partido, rellena el acta interna
  (minutos, goles, asistencias, tiros, pases, paradas, tarjetas…; la nota se calcula sola), la compara con el **acta
  oficial de la federación** (asturfutbol.es) y puede subir el **vídeo del partido** y pedir su análisis automático, que
  propone datos para el acta.
- **Jugador**: se vincula a su ficha, ve en su panel cuánto aporta a nivel individual, a su equipo y frente al resto de
  la liga, tiene la agenda de su equipo y firma sus convocatorias.
- **Sin club**: jugadores y técnicos también pueden darse de alta con una licencia individual. Con club o sin él, tienen
  sus herramientas propias: el seguimiento de equipos y jugadores y, el técnico, su agenda y su biblioteca de ejercicios.

Lo interno de cada plantilla es privado: alguien de fuera solo ve el acta interna o el vídeo de un partido con un
**pase**, que el club o su cuerpo técnico le manda directamente a su cuenta (sea otro club, un técnico o un jugador) o le
da cuando lo pide desde la app, si la plantilla lo permite.

La API vive en su propio repositorio: [Atilen-Back](https://github.com/diegoesp10/Atilen-Back).

## Stack

- Vue 3.5 (`<script setup>`) + TypeScript estricto (`vue-tsc -b`)
- Vite 8 (Rolldown), con dos complementos propios en `vite.config.ts`: precarga de la fuente y un `.gz` de cada archivo
  de texto del build, que Nginx sirve tal cual
- Tailwind CSS 4 (configuración CSS-first en `src/style.css`)
- Pinia (sesión, temporada, avisos, ajustes, consentimiento…), Vue Router (guardas `requiresAuth`, `guestOnly` y
  `profileOnly`, rutas anidadas para la plantilla) y VueUse
- [Apache ECharts 6](https://echarts.apache.org) con [vue-echarts 8](https://vue-echarts.dev) para los gráficos: solo
  se registran los tipos que se usan (`src/charts/setup.ts`), con un tema por cada tema de la interfaz
  (`src/charts/theme.ts`) y en un chunk aparte que solo se descarga en las páginas con gráficos
- [FullCalendar 7](https://fullcalendar.io) (`@fullcalendar/vue3`, con `temporal-polyfill`) para las agendas (la del
  técnico y la del club), también en su propio chunk
- [Plyr](https://plyr.io) para el reproductor de vídeo, jsPDF para el acta en papel y `qrcode` para el QR del segundo
  factor del administrador
- MediaPipe Tasks Vision (`@mediapipe/tasks-vision`) para recortar en el navegador la foto de la ficha: modelo en
  `public/models` y motor WASM en `public/vendor/mediapipe`, servidos desde la propia web
- Los iconos de Font Awesome 7 (`@fortawesome/free-solid-svg-icons`): `src/icons.ts` lista solo los que se usan y los
  pinta su propio `<Icon icon="chevron-down" />`, sin el núcleo de Font Awesome ni su componente de Vue; y la tipografía
  **Archivo**, también servida desde la propia web (`@fontsource-variable/archivo`)

Solo dependencias con licencia libre para publicar y vender el servicio: MIT o Apache 2.0 (la fuente, OFL 1.1; los
iconos, CC BY 4.0). Nada de pago ni copyleft.

## Diseño

Tema **claro y oscuro** (`src/style.css`): todos los colores son variables CSS (`--t-*`) con un valor por tema, y las
utilidades de Tailwind apuntan a ellas (`@theme inline`), así que las vistas no saben de temas. El tema solo se elige
en los ajustes de cada cuenta (`ThemeSettingsCard`, un `ChoiceToggle` con Claro, Oscuro y «Como el sistema»): en
*Ajustes* el club, el técnico (rueda de su perfil) y el administrador (botón «Ajustes» de `/jobs`), y el jugador en *Mi
perfil*; la cabecera no lleva botón de tema. Se guarda en el dispositivo (`stores/settings.ts`, atributo `data-theme`
en `<html>`, fijado antes de pintar desde `public/theme-init.js` para evitar parpadeos) y, sin elección, es el oscuro.
La escala `slate` es la escala de grises de la interfaz (slate-900 texto principal, slate-500 secundario, slate-200
líneas, slate-50 relleno sutil), `brand-*` es el azul de la marca y `surface`/`line`/`canvas` las superficies. Lo que
tiene significado va siempre por su token y nunca por un tono de Tailwind: estados (`danger`, `warning`, `success`,
`info`, con sus variantes `-strong`, `-soft` y `-line`), resultados (`win`, `draw`, `loss`), lo tuyo (`own`), el titular
(`starter`), `gold` y `scrim`.
`scripts/check-palette.mjs` hace fallar el build si aparece otro tono: los colores de categoría (tipos de ejercicio,
local y visitante…) se justifican allí uno a uno.

Tipografía: **Archivo** (variable) para todo; titulares y etiquetas la estrechan (`font-display`) y las cifras grandes
usan números tabulares (`font-figures`). La letra más pequeña es `text-2xs` (11 px). Hay tres anchos de página:
`max-w-narrow` (formularios y listas de una columna), `max-w-medium` (páginas de dos columnas, como el buscador o el
pago) y `max-w-page` (el marco de todo lo demás: en una pantalla de 2560 px el contenido no pasa de 1536 px). La
cabecera no lleva marco y ocupa todo el ancho. En una pantalla ancha la marca va a la izquierda del todo, la cuenta y
«Salir» a la derecha del todo, y el menú, centrado en la pantalla. Para eso es una rejilla 1fr / auto / 1fr: si el lado
más ancho no cabe en su mitad, el menú se aparta del centro lo justo. El sitio de sobra es para el menú, el nombre de la
marca y el buscador.

La regla es que nada se desborde ni se corte con «…», de 280 a 2560 px de ancho: la cabecera (`AppShell`) mide lo que
cabe con `useFit` y pasa de buscador ancho a lupa y de menú a hamburguesa; las pestañas son `ResponsiveTabs` (se pliegan
en un menú) y las tablas que tienen que caber, `FitBox`. Para elegir: `SearchSelect` es el desplegable con buscador
(grupos y teclado) que sustituye a los `<select>` nativos; `ChoiceToggle`, la opción entre pocas (en fila o en
rejilla); `SearchCombobox`, el buscador que no toca la lista de debajo. Las tablas se ordenan con `useSort` +
`SortHeader` (si `FitBox` las pasa a fichas, con el «Ordenar por» de `SortPicker`) y las listas de jugadores se pueden agrupar por posición (`GroupByPositionToggle`). Iconos de **Font
Awesome** (`src/icons.ts`). Los escudos (`TeamCrest`) van en un círculo claro en listas y fichas; dentro de los eventos
de los calendarios, con `bare`, enteros y sin círculo, sobre el color del evento (la API ya los sirve sin el fondo
blanco pintado). Las cuentas verificadas (las que han aceptado el correo del alta) llevan junto a su nombre
`VerifiedBadge` (`components/clubs`): un sello azul propio con su tic que, al pasar el ratón o al pulsarlo, abre una
tarjeta con «Club verificado», «Técnico verificado» o «Jugador verificado» (`kind`) y desde cuándo lo está
(`verifiedAt` / `clubVerifiedAt` de la API). Los clubes, en el buscador (clubes y equipos), en Equipos, en el título de la
ficha de cada equipo y del panel del club (hueco `title-badge` de `PageHeader`, pegado a la última palabra) y en el
desplegable del alta; jugadores y técnicos, en el buscador, tras el apellido en su ficha (hueco `name-badge` de
`PlayerHeroCard`: ficha pública, perfil interno, «Mi panel» y perfil del técnico), en la plantilla y en el cuerpo técnico
de cada equipo. Dentro de un enlace o de una fila que se pulsa (`in-link`) no es un botón y pulsarlo abre la tarjeta sin
seguir el enlace.

Fondo fijo: `components/backgrounds/GrassField.vue`, una imagen de césped (`public/textures/grass`, generada con IA para
la app; ver su `LICENSE.txt`) que aparece cuando el navegador está ocioso y, en escritorio, se mueve con el viento con
un shader de WebGL 2 escrito a mano (`grassWind.ts`, sin librerías); se queda quieta con «reducir movimiento», en pantallas pequeñas o táctiles, con poca memoria o
sin WebGL 2, se para con una ventana abierta o tras 20 s sin actividad, y con «ahorro de datos» no se carga. Las
pantallas de acceso (`AuthPanel`) llevan la pizarra táctica de `AuthPitchPlay`, una jugada que se dibuja sola en bucle;
lo que ofrece la app está en «Qué incluye» (`AppFeaturesInfo`), en *Darme de alta*. El logotipo (`BrandMark`, el mismo dibujo
que `public/favicon.svg`) es una A dorada cuyo travesaño es un balón, en el punto de saque de un campo azul; animado
(una órbita que gira y el balón que rueda) hace de indicador de carga (`Spinner`, `LoadingBar`) y encabeza las páginas
de error (`ErrorPage`); mientras llegan los datos, `Skeleton` pinta la forma de lo que viene. Lo que se recarga con
datos a la vista se atenúa (`.is-refreshing`) en vez de desaparecer, y `useSmoothSwap` cambia el contenido de una caja
sin que salte: lleva la altura de la anterior a la nueva y termina con un fundido corto (nada de eso con
`prefers-reduced-motion`). Los gráficos tienen un tema de ECharts por cada tema de la interfaz (`charts/theme.ts`).

## Navegación y datos

- **Volver**: toda página que no es principal (`meta.root`) ni de error muestra en el marco un único botón «Volver»
  (`BackButton`): vuelve al estado anterior del historial del router o, si se entró por URL, a donde diga la página
  (`useBackFallback`) o a la ruta padre. Al volver, el scroll espera a que la página llegue a donde estaba.
- **Errores**: `useAsync` lleva a `/error/servidor` cuando la API no responde o falla (5xx) y a la página 404 cuando el
  recurso no existe; las dos (`ErrorPage`) usan el logotipo animado y ofrecen reintentar, volver o ir al inicio. Una
  dirección con un id que no es un GUID va directa al 404. Tras desplegar una versión nueva, una pestaña abierta con la
  anterior se recarga una vez sola.
- **Sesión**: token de acceso corto (15 minutos) y cuenta guardados en el navegador; la sesión se renueva sola con una
  cookie HttpOnly que el código de la web no puede leer (`POST /api/auth/refresh`, solo viaja a `/api/auth`). El
  almacén (`stores/auth.ts`, `renew`) renueva un minuto antes de que caduque, al abrir la web con uno caducado (la
  primera navegación lo espera) y, si hace falta, antes de una petición o tras un 401 (`http.ts` la repite una vez).
  Una sola renovación a la vez en todo el navegador (Web Locks): la pestaña que llega después se queda con el token de
  la que ya renovó. Sin conexión se reintenta; si la API ya no la renueva (caducada, cerrada en otro sitio, otra
  contraseña), la sesión termina y se sale de lo privado. «Mantener la sesión iniciada» (al entrar) la deja 30 días
  sin usarla; sin marcar, se cierra al cerrar el navegador. «Salir» la cierra en el servidor (`/api/auth/logout`).
  Lo guardado por sesión (caché de lecturas, fotos, selección del comparador) va por `auth.sessionKey`, que no cambia
  al renovar. El administrador no renueva. Una sola sesión por navegador (`stores/sessionSync.ts`): la de una cuenta
  o la del administrador, nunca las dos, y las demás pestañas se enteran.
- **Contraseña olvidada**: «¿Has olvidado tu contraseña?» en «Entrar» (y en los ajustes, bajo la contraseña actual)
  lleva a `/recuperar-contrasena`, que pide el enlace (`POST /api/auth/password/forgot`: la respuesta es la misma exista
  o no la cuenta). El enlace del correo abre `/contrasena-nueva#token`: el token va detrás de `#`, así que no llega al
  servidor al abrir la página ni sale en el `Referer`; la página lo saca de la dirección al montarse, comprueba el enlace
  sin gastarlo (`/api/auth/password/reset/check`) y pide la contraseña nueva dos veces con las reglas del alta
  (`PasswordChecklist`). Al guardarla (`/api/auth/password/reset`) la API cierra todas las sesiones de la cuenta: si la de
  este navegador era de esa cuenta, se olvida y se va a «Entrar» con el email escrito y el aviso (en memoria,
  `auth.recoveryEmail` y `auth.passwordReset`, nunca en la dirección ni en el navegador); con otra cuenta dentro, esa sigue.
- **Verificar la cuenta**: al terminar el alta llega al correo un enlace a `/verificar-cuenta#token` (`VerifyAccountView`,
  sin sesión y con el token tratado igual que el de la contraseña): `POST /api/auth/verify` verifica la cuenta y la página
  enseña la insignia con desde cuándo (si la cuenta de este navegador es esa, `auth.setAccount` la marca ya). Mientras
  `account.verifiedAt` sea null, `VerificationBanner` (bajo la cabecera, en `AppShell`) lo recuerda en cada página, con
  el correo de la cuenta (el del token, `tokenEmail`) y «Mandarme otro correo» (`POST /api/auth/verification`, con el
  porqué en la «i»); se puede apartar hasta recargar. En Ajustes (club y técnico) y en los ajustes de «Mi perfil»
  (jugador) la banda no sale: va `AccountVerificationCard`, «Verifica tu cuenta», con el aviso, a qué correo llega y
  «Mandarme el correo»; al volver a la pestaña pide la cuenta otra vez (`refreshAccount`) y, si ya está verificada, se
  va. Verificada, «Cuenta» (o la ficha de «Mi perfil») dice «Verificada desde el…» con la insignia; si no, «Sin verificar».
- **App instalable**: `public/manifest.webmanifest` (iconos en `public/icons/`, que salen del favicon con
  `node scripts/build-icons.mjs` (Chrome sin ventana); el de la pantalla de inicio del iPhone, en `index.html`) y el
  service worker `public/sw.js`, que `utils/serviceWorker.ts` registra cuando la página ya ha cargado (`src/pwa.ts`,
  desde `main.ts`). Solo guarda la página sin conexión (`public/offline.html`) y su escudo: las
  páginas van siempre a la red (con *navigation preload*, sin esperar a que arranque) y la API y `/media` no pasan por
  él. «Instalar la app» sale cuando el navegador lo ofrece (`beforeinstallprompt`: Chrome, Edge y Android); en iPhone,
  «Añadir a pantalla de inicio» de Safari.
- **Notificaciones push**: `stores/push.ts` sabe cómo están en este navegador (sin soporte, sin https, iPhone fuera de
  la pantalla de inicio o con un iOS anterior al 16.4, servidor sin claves, permiso bloqueado, activadas o no), pide el
  permiso al pulsar (Safari solo lo pide así), suscribe con la clave pública de `/api/push/config` y apunta el
  dispositivo en la cuenta. Ningún paso espera sin límite: el servicio push del navegador tiene 30 s (Chrome y Edge
  tardan de 3 a 5), el navegador 10 s y la API 30 s al apuntar el dispositivo; un fallo del servicio push (`AbortError`)
  se reintenta una vez y, si vuelve a fallar, se dice en castellano (con el arreglo de Brave, que lo trae apagado) y el
  original queda en la consola. Si la suscripción llega cuando ya no se espera, se quita. Mientras tanto, `step` dice
  qué se está haciendo (permiso, conectar, guardar o desactivar). Al abrir los ajustes, una suscripción de este
  navegador que la cuenta no tiene se quita; al entrar comprueba de quién es (si era de otra cuenta, la quita) y, si el
  servidor ha cambiado de clave, suscribe de nuevo; «Salir» la quita (`auth.$onAction`, en `pwa.ts`).
  `components/settings/PushSettingsCard.vue` («Notificaciones», en Ajustes y en «Mi perfil» del jugador) lleva el
  interruptor (al pulsarlo pasa a la posición pedida con un anillo girando y una línea dice el paso), la prueba (si su
  servicio ya no conoce la suscripción, se desactivan y lo dice), los tipos de aviso, los dispositivos e «Instalar la
  app». En las pruebas, `test/fakePush.ts` simula el navegador (permiso, service worker y servicio push). El service
  worker pinta cada push (título, texto y enlace del aviso; con `tag`, el mismo aviso sustituye al anterior) y, al
  tocarlo, abre su página: con
  la app abierta se lo pide por `postMessage` y el router navega sin recargar; si no, abre una ventana. `?aviso=` marca
  el aviso como leído y se quita de la dirección. Si el navegador cambia la suscripción por su cuenta
  (`pushsubscriptionchange`), el service worker manda la nueva a `/api/push/renew` sin sesión; en desarrollo, con la API
  en otro puerto, su dirección le llega en `?api=`.
- **Temporada**: la que se está viendo va en la cabecera (`SeasonSwitcher`) y en cada petición (cabecera `X-Season`);
  cambiarla vuelve a montar la página, y una temporada pasada es de solo consulta.
- **Peticiones**: `src/api/http.ts` comparte las lecturas en vuelo, guarda las respuestas por sesión y las revalida por
  detrás, deja que una página adelante (`prefetch`) lo que va a pedir y dice en la barra de carga (`LoadingBar`) qué se
  está cargando («Guardando el acta…»). Una lectura que no acaba en 20 s se corta y cuenta como sin conexión; las
  escrituras no se cortan, porque podrían haberse hecho igual en la API.
- **En directo**: la convocatoria y el cambio de horario (cada 15 s), la compresión de los vídeos y su análisis se ponen al día solos:
  preguntan solo por una huella o por el avance y piden lo entero cuando cambia (`useLivePoll`); con la pestaña oculta
  no preguntan. La taquilla en directo (`useBoxOffice`) pinta cada toque al momento, lo guarda en una cola del
  navegador y lo manda en lotes con su id (los reintentos no cuentan dos veces); sin cobertura, la cola espera y se manda
  sola al volver (también tras recargar), y la huella, cada 5 s, trae lo de las otras puertas. La campanita (`AlertBell`) es de cualquier cuenta y el latido de presencia (`usePresenceHeartbeat`)
  alimenta «Gente en sesión».
- **Buscador**: `SearchPalette` busca ligas, equipos, clubes, jugadores, técnicos, partidos y tus plantillas; se abre
  con Ctrl+F, ⌘F o «/» y tiene su página en `/buscar` (con cuenta).

## Textos legales

La **política de privacidad** (`/privacidad`), las **condiciones de uso** (`/condiciones`) y la **política de cookies**
(`/cookies`) están en `src/views/legal/` sobre `components/legal/LegalPage.vue` (ancho `max-w-medium`; en la tabla de
cookies la finalidad se lleva la mitad y el tipo y la duración parten en líneas); se enlazan desde el pie y el registro
exige aceptar las dos primeras. Los datos del titular (razón social, NIF, domicilio, correos de contacto —`info@`,
`privacidad@` y `soporte@` de atilen.com, alias del buzón del dominio—, alojamiento, pasarela de pago, envío de correos), la fecha de versión (`legalVersion`) y las fuentes de datos con su atribución están en `src/legal/entity.ts`: los
valores entre corchetes son marcadores que hay que rellenar antes de abrir el servicio al público. El catálogo de
cookies sale de la base de datos (se edita en `/jobs`, *Cookies*; publicar una versión nueva vuelve a pedir el
consentimiento) y la política explica cada dato por lo que hace, sin su nombre técnico. `CookieBanner` tiene dos piezas:
el aviso al entrar, una tarjeta flotante sin velo (personalizar, rechazar todo o aceptar todo, que pesan lo mismo; el pie
y la subida de vídeo le dejan sitio con `--cookie-panel-h` mientras está a la vista), y las preferencias, una ventana
(`Modal`) con una fila por categoría y su interruptor (necesarias y preferencias fijas, analítica apagada de salida); lo
que guarda cada categoría va tras su «i». Cerrar la ventana sin elegir vuelve al aviso. Se abre en cualquier momento
desde «Preferencias de cookies» del pie, con el icono del interruptor (`PrivacyChoicesIcon`). La elección vale un año o
hasta que cambie la política, se comparte entre pestañas y, si el navegador manda la señal GPC, la ventana lo avisa. Lo que depende del permiso arranca y se para con `whenAllowed`
(`utils/consentScripts.ts`): la analítica propia (`utils/analytics.ts`) no escucha, no crea ni envía nada sin
consentimiento y nada sale a terceros; un script de terceros se deja en `index.html` como
`<script type="text/plain" data-cookie-category="Analytics" src="…">` y solo se carga con permiso (al retirarlo, se
recarga la página). Los textos están redactados
conforme al RGPD/LOPDGDD para el modelo actual (cuentas de club, cuerpo técnico y jugador, solo de mayores de edad;
datos de fuentes públicas; nota calculada; pases por partido; vídeo y su análisis; lesiones con sus documentos;
notificaciones push) y conviene que los revise un abogado antes de comercializar la aplicación.

## Arranque rápido

Requisitos: Node 20.19+ o 22.12+ (lo que pide Vite 8; la imagen de Docker usa Node 24), pnpm y la API arrancada en
`http://localhost:5080` (ver repo del backend). El lockfile es `pnpm-lock.yaml`, el mismo que instala la imagen.

```bash
pnpm install
```

```bash
pnpm dev
```

La aplicación queda en `http://localhost:5173` (el origen que admite el CORS de la API de desarrollo). Las URL de la
API (`VITE_API_URL`, puerto 5080) y del servicio de vídeo del backend (`VITE_MEDIA_URL`, puerto 5081: subida,
reproducción y descarga de los vídeos, rutas `/media`) se configuran en `.env.development`; `.env.example` documenta
las variables disponibles. En desarrollo, `/login?backendTest=1` quita la validación del navegador en «Entrar» para
probar la del backend.

### Flujos de prueba

Ninguna cuenta ni contraseña de prueba está en este repositorio: las cuentas se crean en *Darme de alta* (`/registro`).

**Club**: *Darme de alta* → «Club», eligiendo el club en el desplegable (`ClubPicker`: sus equipos quedan
vinculados). Si la API pide invitación para la beta, el alta de un club necesita la del administrador (enlace
`/registro?beta=CÓDIGO`, que deja el club elegido). → *Mi club*: «Gestión del club» (Agenda del club, Taquilla, Pases,
Licencias y Nombrar técnicos) y una tarjeta por equipo con su licencia y sus técnicos vigentes («Abrir plantilla» la crea si aún no
la tiene esta temporada) → **«Nombrar a un técnico»** (equipo, nombre, rol y validez; por defecto hasta el final de la
temporada) → **«Crear nombramiento y código»**: aparece el **código de acceso** para entregárselo. Desde
«Nombramientos» se prorroga, acorta o revoca cada uno. El club consulta todo lo de sus plantillas («Tu club ·
consulta») sin escribir en ellas. En *Licencias* (`/licencias`, también `/precios`) contrata la licencia de club, las
de técnico y las ampliaciones del espacio de vídeo (`StoragePacksEditor`; la prueba empieza con el alta del club e
incluye ya el espacio base) y paga en `/pago/:session`: con la pasarela simulada, un
formulario como el de Stripe con sus tarjetas de prueba (no se cobra nada); con Stripe, la vuelta desde su página. En
*Pases* (`/club/pases`): solicitudes de acceso, «Generados» (todos los pases de sus equipos, con quién los dio y si se
han canjeado), «Generar un pase», precios, ventas y cobros (el saldo se pide con «Cobrar»; sin la cuenta de cobro del
club activa, los pases solo pueden ser gratis). En *Espacio de vídeo* (`/club/espacio`, desde la tarjeta de la licencia
de *Mi club*): la barra de lo ocupado (`StorageMeter`, GB de 1000 MB con `formatStorage`, como los cuenta la API; ámbar
desde el 80 %, con `storageLevel` de `plans.ts`, el mismo umbral con el que la API avisa al club en la campanita con
`VideoStorageLow`, y rojo lleno), el aviso «Queda poco espacio de vídeo» («casi lleno» desde el 95 %) mientras dure, lo
que ocupa cada equipo y cada partido (tablas ordenables con `useSort` y `FitBox`, «Ver» abre el vídeo en el acta), las
subidas en curso, «Comprobar en el almacén» y el mismo editor de ampliaciones, que no baja de lo que ocupan los vídeos
(el «−» se para ahí y dice por qué); los vídeos los borra el cuerpo técnico.
Al subir un vídeo, `VideoUploader` pide lo que le queda al club y no deja empezar uno que no cabe (la barra de `VideoFileCheck` pinta lo ocupado, lo que ocupará el vídeo y lo que quedará). Con lo que admite el partido ya subido (el completo o las dos partes, que no se mezclan), en lugar del formulario sale un aviso de que hay que eliminar antes el que hay. En *Taquilla* (`/club/taquilla`, pide la licencia del club
vigente): solo los partidos en casa, en un calendario de la temporada con el de hoy recuadrado y el elegido arriba.
Debajo, el resumen sigue al partido elegido (en la tabla o en el calendario): solo sus cifras (sin entrada, personas,
entradas y recaudación), con la media de la temporada debajo para comparar; sin apuntar, «—» y por qué, nunca un 0.
Sin partido elegido (o con «Ver la temporada»), lo que va de temporada en los partidos apuntados, por partido o en total
(`ChoiceToggle` «Media por partido / Total»). El
día del partido, «Iniciar la recaudación» (tipos de entrada y precios) lleva a la **taquilla en directo**
(`/club/taquilla/:matchId`): un botón grande por tipo de entrada y otro «Sin entrada» (cada toque, una persona),
«Deshacer» siempre abajo, personas y recaudado a la vista y «Cerrar la taquilla». «Enlace para la puerta» saca un
enlace con QR (`/taquilla/:token`) para quien cobra sin cuenta: la misma pantalla, solo de ese partido. Cerrada, se
corrige a mano (por ejemplo, con lo contado en papel). «Exportar» abre `ExportAttendanceModal` para elegir un partido,
varios (con casillas) o toda la temporada, y baja el CSV con el nombre que pone la API. «Añadir partido» (siempre en la cabecera, y en
el aviso si no hay ninguno) abre `OwnMatchModal`: un partido propio que no trae la liga (Amistoso, Copa, Torneo u Otro
con `ChoiceToggle`, equipo si hay varios, rival o nombre, día, hora y campo), que sale en el calendario y en la tabla
con su tipo y lleva su taquilla igual; «Editar el partido» lo cambia o lo borra con su taquilla, nunca con ella abierta
(`ownMatch.ts`: sin rival, el partido va por su nombre). Para probar el directo hace falta un partido en casa ese día:
basta con añadir un amistoso para hoy. En *Agenda* (`/club/agenda`): los
entrenamientos y partidos de todas sus plantillas en un solo calendario, cada uno con el escudo de su equipo (el del
club si no tiene; el filial que comparte escudo, con su letra al lado: «B»), filtro por equipo y «Lo próximo»; en el
mes salen todos los de cada día (la fila crece, sin «+N más»), y a
la misma hora, en el orden de «Lo próximo». Es la única agenda del club, con lo que antes tenía la pestaña de cada
plantilla: el entrenamiento se abre ahí mismo (`TrainingSessionModal`, en solo lectura; `?sesion=` lo abre al entrar)
y el partido, en su convocatoria; con un equipo elegido (`?plantilla=`, o el único), también su biblioteca de
ejercicios. Arriba, dos pestañas (`ResponsiveTabs`): *Calendario* y *Asistencia* (`?tab=asistencia`), con la asistencia
a los entrenamientos (`TrainingAttendancePanel`) de un equipo: el elegido o, sin elegir, el primero (ahí el filtro no
tiene «Todos»); se pide solo al abrir la pestaña, y el equipo elegido pasa de una pestaña a la otra. También pide la
licencia del club vigente. En la ficha de cada equipo suyo corrige la
plantilla publicada (`ClubRosterEditor`) y apunta las medidas del terreno de juego (`TeamPitchEditor`, que usa el
analizador de vídeo); el escudo se cambia en *Ajustes* y es el que se ve en la cabecera en lugar del icono del perfil
(entero, sin círculo: `CrestImage`; también en el pie del menú del móvil; sin escudo, el icono).

**Cuerpo técnico**: *Darme de alta* → «Cuerpo técnico» → «Con código de mi club» y el código de acceso (con la cuenta
ya creada, en `/codigo-acceso`) → *Mis plantillas* → la plantilla, con cuatro pestañas (su agenda, con los
entrenamientos y los jugadores a prueba, y la asistencia, en su pestaña, están en la *Agenda* del menú: ver
*Herramientas propias*):

- *Plantilla*: fichas («Importar fichas de la federación» trae las que publica a través de futbolasturiano.es;
  «Añadir jugador» crea una a mano, con su posición), cuerpo técnico, lesiones, visibilidad («Privada» o «Abierta a
  solicitudes» de pases) y número de convocados. Junto a cada jugador, «Generar código» o «Enlace de alta»
  (`/registro?invite=…`, con el código ya puesto); el que se va pasa a «De baja» y se puede reincorporar.
- *Partidos y actas*: cada partido con el estado de su acta.
- *Estadísticas*: gráficos del equipo (resultados y puntos, nota media por partido, reparto de goles, minutos y ranking
  de nota) y tabla ordenable; cada nombre abre la ficha del jugador con su nota partido a partido, el desglose de la
  nota y su radar por 90'; desde ella, **«En la liga»** (`/plantillas/:squadId/jugadores/:id/liga`). Encima,
  **«Datos del equipo»** (`TeamSeasonStats`, también en la previa): barras frente a la media de sus rivales o, con
  «Comparar con», frente a un rival con datos, de uno en uno, con «Media / Ida / Vuelta». La media contra un rival la
  calcula `utils/teamStats.ts` como la API; la ida y la vuelta vienen de la API (`leg`), con el calendario entero.
- *Comparador*: hasta 4 jugadores (radar superpuesto, cara a cara, nota por partido y acciones por 90').
- **En la liga** (`SquadPlayerLeagueView`): el jugador frente a los de su puesto en toda la liga (de su plantilla y de
  las abiertas a solicitudes, con 90' o más en las actas internas, de donde salen sus cifras): las cifras de su puesto
  por 90', el acierto en el pase, la nota y los minutos, cada una con su percentil, su puesto («2.º de 14»), la media y
  el mejor, y un radar de percentiles. «Comparar como» lo mide con otro puesto. «Uno a uno» superpone hasta 3 jugadores: sus compañeros de puesto y, de las plantillas
  abiertas a solicitudes, los que han hecho público su perfil (del resto solo cuentan las medias).

Cada partido (`/plantillas/:squadId/partidos/:matchId`) tiene sus pestañas: **«Acta del partido»** (la oficial),
**«Convocatoria»** (convocados, cita, envío y respuestas; se pone al día sola y lleva candado en cuanto empieza el
partido) y **«Previa»** (la que se abre antes del partido: probabilidades con sus razones, forma de los dos equipos y
jugadores en forma del rival). Cuando ya se ha jugado, además:

- **«Acta interna»**: marcar quién jugó, rellenar sus líneas y **«Guardar acta»** (la nota de cada jugador se calcula
  sola; el dorsal es el del acta oficial y no se escribe a mano). Con el acta oficial cerrada y la interna aún vacía,
  llega **precargada** con lo de la federación (quién jugó, titular, minutos, goles, tarjetas y roja) y lo cambiado se
  marca hasta guardar; con líneas ya apuntadas, **«Completar con el acta oficial»** lo trae a lo que falte, y un aviso
  dice quién sale en la oficial sin ficha (y quién se ha marcado como jugado sin estar en ella). «Acta en papel» da un
  PDF para apuntar en directo. La
  sección **«Del vídeo»** (`VideoProposalPanel`): «Analizar el vídeo» (en segundo plano), estado y calidad del
  análisis, cuál de los dos equipos es el tuyo, los datos del equipo propuestos frente a los del acta con una casilla
  cada uno, los jugadores seguidos con su recorte para asignarlos a una ficha, «Ver en el vídeo» cada acción en su
  segundo, «Completar con el acta oficial» (si está cerrada) y **«Volcar al acta»** (doble confirmación si cambia algo
  ya apuntado).
- **«Comparador»**: acta interna frente a la oficial, con las discrepancias marcadas y las líneas oficiales sin ficha.
- **«Vídeo»**: al elegir el archivo, `readVideoFileInfo` (`utils/videoFileInfo.ts`) lo lee en el navegador sin
  mandarlo (contenedor por su firma; del MP4, códec, resolución, fps y duración de la caja `moov`, saltando de caja en caja
  por sus cabeceras; lo demás y si se reproduce, de un `<video preload="metadata">`) y `VideoFileCheck` dice «Apto»,
  «Apto, con avisos» o «No apto» con cada requisito de `videoChecks.ts` (obligatorios: formato MP4/WebM, H.264 o un WebM
  que se reproduce, hasta 20 GB y que quepa en el espacio del club; recomendados: 1080p en horizontal y una duración que
  cuadre con «Qué subes»). La subida por trozos vive en el almacén `videoUpload` (no en la página) y se ve en `UploadDock`,
  el panel flotante de `AppShell`, en cualquier página hasta que termina o se cancela (pausa, reanudar, cancelar; al
  terminar, «Ver el vídeo» y «Generar un pase»); en el móvil va a lo ancho y sube el aviso de carga con
  `--upload-dock-offset`. Si se cierra la pestaña, se continúa eligiendo el mismo archivo. El servicio de vídeo prueba si comprimirlo
  lo aligera y solo entonces lo comprime: la tarjeta lee la fase del avance («Preparando la compresión» en 0,
  «Comprimiendo · N % · quedan…» con lo que queda calculado en `MatchVideos` por el avance que va viendo, y «Guardando el
  comprimido» en 100);
  «Analizar el vídeo» lleva a «Del vídeo» y «Generar un pase», a «Pases». La API solo admite análisis donde tiene
  `Analysis:Enabled` (hoy, Development y FakeDatos). Cada vídeo dice cuántas personas distintas lo han visto («N
  visualizaciones», a todos los que pueden verlo): `VideoPlayer` emite `watched` cuando lleva 10 s de vídeo avanzando
  reproduciéndose (los saltos no cuentan) y la lista lo apunta con el mismo ticket (`api.videos.recordView`, también desde
  «Ver en el vídeo»); un fallo ahí no se enseña. Quien lo subió y el club del equipo (`canSeeViewers`) tienen «Quién lo
  ha visto» (`VideoViewersModal`: persona, primera y última vez y veces, ordenable y en bloques si no cabe). El
  reproductor lleva los botones de ±10 s de Plyr y, como en las apps de vídeo, doble clic (o dos toques, que se miden a
  mano porque no todos los móviles mandan el doble clic) en el tercio izquierdo o derecho salta 10 s; en el centro, la
  pantalla completa de Plyr. Con poco ancho, consultas de contenedor quitan los ±10 s, la ventana flotante y el volumen y,
  por debajo de 260 px, el tiempo y la velocidad. Las explicaciones de la tarjeta y del subidor van en `InfoTip` (botón
  «i» que las enseña al pasar el ratón o al pulsarlo, en `<body>` y dentro de la pantalla), no en la página.
- **«Pases»**: quién de fuera ve el acta interna o el vídeo de este partido. **«Árbitros»**: la nota al equipo arbitral.
- **«Cambio de horario»** (`?tab=horario`, `components/reschedules/RescheduleChannel.vue`): antes del partido (o con él
  aplazado), para el club y el cuerpo técnico de los dos equipos (el administrador solo mira; los jugadores no la ven).
  Sin solicitud, «Pedir un cambio de horario» abre `RescheduleProposalForm` (fecha, hora y motivo opcional). Abierta, la
  propuesta que está sobre la mesa arriba («Te toca contestar» en ámbar) con «Aceptar», «Proponer otra» y
  «Rechazar» o «Retirar la solicitud» (los tres con `confirmDialog`), y debajo la conversación como un chat
  (`RescheduleConversation`: lo tuyo a la derecha, lo del rival a la izquierda y lo que pasa solo en el centro) con el
  cuadro para escribir. Con acuerdo (al aceptar, la API lo manda sola a la federación si su ámbito tiene correo):
  «Enviar a la federación» (si entonces no pudo salir), «Descargar el acuerdo» (PDF con jsPDF, `utils/rescheduleAgreement.ts`, con hueco para la firma y el sello de cada club), «Ya lo hemos presentado»
  y «Anular el acuerdo». Se pone al día cada 15 s con la huella (`useLivePoll`). La fecha del partido no se toca: la
  solicitud pasa sola a «Aplicado» cuando el calendario de la liga publica la hora acordada. La página del partido la
  pide al abrirse para avisar en cualquier pestaña («X quiere cambiar el horario» con «Contestar») y marcar la pestaña;
  «Partidos y actas» lleva el distintivo en cada partido y el panel del club y del técnico, la tarjeta
  `ReschedulesDashboardCard` (`/api/reschedules/mine`). En la administración, la pestaña «Federación»
  (`FederationContactsPanel`) pone el correo de la federación de cada ámbito.

**Acta sin cerrar por el árbitro**: mientras la federación tiene publicadas las alineaciones pero el árbitro aún no ha
cerrado el acta (sin goles, cambios ni tarjetas), la app lo marca con un reloj de arena (`SheetOpenBadge`; los textos, en
`components/sheet/sheetOpen.ts`): en la cabecera de la página del partido y del acta interna (y en su pestaña «Acta del
partido»), en el acta pública (con cuándo se miró por última vez y desde cuándo la vuelve a mirar la app, cada 6 horas),
en la jornada de la liga, en los partidos del equipo y de la plantilla, en la agenda y el calendario, en el comparador
y en «Del vídeo» y el acta interna (aún no se pueden completar con ella). La marca se quita sola en cuanto se cierra: el
acta pública vuelve a leer la copia guardada a la hora en que toca mirarla y, desde entonces, cada 2 minutos (nunca
fuerza una descarga). En `/jobs` → «Descargas en directo», esas actas salen «Sin cerrar» con la última consulta y la
próxima, y la tarjeta de las actas enseña lo último de la pasada en segundo plano (las que siguen sin cerrar y las que
el árbitro acaba de cerrar).

**Jugador**: el cuerpo técnico genera el código personal de su ficha (o le pasa el «Enlace de alta») → *Darme de alta*
→ «Jugador» → «Con código de mi club» y el código: aparece la única ficha que autoriza → **«Crear mi cuenta y vincular
mi ficha»** (la cuenta se crea con el nombre de la ficha y el código solo vale una vez) → *Mi panel*: su próxima
convocatoria de partido y, aparte, sus próximos entrenamientos, su temporada, sus dorsales, su aporte al equipo, frente a la liga (y «Compárate con los de
tu puesto», que abre *En la liga*), sus gráficos, sus sugerencias al acta y sus últimas actas. *Mi plantilla* y *Partidos* muestran la plantilla y las actas de su equipo.
*Agenda* (`/mi-agenda`, `PlayerAgendaLayoutView`) es la de su plantilla, la única que tiene (la plantilla ya no tiene
pestaña «Agenda»), con dos pestañas (`ResponsiveTabs`):

- *Calendario* (`/mi-agenda`, `PlayerAgendaView` con `components/trainings/SquadAgendaBoard`): el calendario
  (`TrainingCalendar`: Mes, Semana, Día y Lista) con los entrenamientos y partidos de `GET /api/squads/{id}/agenda`,
  «Lo próximo» al lado (`AgendaList`, con «Has confirmado» en los que ya ha dicho que va), el entrenamiento abierto ahí
  mismo (`TrainingSessionModal`: sus ejercicios, su asistencia con «Voy» / «No podré ir» con motivo / «Al final sí voy»
  y, de sus compañeros, solo el resumen sin nombres de `TrainingAttendanceSummary`; `?sesion=` lo abre al entrar, como
  llegan los avisos de entrenamiento y los enlaces de *Mi panel*), el partido en su convocatoria, para firmarla, y la
  biblioteca de la plantilla en solo lectura.
- *Mis convocatorias* (`/mi-agenda/convocatorias`, `MyCallUpsView`), solo de partidos: las que tiene que firmar (o, si
  no va, darse por enterado), con la cita y las notas, y las de los partidos ya jugados, plegadas. La pestaña cuenta las
  que faltan por contestar (`composables/usePlayerCallUps`: la agenda y la pestaña leen las mismas, así que al firmar
  el número cambia a la vez). Los entrenamientos no están aquí: no son convocatorias ni se firman. Hasta el 05-12-2026
  era una entrada propia de la cabecera; `/mis-convocatorias` (la de los avisos de antes) lleva a esta pestaña, y las
  demás cuentas que abren cualquiera de las dos van a su propia agenda.

En *Mi perfil*
(icono de la cabecera): foto (asistente con recorte automático y editor a mano, todo en el navegador), quién ve su
perfil, ajustes y desvincularse. Una cuenta de jugador sin plantilla se vincula luego en `/invitacion` («Vincular mi
ficha»).

**Sin club**: *Darme de alta* → «Jugador» o «Cuerpo técnico» → «Sin club, por mi cuenta» (`/registro?sinclub=1` lo deja
elegido): sin código; el jugador da su nombre y su posición, el técnico su nombre, y la cuenta empieza con un mes de
prueba de su licencia individual, con el precio a la vista antes de crearla (**«Crear mi cuenta sin club»**). Una banda
bajo la cabecera (`LicenseBanner`) avisa cuando la prueba está a punto de acabar o la licencia ha caducado; al técnico
sin club, el menú le lleva a *Mi panel*. La licencia individual se contrata en *Licencias* (`IndividualLicenseSection`),
por meses o por años, y allí se ve también si ya la cubre la del club, con la opción de cancelar la individual que siga
renovándose (sin sesión, esa página enseña los dos precios y lleva al alta sin club).

**Herramientas propias** (jugador y técnico, con club o sin él; en el menú). El jugador tiene *Seguimiento*
(`/seguimiento`: «Seguir» en la ficha de un equipo o de un jugador, con sus próximos partidos, sus números según las
actas oficiales y una nota que solo ve quien la escribe). El técnico tiene **Agenda** (`/agenda`, `AgendaLayoutView`),
con tres pestañas (`ResponsiveTabs`) y, si es del cuerpo técnico de alguna plantilla, una cuarta, *Asistencia*:

- *Calendario* (`/agenda`, `AgendaView` + `components/personal/AgendaCalendar`), la única agenda del técnico: Mes,
  Semana, Día y Lista (la vista se recuerda en `tt.calendar.view`, la misma que en la agenda del club) con sus
  **sesiones propias** (con sus ejercicios, sin jugadores ni asistencia) y, si forma parte del cuerpo técnico de alguna
  plantilla, también **sus partidos y sus entrenamientos**: lo que da `GET /api/squads/{id}/agenda` de cada una, junto
  con `GET /api/coaches/me/planner`. Se pide de una vez la ventana del mes de hoy y de «Lo próximo» y, al salir de
  ella, el tramo que se ve (`components/personal/agenda.ts` junta y ordena). Cada cosa con su aspecto: el partido
  relleno y con balón (el jugado, del color de su resultado y, con el acta oficial sin cerrar, el reloj de arena; el
  que está por jugar, con la convocatoria y los no disponibles), el entrenamiento con el fondo del color de su tipo y la
  sesión propia en blanco con la franja de su tipo y un lápiz; con varias plantillas, cada partido y entrenamiento lleva
  el escudo de su equipo (el filial que comparte escudo, con su letra), y la leyenda lo explica. Es también la agenda de
  cada plantilla, con lo que antes era su pestaña: con varias, `ChoiceToggle` elige «Todas» o una (`?plantilla=`); al
  lado, «Lo próximo» (`AgendaList`: lo último realizado y lo que viene, de dos semanas atrás a cinco por delante); con
  una plantilla elegida (o la única), su biblioteca (`ExerciseLibraryModal`) y los jugadores a prueba
  (`TrialPlayersModal`); la asistencia va en su pestaña, no debajo. Lo de cada plantilla (su ficha, su
  biblioteca y los de prueba) se pide una vez y se guarda en `components/trainings/squadDesks.ts`, el mismo que usa la
  agenda del club. La sesión propia se
  abre en su ventana (`PlannedSessionModal`); el entrenamiento, aquí mismo (`TrainingSessionModal`, con la lista para
  pasar lista, el doble check de quien ha contestado desde la app y el resumen de `TrainingAttendanceSummary`;
  `?sesion=` lo abre al entrar), y el partido, en su página (antes de jugarse, en la convocatoria). Dos botones crean
  cosas distintas:
  «Nueva sesión propia» (`PlannedSession`, `POST /api/coaches/me/planner`: solo del técnico, sin jugadores) y, con
  plantillas, «Nuevo entrenamiento» (`TrainingSession`, `POST /api/squads/{id}/trainings`: citación y lista), que es
  entonces el principal; el «i» de al lado explica la diferencia. Al pulsar un hueco, con plantillas,
  `AgendaPlanChooser` pregunta si es una sesión propia o un entrenamiento de qué plantilla (`TrainingPlanModal` con la
  biblioteca de esa plantilla; «Nuevo entrenamiento» va directo a la plantilla elegida); sin plantillas (cuenta sin
  club), solo lo suyo y «Nueva sesión propia» pasa a ser el principal.
- *Asistencia* (`/agenda/asistencia`, `AgendaAttendanceView`), solo con plantillas: la asistencia a los entrenamientos
  (`TrainingAttendancePanel`) de una plantilla, la de `?plantilla=` (la elegida en el calendario: las pestañas
  *Calendario* y *Asistencia* se la pasan) o, sin elegir, la primera; con varias, `ChoiceToggle` elige otra (sin
  «Todas»). Se pide al abrir la pestaña y cada vez sale al día.
- *Biblioteca* (`/agenda/biblioteca`, `MyLibraryView`): sus ejercicios, que puede copiar a la biblioteca de su
  plantilla o traerse los de ella.
- *Seguimiento* (`/agenda/seguimiento`, el mismo `FollowsView` con `embedded`).

Las direcciones de antes siguen valiendo: `/planificacion` y `/biblioteca` redirigen a la Agenda, y `/seguimiento`, con
cuenta de técnico, a su pestaña; `/agenda` y `/mi-agenda` llevan a la agenda de quien entra (la del técnico, la del
club o la del jugador). La antigua pestaña de la plantilla (`/plantillas/:squadId/agenda`, también
`/entrenamientos`, con o sin `?sesion=`), a la que siguen llevando los avisos de la API, lleva al técnico de esa
plantilla a su Agenda con ella elegida, al club a la suya y al jugador de esa plantilla a la suya (`router/squadAgenda.ts`,
que usa también `SquadAccessCard`); a cualquier otro, a la plantilla. El administrador, que no tiene agenda propia, la
consulta en esa misma dirección (`SquadAgendaView` con `SquadAgendaBoard`, en solo lectura: calendario, «Lo próximo»,
cada entrenamiento con sus ejercicios, la convocatoria de cada partido y la biblioteca), a la que lleva el botón
«Agenda» de la cabecera de la plantilla, que solo ve él. Además, el técnico ve la previa en la página de cualquier partido que no sea de su
equipo. Sin una licencia que le cubra, cada herramienta dice lo que falta y dónde contratarla (`OwnToolsLocked`); lo
guardado se conserva.

**Sin cuenta**: *Liga*, con la **jornada en curso** (o la próxima) de la liga elegida y navegación al resto, la
clasificación con las plazas reales de ascenso y descenso y el previsor de resultados (`/liga?vista=previsor`);
*Equipos*, por ámbito y liga, y la ficha de cada uno (próximo partido, resultados, calendario, plantilla publicada,
cuerpo técnico de las actas y dorsales usados); la página de cada partido, con el acta oficial, el equipo arbitral y las
notas que le ponen los equipos; *Árbitros*, por categoría y función; *Licencias* y los textos legales. Con cualquier
cuenta, además: el buscador, la ficha de cada jugador con sus actas oficiales y el perfil de cada técnico. Lo interno de
otra plantilla solo se ve con un pase de su club (`/pase/CÓDIGO`, que dice quién lo da: el club o, a la cuenta a la que
se lo mandó, el técnico con su club, con `passGiver`), que se le puede pedir desde el partido si su plantilla está
«Abierta a solicitudes». *Mis pases* (`/mis-pases`, cada pestaña con `?tab=`) lo reúne todo:
«Canjeados», «Por canjear» (los pases de sus solicitudes aprobadas y los que le han mandado, con quién se lo mandó),
«Solicitudes» y, el cuerpo técnico, «Generados» (los que ha dado, si se han canjeado, quién y cuándo) y «Generar un
pase» (`PassGenerator`: elige plantilla y partido y debajo sale el mismo `MatchPassesPanel` de la pestaña «Pases» del
acta interna; plantilla y partido van en la dirección; al cambiar de partido el panel no se vuelve a montar: lo
anterior queda atenuado y sin poder tocarse hasta que llega lo nuevo, que entra con `useSmoothSwap`). Solo se revocan
los pases que siguen sin canjear (`revocable`): uno canjeado, aunque fuera gratis, ya no. Al generar, «Mandarlo a una cuenta» (`PassRecipientPicker`)
pregunta al servidor mientras se escribe (`GET /api/squads/{id}/pass-recipients`, desde 2 letras y tras 250 ms; una
respuesta que llega tarde no pisa la lista) y lo escrito no va a la analítica (sin `trackSearch` y con `data-no-track`,
porque son nombres de personas). El pase mandado sale como «Mandado» en los generados y al destinatario le llega un
aviso (`PassReceived`) que lleva a «Por canjear».

**Administración**: `/jobs` (también `/cargatrabajo`), sin enlace en el menú. Entra con el usuario del administrador
(ver el README del backend) y, en Pilot y Production, con el código de 6 cifras de una app de autenticación (la primera
vez, con su QR). Pestañas: Trabajos y scrapeos, Descargas en directo, Gente en sesión, Licencias y cobros, Histórico de
pases, Vídeos, Clubes e invitaciones (las invitaciones de la beta y «Clubes verificados», `ClubVerificationsPanel`,
desde cuándo está verificado cada club y, al que no lo está, «Reenviar el correo» para que lo acepte), Moderación, Uso de la web, Cookies, Lesiones (tipos y sitios del cuerpo), Federación y Correo. Junto
a «Actualizar» y «Salir», «Ajustes» lleva a `/ajustes`, donde el administrador elige el tema.
«Correo» (`EmailAdminPanel`, 05-12-2026) enseña cómo está el envío en ese entorno (`GET /api/admin/email`: «Salen
todos», «Pruebas» con la lista de direcciones a las que sí salen, «No sale ninguno» o «Sin configurar» con el porqué;
servidor, remitente, a dónde van las respuestas y si el buzón está puesto, nunca su contraseña) y «Probar el envío»
(`POST /api/admin/email/test`), que manda en el momento un ejemplo de cada correo de la app a la dirección elegida
(«Prueba ·» en el asunto, enlaces que no valen) y dice de cada uno si el servidor lo aceptó, si se quedó en la carpeta
o por qué no salió.
«Vídeos» (`VideosAdminPanel`, 02-12-2026) habla con el servicio de vídeo (`/media/admin/videos`): dónde se guardan
(siempre Cloudflare R2: el bucket y la carpeta del entorno), totales (vídeos, lo que ocupan y las subidas a medias), la tabla de todos los vídeos con club, quién lo subió, estado, tamaño, vistas y
archivo (filtros por club y estado, ordenable, apilada en móvil con `FitBox`), «Ver» en una ventana con el reproductor
(ticket propio del administrador, no cuenta como visualización) y «Revisión del almacén», que lista los archivos sin
vídeo y los vídeos sin archivo y borra los sobrantes de más de 24 h tras confirmarlo. Su sesión dura
lo que la pestaña y nunca convive con la de una cuenta; sin cuenta abierta, con ella se recorre toda la web en solo
lectura (banda «Modo administrador»).

**Contraseña olvidada**: «Entrar» → «¿Has olvidado tu contraseña?» → el email de la cuenta. En desarrollo y en
FakeDatos solo salen de verdad (por el SMTP de Zoho, con el buzón puesto en el `.env`) los correos a `@atilen.com`;
los demás, como los de las cuentas inventadas, quedan como `.eml` en la carpeta que dice el README del backend
(*Correo*). Su enlace abre «Contraseña nueva» (`/contrasena-nueva#…`) y, tras guardarla, «Entrar» con el aviso. Lo mismo el correo para
verificar la cuenta que llega al darse de alta (o con «Mandarme otro correo»): su enlace abre `/verificar-cuenta#…`. Las
cuentas inventadas de FakeDatos ya están verificadas.

**Notificaciones**: Ajustes (el jugador, «Mi perfil») → «Notificaciones» → activarlas (el navegador pide permiso) →
«Mandar una de prueba». Para un aviso de verdad, con el jugador suscrito en un navegador, enviar su convocatoria desde la
cuenta del técnico en otro navegador o perfil. Solo funcionan en un contexto seguro: `http://127.0.0.1:8180` o
`localhost` en el propio equipo y https desde cualquier otro (un túnel); en iPhone, además, con la web añadida a la
pantalla de inicio. Las claves VAPID las pone el `Start-Docker.ps1` del backend.

**FakeDatos**: `.\Start-Docker.ps1 -Environment FakeDatos` (o la API con su perfil `FakeDatos` y `pnpm dev`) trabaja
sobre la base `atilen_DatosFake`, con clubes, plantillas y actas internas inventados y sin segundo factor del
administrador: el sitio para probar estos flujos sin tocar datos de nadie.

## Scripts

| Script | Qué hace |
|---|---|
| `pnpm dev` | Servidor de desarrollo con HMR |
| `pnpm build` | Comprobación de la paleta (`scripts/check-palette.mjs`), type-check (`vue-tsc -b`) y build de producción en `dist/`, con un `.gz` de cada archivo de texto. Las librerías pesadas van en chunks propios y estables (`vite.config.ts` → `codeSplitting.groups`): `vue` (con `vue-router` y `pinia`), `echarts` (solo en las páginas con gráficos) y `fullcalendar` (la agenda) |
| `pnpm preview` | Sirve el build de producción |
| `pnpm typecheck` | Solo type-check |
| `pnpm lint:colors` | Solo la comprobación de la paleta: falla con un tono de Tailwind sin token ni justificación |
| `pnpm test` | Tests unitarios y de componentes (Vitest), en modo vigilancia; `pnpm test run`, una sola pasada, y con `CI=true` (la CI), una pasada con cobertura |
| `pnpm test:coverage` | Una pasada con cobertura: resumen en la consola e informe en `coverage/` (HTML y `lcov.info`) |
| `pnpm test:e2e` | Tests de punta a punta (Playwright) contra el build servido, con la API simulada |

## Tests

**Unitarios y de componentes** (Vitest + Vue Test Utils + happy-dom): junto al código, en `src/**/__tests__/*.spec.ts`.
`src/test/setup.ts` deja cada test limpio (Pinia nuevo, almacenamiento vacío y `fetch` que falla: ningún test sale a
la red) y `src/test/factories.ts` fabrica los datos de la API (equipos, partidos, sesiones con su token...). La API
se simula con `vi.spyOn(api.recurso, 'funcion')`, y los reintentos y esperas con `vi.useFakeTimers()`. La zona horaria
es la de Madrid (`vitest.config.ts`), para que las fechas salgan igual en cualquier máquina. Cubren la capa de
llamadas (`api/http.ts`, `api/videoUpload.ts`), los stores, las guardas del router y lo más delicado de actas,
convocatorias, entrenamientos, vídeos y taquilla. El type-check de `pnpm build` incluye los tests
(`tsconfig.vitest.json`).

**De punta a punta** (Playwright), en `e2e/`: `pnpm test:e2e` hace el build con `--mode e2e` (`.env.e2e`: la API en
`api.e2e.test`, un dominio que no existe) en `dist-e2e/`, lo sirve en el puerto 4173 y abre Chromium de escritorio y
de móvil. Cada test dice qué responde la API (`e2e/support/mockApi.ts`), así que no hace falta el backend ni una base
de datos, y comprueba lo que la web le manda. La primera vez hay que instalar el navegador:
`pnpm exec playwright install chromium` (en Linux, con `--with-deps`). Con `E2E_BASE_URL` se prueba contra una web
ya servida (construida también con `--mode e2e`). Si algo falla, la traza y la captura quedan en `test-results/` (y el informe, en CI, en
`playwright-report/`).

## Docker

La web se sirve con Nginx en un contenedor (`atilen-web`) que reenvía `/api` a la API y `/media` al servicio de
vídeo ([Atilen-Back](https://github.com/diegoesp10/Atilen-Back), contenedores `api` y `videos`) por la red
`atilen-net`: web, API y servicio de vídeo comparten origen, así que la imagen se construye con `VITE_API_URL` y
`VITE_MEDIA_URL` vacíos (con Node 24 y `pnpm install --frozen-lockfile`; los `.env` no entran en la imagen). Con Docker
Desktop en modo Linux:

```powershell
.\Start-Docker.ps1                            # web + API de desarrollo en http://127.0.0.1:8180 (/jobs: administración)
.\Start-Docker.ps1 -Environment FakeDatos     # web + API con datos inventados
.\Start-Docker.ps1 -Environment Pilot         # web + API del piloto con clubes
.\Start-Docker.ps1 -Environment Production    # web + API de publicación (secretos en .env.production del backend)
.\Start-Docker.ps1 -SkipBuild                 # reutiliza las imágenes
.\Start-Docker.ps1 -Environment FakeDatos -Red  # además abierta a la red local, para el móvil (p. ej. la taquilla)
```

Si la API no está en marcha, el script la arranca antes con el `Start-Docker.ps1` del backend y en el mismo entorno
(carpeta `..\backend`, o la que diga `-BackendPath`). Si ya hay una API en marcha de otro entorno, solo avisa: la web
habla con esa, y para cambiarla hay que lanzar el script del backend. La imagen de la web es la misma en todos los
entornos; lo que cambia es la API (ver el README del backend). `TT_WEB_PORT` cambia el puerto (8180 por defecto).

**Desde el móvil en la misma red** (la puerta de la taquilla, un pase, una invitación): `-Red` hace que la web escuche
también en la red local (`TT_WEB_BIND=0.0.0.0`; sin `-Red` vuelve a solo `127.0.0.1`) y el script dice su dirección,
p. ej. `http://192.168.1.20:8180`. Los enlaces y los QR se arman con la dirección con la que se abre la web, así que en
el ordenador también hay que entrar por esa (y volver a iniciar sesión: la sesión va por dirección). El cortafuegos de
Windows ya deja pasar a Docker Desktop; si el móvil no llega, mira que la Wi-Fi no aísle a sus clientes. Sin https la
página no es un contexto seguro: no hay notificaciones, ni copiar al portapapeles, ni pantalla siempre encendida en la
puerta (la taquilla genera sus identificadores sin `crypto.randomUUID`). Para todo eso, o desde fuera de casa, un túnel
con https como el del piloto.

- `nginx.conf`: rutas de la SPA (el HTML siempre sin caché), proxy de `/api` (hasta 300 s, por la sincronización manual
  de `/jobs`) y de `/media`: reproducción y descarga por rangos sin búfer (hasta 1 h) y subida en trozos de 16 MB que
  pasan directos al servicio de vídeo, sin tocar el disco del contenedor (peticiones de hasta 20 MB). Sirve los `.gz`
  del build tal cual y comprime al vuelo las respuestas de la API; caché de un año en `/assets` y de una semana en
  `models/`, `textures/`, `vendor/` e `icons/` (los de la app); el manifest (con su tipo) y `sw.js` van sin caché, para
  que una versión nueva del service worker llegue en la siguiente visita. Resuelve `api` y `videos` en cada petición,
  así que arranca aunque no estén.
- `nginx-security-headers.inc`: CSP con todo desde la propia web, también la fuente (`'wasm-unsafe-eval'` y `blob:` solo
  para el recorte de fotos y los vídeos; los pagos de Stripe son una navegación a su página), `X-Frame-Options`,
  `X-Content-Type-Options`, `Referrer-Policy` y `Permissions-Policy`. `media-src` admite además
  `https://*.r2.cloudflarestorage.com`: los vídeos están en Cloudflare R2 y `/media/videos/{id}/stream` responde con una
  redirección a un enlace firmado del bucket y el reproductor lo carga desde allí (sin `crossorigin`, así que el bucket
  no necesita regla CORS). Para probar con otro servidor compatible con S3, la imagen admite el argumento de build
  `TT_EXTRA_MEDIA_SRC` (otro origen más en `media-src`).
- Para cumplir la CSP sin scripts en línea, el tema claro/oscuro se aplica desde `public/theme-init.js`, y los iconos
  del reproductor (Plyr) se sirven desde `public/vendor/plyr` en vez de su CDN.
- Contenedor sin privilegios (`nginx-unprivileged`, sin capacidades, `no-new-privileges`), de solo lectura con `/tmp`
  en memoria y 64 MB de memoria; el puerto solo escucha en `127.0.0.1` (en toda la red local con `-Red`) y
  `GET /healthz` es su comprobación de salud.

## CI/CD

GitHub Actions, en `.github/workflows/`:

- **CI** (`ci.yml`): en cada pull request a `develop` o `main` y en cada push a `develop`. Instala con
  `pnpm install --frozen-lockfile` (Node 24 y pnpm 10.33.0, como la imagen) y pasa la paleta, el type-check y el build,
  y también `pnpm lint` y `pnpm test` en cuanto existan esos scripts, sin tocar el workflow. El resumen de cada ejecución
  lleva el tamaño del build, del archivo más pesado al más ligero y en gzip (`scripts/bundle-report.mjs`), y si los tests
  dejan `coverage/`, se guarda como artefacto. En paralelo pasa los tests de punta a punta (`pnpm test:e2e`, en
  Chromium; si fallan, guarda `playwright-report/` y `test-results/` como artefacto) y construye la imagen de Docker
  (amd64 y arm64) sin publicarla, para que un cambio que rompe el Dockerfile o el Nginx se vea en la pull request.
- **Despliegue** (`deploy.yml`): en cada push a `main`. Pasa el mismo CI, publica la imagen en GHCR
  (`ghcr.io/diegoesp10/atilen-front`, con las etiquetas `sha-<commit>`, `main` y `latest`) y, si el despliegue está
  encendido, la arranca en el servidor por SSH: copia `compose.yaml` y ejecuta allí `deploy/remote-deploy.sh`, que baja la
  imagen, la arranca y espera a que `/healthz` responda; si no llega a estar sana, vuelve a la que había y el despliegue
  falla. Después prueba la web publicada. Hay un solo despliegue a la vez, y el siguiente espera.
- **Volver a una versión**: *Actions → Despliegue → Run workflow* en `main` con la etiqueta de la imagen (p. ej.
  `sha-1a2b3c4`) despliega esa imagen tal cual, sin CI ni build. En el servidor, `deployments.log` apunta cada despliegue.
- Dependabot abre una pull request al mes contra `develop` con las acciones de los workflows al día.

**Encender el despliegue** (hasta entonces, cada push a `main` solo publica la imagen):

1. En el servidor: Docker con Compose v2, un usuario para desplegar en el grupo `docker` con su propia clave SSH y, delante,
   un proxy con https (Caddy, Nginx, un túnel de Cloudflare…) hacia `127.0.0.1:8180`. La API y el servicio de vídeo
   (Atilen-Back) van en la misma red `atilen-net`, como `api` y `videos`; el despliegue crea la red si no existe.
2. En GitHub, *Settings → Environments*: crear `production`, limitado a la rama `main` (y con aprobación manual, si se
   quiere un botón antes de cada despliegue), con los secretos de abajo.
3. En *Settings → Secrets and variables → Actions → Variables*: las variables del repositorio. `DEPLOY_ENABLED=true` lo
   enciende; si falta alguna obligatoria, el despliegue falla diciendo cuál.
4. El paquete de GHCR nace privado: hacerlo público en sus ajustes (solo lleva la web ya compilada, la misma que descarga
   cualquier navegador) o dar al servidor un token con `read:packages` en `GHCR_PULL_TOKEN`.

| Nombre | Dónde | Para qué |
|---|---|---|
| `DEPLOY_ENABLED` | variable | `true` para desplegar. Sin ella, solo se publica la imagen |
| `DEPLOY_HOST` | variable | servidor, por nombre o IP (obligatoria) |
| `DEPLOY_USER` | variable | usuario SSH del servidor (obligatoria) |
| `DEPLOY_PORT` | variable | puerto SSH (22 por defecto) |
| `DEPLOY_PATH` | variable | carpeta del servidor donde va `compose.yaml` (`/opt/atilen/frontend` por defecto) |
| `PRODUCTION_URL` | variable | dirección pública, p. ej. `https://atilen.example`: enlace del entorno y prueba tras desplegar |
| `TT_WEB_BIND`, `TT_WEB_PORT` | variables | dónde escucha la web en el servidor (`127.0.0.1` y `8180` por defecto) |
| `VITE_API_URL`, `VITE_MEDIA_URL` | variables | solo si la API o el vídeo no comparten origen con la web (vacías por defecto) |
| `IMAGE_PLATFORMS` | variable | arquitecturas de la imagen (`linux/amd64,linux/arm64` por defecto) |
| `GHCR_PULL_USER` | variable | dueño del token de GHCR (por defecto, el dueño del repositorio) |
| `DEPLOY_SSH_KEY` | secreto de `production` | clave privada SSH del usuario de despliegue (obligatorio) |
| `DEPLOY_SSH_KNOWN_HOSTS` | secreto de `production` | huella del servidor, la salida de `ssh-keyscan -p <puerto> <servidor>` (obligatorio) |
| `GHCR_PULL_TOKEN` | secreto de `production` | token con `read:packages`, solo si el paquete de GHCR es privado |

## Estructura

```
.github/          workflows/ci.yml (CI) y workflows/deploy.yml (imagen en GHCR y despliegue), dependabot.yml
deploy/           remote-deploy.sh: lo que ejecuta el despliegue en el servidor (bajar, arrancar, volver atrás)
public/           theme-init.js (tema antes de pintar), favicon, textures/grass (césped del fondo), models y
                  vendor/mediapipe (recorte de fotos), vendor/plyr (iconos y vídeo vacío del reproductor);
                  manifest.webmanifest, sw.js, offline.html e icons/ (la app instalable y las notificaciones)
scripts/          check-palette.mjs: ningún tono de Tailwind sin token o sin justificar; bundle-report.mjs: tamaño
                  del build para el resumen del CI
src/
├── pwa.ts        la app instalable: registra el service worker, abre lo que se toca en una notificación y la
│                 suscripción de cada sesión
├── api/          http.ts (fetch con JWT renovado al vuelo, X-Season, caché, prefetch, ApiError y sessionCall para
│                 renovar o cerrar la sesión con su cookie), index.ts (funciones por recurso),
│                 admin.ts (administración), videoUpload.ts (trozos de la subida), loadingLabels.ts (barra de carga)
├── types/        espejo de los DTOs de la API (api.ts, más los de entrenamientos, asistencia y cuentas sin club)
├── stores/       auth, adminSession, sessionSync (una sesión por navegador), season, alerts (campanita), search,
│                 settings (tema), consent (cookies), push (notificaciones), loading, compareSelection y
│                 videoUpload (la subida de un vídeo, que sigue al cambiar de página)
├── router/       rutas y guardas (requiresAuth, guestOnly, profileOnly, internal; ids de la URL solo GUID)
├── composables/  useAsync, useSquad, useLivePoll, useBoxOffice (taquilla en directo), useFit, useSort, useBackFallback, useConfirm, useModalStack,
│                 useSmoothSwap (cambio de contenido sin saltos), usePositionGrouping, usePresenceHeartbeat, useAuthImage (imágenes con sesión), useAccountLicense…
├── directives/   v-busy (botón ocupado)
├── utils/        formato y etiquetas, ámbitos, lesiones (sitio y ocasión), sanciones, dato de cada puesto, acta en
│                 papel (jsPDF), recorte de la foto (MediaPipe), analítica propia, validación de formularios y
│                 serviceWorker.ts (registro e «Instalar la app») y videoFileInfo.ts (lee un vídeo antes de subirlo)
├── legal/        entity.ts: titular, fecha de versión y fuentes de datos de los textos legales
├── charts/       ECharts: registro y tema, ejes, degradados, constructores de opciones y gráficos del previsor
├── components/
│   ├── layout/       AppShell (cabecera, «Volver» y pie), AuthPanel, BrandMark, LoadingBar, SeasonSwitcher
│   ├── backgrounds/  GrassField (césped del fondo con viento)
│   ├── auth/         AuthPitchPlay (pizarra de las pantallas de acceso), AppFeaturesInfo («Qué incluye»),
│   │                 ChangePasswordCard
│   ├── ui/           SearchSelect, ChoiceToggle, SearchCombobox, ResponsiveTabs, FitBox, SortHeader, SortPicker,
│   │                 BackButton, Modal, ConfirmDialog, Skeleton, Spinner, ErrorPage, StatCard, Badge, Alert, InfoTip
│   │                 (ayuda tras un botón «i»)…
│   ├── sheet/        InternalSheetTable (acta interna), OfficialSheetPanel, SheetComparison, SheetReferees,
│   │                 VideoProposalPanel («Del vídeo», con VideoCrop y VideoMomentsModal), SheetOpenBadge (acta
│   │                 sin cerrar por el árbitro)
│   ├── videos/       MatchVideos (lista, análisis, pases y visualizaciones), VideoUploader (elegir y comprobar),
│   │                 VideoFileCheck (apto o no, requisitos y espacio), videoChecks.ts, UploadDock (panel flotante de
│   │                 la subida), VideoPlayer (Plyr; ±10 s con botones y doble clic a los lados; avisa cuando cuenta como
│   │                 visto), VideoViewersModal (quién lo ha visto)
│   ├── trainings/    TrainingCalendar (FullCalendar; con eventos de varios equipos en la agenda del club, cada uno con
│   │                 CalendarTeamMark: su escudo y la letra del filial de teamMarks), squadDesks.ts (lo de cada plantilla en las agendas del
│   │                 técnico y del club), SquadAgendaBoard (la agenda de una sola plantilla: la del jugador y la que
│   │                 consulta el administrador),
│   │                 sesiones, ejercicios y biblioteca, jugadores a prueba,
│   │                 MatchCallUpPanel (convocatoria) y attendance/ (asistencia en cuatro vistas)
│   ├── squads/       SquadAccessCard, lesiones (InjuryPanel, InjuryFormModal, InjuryDocuments), DisciplineBadge,
│   │                 SquadSeasonTable, AddSquadPlayerModal
│   ├── players/      PlayerPhotoWizard y PhotoEditor (foto de la ficha), PlayerHeroCard, PlayerMatchLog…
│   ├── teams/        TeamCrest, CrestImage, PlayerAvatar, ClubRosterEditor, TeamPitchEditor, TeamStaffCard…
│   ├── matches/      MatchPreview (previa), NextMatchCard, MatchResultPill, MatchdayFixtures, HeroMatchday…
│   ├── league/       LeaguePredictor (previsor), PredictionList, TeamForecast
│   ├── referees/     MatchOfficialsPanel y la nota al equipo arbitral (StarInput, StarRating…)
│   ├── passes/       MatchPassesPanel (pestaña «Pases» del acta interna), PassGenerator, PassRecipientPicker (a
│   │                 qué cuenta mandar el pase), las tablas de Mis pases (GivenPassesTable, PassesToRedeemTable,
│   │                 RedeemedPassesTable y MyPassRequestsTable, con passes.ts), RequestAccessModal,
│   │                 ClubBalanceCard («Cobrar»), ClubPayoutsTab
│   ├── attendance/   taquilla: BoxOfficeBoard (la de la puerta, en directo), HomeMatchCalendar (partidos en casa),
│   │                 TicketTypesModal (tipos y precios), DoorLinkModal (enlace con QR) y OwnMatchModal
│   │                 (partidos propios: amistosos, copa, torneos; nombres y tipos en ownMatch.ts)
│   ├── licensing/    PlanCards, LicensePanel, LicenseBanner, IndividualLicenseSection (licencia individual),
│   │                 MockCheckoutForm (pasarela simulada), StorageMeter y StoragePacksEditor (espacio de vídeo)
│   ├── personal/     herramientas propias: FollowButton, FollowCard, OwnToolsPanel, OwnToolsLocked, AgendaCalendar
│   │                 (con agenda.ts), AgendaPlanChooser, PlannedSessionModal y ExerciseCopyModal (copiar ejercicios
│   │                 entre tu biblioteca y la plantilla)
│   ├── admin/        paneles de /jobs y AdminMfaStep (segundo factor)
│   ├── search/       SearchPalette, SearchTrigger, DashboardSearch
│   └── alerts/ (AlertBell), charts/, clubs/ (ClubPicker, ClubCrestEditor, VerifiedBadge), home/ (escaparates de la portada),
│       legal/, privacy/ (CookieBanner, PrivacyChoicesIcon), settings/ (PushSettingsCard: las notificaciones) y suggestions/
│       (sugerencias de los jugadores al acta)
└── views/        HomeView (portada o panel de cada cuenta), LoginView, RegisterView, ForgotPasswordView
                  (/recuperar-contrasena), ResetPasswordView (/contrasena-nueva), VerifyAccountView
                  (/verificar-cuenta), JoinView (/invitacion),
                  TeamsView, TeamDetailView, PlayerCardView, MatchDetailView, LeagueView, SearchView, SettingsView,
                  ServerErrorView y NotFoundView
    ├── club/     ClubHomeView, LicensePlansView (/licencias), LicenseCheckoutView (/pago), ClubPassesView,
    │             ClubAttendanceView (/club/taquilla), ClubBoxOfficeView (/club/taquilla/:matchId, en directo),
    │             ClubAgendaView (/club/agenda), ClubStorageView (/club/espacio)
    ├── attendance/ DoorBoxOfficeView (/taquilla/:token): la taquilla con el enlace de la puerta, sin cuenta
    ├── coach/    CoachHomeView, CoachProfileView, RedeemView (/codigo-acceso)
    ├── player/   PlayerDashboardView, PlayerAgendaLayoutView (/mi-agenda, con PlayerAgendaView y MyCallUpsView), MyProfileView
    ├── squad/    SquadLayoutView (cabecera y pestañas) con SquadPlayersView, SquadMatchesView, SquadStatsView,
    │             SquadCompareView, SquadPlayerProfileView y MatchSheetView (el partido); las antiguas direcciones de
    │             la convocatoria y de la agenda redirigen (a su pestaña y a la agenda de cada cuenta), salvo la de
    │             la agenda para el administrador: SquadAgendaView, la agenda de la plantilla en solo lectura
    ├── personal/ AgendaLayoutView (/agenda) con AgendaView, AgendaAttendanceView, MyLibraryView y FollowsView;
    │             FollowsView (/seguimiento)
    ├── passes/   PassRedeemView (/pase), MyPassesView (/mis-pases)
    ├── referees/ RefereesView, RefereeView
    ├── admin/    JobsView (/jobs)
    └── legal/    PrivacyView, TermsView, CookiesView
```

Convenciones:

- Los tipos de `src/types/` deben mantenerse alineados con los DTOs del backend (los enums viajan como string).
- Las llamadas a la API pasan siempre por `src/api/` (`index.ts`; la administración, `admin.ts`); los errores llegan
  como `ApiError` con `fieldErrors` (claves en camelCase) para pintarlos bajo cada campo.
- Las vistas usan `useAsync` para carga/error y los componentes de `ui/` para mantener el mismo lenguaje visual.
- Lo que puede hacer cada cuenta lo decide la API (`canManage`, `canEdit`, `canSupervise`, `canView`, 403); la UI solo
  oculta lo que no procede.
- Colores solo con tokens (`pnpm lint:colors`), desplegables con `SearchSelect`, pocas opciones con `ChoiceToggle`,
  tablas ordenables con `useSort` + `SortHeader`, y nada cortado con «…» de 280 a 2560 px.
- Al usuario nunca se le enseña el nombre técnico de una cookie o de un dato guardado en el navegador: solo qué hace.
- Cada función nueva tiene su línea en «Qué incluye» (`components/auth/AppFeaturesInfo.vue`) y su sitio en las
  condiciones, la privacidad o la política de cookies, subiendo `legalVersion` (`src/legal/entity.ts`).
- Los tests van junto al código, en la carpeta `__tests__/` de cada sitio (`src/test/` tiene el arranque y las
  fábricas de datos); los recorridos por la web, en `e2e/`. Ver «Tests».

## Siguientes pasos sugeridos

- Pasarela de pago real: la página de pago ya admite la vuelta de Stripe Checkout, pero la API usa la simulada en todos
  los entornos; falta también la cuenta de cobro real de los clubes, sin la que los pases solo pueden ser gratis.
- Rellenar el acta desde el móvil nada más terminar el partido, también sin cobertura (la web ya se instala como app;
  hoy, el acta en papel), y retransmisión en directo de los partidos.
- Rellenar los datos del titular en `src/legal/entity.ts` antes de abrir el servicio al público.
