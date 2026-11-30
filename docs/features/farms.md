---
title: Farms & Invitations
description: Multi-tenant farm model with invitation lifecycle
audience: llm+human
last_updated: 2026-04-23
---

# Farms & Invitations

## Redux slice — `farm`

```ts
{
  myFarms: Farm[],           // farms owned by user
  invitationFarms: Farm[],   // farms where user is invited/collaborator
  currentFarm: Farm | null,
  ...
}
```

## Farm creation

- Component: `ModalCreateFarm`
- Crear granjas no consume cuota de billing; el cobro se basa en animales activos.
- See [features/billing.md](./billing.md) for quota enforcement.

## Invitations

Firestore collection: `farmInvitations`.

Status lifecycle:
- `pending` — sent, awaiting response
- `accepted` — user joined
- `rejected` — user declined
- `expired` — timed out
- `revoked` — admin/manager cancelled

## Actions

| Action   | Who                                    |
|----------|----------------------------------------|
| Accept   | Invited user                           |
| Reject   | Invited user                           |
| Revoke   | Admin/manager with `update` permission |
| Delete   | Only `delete` permission on collaborators |

## UI — FarmSwitcherBar

Groups:
- "Mis Granjas" — owned
- "Invitaciones y Accesos" — invited

Icons: ⏳ pendiente, ✅ aceptada. Shows role per farm.

## Invitation flow component

`ModalInviteCollaborator` — invita por correo; los colaboradores no consumen cuota de billing.

## Pending

- Collaborators UX rework — own invitation/management flow (see [roadmap.md](../roadmap.md)).

## Related

- [features/permissions.md](./permissions.md)
- [features/billing.md](./billing.md)


## Gestión de accesos del equipo (2026-11-30)

En Granja → Equipo, el dueño y los colaboradores activos con rol gerente o administrador pueden editar permisos por módulo, revocar, reactivar y eliminar accesos. Los demás roles requieren el permiso correspondiente de `collaborators`. Se respetan los permisos persistidos de cada invitación, incluso una lista vacía; cambiar el rol desde el editor restablece sus valores iniciales. Gerentes y administradores conservan la gestión del equipo. Revocar conserva la invitación para reactivarla; eliminar borra el acceso, sin borrar la cuenta ni los registros de trabajo. Ambas acciones requieren confirmación identificando al colaborador. Los accesos revocados permanecen visibles. Los cambios de estado y los índices de miembros de la granja se guardan en un lote atómico. El asistente usa los permisos persistidos al revalidar operaciones; no administra accesos desde el chat.


### Código de acceso desde invitaciones (2026-11-30)

La confirmación de invitación permite escribir un código recibido previamente sin pedir otro, incluso después de recargar o de un límite de reenvíos. Un campo único de seis dígitos admite pegado y autocompletado. Verificar inicia sesión con el correo invitado y continúa la aceptación en la misma página. En desarrollo con emuladores, el `devCode` devuelto por la API se rellena automáticamente; producción sigue requiriendo el código del correo. No cambia la caducidad ni los límites de envío o verificación.


El selector de granja usa una sola fila compacta: avatar, nombre, etiqueta «Colaborador: Gerente» (con el rol correspondiente) para quien no es propietario y flecha. El rol específico se mantiene en el desplegable; no cambia los permisos.


El selector de granja se ubica a la izquierda del navbar, con «Colaborador: rol». El logo de la granja/app queda centrado en escritorio; las acciones de usuario quedan a la derecha. En móvil, el selector ocupa una segunda fila compacta a la izquierda para evitar solapamientos. Se retira el selector duplicado encima del contenido del dashboard.


## Moneda de la granja

`Farm.currency` configura la moneda ISO 4217 desde Granja → Configuración. MXN es el valor por defecto de granjas y respaldos anteriores. El catálogo se obtiene de Intl.supportedValuesOf('currency'), sin limitarlo a una lista regional. Solo el propietario puede modificarla; los demás la consultan. Gastos, entradas monetarias reutilizables, Ventas y Estadísticas usan el mismo formato con código explícito. Cambiar moneda no convierte valores. El contrato de almacenamiento sigue siendo enteros de centésimas (dos decimales), incluso para monedas con otras convenciones de fracciones. No hay tipos de cambio ni contabilidad multimoneda dentro de una granja.

Los respaldos preservan currency, la validan y muestran la moneda antes de restaurar. Reemplazar aplica la moneda del respaldo; combinar exige la misma moneda para evitar mezclar importes. La suscripción de la plataforma conserva su moneda de facturación independiente.


## Áreas desde Granja (2026-11-30)

Granja → Áreas (`?dashboard-main=granja&farm-tabs=areas`) reutiliza TabAreas/FarmMapEditor y los servicios existentes. Conserva el acceso de Animales → Áreas. En Granja muestra los animales activos de la granja sin heredar filtros de la lista de animales. El lateral tiene slugs explícitos alineados con las pestañas, incluidos Insumos y Equipamiento. Crear mi primera área abre directamente el formulario rápido Nueva área, sin dejar al usuario en modo de dibujo dentro de una tabla. Al guardar persiste un trazado inicial ajustable; dibujar y editar el mapa siguen disponibles.
