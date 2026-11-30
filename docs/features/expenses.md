---
title: Gastos de granja
description: Captura, consolidación mensual y respaldo de gastos.
audience: llm+human
last_updated: 2026-11-30
---

# Gastos de granja

Granja → Gastos reúne gastos propios y costos de registros antiguos y sanidad. El dueño y colaboradores activos admin o manager pueden consultar, crear, editar y eliminar. La decisión de incluir gerentes se confirmó el 2026-11-30; otros roles no tienen acceso a esta vista ni a Nuevo gasto. `canManageExpenses` es el único helper de autorización de interfaz y hooks. Las reglas generales de Firestore siguen exigiendo sesión; el aislamiento por granja/rol en reglas queda pendiente para toda la app.

`expenses` guarda `farmId`, `date`, `amountCents` (entero positivo en centésimas de la moneda de la granja), `category`, `concept`, `supplier`, `notes`, `animalIds`, `createdBy`, `createdAt`, `updatedAt`. Categorías: labor, machinery, repairs, feed, medicine, vet, transport, other_expense. Concepto hasta 200 caracteres. Animales opcionales.

El mes actual es inicial; se consulta también el mes anterior para comparación. La lista se ordena por fecha descendente; categorías filtran y muestran totales. Errores de carga se presentan como errores recuperables, nunca como un total cero. El estado Redux queda acotado por granja, usuario y mes.

Nuevo gasto usa el modal compartido con pie persistente, Monto centrado encima de Categoría, selector reutilizable DatePickerButtons y utilidades locales dateUtils. Proveedor, animales y notas se pliegan tras «Agregar detalles (animales, proveedores, notas)»; al editar datos existentes o preseleccionar animales se despliegan. Plegar conserva valores. El formulario evita envíos duplicados y conserva datos si falla. Eliminar solicita confirmación con concepto e importe.

Los gastos antiguos se deduplican por ID entre animals.records y animalRecords. AnimalRecord.cost está almacenado en pesos: se convierte a centavos para sumar. Un gasto antiguo se cuenta una vez; sanidad multiplica el costo unitario por animales distintos. Se excluyen registros revertidos. maintenance se presenta como repairs y equipment como machinery. El documento animalRecords prevalece sobre copias embebidas. Sanidad se consulta abriendo el detalle original; no se crea una segunda escritura financiera.

Los accesos Crear nuevo y registro nuevo abren este mismo modal, preservando animales seleccionados. No se habilitan herramientas del asistente para consultar ni ejecutar gastos; el asistente no debe afirmar que los registró.

Respaldos incluyen expenses, sus fechas, conteos, validación y remapeo de referencias a animales. Respaldos anteriores sin expenses se normalizan como lista vacía con advertencia. Reemplazar una granja elimina también sus gastos si el usuario tiene acceso. La eliminación definitiva administrativa incluye la colección expenses.

Relacionados: [Respaldos](backups.md), [Fechas](dates.md), [Flujos del asistente](../assistant/flows.md).


## Moneda de la granja

`Farm.currency` configura la moneda ISO 4217 desde Granja → Configuración. MXN es el valor por defecto de granjas y respaldos anteriores. El catálogo se obtiene de Intl.supportedValuesOf('currency'), sin limitarlo a una lista regional. Solo el propietario puede modificarla; los demás la consultan. Gastos, entradas monetarias reutilizables, Ventas y Estadísticas usan el mismo formato con código explícito. Cambiar moneda no convierte valores. El contrato de almacenamiento sigue siendo enteros de centésimas (dos decimales), incluso para monedas con otras convenciones de fracciones. No hay tipos de cambio ni contabilidad multimoneda dentro de una granja.

Los respaldos preservan currency, la validan y muestran la moneda antes de restaurar. Reemplazar aplica la moneda del respaldo; combinar exige la misma moneda para evitar mezclar importes. La suscripción de la plataforma conserva su moneda de facturación independiente.
