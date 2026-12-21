---
title: Conocimiento del asistente
description: Organización propuesta de documentos estáticos y datos actuales de cada granja.
audience: llm+human
last_updated: 2026-11-01
---

# Conocimiento organizado y actualizado

Estado: **documentos por tema implementados en `lib/ai/knowledge.ts`, con recuperación iterativa controlada desde la orquestación del chat**. Volver al [plan principal](README.md).

## Dos fuentes con ciclos diferentes

**Conocimiento del producto:** documentación versionada con el código: flujos, campos, validaciones, navegación y referencias por especie. Vive en `docs/assistant/` y en los contratos ejecutables correspondientes. El catálogo tipado de `lib/ai/operations.ts` alimenta el documento de operaciones. Las instrucciones del proveedor deben consultar ese catálogo en lugar de conservar otro ejecutor o esquema de acciones.

**Datos de la granja:** documentos lógicos JSON generados al consultar Firestore, bajo la identidad y permisos actuales. No guardar copias manuales en Git ni exportar archivos de todas las granjas a una carpeta accesible por el modelo. Firestore conserva la fuente de verdad; estos archivos son vistas legibles y organizadas por tema.

Seguridad de infraestructura (2026-11-12): las reglas de producción de Firestore
exigen sesión como contención del acceso anónimo previo. Todavía no aíslan
clientes autenticados por granja ni protegen colecciones exclusivas del servidor;
las validaciones del asistente en servidor no sustituyen esa migración pendiente.
El SDK Admin usado por el asistente no depende de las reglas del SDK cliente.

No hace falta una base vectorial para saber cuántas crías hay o qué monta está activa. Son consultas estructuradas a datos actuales. Considerar búsqueda semántica posteriormente para guías extensas; nunca usar un índice semántico como autoridad para saldos, estados o permisos.

## Índice lógico implementado

| Documento | Contenido | Fuentes y cálculos |
| --- | --- | --- |
| `index` del paquete | Granja, instante de lectura, zona horaria efectiva, permisos, versiones y documentos disponibles | Acceso resuelto en servidor; catálogo de documentos. Se publica como objeto `index`, no como archivo físico |
| `granja/resumen.json` | Conteos agregados por especie, género, estado y etapa; pendientes por categoría | Cálculos vigentes de `buildAiContext`; contar el conjunto autorizado completo |
| `animales/catalogo.json` | Referencias visibles, datos esenciales, estado y relaciones | Colección `animals` filtrada por granja; etapas calculadas por las utilidades actuales |
| `animales/{referencia}.json` | Ficha y registros autorizados de un animal exacto | Resolución inequívoca del lado del servidor; ID interno nunca elegido libremente por el modelo |
| `pendientes/destetes.json` | Crías activas sin destetar, fecha estimada, días restantes, madre y motivo | `getWeaningDueDate`, `getWeaningStatus`, `isActiveCalf`; configuración real por especie |
| `reproduccion/empadres.json` | Montas activas/terminadas, macho, hembras y resultados pendientes | `breedingRecords` y animales relacionados; estado vigente y permisos de ambos módulos |
| `reproduccion/partos.json` | Gestaciones confirmadas pendientes, fechas esperadas y origen | Registros de reproducción y gestación vigente; nunca asumir un parto ocurrido |
| `produccion/leche.json` | Lactancias y ordeños del período pedido | Registros de leche y propósito real de cada madre |
| `historial/movimientos.json` | Eventos reales ordenados y enlaces a registros | Unificar las fuentes actuales, incluyendo movimientos centrales; deduplicar por identificador, no por título |
| `pendientes/recordatorios.json` | Recordatorios pendientes autorizados | Colección `reminders`; la lista completa vive en la página `/recordatorios` y en la pestaña Recordatorios del dashboard (`?dashboard-main=recordatorios`) |
| `operaciones/catalogo.json` | Qué puede consultarse/prepararse/ejecutarse y versión de cada flujo | Registro tipado de operaciones y permisos efectivos de la solicitud |
| `referencias/especies.json` | Destete, gestación, edades y condiciones de referencia | `ANIMAL_BREEDING_CONFIGS` y descripciones compartidas, sin duplicar cifras en prompts |

Estas rutas son identificadores controlados del catálogo, no rutas del disco ni consultas arbitrarias construidas por el modelo.

## Lectura por consulta

1. Autenticar al usuario y resolver acceso a la granja en el servidor.
2. Preparar el índice y resumen autorizado; determinar los temas y entidades del mensaje y las referencias conversacionales necesarias.
3. Recuperar los documentos relevantes mediante herramientas de lectura con parámetros validados. La primera versión concentra la recuperación en `read_document` con una ruta del catálogo y parámetros controlados. Los nombres de herramientas especializadas (`get_animal`, `list_weaning_pending`, etc.) quedan como una posible descomposición posterior, no son endpoints que el modelo pueda inventar.
4. Devolver documentos con metadatos. Ante ambigüedad o datos insuficientes, pedir aclaración o recuperar otra página. Una frase como «sí, esa hembra» debe resolverse en la conversación y revalidarse contra datos actuales.
5. Responder con datos leídos en esta solicitud. El historial ayuda a entender la pregunta; no reemplaza la lectura vigente.
6. Antes de confirmar cualquier escritura, volver a leer las entidades involucradas y comprobar cambios relevantes. Después del resultado, invalidar vistas afectadas y refrescar el contexto.

La primera implementación usa un constructor determinista por tema (`buildAiContext` → `buildAiKnowledge`) y expone paginación mediante `options.page`: `topic`, `offset`, `limit`, con límite máximo 150. El cursor es el siguiente offset serializado. La orquestación permite lecturas internas `read_document` para solicitar documentos y páginas del catálogo, con un máximo de cuatro pasos. Las rutas y parámetros se validan; no hay lectura arbitraria de disco ni consultas de Firestore generadas por el modelo. Si el presupuesto de lectura no alcanza, debe indicarse el recorte.

La selección incluye referencias de mensajes anteriores suministradas por la ruta del chat, pero las entidades se vuelven a leer de Firestore. Una ficha `animales/{referencia}.json` aparece solo para referencias exactas presentes en la selección; los IDs internos no forman parte de esa ficha.

## Contrato de documento

Ejemplo ilustrativo del contrato, sin datos reales:

```json
{
  "path": "pendientes/destetes.json",
  "schemaVersion": 1,
  "generatedAt": "ISO-8601",
  "source": ["animals", "species-config"],
  "available": true,
  "loaded": true,
  "coverage": { "returned": 0, "total": 0, "hasMore": false, "cursor": null },
  "data": []
}
```

- `available: false` significa módulo restringido: su contenido es `null` y su total es `null`, **no cero registros**. `loaded: false` con `available: true` indica que el tema tiene acceso pero su detalle no se cargó. No afirmar ausencia a partir de ese estado.
- Un error de lectura hace fallar la consulta, en vez de transformar la fuente en una lista vacía. Esta versión no implementa respuestas parciales por fuente.
- Cada lista tiene cobertura y paginación. El total del catálogo se refiere al conjunto seleccionado (por ejemplo, referencias exactas); los totales globales de granja están en `granja/resumen.json`. Nunca inferir un total contando una página, ni afirmar «no existe» porque no apareció en los primeros resultados.
- Las cifras de resumen se calculan de forma determinista. El modelo explica resultados, no recalcula conteos a mano.
- Fechas guardadas y presentación deben respetar la política de [fechas](../features/dates.md). La zona efectiva se resuelve usando `farm.timeZone`, la zona válida enviada por el navegador o UTC; se informa en `index.timeZone`. Las fechas sin hora conservan su día y los instantes se interpretan en esa zona, nunca usando por accidente la zona del servidor.
- Metadatos de lectura no equivalen a una transacción global de toda la granja. Una operación siempre relee sus propios documentos en la transacción.
- Evitar datos personales innecesarios. Las credenciales y claves de proveedores nunca forman parte del conocimiento.

## Fuentes actuales y puntos de cambio

| Cambio del producto | Revisar |
| --- | --- |
| Campos, estado o etapa de animales | `packages/shared/src/types/animals.tsx`, `animal-utils`, `animal-registration-stages`, `buildAiContext` |
| Edades, destete o gestación de referencia | `packages/shared/src/lib/animalBreedingConfig.ts`, guía rápida y documento de referencias |
| Montas y resultados | Tipos de `breedings`, formularios, cálculos de etapa y contexto reproductivo |
| Registros centrales o reversión | `record-movements.ts`, `useRecordMovements`, lector del historial del asistente |
| Permisos | Tipos de permisos, resolutores de acceso y esquema de cada herramienta |
| Navegación | Dashboard, `QuickCreateButton`, enlaces del catálogo y guías; no conservar rutas antiguas dentro del prompt |

Fuentes de implementación: `apps/dashboard/src/lib/ai/actions.ts` (`buildAiContext`), `knowledge.ts`, `knowledge-records.ts`, `knowledge-dates.ts`, `context-relevance.ts`, `context-serialization.ts`, `time-zone.ts`, `chat-service.ts` y `system-prompt.ts`. El inventario verificable está en [manifest.json](manifest.json).

## API de integración y contenido

- `buildAiKnowledge(farmId, message, access, { farmName, timeZone, operations, page })` relee las fuentes y devuelve el paquete.
- `knowledgeContextToFiles(context, farmId, options)` proyecta un contexto ya leído sin nuevas consultas.
- `documents[path]` contiene `{ path, schemaVersion, generatedAt, source, available, loaded, coverage, data }`.
- `granja/resumen.json.data` contiene `{ resumen, accionesRecomendadas, nota }`.
- `reproduccion/empadres.json.data` contiene `{ records, confirmarGestacion }`; `reproduccion/partos.json.data` contiene los partos previstos y la orientación del flujo.
- `produccion/leche.json.data` contiene `{ resumen, animales }`.
- `historial/movimientos.json.data` es una lista de eventos deduplicados con `id`, `animales`, fecha, momento, tipo y detalle.
- Los documentos de catálogo de animales, recordatorios, especies y operaciones contienen listas. Los detalles no autorizados o no cargados son `null`.

`knowledge-records.ts` combina registros embebidos, registros centrales y comprobantes. El comprobante determina si un evento fue deshecho. Un mismo movimiento masivo se cuenta una vez y conserva la lista de animales afectados. Las gestaciones pendientes provienen de hembras activas con gestación actual; una confirmación histórica del empadre no recrea un embarazo retirado.

La confirmación de gestación pasa la zona efectiva al servicio compartido mediante `context.timeZone`; `lib/domain/farm-calendar.ts` suma días de calendario para calcular partos esperados. El adaptador manual y el del asistente usan la misma función de dominio. Cambiar este cálculo exige revisar conocimiento y flujos, no solo el texto del modelo.

Los mensajes pueden referenciar hasta diez IDs de propuesta por lote (`proposalIds`). El contexto verifica hasta 30 propuestas recientes con el mismo usuario, granja y conversación; incluye sus comprobantes para evitar repetir movimientos. El texto del chat y la agrupación local no demuestran ejecución.

`register_death` usa los motivos existentes de `lib/animal-discharge.ts` y el servicio compartido de movimientos. Tras confirmar, los animales pasan a muerto y el evento de muerte se refleja en historial/movimientos y en la siguiente lectura del catálogo; no hay una fuente paralela exclusiva del asistente.

Administración → IA muestra consumo por cliente desde `aiUsage`: consultas exitosas, tokens y costo reportado en USD para hoy/7/30/90 días, con búsqueda por nombre/correo y orden por costo/tokens. No estima tarifas ni reconstruye costos históricos ausentes. «Sin costo reportado» no significa uso gratuito; BYOK puede facturarse por separado. No expone esta información a usuarios sin permisos de administrador.

Cuotas de IA. `settings/billing.aiMonthlyUsd` define el límite por plan. Antes del primer guardado se lee la antigua configuración para conservar los presupuestos reales y sustituir las consultas diarias por USD 1 al mes. `subscriptions/{uid}` identifica el plan y su estado. `aiCreditWallets/{uid}` guarda el gasto del mes en `calendar` y los ciclos pagados con sus comprobantes en `grants`. `aiUsageReservations` controla reservas y liquidaciones. `aiUsage` conserva estadísticas diarias. El acceso ilimitado sigue separado. El saldo puede ser negativo hasta la renovación. La marca `needsReconciliation` indica un costo pendiente, distinto de agotar el saldo. Una reserva sin envío al proveedor no consume saldo.

Administración → Usuarios → Gestionar plan muestra el consumo histórico del usuario seleccionado (consultas, tokens y costo reportado en USD). Comparte el resumen de acceso a IA y señala los costos parciales. El selector muestra el presupuesto mensual del plan desde la configuración de precios.

GET y PUT de `/api/admin/ai-access?userId=…` exigen un correo administrador autorizado. El documento privado `aiChatHistory/{uid}/settings/access` guarda enabled, until (YYYY-MM-DD inclusive o null), updatedBy, updatedAt y el bloqueo de la solicitud. La subcolección changes audita cada cambio. El modo unlimited suma consumo en aiUsage y se excluye del gasto mensual y registra unlimitedCount.

Fotos de animales: `Animal.imageUrl` es portada y `imageUrls` la galería. La UI
comprime antes de subir a Storage; el respaldo conserva enlaces. Estos campos
no demuestran eventos de sanidad ni parentescos y el asistente no analiza ni carga
fotos mediante sus acciones actuales.

Las áreas pueden incluir `areaM2`, superficie manual en metros cuadrados.
`capacity` es un dato histórico de cantidad de animales y no debe interpretarse
como superficie. El contorno normalizado del lienzo no representa una escala
geográfica ni permite deducir metros cuadrados.


La asignación manual de áreas usa un overlay optimista y colas por animal en el
cliente: una ficha movida aún puede estar pendiente de confirmación del servidor.
Los borradores/comprobantes del asistente siguen basándose en Firestore y no en
ese overlay. Sacar a todos espera persistencia real y conserva su confirmación.


### Consultas administrativas de IA

`aiChatHistory/{userId}/queries` conserva nuevas preguntas y respuestas para soporte administrativo. No es fuente de conocimiento del modelo, autoridad de propuestas ni fuente de movimientos. Se accede solo mediante `/api/admin/ai-history`, tras validar administrador; reglas de Firestore excluyen acceso directo de clientes. Ver [historial administrativo](README.md#historial-administrativo).


### Navegación de registros

En `/registro/nuevo`, el orden manual es Tipo y Fecha → Animales → Detalles. La preselección desde una ficha se conserva; no omite el primer paso. No cambia los contratos de movimientos ni la preparación y confirmación de propuestas del chat.


El resumen de una gestante en Cambio de etapa lee su monta confirmada sin parto/aborto; muestra parto aproximado, padre y monta. Si faltan datos o hay varias montas compatibles, lo indica sin inventar asociaciones.


En Registrar nuevo animal → Parto se elige una madre activa y se revisan las crías antes de guardar. Sin gestación vigente, las altas vinculadas acreditan la filiación, pero no confirman una gestación ni cierran un empadre. Con gestación vigente se requiere el comprobante del movimiento de parto. Crear una madre persiste por separado aunque se cancele la captura de crías.

Registrar parto desde Cambio de etapa reutiliza el formulario y movimiento de parto existentes. Abrir o cancelar no persiste nada. La confirmación exitosa requiere el movimiento guardado.


En Cambio de etapa, un animal en empadre debe configurar su monta o salir mediante los flujos compartidos. Sacar al macho o a la última hembra advierte que elimina el empadre completo. No se realiza ningún movimiento al abrir estas acciones.


## Gestión de accesos del equipo (2026-11-30)

En Granja → Equipo, el dueño y los colaboradores activos con rol gerente o administrador pueden editar permisos por módulo, revocar, reactivar y eliminar accesos. Los demás roles requieren el permiso correspondiente de `collaborators`. Se respetan los permisos persistidos de cada invitación, incluso una lista vacía; cambiar el rol desde el editor restablece sus valores iniciales. Gerentes y administradores conservan la gestión del equipo. Revocar conserva la invitación para reactivarla; eliminar borra el acceso, sin borrar la cuenta ni los registros de trabajo. Ambas acciones requieren confirmación identificando al colaborador. Los accesos revocados permanecen visibles. Los cambios de estado y los índices de miembros de la granja se guardan en un lote atómico. El asistente usa los permisos persistidos al revalidar operaciones; no administra accesos desde el chat.


### Código de acceso desde invitaciones (2026-11-30)

La confirmación de invitación permite escribir un código recibido previamente sin pedir otro, incluso después de recargar o de un límite de reenvíos. Un campo único de seis dígitos admite pegado y autocompletado. Verificar inicia sesión con el correo invitado y continúa la aceptación en la misma página. En desarrollo con emuladores, el `devCode` devuelto por la API se rellena automáticamente; producción sigue requiriendo el código del correo. No cambia la caducidad ni los límites de envío o verificación.


La sección de gestión de accesos se llama **Colaboradores** (antes Equipo), con icono de persona con casco. Su navegación y permisos se conservan.


El selector de granja usa una sola fila compacta: avatar, nombre, etiqueta «Colaborador: Gerente» (con el rol correspondiente) para quien no es propietario y flecha. El rol específico se mantiene en el desplegable; no cambia los permisos.


El selector de granja se ubica a la izquierda del navbar, con «Colaborador: rol». El logo de la granja/app queda centrado en escritorio; las acciones de usuario quedan a la derecha. En móvil, el selector ocupa una segunda fila compacta a la izquierda para evitar solapamientos. Se retira el selector duplicado encima del contenido del dashboard.


Perfil se abre desde «Mi Perfil» en el menú de usuario del navbar (`/?dashboard-main=perfil`). Se oculta de la navegación principal y del lateral, incluidos sus submenús; sus secciones permanecen dentro de la vista Perfil.


El menú de usuario muestra nombre y correo en cabecera, con «Ver perfil» enlazando a `/?dashboard-main=perfil`. Sustituye al enlace «Mi Perfil» anterior. El plan y su uso se presentan como una fila compacta con acceso a planes; se conservan las acciones administrativas y cerrar sesión.


Registros muestra el historial cargado completo, sin paginación y ordenado por creación descendente. No limita implícitamente a la última semana. Los filtros de fecha solo se aplican cuando el usuario los selecciona. Los contadores laterales representan registros por tipo antes de filtros y agrupación masiva.


Recordatorios tiene una sola ubicación: `/?dashboard-main=recordatorios`. «Ver todos» de la campana, correos, push y enlaces del asistente abren esa sección del dashboard. La ruta antigua `/recordatorios` redirige conservando sus parámetros; no renderiza una página independiente.


## Submenús persistentes en escritorio

Para «¿Cuántos partos hay pendientes?» el chat lee `reproduccion/partos.json.data.partosEnRecordatorios` antes de paginar. Informa los vencidos del contador Partos, los de hoy y los de mañana a siete días en la zona horaria efectiva. Usa la gestación activa y la misma selección de empadre que Recordatorios. Requiere lectura de animales y empadres. Si faltan datos informa la limitación. La respuesta directa no llama al proveedor, cuesta cero USD y no ejecuta movimientos.

Recordatorios conserva Todos, Partos y Destetes. Todos incluye los avisos independientes. Cuando coinciden el título «Destete pendiente: número», el único animal asociado y el día local del vencimiento, la tarea de destete tiene prioridad en la lista y en la campana de vencidos. Se conservan los datos guardados y el historial de completados.

Recordatorios expone Todos, Partos y Destetes; Empadres expone En curso y Terminados. Los submenús del lateral permanecen visibles al cambiar de sección, incluido Granja y los tipos de Registros ya consultados. Se conserva solo la metadata de navegación de vistas inactivas; el contenido se desmonta y al seleccionar un filtro se activa su sección antes de aplicarlo con el controlador vigente. Las subsecciones con URL se abren directamente por sus parámetros `reminders-section`, `breedings-section` y `farm-tabs`. No cambia permisos ni ejecuta movimientos. En móvil permanecen las pestañas de cada vista.


La ficha de cada animal presenta tres pestañas. Información reúne los datos del animal, la ubicación y las notas. La guía de la etapa actual y los datos de registro se pueden desplegar. Genética reúne el árbol familiar y la consanguinidad. En Detalle del parentesco, cada árbol conecta al antepasado común con el semental y la hembra. Las etiquetas abren fichas y el contorno punteado indica una referencia sin ficha. Registros muestra el historial y permite abrir un nuevo registro. La cámara abre las fotos y el menú de acciones conserva la edición, el cambio de etapa y las bajas.

En Animales y Empadres, los filtros de Estado, Especie, Género, Etapa, Reproducción y Área admiten varias opciones. Se acepta cualquiera dentro del mismo filtro y se exige coincidencia entre filtros en el mismo animal. Área incluye las áreas activas y «Sin área asignada». Borrar filtros vuelve a Activo. Estos filtros solo cambian la vista.

En Nuevo registro → Empadre y en el formulario de empadre se pueden elegir primero las hembras. Elegir o quitar el macho conserva las hembras. En el formulario de empadre, las hembras elegidas se muestran una sola vez debajo del buscador. Con dos o más hembras, «Ordenar por» cambia el orden visual sin modificar los datos de gestación. Para continuar y guardar se requiere un macho reproductor y al menos una hembra de la misma especie. Si se seleccionan varias especies por área, hay que quitar las incompatibles.

Animales abre Estadísticas por defecto cuando no se indica otra subsección en la URL. Etapas muestra solo las opciones con animales según los filtros activos. Si la etapa elegida queda vacía, se muestra la primera disponible. En móvil aparecen Todos y Etapas en la primera fila, Áreas y Estadísticas en la segunda. Los submenús anidados, como Etapas y sus vistas de empadres, se agrupan bajo un título y resaltan la opción activa en verde claro. En Animales y Empadres, el buscador de animales y los filtros se fijan justo encima de la navegación inferior. Recordatorios mantiene su búsqueda en esa misma posición. Al abrir el teclado en iPhone o Android, la navegación inferior se oculta y el buscador queda justo sobre el teclado. Al cerrarlo vuelve la navegación. En Todos, la cuadrícula muestra etiquetas que abren la ficha o marcan animales en modo de selección. En escritorio las pestañas mantienen el orden Estadísticas, Todos, Etapas y Áreas. Los enlaces explícitos a las demás subsecciones se conservan.


El lateral de escritorio mantiene Asistente IA en una cabecera fija. Crear nuevo y las secciones se desplazan en un área independiente debajo. La tarjeta usa mayor ancho con menos relleno y separación exterior para priorizar el espacio de navegación.


En Recordatorios → Todos se muestra una lista única de partos, destetes y recordatorios pendientes, ordenada por fecha prevista descendente (la más reciente primero), sin grupos colapsados. Las otras pestañas conservan sus filtros por tipo; completados sigue separado.


Recordatorios usa una tabla con Fecha prevista, Tipo, Pendiente, Animal y Estado. Los vencidos aparecen primero; orden inicial por fecha ascendente dentro de vencidos y próximos. Las cabeceras permiten ordenar por fecha, tipo, pendiente y animal sin desplazar vencidos detrás de próximos. Pulsar el pendiente abre el modal existente y mantiene los formularios de registro de parto/destete.


Los contadores de Recordatorios (Todos, Partos y Destetes) indican solo pendientes vencidos: fecha anterior al inicio del día local. Hoy, próximos y completados no se cuentan; la tabla conserva todos los pendientes. El mismo conteo se refleja en sus submenús laterales.


Las columnas de pendientes son Creado hace, Vencimiento, Tipo y Animal(es). Creado hace usa createdAt del recordatorio; las tareas calculadas sin creación persistida muestran —. Vencimiento conserva fecha y tiempo relativo; las acciones se abren desde Tipo con el título del pendiente debajo. Vencidos siempre primero.


En móvil, las subsecciones de Animales, Etapas, Empadres, Recordatorios, Granja y Perfil usan dos botones por fila. Historial usa la misma distribución para los tipos de registro disponibles. Los contadores y permisos siguen las reglas de cada sección.

Después de Granja aparece Historial en la barra inferior móvil e Historial de registros en la barra lateral de escritorio. Ambos conservan la URL `?dashboard-main=registros` y sus filtros.


## Gastos de granja (2026-11-30)

La vista Granja → Gastos permite al dueño y colaboradores activos admin y manager gestionar gastos con monto entero en centésimas de la moneda de la granja, categoría, concepto y fecha. Animales, proveedor y notas son opcionales. Consolida registros antiguos sin duplicarlos y sanidad con costo por animal; los originales mantienen su detalle. Los respaldos incluyen expenses y remapean referencias. El chat consulta gastos directos y prepara movimientos con confirmación. Contrato y límites en [Gastos](../features/expenses.md). El selector de granja distingue granjas propias, colaboraciones e invitaciones pendientes.


### 2026-11-30 — Moneda por granja

Farm.currency admite monedas ISO del catálogo Intl, con MXN por defecto. Configuración permite al propietario guardarla explícitamente; cambia presentación en Gastos, Ventas y Estadísticas sin conversión. Se conserva el almacenamiento en centésimas. Los respaldos preservan moneda; combinar exige coincidencia. El asistente no tiene herramientas nuevas para configurar moneda ni convertir importes: remitir a Granja → Configuración.


### Concepto según categoría (2026-11-30)

Se mantiene un único texto libre concept. El formulario adapta la ayuda y el ejemplo: sueldos pide persona y periodo; maquinaria máquina comprada; reparaciones máquina y trabajo; alimento/medicamentos nombre y cantidad con unidad; veterinario nombre y razón; transporte/gasolina litros o destino (el monto sigue independiente). Cambiar categoría conserva el texto escrito. No se agregan campos estructurados, cálculos por cantidad en ese campo; listado y respaldos conservan el concepto completo.


### 2026-11-30 — Insumos y compras vinculadas

La nueva sección Granja → Insumos mide existencias generales y entradas/consumos, con acceso de dueño/admin/manager activo. Alimento y Medicamentos en Gastos capturan producto, cantidad y unidad. Se persiste una compra y su entrada en una transacción compartida (`writeExpenseWithSupply`); editar aplica diferencias y eliminar retira la entrada si no deja saldo negativo. `writeSupplyMovement` registra entradas sin gasto o consumo sin saldos negativos. Cantidades en milésimas de kg/L/unidad; importes conservan centésimas de la moneda configurada. Respaldos incluyen productos y movimientos, verifican saldos y remapean referencias. No hay inferencia desde registros históricos, consumo automático desde sanidad ni inferencia automática de movimientos desde conceptos. Contrato completo: [Insumos](../features/supplies.md).


### 2026-11-30 — Equipamiento y fotos de registros

Se agrega Granja → Equipamiento: maquinaria/herramientas/infraestructura, con estado manual, fecha opcional, serie, notas y fotos. La compra se crea con el gasto en writeFarmExpense y se enlaza recíprocamente; editar gasto no duplica ficha ni costos y eliminar la compra conserva el equipo sin ese vínculo. Las reparaciones usan repairEquipmentId y se consultan desde expenses. Se permite alta de lo existente sin gasto. Los respaldos validan y remapean ambas referencias, fotos y fechas. Gastos, Insumos y Equipamiento admiten hasta 12 fotos optimizadas por el cargador compartido, con URLs y guardado explícito; reglas Storage aíslan archivos nuevos por usuario. El chat permite compras y reparaciones con comprobante; las fotos se adjuntan en el formulario. Contratos: [Equipamiento](../features/equipment.md) y [Fotos](../features/photos.md).


### 2026-11-30 — Áreas en Granja y creación inicial

Granja incorpora Áreas con el mismo editor/servicios de Animales → Áreas y animales activos de la granja, sin filtros externos. La URL usa farm-tabs=areas; los slugs del lateral se alinean con todas las subsecciones. Crear mi primera área abre Nueva área directamente y solo guarda tras confirmar el formulario; corrige la activación de dibujo invisible cuando se estaba en tabla. No se crea una escritura alternativa del asistente.

## Consultas de granja desde el chat

`read_document` admite `expenses` (gastos directos, sin consolidar costos históricos o sanitarios), `supplies` (existencias en unidades base), `equipment` (nombre, tipo y estado) y `areas` (áreas configuradas). Lee páginas bajo demanda de la granja activa. Los tres primeros temas requieren dueño, administrador o gerente activo; áreas requiere permiso de lectura de áreas. El contexto indica la moneda efectiva. El catálogo de propuestas sigue determinando las escrituras habilitadas.

## Movimientos de granja desde el chat

Los nombres de productos, equipos y áreas de las propuestas se resuelven contra la granja activa. Moneda, saldo y destino se vuelven a leer al confirmar. Las cantidades y los montos del chat se expresan en unidades visibles.

Las ventas de insumos se conservan en supplyMovements con kind=sale y amountCents. Las estadísticas ganaderas siguen midiendo ventas de animales.

## Animales perdidos en Estadísticas

La tarjeta Perdidos consulta el estado perdido de los animales filtrados de la granja. No es una etapa productiva y no suma al total de activos, edades ni áreas.

## 2026-12-15 — Parentesco en empadres

En Genética, el verde identifica al animal de la ficha abierta. Las ramas materna y paterna muestran los familiares registrados. Sin ficha, el espacio del progenitor queda punteado. Solo se cuentan hermanos que comparten una referencia de progenitor no vacía.

Las marcas de la lista imprimible son locales a la lista abierta. Consultar la ficha de un animal no cambia su marca ni el recuento.

Al registrar un parto, el movimiento guarda en cada cría el porcentaje estimado en ese momento (`inbreedingPercentAtBirth`) si hay datos suficientes. La ficha recalcula el indicador con la genealogía actual sin sobrescribir ese dato. Cuando falta un progenitor o una rama está vacía y no se identifica un vínculo directo, muestra «Genealogía insuficiente». El cero solo indica que no se encontró parentesco en los datos disponibles. No se reconstruye el valor histórico de partos anteriores.

La tabla de empadres muestra el índice máximo del grupo sobre 10. El detalle ordena los cruces con parentesco por coeficiente estimado de la cría e identifica antepasados comunes en hasta cinco generaciones. Un cero indica que no se detectó parentesco con la genealogía disponible. El índice de cada cruce abre «Detalle del parentesco». Muestra la pareja, las rutas de parentesco registradas y cuánto aporta cada ruta al porcentaje cuando hay varias. Las etiquetas del semental y de las hembras con parentesco abren la ficha de cada animal sobre el detalle de consanguinidad.
