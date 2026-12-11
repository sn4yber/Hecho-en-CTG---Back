# Hecho en CTG API

Backend construido con Next.js Route Handlers. No incluye interfaz web.

## Desarrollo

```bash
npm install
npm run dev
```

La API queda disponible en `http://localhost:3000`.

## Endpoints

### `GET /api/health`

Devuelve el estado del servicio:

```json
{
  "status": "ok",
  "role": "backend",
  "runtime": "node (development)"
}
```

## Validacion

```bash
npm run lint
npm run build
```
