# Programación automática desde Android

Estado: especificación pendiente de implementación (base **v0.6.0**); revisada el 2026-12-18. Recoge la petición inicial y las decisiones que todavía faltan. No describe funcionalidad existente.

## Objetivo

Desde la app Android, programar en lote las publicaciones **que todavía no tienen fecha**, repartiéndolas en un rango de días y una ventana horaria elegidos por la persona, con una vista previa antes de confirmar.

Reglas de negocio acordadas:

- Nunca se reprograma una publicación que ya tiene `scheduledAt` (ni una fecha manual ni una asignada antes).
- El orden de asignación es aleatorio y se puede rebarajar antes de confirmar.
- Se guarda la fecha programada y, más adelante, la fecha real de publicación.
- Al terminar una publicación, Android avisa al PC. El aviso debe sobrevivir a cierres, reinicios y falta de conexión.
- La PC sigue siendo la fuente de verdad del catálogo; Android no abre ni modifica la base de escritorio.

## Estado actual (punto de partida)

- `companion-apps/mobile-sync` es un **visor de snapshot**: lee `pc-outbox/catalog.json`, muestra el título, el texto y `scheduledAt`, y solo escribe los eventos `used` y `removed` en `android-inbox/<deviceId>/`.
- No tiene motor de programación, acceso a la base del PC ni plugin de notificaciones (`package.json` solo incluye `@capacitor/core` y React).
- El contrato de eventos está documentado en [MOBILE-SYNC.md](MOBILE-SYNC.md): hoy solo existen `used` y `removed`.
- En el escritorio, `Post` y `distribution[]` tienen `scheduledAt`, pero **no** `publishedAt` / `fecha_publicada`.
- El catálogo se recalcula al exportar; importar eventos no cambia estados editoriales.

## Modelo de datos propuesto

### Escritorio

Añadir a `Post` (y a cada destino de `distribution` si se mantiene la fecha por destino):

```ts
scheduledAt: string | null   // ya existe, ISO 8601
publishedAt: string | null   // nuevo: cuándo se publicó realmente
```

`publishedAt` se escribe cuando llega la confirmación `published` del teléfono o cuando la persona lo marca en el escritorio. No reemplaza a `used`: `used` confirma que se usó el destino; `published` confirma que la publicación salió.

### Catálogo móvil

`catalog.json` debe incluir, por entrada:

- `scheduledAt` (solo lectura para Android, como hoy).
- `publishedAt` (nuevo, para no volver a ofrecer una publicación ya terminada).
- Un identificador estable de publicación y de destino, ya existente.

### Eventos nuevos (contrato v2)

Añadir a `android-inbox/<deviceId>/`:

```json
{
  "version": 2,
  "eventId": "uuid",
  "type": "scheduled",
  "createdAt": "2026-12-07T18:04:00.000Z",
  "deviceId": "…",
  "items": [
    { "postId": "…", "distributionId": "…", "scheduledAt": "2026-12-08T10:00:00.000Z" }
  ]
}
```

```json
{
  "version": 2,
  "eventId": "uuid",
  "type": "published",
  "createdAt": "2026-12-08T10:03:00.000Z",
  "deviceId": "…",
  "items": [
    { "postId": "…", "distributionId": "…", "publishedAt": "2026-12-08T10:03:00.000Z" }
  ]
}
```

Requisitos:

- `eventId` idempotente: reimportar el mismo evento no duplica cambios.
- Los eventos se acumulan en el teléfono y se reintentan; no se borran hasta que el PC los confirme (o hasta una política explícita de retención).
- El PC importa en orden de `createdAt` y resuelve conflictos con una regla explícita (por ejemplo, gana el evento más reciente; una fecha manual posterior gana sobre una programación automática anterior).
- Un evento `scheduled` nunca puede pisar una publicación que ya tenía fecha al momento de generarlo.

## Experiencia en Android

### Pantalla de programación

1. Mostrar el total de publicaciones **sin fecha** que se van a programar. Si no hay ninguna, no habilitar la acción.
2. Elegir rango de fechas: desde (por defecto hoy) y hasta (por ejemplo, hoy + 15 días).
3. Elegir ventana horaria diaria: hora inicial y hora final (por ejemplo, 10:00–20:00).
4. Elegir si se permiten varias publicaciones por día o una sola. Si se permiten, indicar el máximo.
5. Botón **Rebarajar** para cambiar el orden aleatorio sin cambiar los parámetros.
6. Vista previa agrupada por día: fecha, hora y título de cada publicación.
7. Confirmar o cancelar. Nada se escribe hasta confirmar.

### Reparto

El algoritmo debe ser determinista para una misma semilla y testeable de forma pura.

- Sea `N` la cantidad de publicaciones sin fecha y `D` la cantidad de días del rango.
- Si `N <= D`: se elige una combinación de `N` días distintos y se asigna una publicación a cada uno. El reparto debe quedar parejo, no acumulado al principio.
  - 3 publicaciones en 6 días ≈ días 1, 3 y 5.
  - 7 publicaciones en 15 días ≈ una cada 2 días.
- Si `N > D`: se reparten `ceil(N / D)` o `floor(N / D)` por día, con los días sobrantes elegidos al azar.
  - 6 publicaciones en 3 días = 2 por día.
  - 7 publicaciones en 3 días = 3, 2, 2, con el día que recibe 3 elegido al azar.
- Dentro de cada día, las horas se distribuyen dentro de la ventana elegida sin repetir exactamente la misma hora cuando se pueda.
- El orden de las publicaciones dentro de cada día también es aleatorio (el de la vista previa es el que se confirma).
- La semilla del reparto se guarda para poder reproducir la vista previa; **Rebarajar** genera una semilla nueva.

### Casos borde

- **Hoy y la hora ya pasó**: las publicaciones de hoy solo pueden usar horas futuras dentro de la ventana. Si no queda ninguna, hoy no recibe publicaciones y se usa el día siguiente.
- **Ventana inválida**: hora final menor o igual que la inicial; no se puede confirmar.
- **Rango sin días futuros**: no se puede confirmar.
- **`D = 1`**: todas las publicaciones van al mismo día, con horas distintas si la ventana lo permite.
- **`N = 0`**: la acción queda deshabilitada.
- **Publicaciones que ya tienen fecha**: no aparecen en la selección ni se modifican, ni siquiera al rebarajar.
- **Zona horaria**: la fecha se calcula en la zona local del teléfono y se envía en ISO 8601 con offset. El PC la muestra en su zona local.
- **Cambio de hora (DST)**: una hora inexistente o repetida no puede producir una fecha inválida; se ajusta al siguiente horario válido y se informa en la vista previa.

## Notificaciones locales

- Añadir `@capacitor/local-notifications` a la app Android.
- Pedir permiso al confirmar la programación, no al abrir la app.
- Programar una notificación por publicación con el título y la hora elegida.
- Usar alarmas exactas cuando el sistema lo permita; si no, avisar que la notificación puede llegar con demora.
- Recrear las notificaciones al reiniciar el teléfono (receptor de `BOOT_COMPLETED`) o al abrir la app, a partir de la programación guardada.
- Cancelar y reprogramar al rebarajar o al cambiar una fecha.
- Al tocar la notificación, abrir la publicación en la app Android.
- La notificación no debe disparar sola la señal `published`: la confirmación es una acción explícita de la persona.

## Señal de vuelta al PC

Flujo propuesto:

1. La persona publica y toca **Publicada** en Android (o lo marca desde el escritorio).
2. Android guarda `publishedAt` y encola un evento `published` en `android-inbox/<deviceId>/`.
3. Si no hay carpeta disponible, el evento queda en una cola local persistente y se reintenta al recuperar acceso.
4. El PC importa el evento al sincronizar y actualiza `publishedAt` (y el estado editorial que corresponda).
5. El PC marca el evento como procesado para que no se reimporte.

Reintentos:

- Cola persistente en el teléfono con `eventId` estable.
- Sin borrar el evento hasta confirmación del PC, o hasta una retención configurada.
- Reintento al abrir la app, al recuperar la carpeta y en un intervalo acotado.
- Los eventos repetidos se ignoran por `eventId`.

## Fases sugeridas

1. **Programar en el PC y reflejar en Android** (menor riesgo): el escritorio calcula y guarda `scheduledAt`; Android solo muestra y notifica. La señal de vuelta usa `published`.
2. **Programar en Android** (lo pedido): Android calcula la propuesta, la envía como evento `scheduled` y el PC la aplica al importar. Requiere contrato v2, idempotencia y resolución de conflictos.
3. **Fecha publicada**: añadir `publishedAt`, la acción **Publicada** y la importación de `published`.

## Decisiones pendientes

- ¿La fecha calculada en Android debe quedar guardada en la PC y reflejarse en el tablero/calendario, o alcanza con que sea un recordatorio del teléfono?
- Si el PC está apagado, ¿la propuesta se aplica al sincronizar o se descarta?
- ¿Se permite más de una publicación por día? ¿Con qué máximo?
- ¿La ventana horaria es la misma para todos los días o puede variar por día?
- ¿Qué significa exactamente "publicación terminada"? ¿Un botón **Publicada**, o detectar que la ventana horaria terminó?
- ¿Una reprogramación aleatoria puede mover una fecha ya asignada por la persona? La regla actual dice que no.
- ¿Qué pasa con una publicación que ya tiene `publishedAt` si vuelve a exportarse?
- Política de retención de eventos importados en `android-inbox/`.

## Criterios de aceptación

- Programar 3 publicaciones sin fecha en 6 días produce 3 días distintos y parejos.
- Programar 7 en 15 produce una cada ≈2 días.
- Programar 6 en 3 produce 2 por día; 7 en 3 produce 3, 2, 2 con el día de 3 elegido al azar.
- Rebarajar cambia el orden pero no las publicaciones ni los parámetros.
- Ninguna publicación con fecha previa cambia.
- La vista previa coincide exactamente con lo que se guarda.
- Reimportar el mismo evento no duplica ni vuelve a cambiar fechas.
- Las notificaciones sobreviven a cerrar la app y a reiniciar el teléfono.
- Sin conexión, los eventos `published` se conservan y se envían al recuperar la carpeta.
- "Hoy" nunca recibe una hora ya pasada.

## Pruebas sugeridas

- Funciones puras de reparto: `N <= D`, `N > D`, `D = 1`, `N = 0`, ventana inválida, hoy sin horas futuras.
- Idempotencia de eventos: mismo `eventId` dos veces.
- Conflicto: fecha manual posterior a una programación automática.
- Serialización del contrato v2 y retrocompatibilidad con `used`/`removed`.
- Cálculo de horas con DST en una zona con cambio de hora.
