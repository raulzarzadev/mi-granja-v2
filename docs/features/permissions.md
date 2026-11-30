---
title: Permissions & Roles
description: Role-based per-module permission system with hasPermissions helper
audience: llm+human
last_updated: 2026-04-23
---

# Permissions & Roles

## Roles

| Role         | Description                                 |
|--------------|---------------------------------------------|
| admin        | Platform-level admin (can impersonate)      |
| manager      | Full operational control over a farm        |
| caretaker    | Day-to-day animal operations                |
| veterinarian | Health records focus                        |
| viewer       | Read-only                                   |

## Modules

- `animals`
- `breeding`
- `reminders`
- `areas`
- `collaborators`
- `reports`
- `invitations`

Each module supports CRUD actions: `create`, `read`, `update`, `delete`.

## Helpers

```ts
import { DEFAULT_PERMISSIONS, getDefaultPermissionsByRole } from '@/lib/...'
import { useFarmPermissions } from '@/hooks/useFarmPermissions'

const { hasPermissions } = useFarmPermissions()

if (hasPermissions('collaborators', 'delete')) {
  // show delete button
}

// Multiple actions (AND):
if (hasPermissions('animals', ['read', 'update'])) { ... }
```

## Per-role defaults

`DEFAULT_PERMISSIONS[role]` defines base permissions. Collaborators can have custom overrides stored per-farm.

## Related

- [features/auth.md](./auth.md)
- [features/farms.md](./farms.md)


## Gestión de accesos del equipo (2026-11-30)

En Granja → Equipo, el dueño y los colaboradores activos con rol gerente o administrador pueden editar permisos por módulo, revocar, reactivar y eliminar accesos. Los demás roles requieren el permiso correspondiente de `collaborators`. Se respetan los permisos persistidos de cada invitación, incluso una lista vacía; cambiar el rol desde el editor restablece sus valores iniciales. Gerentes y administradores conservan la gestión del equipo. Revocar conserva la invitación para reactivarla; eliminar borra el acceso, sin borrar la cuenta ni los registros de trabajo. Ambas acciones requieren confirmación identificando al colaborador. Los accesos revocados permanecen visibles. Los cambios de estado y los índices de miembros de la granja se guardan en un lote atómico. El asistente usa los permisos persistidos al revalidar operaciones; no administra accesos desde el chat.
