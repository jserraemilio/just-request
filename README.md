# Just Request

Cliente REST personal. La interfaz se sirve desde el binario de Tauri y el motor de red reutiliza un cliente reqwest. La demo web envía peticiones reales a https://dummyjson.com mediante el mismo transporte Rust. La primera respuesta marcada como Sample es un ejemplo local.

## Desarrollo

Instala Node 22.12 o posterior, Rust estable y los [requisitos de Tauri v2](https://v2.tauri.app/start/prerequisites/) para tu sistema.

```sh
npm ci
npm run tauri dev
```

Para compilar el binario local sin instalador, ejecuta `npm run tauri build -- --no-bundle`. Para la demo web compila primero el adaptador con `cargo build --manifest-path src-tauri/transport/Cargo.toml --example preview`. Después usa `npm run dev` o `npm run build && npx vite preview`. Un servidor de archivos estáticos por sí solo no permite enviar peticiones. La demo limita las solicitudes a 256 KiB y admite Accept, Content-Type y Accept-Language. Para otras APIs, autenticación o cabeceras personalizadas, usa la aplicación de escritorio. Monaco se carga desde el paquete local al abrir el editor.

## Uso

- El clic izquierdo en el proyecto permite crear, abrir y cambiar entre los cinco últimos proyectos. La lupa o More… buscan por nombre y ruta en todo el historial. Enter abre el primer resultado. El clic derecho permite renombrar o guardar el proyecto.
- Por defecto los proyectos se abren en la ventana actual. En Settings → Layout → Open projects puedes elegir New window. En escritorio, si el proyecto ya está abierto se enfoca su ventana.
- En Windows, haz clic derecho en el icono de la barra de tareas y elige New Window para empezar sin proyecto. Windows puede mostrar hasta cinco proyectos recientes si la configuración de privacidad lo permite. Estos accesos directos usan la ubicación del ejecutable, así que si lo mueves, ábrelo de nuevo para actualizarlos.
- Crea carpetas desde ⋯ junto al filtro de la barra lateral. Haz clic derecho sobre una carpeta para añadir peticiones y subcarpetas, moverla, renombrarla o eliminarla si está vacía.
- Haz clic derecho en un espacio vacío de la barra lateral para crear una petición o carpeta al final de la raíz. Al crear una carpeta o subcarpeta, escribe el nombre directamente en el árbol. Si dejas el campo vacío, se cancela la creación. Al renombrar un proyecto, carpeta o petición se selecciona el nombre en su sitio. Enter o un clic fuera confirma el cambio. Esc lo cancela.
- Haz clic derecho en una petición o carpeta para actuar sobre ella sin cambiar la pestaña activa. Puedes enviar otra petición desde el menú y consultar el resultado al abrirla.
- Ctrl+K abre la paleta para buscar peticiones y acciones. Puedes intercalar peticiones y carpetas en cualquier nivel, incluida la raíz del proyecto. Suelta un elemento en el centro de una carpeta para colocarlo dentro o en sus bordes para situarlo antes o después. Mantén el cursor sobre el centro de una carpeta cerrada durante medio segundo para abrirla sin soltar. La línea marca la posición de destino. Esc cancela el movimiento. El proyecto conserva el orden. Arrastra las pestañas para reordenarlas o usa Espacio, flechas y Espacio con el foco en una pestaña.
- Ctrl+Enter envía. Mientras la petición está en curso, pulsa la X de la barra de URL para cancelarla. Cada pestaña tiene su propio envío. Cancelar detiene la espera o la descarga y conserva la respuesta anterior. El servidor puede haber procesado ya la petición. Ctrl+F busca en la respuesta y toma el texto seleccionado. Si estás editando el Body, busca en ese editor. El modo JSON cierra llaves, corchetes y comillas, y marca errores de sintaxis. Ctrl+B alterna la barra lateral. En macOS también funciona Cmd.
- Arrastra la división entre paneles para redimensionar. En Settings puedes cambiar la orientación, el tema y el color.
- En Settings → Editor puedes ajustar la fuente, la sangría, la opacidad de las guías, la numeración y el ajuste de líneas. La sangría se aplica al escribir y al formato Pretty. Reset editor restaura solo estas preferencias.
- En la demo web, Ctrl+S descarga el proyecto en JSON. Para recuperarlo usa Open project.
- En escritorio, Ctrl+S guarda el proyecto en `just-request.json` mediante reemplazo atómico. Abre esa misma carpeta para recuperarlo. Para importar una descarga web, ponla con ese nombre en una carpeta vacía. El nuevo formato no admite los antiguos archivos de colecciones.

## Deshacer eliminaciones

Al borrar un entorno, una variable del gestor o una petición, pulsa Undo en el aviso durante los siguientes 8 segundos. Se conservan en memoria hasta tres eliminaciones recientes y se descartan al cambiar de proyecto. Si ya existe un entorno o variable con el mismo nombre, se recupera con un sufijo para conservar ambos. Una petición recuperada conserva sus cambios pendientes y su pestaña si estaba abierta. La respuesta se libera al borrar la petición.

## Variables y entornos

Si el proyecto aún no tiene entornos, pulsa el selector de entorno para abrir el gestor directamente. Si ya hay entornos, selecciona Manage Environments en el menú de entorno o busca `Manage Environments` con Ctrl+K. El gestor se abre en el entorno activo o en Global Variables si no hay ninguno seleccionado. En Global Variables crea las variables comunes. Usa New environment para crear el primer entorno y el botón + para añadir más. También puedes elegir New environment con clic derecho en el espacio vacío de la barra lateral del gestor. Al crear uno puedes elegir su color encima de las variables. Pulsa Override para sustituir un valor heredado o añade una variable exclusiva del entorno. Selecciona el entorno en la cabecera. No environment deja solo los valores del proyecto.

En el gestor, haz clic derecho en el entorno para renombrarlo, duplicarlo o eliminarlo. Duplicate copia sus variables y su color sin cambiar el entorno activo. Delete pide confirmación antes de borrar el entorno y sus variables. Para cambiar el color, pulsa el punto junto al nombre o usa Change color en el menú contextual. Puedes elegir un color predefinido o pulsar el círculo multicolor para ajustar el tono, la saturación y el brillo o introducir un valor hexadecimal. El color del entorno activo aparece en la cabecera. Pulsa el círculo con el signo menos para quitarlo.

Arrastra el tirador izquierdo de cada variable para cambiar el orden. Para reordenar los entornos, arrastra el tirador derecho del nombre. Las variables heredadas se ordenan desde Global Variables.

Escribe `{{` en la URL, los parámetros, las cabeceras, el token o el body para ver sugerencias. Por ejemplo, `{{baseUrl}}/users/{{userId}}?limit={{pageSize}}`. Los nombres distinguen mayúsculas y minúsculas. Cada valor se sustituye una sola vez al enviar. Las variables ausentes bloquean el envío. Los valores de query se codifican y los textos dentro de cadenas JSON se escapan.

Pulsa Ctrl+Espacio en la URL, los parámetros, las cabeceras, el token o el editor JSON para sugerir variables del proyecto y del entorno activo. También puedes escribir `{{`. Ctrl+Z deshace la inserción y Ctrl+Y la rehace.

Pasa el ratón sobre una variable en URL, Params, Headers, Body o Auth para ver y editar su valor. En Auth debes activar el ojo. Las variables nuevas creadas desde Auth se marcan como secretas y los valores secretos se muestran enmascarados. Si se hereda de Project, puedes seleccionar el entorno activo para sobrescribirla solo allí. Al cerrar el panel se aplican los cambios. Dejar el campo vacío conserva el valor anterior. Si aparece en rojo, escribe su valor en el panel y elige el proyecto o el entorno activo. En la URL, al terminar de escribir `}}` puedes pulsar Tab para introducir el valor. Al cerrar el panel, incluso con un clic fuera, se crea la variable en el ámbito elegido. Si dejas el campo vacío, no se crea. La petición mantiene el guardado manual.

El gestor guarda los cambios automáticamente. En escritorio, si el proyecto ya tiene carpeta, actualiza el JSON sin guardar peticiones pendientes. En la web y en proyectos sin carpeta, conserva los cambios en la sesión local hasta que guardes el proyecto. El entorno activo solo se recuerda localmente. El botón del ojo oculta los valores en pantalla. El candado controla qué valores se cifran en disco. Puedes activarlo en una fila vacía antes de escribir el valor.

## Guardado manual y recuperación

Ctrl+S o la acción `Save request` de la paleta guarda la petición activa y la estructura del proyecto, incluidos movimientos y eliminaciones. Las demás peticiones conservan su última versión guardada y los borradores nuevos se excluyen del archivo. Ctrl+Shift+S guarda todas las peticiones, incluidos los borradores. También puedes usar Save all desde el clic derecho en el proyecto o desde Ctrl+K. El punto al final de la pestaña indica una petición nueva o con cambios pendientes.

Al volver a abrir la app se recuperan el último proyecto, los borradores, las carpetas desplegadas, el orden de pestañas, las fijaciones, la selección y los paneles. Las respuestas HTTP quedan fuera de la sesión. Cada proyecto mantiene su propia sesión al cambiar de ventana o proyecto. En escritorio se escribe una copia de recuperación local en `project-<id>.json` dentro del directorio de datos de la app. En la web se usa el almacenamiento local del navegador, sujeto a su límite de espacio. Las escrituras se agrupan en intervalos de 350 ms y se fuerzan al cerrar.

## Credenciales y recuperación

En escritorio, el JSON del proyecto conserva referencias en lugar de los tokens de Auth, las cabeceras Authorization y Proxy-Authorization y los valores marcados con el candado. Las variables usadas en esos campos también se protegen en todos los entornos mientras se mantenga la referencia guardada. Activa el candado antes de introducir credenciales, incluso si vas a usarlas en Auth. Así quedan protegidas aunque la petición todavía sea un borrador o elimines la referencia.

La sesión completa, incluidos los cambios sin guardar, se cifra con AES-256-GCM. La clave local se protege con DPAPI para el usuario actual en Windows, Keychain en macOS o Secret Service en Linux. Si el almacén no está disponible, los datos protegidos no se escriben en claro. En Windows, conserva la carpeta de datos `%LOCALAPPDATA%\dev.justrequest.desktop`, incluida `vault`. El JSON por sí solo no permite recuperar las credenciales. Están vinculadas al usuario, a los datos locales y a la ruta del proyecto. Mover la carpeta o restaurar una versión antigua del JSON puede impedir abrirlo.

Cada sesión anterior se cifra al recuperarla. Guarda cada proyecto antiguo con Ctrl+Shift+S para actualizar su archivo, teniendo en cuenta que también guardarás los borradores. Las copias anteriores y el historial de Git pueden conservar valores antiguos. Rota cualquier credencial expuesta.

Los valores literales del cuerpo, URL y otras cabeceras del proyecto siguen siendo legibles. Usa variables secretas para ellos. La protección en disco no impide que un proceso con acceso a tu cuenta lea datos en memoria. Evita editar desde dos instancias a la vez.

En la demo web los secretos se excluyen de la recuperación y las descargas. Se pierden al recargar o cambiar de proyecto. Usa solo datos de prueba.

## Exportar e importar

El menú del proyecto y Ctrl+K ofrecen **Export Project**, **Export All Projects** e **Import**. La segunda opción incluye el proyecto activo y todos los proyectos del historial local, incluso los que se ven al pulsar More. No busca otras carpetas del ordenador. Antes de migrar, revisa los proyectos de la vista previa de importación.

- Con **Include secrets** se requiere una contraseña. Todo el archivo `.jrexport` se cifra con AES-256-GCM y una clave derivada con Argon2id (64 MiB, tres pasadas, paralelismo 1). Necesitarás la contraseña para recuperarlo. Guárdala por separado.
- Sin esa opción, los valores secretos y las credenciales de Auth se vacían tanto en la copia guardada como en los borradores. Se conservan los nombres y las referencias simples como `{{apiKey}}`. Los campos pendientes aparecen en rojo. Las variables normales conservan su valor. Revisa los literales en URL, parámetros, cuerpo, notas y cabeceras personalizadas antes de compartir. Si dejas la contraseña vacía, el archivo será legible.
- **Include unsaved changes and session** incluye borradores, pestañas y entorno activo. Al desactivarlo solo se incluyen las peticiones guardadas. **Include application settings** viene activada al exportar todos los proyectos. Puedes omitir esas preferencias al importar.

El límite por archivo es 128 MiB. En escritorio, elige una carpeta de destino. Cada proyecto se importa como una copia en una subcarpeta nueva, y sus secretos se vuelven a cifrar para tu cuenta local. Conserva los originales hasta comprobar la importación. Para migrar credenciales usa la app de escritorio. La demo web solo conserva los secretos del proyecto activo en memoria.

## Límites

Respuestas de texto UTF-8 de hasta 20 MiB, espera máxima de 60 segundos. Las redirecciones se muestran directamente. El transporte calcula Content-Length y Transfer-Encoding. Pretty interpreta JSON con JavaScript, usa Raw para conservar la representación exacta de números grandes.

## Estructura y pruebas

- src/model.ts contiene el modelo y la conversión URL ↔ parámetros. src/project.ts valida la jerarquía y el formato de disco. src/store.ts conecta Zustand y el puente de escritorio.
- src/main.tsx coordina la pantalla, atajos y mutaciones. src/ui contiene los paneles, controles shadcn/ui y Monaco.
- src-tauri/src contiene los comandos y el acceso al proyecto. src-tauri/transport aísla la red para probarla sin WebView.

```sh
npm test
npm run build
cargo test --manifest-path src-tauri/transport/Cargo.toml
cargo check --manifest-path src-tauri/Cargo.toml
```

## Comprobaciones de interfaz

Los controles de shadcn/ui usan Base UI (estilo Base Nova). Mantén los estilos de los diálogos en `.app-dialog` para que no se apliquen al buscador de Monaco, que también usa el rol dialog.

Después de `npm run build`, ejecuta `npm run test:ui` con Chrome instalado. Para usar Chromium define CHROME_BIN con la ruta del ejecutable. La prueba abre el build local a 390 y 1440 píxeles, pliega el JSON, busca una selección, cambia el método y prueba Ctrl+K y el tema claro. Escribe capturas en out/after. Con `npx playwright-core install ffmpeg` y la variable RECORD=1 también graba vídeo con caché fría y red limitada. BASELINE permite medir un build anterior en otra carpeta.

Las skills locales `emil-design-eng`, `fix-layout-shift` y `break-ui` proceden de [AI for UI](https://aiforui.dev/skills), [revisión 82d613b](https://github.com/emilkowalski/skills/tree/82d613b20ae1ef6e8c1951232d8f8edabf784f95). Conservan la licencia MIT en .agents/skills.

## Variantes de diseño

En la demo, añade `?ui=studio` o `?ui=workbench` a la URL. En ambas versiones, abre Ctrl+K y busca `Switch to Workbench` o `Switch to Studio`. Ctrl+, abre los ajustes. Las dos vistas usan la misma densidad compacta y comparten el tema y el color. Cada variante conserva su orientación y proporción de paneles.

- Studio muestra las pestañas en lugar de la ruta cuando hay varias peticiones abiertas. Abre los ajustes en un panel lateral. En ventanas anchas se reserva espacio para que la petición siga accesible.
- Workbench mantiene las pestañas en una fila separada y muestra los ajustes en una página.

Usa `Pin tab` y `Unpin tab` para fijar y desfijar pestañas. Las fijadas permanecen a la izquierda y solo se cierran individualmente. Al hacer clic derecho en el espacio libre de la fila, el menú actúa sobre la pestaña activa.

En escritorio, Ctrl+T crea una petición y enfoca la URL, Ctrl+W cierra la pestaña activa y Ctrl+Mayús+T recupera la última cerrada. Puedes repetirlo para recuperar más. Ctrl+L selecciona la URL. Ctrl+1 a Ctrl+8 saltan a la posición indicada y Ctrl+9 a la última, contando las fijadas. En la web, el navegador puede reservar estos atajos. Usa la paleta con Ctrl+K.

Usa la rueda del ratón sobre la barra para desplazarte entre pestañas. Con clic derecho en una pestaña, `Reveal in sidebar` limpia el filtro y abre las carpetas necesarias para enfocar la petición sin cambiar de pestaña.

Puedes abrir tantas pestañas como necesites. Mantienen su orden y aparecen flechas en los extremos cuando hay pestañas fuera de la vista. Al cerrar una o más pestañas con cambios, un único aviso permite guardar las peticiones afectadas, descartar sus cambios o cancelar el cierre completo. Descartar elimina los borradores nuevos y restaura la última versión de las peticiones ya guardadas. Cerrar la aplicación conserva la sesión. Guarda con Ctrl+S para escribirlos en disco. Usa Ctrl+Tab en escritorio o busca `Previous request` desde Ctrl+K para alternar entre las dos últimas. Haz clic derecho sobre una pestaña para cerrarla, cerrar las demás, las de un lado o todas. El cierre respeta el orden visual. Usa `Reopen closed tab` desde el menú, la paleta o la vista vacía para recuperar la última pestaña cerrada. Un doble clic sobre el nombre permite renombrar la petición.

`npm run test:design` verifica la navegación entre las dos interfaces, los diálogos de colección y petición, las notificaciones de Sonner y la vista estrecha. Las capturas se guardan en `out/design`.

## Demo pública

[Just Request Studio](https://jserraemilio.github.io/just-request/?ui=studio) se actualiza con cada push a `main`. El workflow `Deploy Just Request demo` ejecuta las pruebas, compila con `npm run build:pages`, actualiza la rama `gh-pages` y solicita la publicación a GitHub Pages. Esta variante estática consulta únicamente DummyJSON desde el navegador, sin credenciales. Se aplican las restricciones de CORS y no se envía el cuerpo en GET o HEAD. Cada dominio mantiene sus propios proyectos y preferencias locales. La aplicación de escritorio sigue utilizando reqwest.

## Diseño de Manage Environments

Elegimos [D · Columnas fijas](https://jserraemilio.github.io/just-request/variables/?v=lab#D) para poder copiar o revelar valores con un clic sin mover el ratón en horizontal entre filas. Cada acción conserva su posición aunque falte otra. El menú contextual incluye Delete y el aviso permite deshacer el borrado.

Si la tabla resulta demasiado recargada, la alternativa preferida es [A · Tres puntos](https://jserraemilio.github.io/just-request/variables/?v=lab#A). Agrupa las acciones en un único menú por fila a cambio de un segundo clic. Esta decisión solo afecta a la tabla.

## Valores largos en el popover de variables

En el [comparador de valores largos](https://jserraemilio.github.io/just-request/overflow/) elegimos A. El degradado sigue los extremos donde queda texto fuera de la vista. Al editar se estrecha para facilitar la lectura junto al cursor.

Alternativas pendientes de revisión

- **B · Vista completa al pasar el ratón.** Revisar el diseño del tooltip y mantener ocultos los secretos hasta que se revelen explícitamente.
- **C · Edición multilínea.** En el prototipo, si se revela un secreto y se abre la edición multilínea, el ojo puede dejar el texto visible. Antes de incorporar esta variante, comprobar que al ocultarlo se cierre la edición multilínea, se conserve el valor y solo quede el campo enmascarado. Revisar también el cambio de ámbito, el foco y el cierre del popover.
