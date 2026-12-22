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
