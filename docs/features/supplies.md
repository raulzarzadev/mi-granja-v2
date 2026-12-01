---
title: Inventario de insumos
description: Existencias generales, compras vinculadas y consumo de alimento, medicamentos y otros insumos.
audience: llm+human
last_updated: 2026-11-30
---

# Inventario de insumos

Granja muestra Estadísticas, Ventas, Gastos e Insumos. «Inventario de insumos» registra existencias generales, sin asignación por animal, grupo o área en esta primera versión. Acceden dueño y colaboradores activos admin/manager, igual que Gastos; las limitaciones de aislamiento en reglas existentes siguen documentadas en [Gastos](expenses.md).

## Productos y unidades

`supplies` contiene id, farmId, name (hasta 120 caracteres), category (feed, medicine, other), unit (kg, L, unidad), stockMilli, createdAt y updatedAt. Cantidades en milésimas enteras, positivas en movimientos y no negativas en existencias; hasta tres decimales almacenados. La captura muestra separadores de miles y admite dos decimales, completados al salir del campo; conserva la precisión de cantidades históricas sin editarlas. No sumar unidades incompatibles. La unidad de un producto existente no cambia. Para comprar 2 bultos de 40 kg se capturan 80 kg; no hay catálogo de presentaciones ni conversión automática de unidades.

`supplyMovements` contiene id, farmId, supplyId, kind (purchase, entry, consumption), quantityMilli, date, notes, expenseId solo en compras, createdBy y createdAt. Historial ordenado por fecha descendente, filtrable por producto. No hay costo promedio ni valorización de existencias todavía.

## Compras y consumo

Gastos → Alimento/Medicamentos muestra producto existente o nuevo, cantidad y unidad. Monto sigue siendo el importe total en la moneda de la granja. Concepto es opcional en estas compras y se genera con producto y cantidad si queda vacío. FarmExpense.purchase conserva supplyId/name/unit/quantityMilli. `writeExpenseWithSupply` guarda gasto, saldo y entrada con una sola transacción Firestore. El ID de la entrada es purchase-{expenseId}. Edición aplica la diferencia entre compra anterior y nueva, sin duplicar movimiento. Eliminar quita la entrada y su cantidad; se rechaza si el saldo quedaría negativo. Los demás gastos no generan inventario.

Los gastos anteriores sin purchase no crean stock automáticamente. Al editarlos se puede elegir expresamente «Ingresar esta compra anterior a Insumos». No se infieren kilos ni litros desde conceptos, importes o registros históricos de sanidad.

Insumos → Entrada sin compra registra existencias iniciales o ingresos sin gasto, con producto, cantidad, unidad, fecha y motivo opcional. No crea una transacción financiera. Registrar compra abre el mismo ModalExpense en Alimento. Consumo descuenta del saldo general, con cantidad, fecha y nota; `writeSupplyMovement` vuelve a leer el saldo dentro de una transacción y rechaza insuficiencia, unidades incompatibles o referencias de otra granja. Medicamentos registrados en sanidad no descuentan automáticamente existencias.

## Respaldos y eliminación

Exportar incluye supplies y supplyMovements con fechas y conteos. El validador comprueba cantidades, unidades, referencias, vínculos de compra únicos y que cada saldo coincida con entradas menos consumos. Respaldos anteriores sin colecciones nuevas importan listas vacías con advertencia. Restaurar remapea producto y gasto en ambos lados de cada vínculo y recalcula purchase-{nuevoExpenseId}. Combinar incorpora productos con IDs nuevos y no fusiona nombres automáticamente. Reemplazar retira las colecciones anteriores cuando se tiene acceso. La eliminación definitiva de granja incluye ambas colecciones.

## Asistente

No se habilitan nuevas herramientas de IA ni fuentes de inventario en esta versión. Orientar al usuario a los formularios compartidos; no afirmar que una compra o consumo se guardó sin comprobante persistido. Las funciones de dominio anteriores son la autoridad para futuras integraciones.


## Equipamiento y fotos (2026-11-30)

La categoría machinery se muestra como Equipamiento. Compras crean fichas vinculadas por equipmentPurchase.equipmentId, mientras reparaciones pueden referenciar repairEquipmentId. Los insumos conservan su flujo de existencias separado. Gastos, insumos y equipos admiten photoUrls (hasta 12 enlaces), preservadas por respaldos. Ver [Equipamiento](equipment.md) y [Fotos](photos.md) para el contrato y las reglas de almacenamiento.

En Insumos, Registrar entrada permite elegir compra vinculada a Gastos o entrada sin compra. Registrar salida permite elegir consumo o venta. La venta descuenta existencias y guarda el importe total en centésimas en el mismo movimiento. Granja → Ventas muestra estas operaciones en Ventas de insumos.
