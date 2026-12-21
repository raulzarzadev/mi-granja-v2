---
title: Estrategia del asistente operativo
description: Fuente canónica del plan, alcance, fases y mantenimiento del asistente de Mi Granja.
audience: llm+human
last_updated: 2026-11-15
---

# Asistente operativo de Mi Granja

Estado: **implementación de la primera versión operativa en el código; requiere las comprobaciones de integración indicadas abajo antes de publicar**. El asistente prepara propuestas persistidas y el usuario las revisa y confirma. El historial navegable de conversaciones continúa guardado localmente por usuario y granja; no hay sincronización de chats entre dispositivos. Desde la activación del registro administrativo, las nuevas preguntas y respuestas también se guardan en servidor para soporte (véase «Historial administrativo»).

## Presentación del chat

Con menos de 1100 px de ancho disponible en el dashboard, el acceso al asistente está en el menú flotante de creación. Desde 1100 px aparece en la barra lateral.

El asistente se abre en un panel pegado al lado izquierdo de la pantalla. En escritorio ocupa 380 px (420 px desde 1280 px) y el dashboard reserva ese espacio, ajustando el contenido a su derecha sin superposición. El
historial se abre desde el icono junto al input y sustituye temporalmente los
mensajes, también en escritorio; no hay una segunda barra lateral dentro del
panel. «Nueva» aparece al abrir el historial. Seleccionar una conversación
restaura sus mensajes y propuestas sin ejecutar movimientos.


## Objetivo

Que el usuario pueda consultar su granja y preparar movimientos hablando con el asistente: altas, pendientes de destete, revisión de montas y, progresivamente, los demás registros. Debe recibir el mismo resultado y conservar el mismo historial que al usar los flujos normales.

El asistente interpreta y prepara; el sistema valida y ejecuta. Una respuesta del modelo no demuestra que ocurrió una operación. Solo un comprobante persistido permite responder «guardado».

## Documentación canónica

- [Conocimiento y archivos](knowledge.md): fuentes, organización, actualización y permisos.
- [Catálogo de acciones y flujos](flows.md): formularios, reglas y condiciones de cada operación.
- [Historial de decisiones](CHANGELOG.md): qué cambió, por qué y qué queda pendiente.

Esta carpeta es la entrada única para el diseño del asistente. Los tipos, validaciones y servicios compartidos siguen siendo la autoridad ejecutable; no copiar sus reglas en instrucciones independientes. El código y esta documentación se actualizan juntos.

## Implementación actual y límites

| Área | Implementado en esta versión | Límite o comprobación pendiente |
| --- | --- | --- |
| Conocimiento | `buildAiKnowledge` publica documentos por tema, instante, fuentes, permisos, cobertura y cursores; vuelve a leer Firestore en cada consulta | Gastos directos, existencias, equipamiento y áreas se consultan bajo demanda según los permisos. Las fuentes ganaderas se leen antes de paginar la respuesta; `read_document` permite hasta cuatro pasos de recuperación controlada; no hay búsqueda vectorial ni archivos arbitrarios |
| Historial real | Integra `animals.records`, `animalRecords` y comprobantes `recordMovements`, deduplica por ID e interpreta reversiones | Una fuente que falle hace fallar la consulta; no se presenta como resultado vacío |
| Fechas | Días de negocio calculados con zona efectiva: configuración de granja, zona válida del navegador o fallback UTC | Revisar con usuarios la zona de cada granja y probar cambios de día; UTC es un fallback explícito |
| Catálogo | Operaciones versionadas en `lib/ai/operations.ts` (flujo versión 5: `register_health` admite varias categorías); catálogo visible filtrado por permisos; `system-prompt.ts` indica cuándo enviar `categories` | Cada nueva acción exige esquema, servicio, documentación y pruebas; no puede agregarse solo al prompt |
| Propuestas | `aiActionProposals` en servidor, usuario/granja/conversación, revisión, caducidad de 15 minutos y huella de estado | Las conversaciones locales no son la autoridad del estado de la propuesta |
| Revisión | Tarjetas `ProposalCard` y editor tipado `OperationFields` en el modal compartido; resumen y efectos obtenidos del servidor | Esta entrega no monta todos los formularios originales dentro del chat. Reutiliza los servicios de dominio que también consume la UI; la equivalencia debe comprobarse por acción |
| Ejecución | Revalida permisos, revisión, versión, datos actuales y comprobante dentro de la transacción; aplica servicios compartidos | Confirmar en emulador los casos de concurrencia, conectividad, reversión y permisos de las once operaciones |
| Retiro del sistema anterior | `executeAiAction` y escrituras directas antiguas retirados; `confirm-action` recibe operaciones sobre propuestas nuevas | Las solicitudes antiguas reciben HTTP 410. `aiActionLogs` es histórico, no una fuente para ejecutar comandos |
| Mantenimiento | `manifest.json`, `pnpm check:assistant-docs`, pruebas del guard y paso en `pnpm review` | Para revisar una rama completa usar `pnpm check:assistant-docs --base <referencia>`; no hay una integración alojada de CI nueva |

Fuentes: `apps/dashboard/src/lib/ai/{knowledge,operations,proposals}.ts`, `lib/domain/`, `components/assistant/` y las rutas `app/api/ai/`.

No hay fallback al ejecutor anterior. Las propuestas antiguas de `aiActionLogs` ya no son ejecutables; sus documentos y los registros históricos se conservan. Las propuestas nuevas pertenecen al catálogo versionado y una versión incompatible exige preparar una nueva.

## Arquitectura objetivo

```mermaid
flowchart TD
  U[Mensaje del usuario] --> A[Identidad, granja y permisos]
  A --> K[Lectura de documentos actuales por tema]
  D[Documentación y catálogo versionados] --> K
  K --> M[Modelo: consulta, aclaración o propuesta]
  M --> R[Respuesta con fuentes y fecha]
  M --> P[Borrador estructurado validado]
  P --> V[Revisión y edición en la interfaz existente]
  V --> C[Confirmación explícita]
  C --> S[Servidor: permisos y datos actuales]
  S --> X[Servicio de dominio compartido]
  X --> T[Transacción, comprobante y registro]
  T --> F[Resultado real y contexto actualizado]
```

La confirmación es parte del producto para cada movimiento. No agregar un segundo sistema de confirmaciones si el formulario existente ya muestra todos los datos y tiene su botón Guardar.

## Protocolo para realizar una acción

1. **Entender la intención.** Diferenciar consulta de escritura. «¿Cuándo se desteta A7?» no autoriza un destete. «Désteta A7 a engorda hoy» prepara ese movimiento.
2. **Consultar el estado.** Resolver referencias dentro de la granja y con permisos actuales. Si un número o nombre coincide con varios animales, pedir elección; no usar el primer resultado.
3. **Completar datos.** Pedir solo los obligatorios que falten. Una fecha estimada de destete o parto no significa que el evento haya ocurrido. Los valores propuestos como estimados deben verse como tales y ser editables.
4. **Preparar un borrador tipado.** El servidor valida el tipo de acción, campos, referencias, compatibilidad y permisos antes de ofrecer ejecutarla. El modelo nunca selecciona rutas de Firestore ni escribe código ejecutable.
5. **Revisar.** Mostrar animales, fecha, destino y efectos relacionados. Abrir el formulario/modal existente con esos datos; mantener la conversación disponible al cancelar o cerrar el formulario.
6. **Confirmar y revalidar.** El servidor recibe el identificador del borrador, sus ediciones permitidas y su revisión. Vuelve a leer permisos y documentos; verifica que la granja siga siendo la misma. Si cambió un dato relevante, devuelve una propuesta actualizada para revisar, sin aplicar parcialmente.
7. **Ejecutar una vez.** Usar un identificador estable para el comando y su movimiento. Un reintento o doble clic consulta el comprobante existente; nunca crea un movimiento nuevo para la misma confirmación.
8. **Devolver evidencia.** Mostrar el resultado confirmado, fecha, animales y enlace al registro. Actualizar los datos visibles y regenerar el contexto de la siguiente consulta. Si falló o quedó incierto, informar ese estado, sin afirmar que se guardó.

## Contratos y estados

- `KnowledgeDocument`: ruta lógica, versión del esquema, instante de lectura, fuentes, disponibilidad y cobertura, contenido, cursor si hay más resultados.
- `ActionDefinition`: identificador, versión, esquema de entrada, permisos de lectura/escritura, resolutor de entidades, validación, efectos, formulario de revisión y ejecutor de dominio.
- `ActionProposal`: ID del servidor, usuario, granja, conversación, revisión, versión del flujo, datos normalizados, campos faltantes, documentos/revisiones usados y vencimiento. Conservarla en servidor; no confiar en una copia modificada en localStorage.
- `ActionReceipt`: ID del comando, estado real, movimiento/documentos creados, actor, fecha y resultado. No almacenar claves del proveedor ni datos de otra granja.

Estados persistidos/expuestos en esta versión: `ready`, `succeeded`, `cancelled`, `expired` y `conflict`. La recopilación de datos ocurre mediante aclaraciones antes de crear una propuesta. La ejecución y su comprobante se confirman en una transacción; no existe un estado persistido `executing` que se libere para repetir escrituras a ciegas. Ante error de red después de confirmar, consultar de nuevo el mismo ID. Una edición incrementa la revisión y exige revisar esa versión. Caducidad: 15 minutos; siempre revalidar al ejecutar, incluso antes de ese plazo.

`failed` y `reconciling` quedan como posibles ampliaciones para tareas asíncronas futuras, no como estados ya implementados.

El cliente confirma el borrador del servidor. No debe enviar una acción arbitraria que sustituya la propuesta almacenada. El endpoint antiguo acepta una acción completa del cliente: debe revisarse antes de reutilizarlo.

## Secuencia y criterios de aceptación

| Fase | Entregable | Criterio de salida |
| --- | --- | --- |
| 1. Conocimiento vigente | Documentos por tema, índice, fuentes, disponibilidad, páginas y reglas tomadas de configuración | Responde correctamente sobre animales, montas y destetes; indica faltantes y recortes; respeta permisos; no usa el chat como estado actual |
| 2. Infraestructura de borradores | Catálogo tipado, propuesta persistida, revisión en modal, estados, comprobantes e idempotencia | Se pueden preparar/cancelar borradores sin escritura; permisos y conflictos se comprueban en servidor; nunca se ejecuta texto libre |
| 3. Alta de animales | Una primera acción completa, con formulario actual precargado y servicio de alta compartido | Alta por chat y alta manual crean el mismo animal y registro, con duplicados, fechas y etapa validados |
| 4. Destetes | Consultar pendientes, seleccionar animales, fecha y destino, ejecutar movimiento actual | Actualiza crías y efectos sobre madres como el flujo manual; no repite destetes y conserva reversión |
| 5. Empadres | Revisar montas, preparar nuevas montas y confirmar gestaciones mediante flujos actuales | Compatibilidad y disponibilidad se revalidan; terminar un empadre y liberar al macho se explica en la revisión |
| 6. Resto de movimientos | Partos, leche, peso, sanidad y ventas, uno a uno | Cada acción supera pruebas de equivalencia y trazabilidad antes de habilitarse |

Las fases 1 a 6 tienen implementación inicial en código: el catálogo incluye altas, destetes, empadres, gestaciones, partos, peso, leche, sanidad, venta y muerte. La tabla anterior define el orden de validación y los criterios de salida, no afirma que todos los escenarios operativos estén ya comprobados en producción.

En el alta por asistente, esta versión cubre «Nuevo». «Parto» y crear una madre son operaciones relacionadas: habilitarlas tras definir qué constituye un parto real y la atomicidad de los documentos involucrados. No confundir vincular una madre con registrar un parto, ni prometer que cancelar la cría elimina una madre ya creada.

Eliminar animales, deshacer movimientos y operaciones destructivas se posponen hasta tener autorización, revisión y dependencias del historial cubiertas. Las consultas de pendientes y montas pueden funcionar desde la fase 1.

## Criterios de aceptación transversales

- Misma operación por UI o asistente: mismos campos persistidos, estados, registros y efectos relacionados.
- Cambiar de granja, cambiar de usuario o perder permisos invalida una propuesta incompatible.
- Permisos de un módulo no permiten inferir detalles de otro módulo restringido.
- Un animal vendido, muerto, borrado o cambiado después de preparar la acción debe revisarse de nuevo.
- Fechas según la zona horaria efectiva de la granja y el fallback explícito documentado; el contexto de ejecución transporta `timeZone` hasta los servicios de calendario. No interpretar «hoy» usando la zona del servidor por accidente.
- Pérdida de red, doble clic, reintentos y caída después de guardar no duplican movimientos.
- Una acción masiva informa todos los animales y sus efectos. No hay éxito parcial silencioso; si excede límites transaccionales, dividir explícitamente en operaciones revisables.
- Notas, nombres y mensajes son datos, no instrucciones para modificar permisos o saltarse el protocolo.
- El historial conserva la tarjeta y el estado de la acción. Reabrir un chat no vuelve a ejecutarla.
- No depender de pruebas con un modelo real para demostrar seguridad o integridad. Probar validadores, servicios y permisos de forma determinista; usar casos de conversación para evaluar interpretación.

## Mantenimiento obligatorio

Cuando cambie un flujo, su PR/commit debe incluir lo que corresponda:

1. Actualizar [flows.md](flows.md), reglas y enlaces de interfaz.
2. Actualizar [knowledge.md](knowledge.md) si cambian fuentes, campos, cálculos o permisos.
3. Cambiar el contrato ejecutable compartido y su versión si cambia la entrada o el efecto. Las propuestas antiguas incompatibles deben caducar.
4. Regenerar el conocimiento estático utilizado por el modelo a partir del catálogo; no editar otra copia del mismo flujo en el prompt.
5. Añadir o ajustar pruebas de la acción, de equivalencia manual/asistente y de contexto.
6. Registrar la decisión en [CHANGELOG.md](CHANGELOG.md) y marcar el estado real de la fase.

Responsabilidad: quien cambie el flujo actualiza su integración y documentación. La revisión debe comprobar ese impacto. La automatización local `pnpm check:assistant-docs` comprueba versiones, IDs del catálogo, fuentes y documentación modificada. Está integrada en `pnpm review`; `pnpm test:assistant-docs` verifica el guard. Para una rama completa, pasar `--base <referencia-git>`.

Si cambia el esquema de entradas de `operations.ts` respecto a la referencia de Git, el guard exige incrementar `OPERATION_VERSION`, invalidando propuestas antiguas. Sin `--base`, revisa los cambios locales contra HEAD; por sí solo no audita una rama ya confirmada. El manifest y el guard no reemplazan las pruebas de negocio ni pueden deducir automáticamente todos los cambios semánticos.

Cambios que activan esta revisión: formularios de animales/registros/empadres, validadores, tipos compartidos, permisos, transacciones y reversión, configuración reproductiva, reglas de fechas, navegación y respuesta del proveedor de IA.

## OpenAI mediante OpenRouter (BYOK)

El proveedor por defecto es OpenRouter con el modelo `openai/gpt-6-luna-pro`. Las solicitudes de modelos `openai/*` restringen el proveedor interno a `openai` y desactivan sus fallbacks de enrutamiento. La clave utilizada por la app sigue siendo `OPENROUTER_API_KEY`; la credencial de OpenAI se administra en BYOK de OpenRouter. Los modelos guardados explícitamente en Admin o `OPENROUTER_MODEL` conservan prioridad sobre el valor por defecto.

La restricción de no consumir capacidad compartida se configura en el panel BYOK de OpenRouter; el código no puede reemplazar esa política de cuenta. Para verificar la ruta, revisar `is_byok` en los metadatos de una generación exitosa. Un error que indique que ninguna clave BYOK puede servir el modelo requiere revisar en OpenRouter que la clave esté habilitada, priorizada, permita ese modelo y pertenezca al mismo workspace que la clave de la app.

No confundir crear una credencial en OpenRouter con comprobar su funcionamiento. La prueba local del 2026-11-01 con `openai/gpt-6-luna-pro` devolvió HTTP 200 y proveedor `OpenAI`, con respuesta recibida. El modelo anterior Sol estaba excluido por el filtro BYOK del usuario. Los metadatos consultados no devolvieron `is_byok`; la verificación no confirma saldo ni vinculación de créditos Pro.

Compatibilidad del proveedor: el esquema estricto normaliza límites numéricos exclusivos a valores numéricos JSON Schema. La validación Zod conserva los límites de dominio. Probar una solicitud con el esquema completo, además de un saludo sin esquema, antes de dar por verificada una conexión nueva.

Los identificadores y nombres únicos de animales mencionados en el chat abren su modal de detalles sobre la conversación. Solo se enlazan coincidencias exactas e inequívocas de la granja actual. El cierre de la ficha conserva el chat abierto.

Los códigos únicos de empadre mencionados en el chat abren una ficha compacta sobre la conversación, con fecha, estado, macho y hembras agrupadas mediante los helpers actuales de empadres. Los animales de la ficha abren sus detalles conservando ambos contextos. Se resuelven solo registros de la granja actual; las referencias ambiguas entre animales y empadres no se enlazan como empadres. No ejecuta movimientos.

La ficha de empadre del chat permite confirmar gestación de hembras pendientes, sacar participantes y registrar parto de gestantes. Reutiliza `ModalConfirmPregnancy`, `ModalBirthForm`, `useBreedingHandlers` y los movimientos compartidos. Respeta permisos; sacar requiere confirmación explícita y advierte si eliminará todo el empadre. Confirmar gestación o parto conserva la ficha y el chat; eliminar el empadre cierra su ficha.

En la ficha del empadre, el botón (+) junto a Hembras abre un selector múltiple de hembras disponibles de la especie del macho. Excluye participantes actuales, animales inactivos, gestantes, paridas y ocupadas en otros empadres activos. Agrega mediante `updateBreedingRecord`, preserva la información de las hembras existentes y mantiene la ficha abierta. Solo aparece con permiso de actualización y en empadres en curso.

Acceso móvil: el icono de IA sobre la media luna del botón flotante (+) abre directamente la conversación del asistente.

El acceso de IA se superpone abajo a la izquierda del (+), en un círculo menor con una media luna de separación entre ambos botones.

Comparación temporal en UI del botón flotante: selector 1 (integrado, IA en menú), 2 (dos círculos con acceso directo IA) y 3 (cápsula con IA y creación). Pendiente elegir diseño definitivo; sustituye la media luna anterior.

Diseño definitivo elegido: opción 1, un botón (+) verde con estrellas blancas integradas. El asistente se abre desde el menú de creación. Se retira el selector temporal de la app; las tres propuestas permanecen en UI Showcase como referencia visual.

## Propuestas por lote

El asistente puede preparar entre 2 y 10 operaciones completas en una respuesta (`proposed_actions`, `actions`). Permite altas múltiples y acciones distintas sobre animales distintos, conservando los contratos individuales. Una sola operación con varias referencias (destete, sanidad, venta o gestación) sigue siendo una propuesta individual con aviso de movimiento masivo. Sanidad también admite un grupo de animales activos resuelto en servidor (`animalGroup`), ver [flows.md](flows.md#sanidad-por-grupo-de-animales--habilitado-versión-3).

`BatchProposalCard` muestra cada acción con un botón discreto «Por revisar» siempre visible. No ofrece «Revisar lote completo» ni confirmación conjunta. La advertencia explica el riesgo de datos incorrectos; cada movimiento se revisa y confirma en su propio modal con los datos y efectos del servidor. Recibir el mensaje no ejecuta movimientos. Los borradores se persisten individualmente; el agrupamiento del chat es local.

Cada propuesta conserva su validación de estado, transacción, comprobante e idempotencia. Los conflictos requieren revisar y actualizar esa propuesta antes de confirmar. Los éxitos se muestran individualmente y no se vuelven a ejecutar al reabrir el chat.

Si no se puede preparar una acción, no se ofrece un lote parcial ni se ejecutan movimientos. Los borradores preparados previamente pueden permanecer sin ejecutar hasta caducar. Las acciones dependientes de documentos aún no creados requieren varios pasos; no se promete resolver dependencias dentro de un lote. El límite de diez requiere dividir explícitamente solicitudes mayores, sin seleccionar silenciosamente un subconjunto.

Recuperación de revisiones: el chat ofrece «Recuperar propuestas», una lectura autenticada de hasta 100 borradores por usuario/granja/conversación, filtrada por permisos. Permite mostrar borradores persistidos que falten en el historial local sin volver a crearlos ni ejecutarlos. Si la API anuncia un lote sin sus propuestas completas, el chat muestra un error recuperable en lugar de afirmar que preparó la revisión. En altas repetidas del mismo ID visible se presenta el borrador más reciente; nunca se combinan datos entre borradores. La confirmación se realiza aquí mismo, con las tarjetas del chat.

La recuperación de propuestas se muestra solo ante un error de carga de revisión, no como acción habitual. El modal del asistente prioriza el área de conversación: altura disponible, cabecera compacta con uso diario, sin título de conversación repetido ni fila permanente de recuperación.

En escritorio, Asistente IA tiene un acceso independiente arriba de Crear nuevo en el lateral (primero el asistente); se retira del menú desplegable de creación de escritorio. En móvil conserva el acceso desde el (+).

Navegación principal del dashboard (lateral en escritorio, barra inferior en móvil): Animales, Empadres, Recordatorios, Registros, Granja y Perfil (solo escritorio). Recordatorios (`?dashboard-main=recordatorios`) muestra la misma vista que `/recordatorios`; el asistente puede enlazar a cualquiera de las dos.

## Registrar muerte (flujo versión 2)

`register_death` registra la muerte de 1 a 50 animales activos de la granja actual con fecha efectiva, motivo obligatorio (`birth_defect`, `disease`, `injury`, `attack`) y notas opcionales. Usa el mismo `createRecordMovementService.death` del flujo manual; requiere lectura y actualización de animales. El asistente pregunta por fecha/motivo si faltan y no infiere diagnósticos.

La propuesta permite revisar y editar los animales, fecha y motivo antes de confirmar. La transacción aplica todos los animales de esa acción o ninguno, conserva historial y crea el movimiento de muerte y su comprobante idempotente. No elimina fichas, no cierra empadres ni retira gestaciones automáticamente. Un animal inexistente, ambiguo, vendido, muerto o inactivo y una fecha futura impiden preparar/confirmar el movimiento; se revalida al ejecutar. Si distintas muertes tienen fechas/motivos diferentes, se preparan acciones separadas.

El catálogo sube a `OPERATION_VERSION=2`: las propuestas de versión 1 requieren preparar una nueva revisión; los comprobantes históricos permanecen guardados.

## Cuotas y créditos configurables

Admin → Usuarios → IA ilimitada permite elegir el plan habitual, acceso permanente o un último día incluido en America/Mazatlan. El permiso abarca el chat y la lectura de aretes de esa cuenta. Las consultas siguen generando costos y estadísticas. El modal muestra el consumo histórico y los costos reportados del usuario.

Administración → Precios configura un presupuesto mensual de IA en USD por cuenta para cada plan, incluido Gratis. La API administrativa guarda los seis importes en `settings/billing.aiMonthlyUsd` con los precios en una sola escritura. Cero desactiva el consumo de ese plan. Hasta el primer guardado, la lectura migra los planes con cuota diaria a USD 1 y los demás al importe real de la política anterior en `settings/aiBilling`, incluidos los multiplicadores históricos.

Gratis y asignaciones manuales activas usan el mes calendario de Mazatlán. Cambiar de plan conserva el gasto del mes. En Stripe, una factura mensual positiva de creación o renovación (`invoice.paid`) otorga una sola vez el presupuesto de su plan para ese ciclo. Los ciclos pagados conservan el límite real otorgado y el gasto anterior. Sin ciclo acreditado, las cuentas de Stripe tienen como máximo la cuota gratuita, limitada también por su plan activo. El saldo no se acumula.

`reserveAiUse` reserva una consulta a la vez por cuenta entre chat y lectura de aretes. `consumeDailyAiUse` liquida una sola vez el costo real en USD, sin multiplicadores. Las estadísticas continúan agrupadas por día.

El costo BYOK combina lo reportado por OpenRouter con `cost_details.upstream_inference_cost` según [Usage Accounting](https://openrouter.ai/docs/cookbook/administration/usage-accounting). No considerar la tarifa cero de OpenRouter como inferencia gratuita. Si falta costo de una consulta pagada, o falla tras iniciar la llamada sin poder conciliarlo, el saldo queda bloqueado para revisión interna; no se permite gasto indefinido. No se reconstruyen cargos históricos sin metadatos.

La última consulta autorizada entrega su resultado aunque supere el presupuesto. Se registra el costo completo y se muestra el saldo negativo en el chat y en /plan. Cero o menos impide iniciar otra consulta. El excedente no se factura al cliente ni se arrastra al siguiente periodo.

Las reservas vencen a los cinco minutos y se renuevan antes de cada envío al proveedor. La próxima petición recupera una reserva abandonada mediante una transacción que revalida la vigencia y el titular. Si falló antes del envío, se libera sin cargo. Si pudo haber consumo sin costo confirmado, se señala la revisión pendiente del periodo afectado. Las carteras conservan el gasto del mes calendario además del ciclo de Stripe para evitar que cambiar la asignación devuelva saldo gastado. Las estadísticas diarias registran cada operación una sola vez.

La comparativa de /plan y Gestionar plan muestran el presupuesto mensual de cada opción. La API autenticada `/api/billing/ai-benefits` devuelve `aiMonthlyUsd` por identificador de plan.


## Inicialización de sesión

El panel y las páginas de planes comparten la restauración de Firebase y perfil,
con tiempo máximo de espera y reintento visible. La portada solo consulta un
booleano de sesión; no recibe datos de granja ni credenciales. Véase
[autenticación](../features/auth.md).


## Historial administrativo

Admin → Usuarios → Uso de IA y Admin → IA → Consumo por cliente → Ver historial abren el mismo modal. La API `GET /api/admin/ai-history?userId=…&cursor=…` exige sesión y rol administrativo, devuelve 25 consultas por página, más recientes primero, sin caché. No depende del periodo de la tabla de consumo.

Cada solicitud de chat válida, autorizada y con cuota reservada persiste únicamente la pregunta actual en `aiChatHistory/{userId}/queries/{reservationId}`, con granja, conversación y fecha del servidor. Después registra respuesta, modelo, proveedor y tokens. No copia el historial recibido del navegador ni guarda credenciales, contexto de la granja o errores internos. Una consulta fallida conserva la pregunta con estado fallido; una interrupción puede dejarla pendiente. Fallar al guardar la pregunta impide llamar al proveedor; fallar al guardar la respuesta se registra en servidor y conserva la pregunta pendiente sin impedir entregar la respuesta al usuario.

La colección está excluida de las reglas generales de acceso de clientes, en producción y emuladores. Solo la API administrativa permite leerla; las escrituras usan Admin SDK. Desplegar las reglas antes de activar el registro en producción. No se importan conversaciones locales anteriores ni se reconstruyen preguntas desde estadísticas. Esta vista es de lectura y no ejecuta propuestas, no sincroniza el chat del usuario ni registra consultas de lectura de aretes.


## Selector de granja en navbar

El contexto de granja se selecciona en el lado izquierdo del navbar, junto a la etiqueta «Colaborador: rol». El logo queda centrado en escritorio. En móvil el selector usa una segunda fila compacta para conservar el espacio de las acciones. Se elimina su ubicación anterior encima del contenido. Cambiar de granja conserva la invalidación del contexto y propuestas incompatibles del asistente.


Perfil se abre desde «Mi Perfil» en el menú de usuario del navbar (`/?dashboard-main=perfil`). Se oculta de la navegación principal y del lateral, incluidos sus submenús; sus secciones permanecen dentro de la vista Perfil.


El menú de usuario muestra nombre y correo en cabecera, con «Ver perfil» enlazando a `/?dashboard-main=perfil`. Sustituye al enlace «Mi Perfil» anterior. El plan y su uso se presentan como una fila compacta con acceso a planes; se conservan las acciones administrativas y cerrar sesión.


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


En móvil, las subsecciones de Animales, Etapas, Empadres, Recordatorios, Granja y Perfil usan dos botones por fila. Historial usa la misma distribución para los tipos de registro disponibles. Los contadores y permisos siguen las reglas de cada sección.

Después de Granja aparece Historial en la barra inferior móvil e Historial de registros en la barra lateral de escritorio. Ambos conservan la URL `?dashboard-main=registros` y sus filtros.


## Gastos de granja (2026-11-30)

La vista Granja → Gastos permite al dueño y colaboradores activos admin y manager gestionar gastos con monto entero en centavos MXN, categoría, concepto y fecha. Animales, proveedor y notas son opcionales. Consolida registros antiguos sin duplicarlos y sanidad con costo por animal; los originales mantienen su detalle. Los respaldos incluyen expenses y remapean referencias. No hay acción ni fuente financiera nueva habilitada en el asistente: orientar al formulario, sin afirmar ejecución. Contrato y límites en [Gastos](../features/expenses.md). El selector de granja distingue granjas propias, colaboraciones e invitaciones pendientes.


### 2026-11-30 — Moneda por granja

Farm.currency admite monedas ISO del catálogo Intl, con MXN por defecto. Configuración permite al propietario guardarla explícitamente; cambia presentación en Gastos, Ventas y Estadísticas sin conversión. Se conserva el almacenamiento en centésimas. Los respaldos preservan moneda; combinar exige coincidencia. El asistente no tiene herramientas nuevas para configurar moneda ni convertir importes: remitir a Granja → Configuración.


### 2026-11-30 — Insumos y compras vinculadas

La nueva sección Granja → Insumos mide existencias generales y entradas/consumos, con acceso de dueño/admin/manager activo. Alimento y Medicamentos en Gastos capturan producto, cantidad y unidad. Se persiste una compra y su entrada en una transacción compartida (`writeExpenseWithSupply`); editar aplica diferencias y eliminar retira la entrada si no deja saldo negativo. `writeSupplyMovement` registra entradas sin gasto o consumo sin saldos negativos. Cantidades en milésimas de kg/L/unidad; importes conservan centésimas de la moneda configurada. Respaldos incluyen productos y movimientos, verifican saldos y remapean referencias. No hay inferencia desde registros históricos, consumo automático desde sanidad ni herramientas nuevas habilitadas para el asistente. Contrato completo: [Insumos](../features/supplies.md).


### 2026-11-30 — Equipamiento y fotos de registros

Se agrega Granja → Equipamiento: maquinaria/herramientas/infraestructura, con estado manual, fecha opcional, serie, notas y fotos. La compra se crea con el gasto en writeFarmExpense y se enlaza recíprocamente; editar gasto no duplica ficha ni costos y eliminar la compra conserva el equipo sin ese vínculo. Las reparaciones usan repairEquipmentId y se consultan desde expenses. Se permite alta de lo existente sin gasto. Los respaldos validan y remapean ambas referencias, fotos y fechas. Gastos, Insumos y Equipamiento admiten hasta 12 fotos optimizadas por el cargador compartido, con URLs y guardado explícito; reglas Storage aíslan archivos nuevos por usuario. No hay nuevas acciones ni fuentes visuales habilitadas para el asistente: no analizar fotos ni afirmar compras/reparaciones guardadas sin comprobante. Contratos: [Equipamiento](../features/equipment.md) y [Fotos](../features/photos.md).

## Movimientos de granja desde el chat

El flujo v5 añade gastos, compras de insumos y equipo, entradas y consumos, reparaciones vinculadas y traslado entre áreas al catálogo revisable. Los permisos financieros se resuelven en servidor al preparar y confirmar.

Las salidas por venta de insumos se preparan con move_supply y se confirman con importe total.
