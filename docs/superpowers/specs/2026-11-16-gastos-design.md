# Gastos de la granja — diseño

Fecha: 2026-11-16 · Estado: listo para aprobación

## Intención

El ganadero necesita registrar **todos** los gastos del rancho en un solo lugar
(sueldos, maquinaria, reparaciones, alimento, medicamentos, visitas del
veterinario) y responder: **¿cuánto gasté este mes y en qué?**

Hoy solo existe "Gasto" como tipo de registro de animal: obliga a elegir
animales, no admite sueldos ni reparaciones, y la pestaña Gastos
(`InventoryTab`) lee solo los registros embebidos en `animal.records` (los de
la colección `animalRecords` probablemente no aparecen) y sumaría un gasto
múltiple una vez por animal.

## Objetivos

- Registrar un gasto de la granja sin animales: fecha, monto, tipo, concepto,
  proveedor opcional, notas opcionales, animales opcionales.
- Pestaña Gastos con selector de mes (por defecto el actual):
  - **Total del mes** y comparación con el mes anterior.
  - **Agrupado por tipo**: total y cantidad por categoría; tocar una categoría
    filtra la lista.
  - **Lista** de gastos del mes, más recientes primero.
- Unificado, sin doble captura:
  - Registros de sanidad con costo aparecen en la lista como "desde sanidad"
    (solo lectura ahí; se editan en el registro de sanidad). Categoría:
    `medicine` si es tratamiento/medicamento, `vet` si tiene veterinario o es
    revisión; regla exacta queda al builder documentarla.
  - Gastos antiguos (registros `type: 'expense'` de animales, embebidos o en
    `animalRecords`) aparecen como "registro de animal", contados **una vez**
    por registro aunque aplique a varios animales.
- Editar y eliminar gastos propios de la nueva colección.

## No objetivos

- Promedio de gasto por animal (retirado por el dueño, 2026-11-16).
- Costo por animal individual, rentabilidad o margen por venta.
- Repartir gastos entre animales.
- Presupuestos, gastos recurrentes automáticos, adjuntar facturas/fotos.
- Registrar gastos desde el asistente IA (posible después).
- Migrar los gastos antiguos a la nueva colección.

## Anti-objetivos

- Que un mismo gasto se sume dos veces (sanidad + gasto, o un gasto por N
  animales).
- Que un colaborador que no sea dueño o administrador vea los gastos en la app.

## Enfoque elegido (A)

| Opción | Resumen | Por qué sí / no |
| --- | --- | --- |
| **A. Colección `expenses` (elegida)** | Documento por gasto a nivel granja; `animalIds` opcional | Separa finanzas de la historia del animal; consultas por mes simples. Requiere reglas, respaldo y permisos. |
| B. `animalRecords` con `animals: []` | Reusar registros de animales | Historial, movimientos y asistente asumen animales; sueldos quedan forzados; totales por mes más frágiles. |

## Modelo

Tipo compartido en `packages/shared/src/types/expenses.ts`, exportado en
`src/index.ts`:

```ts
export const farm_expense_categories = [
  'labor',        // Sueldos
  'machinery',    // Maquinaria
  'repairs',      // Reparaciones / mantenimiento
  'feed',         // Alimento
  'medicine',     // Medicamentos
  'vet',          // Veterinario
  'transport',    // Transporte
  'other_expense' // Otro
] as const

interface FarmExpense {
  id: string
  farmId: string
  date: Date            // día del gasto (DateTimeInput + dateUtils)
  amountCents: number   // MXN en centavos enteros (lo que entrega MoneyInput)
  category: FarmExpenseCategory
  concept: string       // "Sueldo Juan semana 45"
  supplier?: string
  notes?: string
  animalIds?: string[]  // opcional, solo referencia
  createdBy: string
  createdAt: Date
  updatedAt: Date
}
```

- Categorías nuevas en su propio arreglo. Los gastos antiguos **no se
  reescriben**: al mostrarlos se mapean `maintenance → repairs`,
  `equipment → machinery`, el resto igual (decisión del diseñador).
  `expense_categories` antiguo se conserva para leer datos viejos. Labels,
  iconos y colores en un solo lugar (patrón de `animals.tsx`).
- Firestore: colección `expenses`, consulta `farmId == x` y rango de `date`
  del mes; índice compuesto `farmId + date desc` en `firestore.indexes.json`.
- Redux: `expensesSlice` (serializar Timestamps con `serializeObj`), hook
  `useExpensesCRUD` siguiendo `useSalesCRUD`.

## UI

- Pestaña **💰 Gastos** de la granja: reemplaza el contenido de `InventoryTab`
  (renombrar a `ExpensesTab`).

```
 Noviembre 2026  ◀ ▶                     [+ Nuevo gasto]
 ┌ Total del mes ┐ ┌ vs. octubre ┐
 │ $48,350       │ │ ▲ 12%       │
 └───────────────┘ └─────────────┘
 Por tipo:  👷 Sueldos $24,000 (4) · 🌾 Alimento $15,200 (3) · 🩺 Vet $3,500 (2) …
 ─────────────────────────────────────────────────────────
 14 nov  👷 Sueldo Juan sem. 45      $6,000            ⋯
 12 nov  🩺 Vacuna triple (sanidad)  $1,810  desde sanidad
 10 nov  🔧 Reparación bomba agua    $2,300            ⋯
```

- **Nuevo gasto**: modal con fecha (`DateTimeInput`), monto (`MoneyInput`),
  tipo (`InputIconSelect`), concepto, proveedor, notas, animales opcionales
  (`AnimalSelector`). Reutilizar `Button`/`Modal` existentes, estados hover,
  disabled y loading.
- Accesos: botón en la pestaña y opción "Nuevo gasto" en Crear nuevo
  (`QuickCreateButton`). El tipo "Gasto" en Nuevo registro de animales se
  redirige a este modal con los animales preseleccionados, para no mantener
  dos formas de crear gastos. Los gastos antiguos siguen editándose y
  eliminándose desde su registro de animal (`RecordForm`), sin opción de crear
  nuevos de ese tipo (decisión del diseñador). El asistente no crea gastos
  (no objetivo); sus docs se actualizan para reflejar el cambio de formulario.

## Reglas obligatorias del proyecto

- **Respaldo**: agregar `expenses` a `backup-serialization.ts` (export,
  normalización, conteo) y a `ModalRestoreBackup.tsx` (preview y restauración);
  respaldos viejos sin `expenses` se importan vacíos con advertencia.
- **Reglas Firestore**: producción hoy solo exige sesión (aislamiento por
  granja pendiente globalmente); no se empeora. Emulador igual.
- **Asistente**: cambiar el tipo "Gasto" del formulario de registros toca
  flujos documentados → actualizar `docs/assistant/` y `pnpm check:assistant-docs`.
- Errores de API genéricos; fechas por `dateUtils`.
- Docs: `docs/features/expenses.md` + índice.

## Cálculos

- **Unidades (hallazgo)**: `AnimalRecord.cost` está tipado como centavos, pero
  `RecordForm` → `buildRecordPayload` guarda **pesos** (`centavos / 100` →
  `parseFloat`) para sanidad y gasto, y `ModalRecordDetail` lo muestra como
  pesos. `InventoryTab` divide entre 100 otra vez (bug: $1,000 se ve como $10).
  Decisión: el dato almacenado en registros de animales es **pesos**; corregir
  el comentario del tipo a `// pesos`. Al sumar: `cost × 100` → centavos. La
  colección nueva guarda centavos enteros. Sumas siempre en centavos.

- Sanidad con costo: el campo se captura como **costo por animal** en modo
  masivo → total = `cost × animales del registro`; individual = `cost`.
- Gastos antiguos: total = `cost` del registro, una vez por ID de registro
  (deduplicar entre `animal.records` y `animalRecords`).
- Mes = rango local de la granja (zona del navegador, `dateUtils`).

## Permisos (decisión del dueño, 2026-11-16)

- Solo el **dueño** de la granja (`currentFarm.ownerId === user.id`) y
  colaboradores activos con rol **`admin` o `manager`** ven la pestaña Gastos, crean, editan y
  eliminan gastos (gerentes incluidos por decisión del 2026-11-30). `caretaker`, `veterinarian` y `viewer` no ven
  la pestaña ni el acceso "Nuevo gasto".
- Sin módulo nuevo de permisos por ahora: se decide por propietario/rol en un
  helper único (p. ej. `canManageExpenses`) reutilizado por pestaña, botón y
  hook. Si después se quiere granularidad, se agrega módulo `expenses`.
- Los registros de sanidad con costo los siguen creando los roles que hoy
  pueden; solo la vista consolidada queda restringida.
- **Limitación conocida, aceptada**: las reglas de Firestore en producción
  solo exigen sesión; la restricción es de interfaz. Aislar `expenses` por
  granja/rol en reglas queda como trabajo aparte (junto al aislamiento
  pendiente de toda la app).

## Queda al builder

- Nombres de componentes, estructura de archivos, estilos.
- Regla exacta sanidad → `medicine`/`vet` (documentarla).
- Pruebas: unidad de cálculos (total, comparación mensual, dedupe, sanidad masiva),
  componente de pestaña y modal, respaldo ida y vuelta.


## Ampliación autorizada 2026-11-30: Insumos

La decisión de mantener todos los detalles solo en Concepto queda reemplazada para Alimento/Medicamentos: producto, cantidad y unidad estructurados permiten medir existencias y consumo general. Compras se vinculan con Gastos y se guardan atómicamente. Entradas sin compra no generan gasto. Especificación implementada en [Inventario de insumos](../../features/supplies.md). El acceso se amplió a gerentes activos por decisión del propietario del 2026-11-30.
