---
title: Equipamiento
description: Maquinaria, herramientas e infraestructura con compras y reparaciones vinculadas.
audience: llm+human
last_updated: 2026-11-30
---

# Equipamiento

Granja → Equipamiento agrupa Maquinaria, Herramientas e Infraestructura. Dueño y colaboradores activos admin/manager tienen acceso, igual que Gastos e Insumos. La sección filtra por tipo y nombre/identificador. Crear o editar abre el modal compartido con pie persistente; las fotos y notas son opcionales.

## Fichas

Colección equipment: id, farmId, name (120 caracteres), kind (machinery/tool/infrastructure), status (active/maintenance/retired), serialNumber (120), notes (2000), acquiredAt opcional, purchaseExpenseId opcional, photoUrls opcional, createdBy, createdAt, updatedAt. Estados visibles: En uso, En mantenimiento, De baja. Las fichas se dan de baja mediante estado; no se destruye su historial. La fecha de adquisición puede omitirse al registrar lo existente, sin inventar una compra.

## Compras y reparaciones

La categoría histórica machinery de Gastos se presenta como Equipamiento. Una compra nueva captura nombre, tipo y serie opcional; `writeFarmExpense` crea gasto y ficha dentro de la misma transacción. FarmExpense.equipmentPurchase contiene solo equipmentId; equipment.purchaseExpenseId apunta al gasto. Una compra representa una ficha, sin depreciación, conversión de moneda ni duplicación del importe en el equipo. La fecha de adquisición se toma de la compra. El concepto puede generarse del nombre. Las compras antiguas no generan fichas por inferencia; su editor ofrece crearlas explícitamente.

Editar el importe de la compra conserva la misma ficha y sus metadatos/fotos; nombre/tipo/serie/estado se editan desde Equipamiento. La fecha vinculada se corrige desde el gasto. Eliminar el gasto conserva el equipo y sus reparaciones y retira purchaseExpenseId en la misma transacción. La confirmación lo explica.

Registrar existente crea solo la ficha, sin gasto. Registrar reparación abre ModalExpense con categoría repairs y repairEquipmentId preseleccionado. También se puede seleccionar equipo desde Gastos → Reparaciones; la referencia debe pertenecer a la granja. La ficha muestra compra, reparaciones y total de reparaciones, consultados desde expenses; no guarda copias de los costos. Los estados se cambian manualmente: una reparación no cambia el estado automáticamente.

## Respaldos

Exporta equipment, fotos como enlaces y conteos. Valida tipos, estados, fechas y vínculos recíprocos entre ficha/compra y referencias de reparaciones. Restaurar genera IDs nuevos y remapea equipmentPurchase.equipmentId, repairEquipmentId y purchaseExpenseId conjuntamente. Los respaldos antiguos sin equipment importan lista vacía con advertencia. Reemplazar y eliminar definitivamente una granja incluyen equipment.

No hay acciones nuevas habilitadas para el asistente. El dominio compartido valida antes de escribir y las transacciones persisten un resultado completo o ninguno. Relacionados: [Gastos](expenses.md), [Insumos](supplies.md), [Fotos](photos.md).
