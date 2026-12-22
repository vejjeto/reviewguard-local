# ReviewGuard Local

[![CI](https://github.com/vejjeto/reviewguard-local/actions/workflows/ci.yml/badge.svg)](https://github.com/vejjeto/reviewguard-local/actions/workflows/ci.yml)

![Vista previa de ReviewGuard Local en modo oscuro](./docs/preview.png)

**Piloto automático de reseñas Google, filtro ético de feedback, pósters QR imprimibles y bandeja de resolución privada para negocios locales.**

ReviewGuard Local ayuda a cafeterías, clínicas, restaurantes y talleres a multiplicar sus reseñas de 5 estrellas en Google Maps sin perder clientes insatisfechos: cuando un visitante califica con **4–5★**, recibe un acceso directo a Google Maps con un borrador copiable; cuando califica con **1–3★**, se abre un ticket privado inmediato para que gerencia resuelva el problema el mismo día (manteniendo siempre un enlace transparente a Google para respetar sus políticas anti-coerción).

---

## Arquitectura

```mermaid
flowchart LR
  Customer["Cliente en mostrador / WhatsApp"] -->|Escanea QR o abre /r/slug| PublicUI["Página Pública (/r/[slug])"]
  PublicUI -->|"4–5★"| GoogleCTA["CTA Google Maps + Prompt Copiable"]
  PublicUI -->|"1–3★"| FeedbackAPI["POST /api/feedback (Rate-Limited + Zod)"]
  GoogleCTA -->|"Telemetría"| FeedbackAPI
  FeedbackAPI --> Router["Motor de Enrutamiento Ético (src/core/routing.ts)"]
  Router --> SQLite[("SQLite WAL (node:sqlite + Drizzle)")]
  Operator["Gerente / Agencia"] --> Dashboard["Dashboard Interactivo (/ y /demo)"]
  Dashboard --> Inbox["Bandeja Privada (POST /api/feedback/[id]/resolve)"]
  Dashboard --> QrAPI["Póster QR SVG (GET /api/qr/[slug])"]
  Dashboard --> WaAPI["Campañas WhatsApp (POST /api/campaigns)"]
  Dashboard --> BrandAPI["White-Label (PATCH /api/businesses/[slug])"]
  Inbox & QrAPI & WaAPI & BrandAPI --> SQLite
  SQLite --> Obs["Observabilidad (/api/health, /api/ready, /api/metrics)"]
```

---

## Decisiones de Arquitectura (ADRs)

1. **ADR-01 — SQLite nativo (`node:sqlite` + WAL) con Drizzle `sqlite-proxy`:**
   Elimina dependencias nativas de compilación (`better-sqlite3`/`node-gyp`) y servicios externos en despliegues single-node. El modo WAL + `busy_timeout=5000` soporta miles de lecturas concurrentes y escrituras locales sub-milisegundo, fallando rápido si se configura erróneamente una URL `postgres://`.
2. **ADR-02 — Enrutamiento ético y transparente (sin *review gating* coercitivo):**
   En lugar de bloquear el acceso a Google, el flujo público prioriza la acción de mayor valor para cada cliente (publicar reseña rápida en 4–5★ o resolución humana directa en 1–3★) conservando siempre un enlace visible a Google Maps en el pie de página.
3. **ADR-03 — Pósters QR vectoriales (SVG) generados en servidor con escape XML estricto:**
   Renderizar el póster de mostrador directamente como SVG (`600x840`) mediante `qrcode` evita depender de Chromium/Puppeteer para generar imprimibles, entrega nitidez infinita a cualquier tamaño de impresión y neutraliza inyección XML/XSS en nombres comerciales.

---

## Arranque en 3 Pasos

```bash
# 1. Instalar dependencias (Node.js 22+ y pnpm 10+)
pnpm install

# 2. Preparar base de datos SQLite y datos realistas (2 negocios, 18 valoraciones)
pnpm db:migrate && pnpm db:seed

# 3. Iniciar servidor local en http://localhost:3010
pnpm dev
```

Rutas clave listas sin login:
- Dashboard principal y demo: `http://localhost:3010/` y `http://localhost:3010/demo`
- Experiencia pública móvil: `http://localhost:3010/r/cafe-bruma` y `http://localhost:3010/r/clinica-sonrisa`
- Póster QR SVG imprimible: `http://localhost:3010/api/qr/cafe-bruma`
- Documentación OpenAPI 3.1.0: `http://localhost:3010/api/docs`

---

## Empaquetado Comercial (White-Label Micro-SaaS)

ReviewGuard Local está diseñado para venderse directamente a negocios físicos ($29–$49 USD/mes por sucursal) o como herramienta *white-label* para agencias locales:
- **Branding en vivo por sucursal:** color de acento, nombre comercial, enlace directo de Google Place y WhatsApp actualizan al instante la página `/r/[slug]` y el póster QR SVG.
- **Zero-friction onboarding:** el dueño imprime el SVG de mostrador y empieza a enviar invitaciones `wa.me` en menos de 2 minutos.
- **Contenedor listo para producción:** `Dockerfile` multi-stage con usuario no-root, `docker-compose.yml`, `fly.toml` y `render.yaml` incluidos.

---

## Observabilidad y Contratos API

Todas las rutas API validan entrada con **Zod**, devuelven errores **RFC 7807** (`application/problem+json`) y propagan trazabilidad `x-request-id` con logs estructurados JSON (`pino`).

| Endpoint | Propósito |
| --- | --- |
| `GET /api/health` | Liveness probe + latencia SQLite (`SELECT 1`) en milisegundos |
| `GET /api/ready` | Readiness probe verificando esquema y negocios cargados |
| `GET /api/metrics` | Métricas Prometheus (`reviewguard_db_ready`, `reviewguard_feedback_total`, `reviewguard_open_tickets`, `reviewguard_avg_rating`) |
| `GET /api/openapi.json` | Especificación OpenAPI 3.1.0 generada desde esquemas Zod |
| `GET /api/docs` | Referencia visual interactiva de la API |

---

## Trade-offs Honestos (De 100 a 100k Negocios)

| Capacidad | Diseño Actual (1–1,000 negocios) | Evolución a 100k negocios |
| --- | --- | --- |
| **Persistencia** | SQLite WAL en volumen persistente (cero ops, <1ms lectura). | Migrar a Postgres / Turso (libSQL) manteniendo el mismo esquema Drizzle para múltiples escritores horizontales. |
| **Rate Limiting** | Buckets en memoria por IP con poda automática (`src/core/rate-limit.ts`). | Mover el contador a Redis / Valkey distribuido (token bucket) al escalar a múltiples réplicas. |
| **Autenticación y Multi-Tenancy** | Sin muro de login para demo instantánea y pruebas de clientes. | Añadir autenticación por organización (Clerk/Auth.js) + aislamiento por `tenant_id` y roles (dueño vs. staff). |
| **Notificaciones** | Enlaces manuales `wa.me` sin costo de API y bandeja pull. | Integrar WhatsApp Cloud API + webhooks automáticos a Slack/Email al abrirse un ticket de 1–3★. |
