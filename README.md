# Just Request

Cliente REST personal. La interfaz se sirve desde el binario de Tauri y el motor de red reutiliza un cliente reqwest. El navegador solo ejecuta una demo simulada.

## Desarrollo

Instala Node 22.12 o posterior, Rust estable y los [requisitos de Tauri v2](https://v2.tauri.app/start/prerequisites/) para tu sistema.

```sh
npm ci
npm run tauri dev
```

Para compilar el binario local sin instalador, ejecuta `npm run tauri build -- --no-bundle`. Para la demo visual usa `npm run dev`. Monaco se carga desde el paquete local al abrir el editor.

## Uso

- Pulsa My Workspace y selecciona una carpeta. Si está vacía, se abre una petición nueva. También puedes guardar directamente los ejemplos con Ctrl+S y elegir su destino.
- Ctrl+K abre la paleta. Permite buscar peticiones, crear colecciones, duplicar, renombrar, mover y eliminar peticiones. Una colección existe mientras tenga alguna petición.
- Ctrl+Enter envía. Ctrl+F busca en la respuesta y toma el texto seleccionado. Ctrl+B alterna la barra lateral. En macOS también funciona Cmd.
- Arrastra la división entre paneles para redimensionar. En Settings puedes cambiar la orientación, el tema y el color.
- Ctrl+S guarda todas las peticiones en just-request.json mediante reemplazo atómico. Abre esa misma carpeta para recuperarlas. Las respuestas solo existen en memoria.

**Privacidad.** La URL, el cuerpo, los headers y los tokens se guardan en texto plano. Usa carpetas privadas fuera del control de versiones. Evita editar el archivo desde dos instancias a la vez.

## Límites

Respuestas de texto UTF-8 de hasta 20 MiB, espera máxima de 60 segundos. Las redirecciones se muestran directamente. El transporte calcula Content-Length y Transfer-Encoding. Pretty interpreta JSON con JavaScript, usa Raw para conservar la representación exacta de números grandes. La demo simula las respuestas y no guarda colecciones.

## Estructura y pruebas

- src/model.ts contiene el modelo y la conversión URL ↔ parámetros. src/store.ts conecta Zustand y el puente de escritorio.
- src/main.tsx coordina la pantalla, atajos y mutaciones. src/ui contiene los paneles, controles shadcn/ui y Monaco.
- src-tauri/src contiene los comandos y el acceso al workspace. src-tauri/transport aísla la red para probarla sin WebView.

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

En la demo, añade `?ui=studio` o `?ui=workbench` a la URL. En ambas versiones, abre Ctrl+K y busca `Switch to Workbench` o `Switch to Studio`. Ctrl+, abre los ajustes. El tema, el color y la densidad son comunes a las dos vistas. Cada variante conserva su orientación y proporción de paneles.

- Studio muestra las pestañas en lugar de la ruta cuando hay varias peticiones abiertas. Abre los ajustes en un panel lateral. En ventanas anchas se reserva espacio para que la petición siga accesible.
- Workbench mantiene las pestañas en una fila separada y muestra los ajustes en una página.

Cada sesión empieza con una sola petición. Puedes abrir tantas pestañas como necesites. Mantienen su orden y aparecen flechas en los extremos cuando hay pestañas fuera de la vista. El cierre con la X o el botón central del ratón conserva los cambios en memoria. Guarda con Ctrl+S para escribirlos en disco. Usa Ctrl+Tab en escritorio o busca `Previous request` desde Ctrl+K para alternar entre las dos últimas. `Close other tabs` deja solo la actual. Un doble clic sobre el nombre permite renombrar la petición.

`npm run test:design` verifica la navegación entre las dos interfaces, los diálogos de colección y petición, las notificaciones de Sonner y la vista estrecha. Las capturas se guardan en `out/design`.
