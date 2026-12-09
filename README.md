# Navidad solidaria · Stellar Bolivia

Registro de dinero (centavos de boliviano), juguetes y prendas en Stellar Testnet. El público consulta el tablero sin conectar una wallet.

## Probar la app

Con Node.js 24+, ejecuta `npm ci` y `npm start`. Abre http://localhost:3000. Para acceso remoto usa HTTPS. El servidor necesita acceso a Horizon y RPC de Stellar Testnet y un volumen persistente para SQLite. Puedes configurar PORT y DATABASE_PATH en .env.

1. Pulsa **Conectar wallet** y conecta Freighter en Testnet con una cuenta financiada.
2. El owner ve **Organizadores por ciudad**. Ingresa una dirección pública, elige su ciudad y firma **Autorizar wallet**. Autorizarla otra vez cambia su ciudad. **Revocar permiso** retira el acceso a futuros registros.
3. El organizador firma cada aporte desde su wallet. El owner puede registrar en las tres ciudades. El modo anónimo guarda un nombre vacío. El nombre autorizado y el detalle son públicos en la blockchain.
4. El tablero lee los eventos confirmados. Cada uno muestra quién donó, qué entregó, cantidad, ciudad, fecha del ledger, wallet del organizador y comprobante. Los datos anteriores al contrato siguen disponibles en el archivo histórico cuando se conserva la misma base.

## Contrato

[Ver contrato en Stellar Expert](https://stellar.expert/explorer/testnet/contract/CBMAMSYQOW3E2MWTZLY7P4OANOD26ZB4XUNLWJTK7NUP74MMSV4MBA3W). La configuración pública está en testnet.json.

| Función | Acceso y finalidad |
| --- | --- |
| owner, city_of, count, get | Consultas públicas |
| grant(organizer, city), revoke(organizer) | Firma del owner |
| record(organizer, city, category, units, donor, detail) | Firma del organizador autorizado para la ciudad o del owner |
| propose_owner(next), accept_owner() | Transferencia en dos pasos, con firma del owner y después del sucesor |

Ciudades 0 La Paz, 1 Cochabamba, 2 Santa Cruz. Categorías 0 dinero, 1 juguetes, 2 ropa. Cada registro recibe una ID secuencial y el timestamp del ledger. El evento tiene los topics donation y ciudad. Su valor contiene el mismo registro que get(id). Grant y revoke emiten sus propios eventos.

SQLite indexa los eventos por contrato. Después de una interrupción mayor que la retención del RPC, el indexador recupera registros desde el almacenamiento persistente. Esos registros pueden carecer del enlace a la transacción. Conserva copias del índice. En Stellar debes mantener el TTL de la instancia y restaurar entradas archivadas cuando corresponda. Un reset de Testnet requiere otro despliegue.

## Verificar y desplegar otra instancia

```sh
npm test
cd contract
cargo test --locked
rustup target add wasm32v1-none
cargo build --locked --release --target wasm32v1-none
cd ..
```

El script `node scripts/deploy.js` usa OWNER_ADDRESS (dirección pública) y STELLAR_SECRET (secreto de una cuenta de despliegue financiada en Testnet) desde el entorno. Sube el WASM, inicializa el owner, verifica owner() y escribe testnet.json. La app web funciona sin ese secreto.

## Artículos y organizadores

El owner conecta Freighter y abre **Organizadores** en la navegación para administrar los permisos. La app recupera una conexión ya autorizada al abrirse. En **Registrar aporte** las categorías adicionales son 3 frazadas, 4 alimentos y 5 otros artículos. Indica la cantidad de unidades y describe la presentación (por ejemplo, 4 bolsas de arroz de 1 kg).

El contrato adicional de [items-testnet.json](items-testnet.json) consulta el owner y los permisos por ciudad del contrato original en cada registro. El tablero reúne los eventos de ambos contratos. Para reproducir el despliegue adicional, compila con `cargo build --locked --release --target wasm32v1-none --features items` y ejecuta `node scripts/deploy.js --items` con la cuenta de despliegue financiada.
