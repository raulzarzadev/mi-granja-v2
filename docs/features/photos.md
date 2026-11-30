---
title: Fotos de registros de granja
description: Fotos opcionales de gastos, insumos y equipamiento con compresión y guardado explícito.
audience: llm+human
last_updated: 2026-11-30
---

# Fotos de gastos, insumos y equipamiento

Los tres modelos aceptan photoUrls?: string[]. PhotoAttachments reutiliza compressAnimalPhoto: originales hasta 50 MB, orientación y reencodificación, lado máximo 1920 px, WebP/JPEG optimizados hacia 450 KB, conversión bajo demanda de HEIC/TIFF. Hasta 12 fotos por registro. Los documentos guardan URLs válidas HTTPS (HTTP local solo para emuladores), nunca archivos, blobs ni datos base64.

Gastos muestra fotos dentro de Agregar detalles; Equipamiento en la ficha; Insumos al registrar un producto sin compra o mediante Fotos en la lista. Las galerías son independientes: un recibo del gasto no se copia como imagen del producto o máquina. Las fotos se preparan y suben al seleccionarlas, pero el vínculo con el documento solo se persiste al guardar el formulario. Mientras se procesan, se bloquean guardado duplicado/cierre y los campos afectados. Si falla la subida o escritura, las fotos anteriores y el borrador siguen disponibles para reintentar. Quitar pide confirmación y se aplica al guardar; no borra el archivo compartido del almacenamiento. Cancelar una selección ya subida puede dejar un archivo sin referencia, igual que el flujo de fotos de animales; no hay limpieza automática en este cambio.

uploadFarmPhoto utiliza users/{userId}/farm-photos/{UUID}.webp|jpg. Las reglas permiten crear imágenes nuevas y leer/borrar solo al usuario del namespace, sin sobrescrituras, con límite de 10 MB y MIME de imagen. Los colaboradores ven los enlaces de descarga persistidos en los documentos a los que tienen acceso; se mantiene el patrón de fotos de animales. Las reglas nuevas deben acompañar el despliegue de la funcionalidad.

Los respaldos preservan URLs y orden de fotos, con validación de cantidad y protocolos; no incrustan ni copian archivos. La disponibilidad al restaurar depende de que el archivo original siga existiendo. No se agrega análisis visual/OCR ni acciones de fotos al asistente.
