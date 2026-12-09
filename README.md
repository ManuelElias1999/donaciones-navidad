# Navidad solidaria · Stellar Bolivia

Registro de donaciones presenciales de dinero (BOB), juguetes y ropa en La Paz, Cochabamba y Santa Cruz. El tablero público permite filtrar por ciudad y abrir el comprobante de cada aporte confirmado. Las personas pueden donar de forma anónima o autorizar la publicación de su nombre.

## Iniciar

Requiere Node.js 24, npm y almacenamiento persistente para SQLite.

```sh
npm ci
cp .env.example .env
npm test
npm start
```

Abre http://localhost:3000. Configura las siguientes variables en el servidor y reinícialo para habilitar el registro y la firma.

| Variable | Uso |
| --- | --- |
| OPERATOR_TOKEN | Clave compartida del equipo de mesa. Genera una con `openssl rand -hex 32`. |
| STELLAR_SECRET | Llave secreta de una cuenta exclusiva de Stellar Testnet, financiada con Friendbot. |
| DATABASE_PATH | Ruta al archivo SQLite. Por defecto se crea en data/navidad.sqlite. |
| PORT | Puerto HTTP. El valor predeterminado es 3000. |

Puedes crear y financiar la cuenta en [Stellar Lab](https://lab.stellar.org/) seleccionando **Testnet**. Guarda la llave secreta únicamente en el servidor. Sin la clave del equipo, el tablero funciona en modo lectura. Sin cuenta de Stellar, los aportes guardados quedan pendientes y se procesan al configurar la cuenta.

## Operación en mesa

1. Pulsa **Registrar aporte**, ingresa la clave del equipo y selecciona ciudad y categoría.
2. Registra el importe recibido en bolivianos o la cantidad y descripción de los artículos. Para aportes mixtos, guarda un registro por categoría.
3. El anonimato viene activado. Desactívalo solo cuando la persona autorice publicar su nombre. El detalle es público.
4. El tablero muestra el aporte guardado y actualiza los comprobantes cada 15 segundos.

## Comprobantes

SQLite conserva el registro aunque Testnet se reinicie. Un procesador en serie firma y envía una transacción por aporte. Persiste el sobre firmado antes del envío para reintentar la misma transacción si falla la conexión. La operación manageData actualiza una única entrada de la cuenta. El memo hash queda asociado a cada transacción y compromete los datos del registro. El enlace en el tablero aparece después de confirmar el éxito en Horizon. La transacción acredita la publicación del registro. El equipo verifica la recepción física en mesa.

Para reproducir el SHA-256 en hexadecimal, serializa con JSON.stringify el arreglo `[id, created, {city, category, units, description, name}]` de la respuesta de GET /api/donations, respetando ese orden, y calcula el hash de sus bytes UTF-8. Dinero se expresa en centavos y los artículos en unidades. El memo de Horizon representa esos mismos 32 bytes en base64.

Para operar con voluntarios, sirve la app por HTTPS con **una instancia Node**, una cuenta de firma exclusiva y un volumen persistente para la base de datos. Haz copias con la herramienta de backup de SQLite. Tras un reinicio de Testnet, vuelve a financiar la cuenta. El historial local conserva los comprobantes previos aunque el explorador ya no los encuentre.
