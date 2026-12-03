// Utilidades compartidas por las distintas ventanas (cargar antes que el script propio de cada .html)
// 24 colores en tres tonos (claro / medio / oscuro) de ocho familias. Con ocho se
// repetían enseguida y el calendario se volvía ilegible en cuanto tenías unas cuantas
// tareas. Todos con suficiente cuerpo para que el texto encima se lea (ver
// contrastTextColor, que elige blanco o negro segun la luminosidad).
// 2.15: 48 colores (doce familias en tres tonos): se añaden lima, cielo, violeta, fucsia,
// tierra y pizarra.
const COLORS = [
  // índigo    azul       cielo      turquesa   verde      lima       ámbar      naranja    rojo       rosa       fucsia     violeta
  '#818cf8', '#60a5fa', '#7dd3fc', '#22d3ee', '#34d399', '#a3e635', '#fbbf24', '#fb923c', '#f87171', '#f472b6', '#e879f9', '#c4b5fd',  // claros
  '#6366f1', '#3b82f6', '#0ea5e9', '#06b6d4', '#10b981', '#65a30d', '#f59e0b', '#f97316', '#ef4444', '#ec4899', '#d946ef', '#8b5cf6',  // medios
  '#4338ca', '#1d4ed8', '#0369a1', '#0e7490', '#047857', '#3f6212', '#b45309', '#c2410c', '#b91c1c', '#be185d', '#a21caf', '#6d28d9',  // oscuros
  // tierra    arena      pizarra    grafito
  '#d6a36a', '#c2925e', '#94a3b8', '#64748b', '#8d6e63', '#a16207', '#475569', '#334155', '#78716c', '#57534e', '#0f766e', '#1e40af',  // neutros
];

// Modo "embed": la página va dentro de un iframe del dock (barra flotante), no como
// ventana propia. Se oculta el chrome de ventana (X, minimizar, asa de arrastre) porque
// esos controles no tienen sentido embebidos. La navegación (Calendario, Ajustes...) se
// sigue haciendo por IPC, y el proceso principal la redirige al propio dock.
const IS_EMBEDDED = new URLSearchParams(location.search).get('embed') === '1';
if (IS_EMBEDDED && document.body) document.body.classList.add('embedded');

// ── Tema de color ────────────────────────────────────────────────────────────
// El proceso principal manda la paleta ya resuelta y aquí se aplica como variables
// CSS. Se hace así (y no con insertCSS desde main) porque insertCSS solo llega al
// frame principal, y en modo dock cada vista va dentro de un iframe.
function applyThemeVars(t) {
  if (!t) return;
  const s = document.documentElement.style;
  s.setProperty('--bg', t.bg);
  s.setProperty('--bg2', t.bg2);
  s.setProperty('--bg3', t.bg3);
  s.setProperty('--border', t.border);
  s.setProperty('--text', t.text);
  s.setProperty('--text2', t.text2);
  s.setProperty('--accent', t.accent);
  s.setProperty('--accent2', t.accent2);
  s.setProperty('--surface', t.surface);
  s.setProperty('--panel', t.panel || t.surface);
  // 2.8: textos terciarios, cristal líquido y brillos cálidos de fondo (ver themes.js).
  if (t.text3) s.setProperty('--text3', t.text3);
  if (t.glass) s.setProperty('--glass-rgb', t.glass);
  if (t.glassTint != null) s.setProperty('--glass-tint', String(t.glassTint));
  ['glow1', 'glow2', 'glow3', 'danger', 'success'].forEach(k => { if (t[k]) s.setProperty('--' + k, t[k]); });
  s.setProperty('color-scheme', t.scheme);
  document.documentElement.dataset.theme = t.key || '';
  document.documentElement.dataset.scheme = t.scheme || 'dark';
  document.documentElement.dataset.glass = t.liquidGlass === false ? 'off' : 'on';
  window.__opacidadFondo = t.opacidadFondo == null ? 1 : Number(t.opacidadFondo);
  window.__difuminar = t.difuminar !== false;
  window.__theme = t;   // quien escuche 'theme-change' lo lee de aquí
  if (typeof Event === 'function') window.dispatchEvent(new Event('theme-change'));
}
(function () {
  let ipc = null;
  try { ipc = require('electron').ipcRenderer; } catch { return; }
  ipc.on('theme', (_, t) => applyThemeVars(t));
  ipc.send('action', { type: 'get-theme' });   // la respuesta vuelve a ESTE frame
  // Dentro del dock, la vista existe aunque el panel esté plegado: hasta que se despliega
  // no se ve nada (ver isViewVisibleToUser).
  ipc.on('dock-expanded', () => {
    window.__dockExpanded = true;
    window.dispatchEvent(new Event('dock-expanded'));
  });
  // El proceso principal avisa de que esta vista es una parada del recorrido guiado.
  ipc.on('tutorial-tour', () => {
    window.__tutorialTour = true;
    window.dispatchEvent(new Event('tutorial-tour'));
  });
  // Preguntar al cargar: si esta vista nace cuando el panel YA está abierto (al cambiar
  // de pestaña el iframe se recarga), el aviso de arriba se envió antes de existir.
  ipc.send('action', { type: 'am-i-visible' });
})();

// ¿Está esta vista realmente a la vista del usuario? Embebida en el dock, no lo está
// mientras el panel siga plegado; sin esto el tutorial arrancaría a escondidas y daría
// sus pasos por vistos sin que nadie los llegue a ver.
function isViewVisibleToUser() {
  if (!IS_EMBEDDED) return true;
  if (window.__dockExpanded !== true) return false;
  // 2.8: el panel carga todas sus pestañas a la vez y esconde las que no se ven. Una
  // escondida no está "a la vista" aunque el panel esté abierto: si no, el recorrido se
  // enseñaba en ella, nadie lo veía, y sus pasos se daban por vistos.
  try { const f = window.frameElement; if (f && !f.classList.contains('on')) return false; } catch {}
  return true;
}

// Blanco o negro según la luminosidad del color de fondo, para que el texto
// siempre se lea bien encima de cualquier color de tarea (incluidos los que
// el usuario elija manualmente).
function contrastTextColor(hex) {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  const luminance = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  return luminance > 0.6 ? '#1a1a24' : '#ffffff';
}

// A partir de un <input type=number> (minutos) y uno type=time, calcula hace
// cuántos minutos empezó algo: si hay hora, tiene prioridad sobre los minutos.
function computeBackMinutes(minId, timeId) {
  const timeVal = document.getElementById(timeId).value;
  if (timeVal) {
    const [h, m] = timeVal.split(':').map(Number);
    const start = new Date();
    start.setHours(h, m, 0, 0);
    let diffMin = Math.round((Date.now() - start.getTime()) / 60000);
    if (diffMin < 0) diffMin += 24 * 60;
    return diffMin;
  }
  return parseInt(document.getElementById(minId).value) || 0;
}

// ── Tutorial guiado ───────────────────────────────────────────────────────────
// Recorrido "siguiente / siguiente / omitir tutorial": cada paso señala un elemento
// real de la ventana y lo explica. Cada paso lleva la versión en la que se introdujo;
// al abrir una ventana solo se muestran los pasos que el usuario aún no ha visto ni
// saltado (settings.tutorialSeenSteps), así que cada actualización futura que añada
// pasos nuevos solo enseña "la parte nueva", no el recorrido entero otra vez.
const TUTORIAL_STEPS = [
  { id:'main-total',     window:'main', version:'1.2.19', selector:'.total-banner',
    title:'Total de hoy', text:'Aquí ves el tiempo acumulado de todas tus tareas de hoy, sumando en tiempo real.' },
  { id:'main-dnd',       window:'main', version:'2.4.3', selector:'#dndBtn',
    title:'No molestar', text:'Silencia de golpe todo lo que sale por encima: el recordatorio de las horas, los ojos del 20-20-20 y las notificaciones. Lo pones los minutos u horas que quieras, y los cronómetros siguen contando igual.' },
  { id:'main-hero',      window:'main', version:'2.3.2', selector:'#heroCard',
    title:'La tarea en marcha', text:'Lo que estés haciendo ahora ocupa el sitio de honor: su cronómetro en grande, su nota y el botón de pausar. Cuando no hay nada corriendo, esta misma tarjeta te lo dice.' },
  { id:'main-nav',       window:'main', version:'1.2.19', selector:'#quickGrid',
    title:'Accesos rápidos', text:'Desde aquí abres el Calendario (tu historial completo, editable), todas tus Tareas (con sus secciones) y los Ajustes. El cuarto botón vuelve a poner en marcha la última tarea que estuviste haciendo.' },
  { id:'main-recientes', window:'main', version:'2.5.3', selector:'#tasksList',
    title:'Las últimas que has usado', text:'El Panel enseña solo las tareas que has tocado hace poco, la más reciente arriba. Todas están en la pestaña Tareas, con sus secciones; aquí solo las tienes a mano.' },
  { id:'main-note',      window:'main', version:'1.2.19', selector:'#activeNoteRow',
    title:'Nota de esta sesión', text:'Anota qué estás haciendo exactamente en este rato. Se guarda en la entrada y se ve en el calendario. Si la tarea tiene una nota persistente (memo), esa se muestra aparte y no se borra al pausar.' },
  { id:'main-back',      window:'main', version:'1.2.19', selector:'.back-row',
    title:'¿Ya llevas tiempo?', text:'Si empezaste una tarea antes de abrir la app, pon aquí cuántos minutos llevas (o la hora exacta): al darle a play se descontará ese tiempo.' },
  { id:'main-playpause', window:'main', version:'1.2.19', selector:'#tasksList .task-pill-actions .icon-btn:last-child',
    title:'Iniciar / pausar', text:'Play o pausa el cronómetro de esta tarea. Solo puede haber una activa a la vez: al iniciar otra, esta se pausa sola.' },
  { id:'main-rename',    window:'main', version:'1.2.19', selector:'#tasksList .task-pill-actions .icon-btn:first-child',
    title:'Renombrar', text:'El lápiz cambia el nombre de aquí en adelante. El calendario ya hecho conserva el nombre que tenía en cada momento: cada entrada guarda el suyo.' },
  { id:'main-subs',      window:'main', version:'2.3.4', selector:'#tasksList .task-chevron',
    title:'Subtareas', text:'La flechita despliega las subtareas de una tarea: dentro de "Cocina" puedes tener horno, frigorífico... Cada una lleva su propio tiempo y su play, y todo lo que hagas dentro suma en la tarea. Sus notas van igual que siempre, por sesión.' },
  { id:'main-reanudar',  window:'main', version:'2.4.1', selector:'#quickResume',
    title:'Reanudar la última', text:'Vuelve a poner en marcha la última tarea que estuviste haciendo, sin buscarla en la lista. El botón te dice cuál es.' },
  { id:'main-imputar',   window:'main', version:'2.4.1', selector:'#imputeBtn',
    title:'Imputar', text:'Te lleva al sitio donde metes las horas de verdad. Sale aquí en cuanto pegas su dirección en Ajustes → Enlace para imputar.' },
  { id:'main-color',     window:'main', version:'1.2.19', selector:'#tasksList .task-dot',
    title:'Color', text:'Haz clic en el punto de color para cambiarlo.' },
  { id:'main-save',      window:'main', version:'1.2.19', selector:'#tasksList .icon-btn[title="Guardar en una sección"]',
    title:'Guardar en una sección', text:'Archiva la tarea en una sección para tenerla ordenada, sin que ocupe sitio en el panel principal. Sigue estando en Tareas, y puedes retomarla cuando quieras.' },
  { id:'main-addtask',   window:'main', version:'1.2.19', selector:'.new-task-area .btn-primary',
    title:'Añadir tarea', text:'Crea una tarea nueva. En cuanto le des a play, empieza a contar el tiempo.' },
  { id:'main-vertodas',  window:'main', version:'2.14.0', selector:'#verTodasBtn.visible',
    title:'Todas tus tareas', text:'Aquí salen las que has usado hace poco. Las demás, también las guardadas en secciones, están en Tareas: este enlace te lleva y te dice cuántas hay.' },

  { id:'cal-grid',       window:'calendar', version:'1.2.19', selector:'#gridScroll',
    title:'La cuadrícula', text:'Arrastra sobre un hueco libre para crear una entrada a mano. Doble clic en un bloque abre sus detalles (su nombre y nota, solo de esa entrada) y, si está en marcha o ya ha terminado, puedes pausarla, reanudarla o reiniciarla con otra nota.' },
  { id:'cal-subtarea',   window:'calendar', version:'2.4.1', selector:'#gridScroll',
    title:'La subtarea de cada rato', text:'En los detalles de un bloque (doble clic) o desde el menú circular eliges a qué subtarea fue ese rato, y puedes crear subtareas ahí mismo. Como el nombre y la nota, el cambio es solo de esa entrada.' },
  // 2.8
  { id:'cal-clic-28',    window:'calendar', version:'2.8.0', selector:'#gridScroll',
    title:'Un clic selecciona', text:'Ahora un clic solo selecciona el rato (se marca con un contorno); doble clic o Intro abre sus detalles en un bocadillo junto al bloque. Con uno seleccionado: Ctrl+C lo copia, Ctrl+D lo duplica justo detrás y Supr lo borra (te pregunta antes). Al alargarlo o acortarlo por sus asas va de 5 en 5 minutos.' },
  { id:'cal-pegar-28',   window:'calendar', version:'2.8.0', selector:'#gridScroll',
    title:'Pegar donde quieras', text:'Copia un rato, haz clic en un hueco de cualquier día y verás ahí dónde va a quedar, con su color y lo que dura. Ctrl+V lo pega; si no cabe entero, se ajusta al hueco libre. Varios Ctrl+V seguidos se van colocando uno detrás de otro.' },
  { id:'cal-rueda-28',   window:'calendar', version:'2.8.0', selector:'#gridScroll',
    title:'Menú circular', text:'Clic derecho sobre un rato: detalles, pausar o seguir desde ahora, alargarlo hasta ahora, copiar, duplicar, su subtarea, su nota y eliminar. No hace falta acertar en el botón: basta con mover el ratón hacia la opción. En un hueco vacío: entrada nueva, pegar o empezar una tarea.' },
  { id:'cal-horas-28',   window:'calendar', version:'2.8.0', selector:'#weekHeader .dh-total',
    title:'Las horas de cada día', text:'Debajo de cada día tienes lo que llevas. Un clic aquí (o en cualquier total de la izquierda) las pasa a decimales para imputar, y otro las devuelve a horas y minutos.' },
  { id:'cal-dias',       window:'calendar', version:'2.4.11', selector:'#weekDaysBtn',
    title:'Los días que trabajas', text:'Quita el sábado y el domingo si no los trabajas y las columnas se reparten el hueco. Lo que elijas aquí vale solo para la semana que estés viendo: para cambiarlo siempre, en Ajustes → Calendario.' },
  { id:'cal-day',        window:'calendar', version:'1.2.19', selector:'#weekHeader',
    title:'Elegir día', text:'Haz clic en la cabecera de un día para seleccionarlo: se marca aquí y se resume en el panel de la izquierda.' },
  { id:'cal-summary',    window:'calendar', version:'1.2.19', selector:'.day-totals',
    title:'Resumen del día', text:'Cuánto tiempo llevas en cada tarea el día que tengas seleccionado.' },
  { id:'cal-totales',    window:'calendar', version:'2.3.1', selector:'#weekTotalsList',
    title:'Semana y mes', text:'Debajo del día tienes lo que llevas cada tarea en la semana que estás viendo y en el mes entero, con su total. Haz clic en cualquiera para mostrar u ocultar sus bloques en la cuadrícula.' },
  { id:'cal-minical',    window:'calendar', version:'1.2.19', selector:'.mini-cal',
    title:'Mini calendario', text:'Para saltar rápido a otra semana o mes.' },
  { id:'cal-export',     window:'calendar', version:'1.2.19', selector:'.export-btn',
    title:'Exportar', text:'Descarga tus horas en un CSV listo para abrir en Excel, del rango que quieras.' },
  { id:'cal-outlook',    window:'calendar', version:'2.12.0', selector:'.reunion-block',
    title:'Tus reuniones de Outlook', text:'Salen como sugerencias de cristal. Un clic la añade a tus horas (lo que se solape se recorta), la × la descarta y el iconito de Outlook abre ese día en Outlook.' },

  { id:'grp-search',     window:'groups', version:'2.2.2', selector:'#searchInput',
    title:'Buscar entre lo guardado', text:'Escribe aquí para encontrar una tarea archivada, esté en la sección que esté.' },
  { id:'grp-newsection', window:'groups', version:'2.2.2', selector:'.groups-topbar .btn-ghost',
    title:'Secciones', text:'Crea secciones para agrupar tus tareas archivadas como te venga bien: por cliente, por proyecto, por lo que quieras.' },
  { id:'grp-sort',       window:'groups', version:'2.2.2', selector:'#sortBtn',
    title:'Ordenar las secciones', text:'Alfabéticamente, por orden de creación o a tu manera arrastrándolas, y en el sentido que quieras: ascendente o descendente.' },
  { id:'grp-todas',      window:'groups', version:'2.5.5', selector:'#groupsList',
    title:'Aquí están todas', text:'Esta pestaña ya no es solo el archivo: están todas tus tareas. Las que no pertenecen a ninguna sección salen agrupadas al principio, para que las repartas cuando quieras.' },
  { id:'grp-fila',       window:'groups', version:'2.5.5', selector:'#groupsList .archived-task-row',
    title:'Cada tarea, a mano', text:'Su punto de color lo cambia, el lápiz la renombra, el play la pone en marcha (la saca del archivo sola si hacía falta) y la papelera la elimina. La que esté corriendo se ve resaltada, con su punto latiendo.' },
  { id:'grp-orden',      window:'groups', version:'2.5.0', selector:'#sortBtn',
    title:'Ordenar las secciones', text:'El botón dice por qué criterio están ordenadas: alfabético, por orden de creación o el tuyo propio arrastrándolas. Y ahora eliges también el sentido, ascendente o descendente.' },
  { id:'grp-esquema',    window:'groups', version:'2.4.4', selector:'.tree-bar',
    title:'Todo a la vista, o nada', text:'Abre o cierra de golpe todas las secciones y sus subtareas. Cada tarea guardada despliega las suyas con la flechita, y cada sección tiene su propio botón para abrirlas o cerrarlas todas.' },
  { id:'grp-rename',     window:'groups', version:'2.2.2', selector:'#groupsList .group-edit',
    title:'Cambiar el nombre', text:'El lápiz renombra la sección. Cada tarea guardada tiene el suyo propio para lo mismo.' },
  { id:'grp-restore',    window:'groups', version:'2.2.2', selector:'#groupsList .archived-task-row',
    title:'Retomar una tarea', text:'Haz clic en una tarea guardada para devolverla al Panel y seguir contando donde la dejaste.' },
  { id:'grp-trash',      window:'groups', version:'2.2.2', selector:'.trash-card',
    title:'La papelera', text:'Lo que borras se queda aquí 30 días antes de irse del todo, por si te arrepientes. Su historial del calendario no se toca nunca.' },
  { id:'grp-paleta-28',  window:'groups', version:'2.8.0', selector:'#groupsList .group-header:has(.group-pal)',
    title:'Colores por sección', text:'Al pasar por la cabecera de una sección sale el botón de paleta: elige unos tonos (azules, verdes, naranjas…) y cada tarea nueva de esa sección cogerá uno al azar. Con "Repintar" se los das también a las que ya tiene.' },

  { id:'set-tema-28',    window:'settings', version:'2.8.0', selector:'#themeGrid',
    title:'Temas con brillo', text:'Los del rediseño van primero (Noche cálida es el de por defecto); los de antes siguen en Clásicos. Y justo debajo eliges el color de los botones por separado del fondo.' },
  { id:'set-mini-283',   window:'settings', version:'2.8.3', selector:'#mini',
    title:'Tu app, en pequeño', text:'Toca un tema, un acento o la transparencia y lo ves aquí al momento, antes de mirar la app de verdad.' },
  { id:'set-cristal-28', window:'settings', version:'2.8.0', selector:'.row:has(#liquidGlass)',
    title:'Estilo', text:'Cristal líquido: el panel, los bocadillos y los menús doblan lo que hay detrás, como un cristal. Plano: todo macizo, como antes, y lo más ligero para el equipo.' },
  { id:'set-dock',       window:'settings', version:'2.2.2', selector:'.row:has(#dockMode)',
    title:'La barra flotante', text:'Es el modo por defecto: una barra discreta en el borde. Aquí ajustas su borde, color, largo, grosor, transparencia, monitor y cuándo se cierra sola.' },
  { id:'set-impute',     window:'settings', version:'2.4.0', selector:'#imputeList',
    title:'Enlaces para imputar', text:'Pega aquí las direcciones donde metes las horas de verdad, las que hagan falta. Aparecerá un botón "Imputar" en el Panel y en el Calendario: con un enlace te lleva directo, y con varios te deja elegir a cuál ir o abrirlos todos.' },
  { id:'set-leave',      window:'settings', version:'2.4.0', selector:'.row:has(#leaveEnabled)',
    title:'Hora de salida', text:'Dile a qué hora terminas y te aviso si sigue habiendo una tarea en marcha. Puedes poner la misma hora toda la semana o una distinta cada día, cancelar los que no trabajes, y hasta que te pare la tarea sola.' },
  { id:'set-eyecare',    window:'settings', version:'2.4.0', selector:'.row:has(#eyeCareEnabled)',
    title:'Descansa la vista', text:'La regla 20-20-20: cada 20 minutos, 20 segundos mirando a lo lejos. Salen unos ojos con la cuenta atrás, y aquí eliges cada cuánto, cuánto duran, dónde aparecen y de qué tamaño.' },
  { id:'set-temas',      window:'settings', version:'2.14.0', selector:'#themeGrid',
    title:'Más temas', text:'Hay temas nuevos con brillo y clásicos, y más colores de acento (también uno azul Outlook).' },
  { id:'set-outlook',    window:'settings', version:'2.12.0', selector:'.row:has(#outlookIcsUrl)',
    title:'Conecta tu Outlook', text:'«Sacar el vínculo en Outlook» te lleva a publicar tu calendario. Pega aquí el vínculo ICS y tus reuniones saldrán en el Calendario. Solo se lee, nunca se cambia nada en Outlook.' },
  { id:'set-llamadas',   window:'settings', version:'2.12.0', selector:'.row:has(#silenciarEnLlamada)',
    title:'Sin avisos en llamadas', text:'Mientras Teams, Meet o Zoom usen el micrófono, Cronota no te saca ningún aviso.' },
  { id:'set-actions',    window:'settings', version:'2.2.2', selector:'.btn-grid',
    title:'Copias de seguridad y más', text:'Exporta tus datos a un archivo (con todos tus ajustes) y restáuralos cuando quieras. Aquí también repites este tutorial, revisas las novedades y abres Cronota en la Microsoft Store.' },
];

function tutAllStepIds() { return TUTORIAL_STEPS.map(s => s.id); }

// Orden del recorrido guiado por las distintas pantallas.
const TUTORIAL_WINDOW_ORDER = ['main', 'calendar', 'groups', 'settings'];
function hasMoreWindows(windowName) {
  return TUTORIAL_WINDOW_ORDER.indexOf(windowName) < TUTORIAL_WINDOW_ORDER.length - 1;
}

function tutIsVisible(el) {
  if (!el) return false;
  // Ajustes enseña una categoría cada vez: la página abre la del elemento antes de medirlo.
  if (typeof window.alMostrarPaso === 'function') { try { window.alMostrarPaso(el); } catch {} }
  const cs = window.getComputedStyle(el);
  if (cs.display === 'none' || cs.visibility === 'hidden') return false;
  const r = el.getBoundingClientRect();
  return r.width > 0 && r.height > 0;
}

// Arranca el tutorial de esta ventana si hay pasos pendientes (no vistos/saltados)
// cuyo elemento esté visible ahora mismo. Devuelve true si lo ha arrancado.
// Lo que esta página ya ha dado por visto (u omitido). Ajustes solo recibe la lista de
// vistos al cargar: sin esto, al volver a desplegar el panel el tutorial salía otra vez.
const tutVistosAqui = new Set();
function startTutorialIfNeeded(windowName, seenIds, onDone) {
  const seen = new Set([...(seenIds || []), ...tutVistosAqui]);
  const pending = TUTORIAL_STEPS.filter(s =>
    s.window === windowName && !seen.has(s.id) && tutIsVisible(document.querySelector(s.selector)));
  if (!pending.length) {
    // Si el recorrido va en marcha y aquí no queda nada que enseñar, sigue solo a la
    // siguiente pantalla en vez de dejar al usuario parado sin saber qué hacer.
    if (window.__tutorialTour && !window.__tutorialHopped) {
      window.__tutorialHopped = true;
      try { require('electron').ipcRenderer.send('action', { type: 'tutorial-next', payload: { from: windowName } }); } catch {}
    }
    return false;
  }
  runTutorial(pending, onDone, windowName);
  return true;
}

function runTutorial(steps, onDone, windowName) {
  let ipc = null;
  try { ipc = require('electron').ipcRenderer; } catch { return; }

  let idx = 0;
  const backdrop = document.createElement('div'); backdrop.className = 'tut-backdrop';
  const spotlight = document.createElement('div'); spotlight.className = 'tut-spotlight';
  const card = document.createElement('div'); card.className = 'tut-card';
  document.body.appendChild(backdrop);
  document.body.appendChild(spotlight);
  document.body.appendChild(card);

  function markSeen(ids) {
    ids.forEach(id => tutVistosAqui.add(id));
    if (ids.length) ipc.send('action', { type: 'mark-tutorial-seen', payload: { ids } });
  }

  function cleanup() {
    window.removeEventListener('resize', reposition);
    [backdrop, spotlight, card].forEach(el => el.remove());
    if (onDone) onDone();
  }

  function finish(skipAll) {
    markSeen(skipAll ? tutAllStepIds() : steps.map(s => s.id));
    cleanup();
    // Si no se ha omitido, el recorrido continúa solo en la siguiente vista que tenga
    // pasos pendientes: el usuario solo tiene que ir dando a "Siguiente".
    if (skipAll) ipc.send('action', { type: 'tutorial-stop' });
    else if (window.__tutorialTour) ipc.send('action', { type: 'tutorial-next', payload: { from: windowName } });
  }

  function next() {
    if (idx >= steps.length - 1) { finish(false); return; }
    idx++;
    reposition();
  }

  // yaColocado = ya se ha desplazado la página hasta el objetivo; sin esto se volvería
  // a comprobar sin fin cuando el elemento es más alto que la ventana.
  function reposition(yaColocado) {
    const step = steps[idx];
    const el = document.querySelector(step.selector);
    if (!el || !tutIsVisible(el)) { next(); return; }   // el objetivo desapareció (p.ej. se pausó la tarea): pasamos al siguiente

    // Páginas largas (Ajustes, Guardadas): el objetivo puede estar fuera de la parte
    // visible. Antes se señalaba igual y tanto el foco como el recuadro se iban fuera
    // de la ventana, donde no se veían ni se podían pulsar.
    if (yaColocado !== true) {
      const r0 = el.getBoundingClientRect();
      const fuera = r0.top < 8 || r0.bottom > window.innerHeight - 8;
      if (fuera) {
        try { el.scrollIntoView({ block: 'center', inline: 'nearest' }); } catch { el.scrollIntoView(); }
        requestAnimationFrame(() => reposition(true));
        return;
      }
    }

    // Se da por visto en cuanto se enseña, no al terminar el recorrido entero. Con 26
    // pasos repartidos por cuatro pantallas, quien lo dejaba a medias se lo encontraba
    // otra vez desde el principio en cada arranque.
    markSeen([step.id]);

    const r = el.getBoundingClientRect();
    const pad = 6;
    spotlight.style.left = (r.left - pad) + 'px';
    spotlight.style.top = (r.top - pad) + 'px';
    spotlight.style.width = (r.width + pad * 2) + 'px';
    spotlight.style.height = (r.height + pad * 2) + 'px';

    card.innerHTML = `
      <div class="tut-card-title">${step.title}</div>
      <div class="tut-card-text">${step.text}</div>
      <div class="tut-card-footer">
        <button class="tut-skip">Omitir tutorial</button>
        <div class="tut-card-nav">
          <span class="tut-progress">${idx + 1}/${steps.length}</span>
          ${idx > 0 ? '<button class="tut-btn-ghost tut-prev">Atrás</button>' : ''}
          <button class="tut-btn-primary tut-next">${idx === steps.length - 1 ? (window.__tutorialTour && hasMoreWindows(windowName) ? 'Continuar →' : 'Entendido') : 'Siguiente'}</button>
        </div>
      </div>`;
    card.querySelector('.tut-skip').onclick = () => finish(true);
    card.querySelector('.tut-next').onclick = next;
    const prevBtn = card.querySelector('.tut-prev');
    if (prevBtn) prevBtn.onclick = () => { idx--; reposition(); };

    const cardW = 320;
    card.style.width = cardW + 'px';
    let left = r.left + r.width / 2 - cardW / 2;
    left = Math.max(12, Math.min(left, window.innerWidth - cardW - 12));
    card.style.left = left + 'px';

    const cardH = card.offsetHeight;
    let top = r.bottom + pad + 14;                                   // debajo del objetivo
    if (top + cardH > window.innerHeight - 12) top = r.top - pad - 14 - cardH;   // no cabe: encima
    // Y pase lo que pase, dentro de la ventana: es la red de seguridad que faltaba.
    top = Math.max(12, Math.min(top, window.innerHeight - cardH - 12));
    card.style.top = top + 'px';
  }

  window.addEventListener('resize', reposition);
  reposition();
}

// ── Bordes de los scrolls (2.8.3) ────────────────────────────────────────────
// El contenido ya no se corta en seco contra una línea invisible al llegar al borde de
// una lista: se desvanece en los últimos píxeles, y solo por el lado por el que queda más
// (arriba si has bajado, abajo si queda por ver). Lo pinta mac.css (.desvanece).
(function () {
  const SELECTORES = '#gridScroll, .sidebar, .groups-list, .tasks-list, .pop-body, .task-picker, .emp-lista, .rm-lista-cuerpo, .app';
  function marcar(el) {
    if (!el.classList.contains('desvanece')) el.classList.add('desvanece');
    // En las páginas enteras (.app) abajo va la barra fija de botones: ahí solo por arriba.
    const soloArriba = el.classList.contains('app');
    el.classList.toggle('hay-arriba', el.scrollTop > 2);
    el.classList.toggle('hay-abajo', !soloArriba && el.scrollTop + el.clientHeight < el.scrollHeight - 2);
  }
  function repasar() {
    document.querySelectorAll(SELECTORES).forEach((el) => {
      if (el.scrollHeight > el.clientHeight + 2 || el.classList.contains('desvanece')) marcar(el);
    });
  }
  // El scroll no sube por el documento, pero sí se puede escuchar al vuelo (captura).
  document.addEventListener('scroll', (e) => {
    const el = e.target;
    if (el && el.classList && el.classList.contains('desvanece')) marcar(el);
    else if (el && el.matches && el.matches(SELECTORES)) marcar(el);
  }, true);
  window.addEventListener('resize', repasar);
  // Las listas cambian de largo al llegar datos o abrir secciones: se repasa de vez en cuando.
  setInterval(repasar, 900);
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', repasar); else repasar();
})();

// ── Arrastre de la ventana desde el asa (.win-drag) ──────────────────────────
// Se hace por JavaScript en vez de con -webkit-app-region: drag porque en la ventana
// del calendario esa zona nunca llegó a funcionar. El main process mueve la ventana
// comparando la posición del cursor con la que había al empezar.
(function () {
  function initWinDrag() {
    const handle = document.querySelector('.win-drag');
    if (!handle) return;
    let ipc = null;
    try { ipc = require('electron').ipcRenderer; } catch { return; }

    handle.addEventListener('mousedown', (e) => {
      if (e.button !== 0) return;
      e.preventDefault();
      handle.classList.add('dragging');
      ipc.send('win-drag', 'start');

      const onMove = () => ipc.send('win-drag', 'move');
      const onUp = () => {
        document.removeEventListener('mousemove', onMove);
        document.removeEventListener('mouseup', onUp);
        handle.classList.remove('dragging');
        ipc.send('win-drag', 'end');
      };
      document.addEventListener('mousemove', onMove);
      document.addEventListener('mouseup', onUp);
    });
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', initWinDrag);
  else initWinDrag();
})();

// ── Pedir un texto ───────────────────────────────────────────────────────────
// window.prompt() NO existe en Electron: es un no-op que devuelve undefined sin
// enseñar nada, así que todo lo que colgaba de él (crear y renombrar subtareas,
// reiniciar una tarea con otra nota) simplemente no hacía nada al pulsarlo.
// Esta es la sustituta, con el aspecto de la app y disponible en todas las vistas.
// Devuelve una promesa con el texto, o null si se cancela.
function askText({ title, text, value = '', okLabel = 'Guardar', placeholder = '', maxLength = 200, sinCampo = false, cancelLabel = 'Cancelar', soloOk = false }) {
  return new Promise((resolve) => {
    if (!document.getElementById('ask-text-styles')) {
      const st = document.createElement('style');
      st.id = 'ask-text-styles';
      st.textContent = `
        .ask-backdrop { position:fixed;inset:0;z-index:10000;background:rgba(0,0,0,.5);-webkit-app-region:no-drag; }
        .ask-card {
          position:fixed;z-index:10001;left:50%;top:50%;transform:translate(-50%,-50%);
          width:min(340px, calc(100vw - 40px));
          background:var(--surface, #1c1c2a);border:1px solid var(--border, #333);
          border-radius:var(--radius-sm, 12px);padding:18px;
          display:flex;flex-direction:column;gap:11px;
          box-shadow:0 20px 60px rgba(0,0,0,.55);-webkit-app-region:no-drag;
        }
        .ask-title { font-size:14px;font-weight:700;color:var(--text, #fff); }
        .ask-text { font-size:12.5px;color:var(--text2, #999);line-height:1.45;white-space:pre-line; }
        .ask-input {
          background:var(--bg, #111);border:1px solid var(--border, #333);border-radius:9px;
          color:var(--text, #fff);font-family:inherit;font-size:13.5px;padding:9px 11px;outline:none;
        }
        .ask-input:focus { border-color:var(--accent, #818cf8); }
        .ask-actions { display:flex;justify-content:flex-end;gap:8px;margin-top:2px; }
        .ask-btn {
          border:none;border-radius:9px;font-family:inherit;font-size:12.5px;font-weight:600;
          padding:8px 15px;cursor:pointer;
        }
        .ask-btn.ghost { background:var(--bg2, #222);color:var(--text, #fff);border:1px solid var(--border, #333); }
        .ask-btn.ghost:hover { background:var(--bg3, #2a2a2a); }
        .ask-btn.primary { background:var(--accent2, #6366f1);color:#fff; }
        .ask-btn.primary:hover { filter:brightness(1.08); }
      `;
      document.head.appendChild(st);
    }

    const backdrop = document.createElement('div');
    backdrop.className = 'ask-backdrop';
    const card = document.createElement('div');
    card.className = 'ask-card';
    card.innerHTML = `
      <div class="ask-title"></div>
      ${text ? '<div class="ask-text"></div>' : ''}
      ${sinCampo ? '' : '<input type="text" class="ask-input">'}
      <div class="ask-actions">
        ${soloOk ? '' : '<button class="ask-btn ghost"></button>'}
        <button class="ask-btn primary"></button>
      </div>`;
    card.querySelector('.ask-title').textContent = title || '';
    if (text) card.querySelector('.ask-text').textContent = text;
    card.querySelector('.ask-btn.primary').textContent = okLabel;
    if (!soloOk) card.querySelector('.ask-btn.ghost').textContent = cancelLabel;

    const input = card.querySelector('.ask-input');
    if (input) { input.value = value; input.placeholder = placeholder; input.maxLength = maxLength; }
    const resultado = () => (sinCampo ? true : input.value);

    let cerrado = false;
    const cerrar = (res) => {
      if (cerrado) return; cerrado = true;
      document.removeEventListener('keydown', onKey, true);
      backdrop.remove(); card.remove();
      resolve(res);
    };
    const onKey = (e) => {
      if (e.key === 'Escape') { e.stopPropagation(); cerrar(null); }
      if (e.key === 'Enter' && (sinCampo || document.activeElement === input)) { e.preventDefault(); cerrar(resultado()); }
    };
    document.addEventListener('keydown', onKey, true);
    backdrop.onclick = () => cerrar(sinCampo && soloOk ? true : null);
    if (!soloOk) card.querySelector('.ask-btn.ghost').onclick = () => cerrar(null);
    card.querySelector('.ask-btn.primary').onclick = () => cerrar(resultado());

    document.body.appendChild(backdrop);
    document.body.appendChild(card);
    if (input) { input.focus(); input.select(); } else card.querySelector('.ask-btn.primary').focus();
  });
}
// 2.20: lo mismo sin campo de texto, en vez de alert() y confirm() del sistema (que en Windows
// salen con el aspecto de Windows, bloquean la ventana y no siguen el tema de la app).
// askConfirm → promesa con true (aceptar) o false; askAlert → promesa que se cumple al cerrarla.
function askConfirm({ title, text, okLabel = 'Aceptar', cancelLabel = 'Cancelar' }) {
  return askText({ title, text, okLabel, cancelLabel, sinCampo: true }).then(r => r === true);
}
function askAlert(text, title = 'Cronota') {
  return askText({ title, text, okLabel: 'Entendido', sinCampo: true, soloOk: true }).then(() => {});
}

// ── Elegir a qué sitio imputar ───────────────────────────────────────────────
// Cuando hay varios enlaces guardados, el botón "Imputar" no puede adivinar cuál: se
// enseñan todos con su icono para elegir, y un botón para abrirlos todos de golpe.
// El icono se pide al propio sitio (su /favicon.ico); si no contesta, se dibuja la
// inicial de su dominio. No se usa ningún servicio de terceros a propósito: la lista de
// sitios donde imputas no tiene por qué salir de tu ordenador.
function pickImputeUrl(urls) {
  return new Promise((resolve) => {
    if (!document.getElementById('imp-styles')) {
      const st = document.createElement('style');
      st.id = 'imp-styles';
      st.textContent = `
        .imp-backdrop { position:fixed;inset:0;z-index:10000;background:rgba(0,0,0,.5);-webkit-app-region:no-drag; }
        .imp-card {
          position:fixed;z-index:10001;left:50%;top:50%;transform:translate(-50%,-50%);
          width:min(340px, calc(100vw - 40px));
          background:var(--surface, #1c1c2a);border:1px solid var(--border, #333);
          border-radius:var(--radius-sm, 12px);padding:18px;
          display:flex;flex-direction:column;gap:9px;
          box-shadow:0 20px 60px rgba(0,0,0,.55);-webkit-app-region:no-drag;
        }
        .imp-title { font-size:14px;font-weight:700;color:var(--text, #fff);margin-bottom:2px; }
        .imp-item {
          display:flex;align-items:center;gap:11px;padding:10px 12px;border-radius:10px;
          background:var(--bg2, #222);border:1px solid var(--border, #333);
          color:var(--text, #fff);font-family:inherit;font-size:13px;cursor:pointer;text-align:left;
          transition:background .12s,border-color .12s;
        }
        .imp-item:hover { background:var(--bg3, #2a2a2a);border-color:var(--accent, #818cf8); }
        .imp-ico {
          width:22px;height:22px;border-radius:6px;flex-shrink:0;object-fit:contain;background:var(--bg, #111);
        }
        .imp-letra {
          width:22px;height:22px;border-radius:6px;flex-shrink:0;
          display:flex;align-items:center;justify-content:center;
          background:var(--accent2, #6366f1);color:#fff;font-size:12px;font-weight:800;
        }
        .imp-txt { min-width:0;flex:1; }
        .imp-dom { font-weight:600;overflow:hidden;text-overflow:ellipsis;white-space:nowrap; }
        .imp-url { font-size:11px;color:var(--text2, #999);overflow:hidden;text-overflow:ellipsis;white-space:nowrap; }
        .imp-actions { display:flex;gap:8px;margin-top:4px; }
        .imp-btn {
          flex:1;border:none;border-radius:9px;font-family:inherit;font-size:12.5px;font-weight:600;
          padding:9px 12px;cursor:pointer;
        }
        .imp-btn.ghost { background:var(--bg2, #222);color:var(--text, #fff);border:1px solid var(--border, #333); }
        .imp-btn.ghost:hover { background:var(--bg3, #2a2a2a); }
        .imp-btn.primary { background:var(--accent2, #6366f1);color:#fff; }
        .imp-btn.primary:hover { filter:brightness(1.08); }
      `;
      document.head.appendChild(st);
    }

    const backdrop = document.createElement('div');
    backdrop.className = 'imp-backdrop';
    const card = document.createElement('div');
    card.className = 'imp-card';
    card.innerHTML = '<div class="imp-title">¿Dónde vas a imputar?</div>';

    let cerrado = false;
    const cerrar = (res) => {
      if (cerrado) return; cerrado = true;
      document.removeEventListener('keydown', onKey, true);
      backdrop.remove(); card.remove();
      resolve(res);
    };
    const onKey = (e) => { if (e.key === 'Escape') { e.stopPropagation(); cerrar(null); } };
    document.addEventListener('keydown', onKey, true);
    backdrop.onclick = () => cerrar(null);

    urls.forEach(url => {
      let dominio = url;
      try { dominio = new URL(url).hostname.replace(/^www\./, ''); } catch {}
      const item = document.createElement('button');
      item.className = 'imp-item';
      item.innerHTML = `
        <div class="imp-letra">${(dominio[0] || '?').toUpperCase()}</div>
        <div class="imp-txt"><div class="imp-dom"></div><div class="imp-url"></div></div>`;
      item.querySelector('.imp-dom').textContent = dominio;
      item.querySelector('.imp-url').textContent = url;
      // El icono real sustituye a la inicial solo si el sitio lo sirve.
      try {
        const ico = new Image();
        ico.className = 'imp-ico';
        ico.onload = () => { const l = item.querySelector('.imp-letra'); if (l) l.replaceWith(ico); };
        ico.src = new URL('/favicon.ico', url).toString();
      } catch {}
      item.onclick = () => cerrar({ url });
      card.appendChild(item);
    });

    const acciones = document.createElement('div');
    acciones.className = 'imp-actions';
    acciones.innerHTML = `
      <button class="imp-btn ghost">Cancelar</button>
      <button class="imp-btn primary">Abrir todos (${urls.length})</button>`;
    acciones.querySelector('.ghost').onclick = () => cerrar(null);
    acciones.querySelector('.primary').onclick = () => cerrar({ all: true });
    card.appendChild(acciones);

    document.body.appendChild(backdrop);
    document.body.appendChild(card);
  });
}

// ── Vistas estrechas ─────────────────────────────────────────────────────────
// La ventana flotante se puede encoger todo lo que uno quiera, y las filas de tarea
// llevan piezas con flex-shrink:0 (la insignia del tipo, el tiempo, los botones). En
// cuanto hay poco ancho, esas piezas se quedan con el suyo entero y el NOMBRE, que es
// lo único que de verdad hace falta leer, se queda en una columna de cuatro píxeles
// partiendo palabras letra a letra.
//
// En vez de repetir consultas de medios en cada página, se marca el <body> y cada vista
// decide qué sacrifica. Se mide el ancho real de la ventana, que dentro del dock es el
// del iframe: justo el espacio del que se dispone.
(function () {
  const ESTRECHO = 430;      // se va la insignia del tipo
  const MUY_ESTRECHO = 340;  // se van también el asa de arrastre y los huecos grandes

  function marcarAncho() {
    const w = window.innerWidth;
    document.body.classList.toggle('estrecho', w < ESTRECHO);
    document.body.classList.toggle('muy-estrecho', w < MUY_ESTRECHO);
  }

  if (document.body) marcarAncho();
  else document.addEventListener('DOMContentLoaded', marcarAncho);
  window.addEventListener('resize', marcarAncho);
})();

// ── Forma de la ventana pegada a un elemento (2.8.3) ────────────────────────────────
// Las ventanas transparentes con desenfoque de Windows detrás (recordatorio, ojos) solo se ven
// por su "forma": lo de fuera deja pasar los clics y no lleva desenfoque. Mientras el elemento
// se anima, la forma lo sigue en cada fotograma. radio: el de sus esquinas, ya escalado.
function formaDeElemento(el) {
  const r = el.getBoundingClientRect();
  const escala = el.offsetWidth ? r.width / el.offsetWidth : 1;
  const cs = getComputedStyle(el).borderTopLeftRadius || '0';
  const base = parseFloat(cs) || 0;
  const radio = (cs.trim().endsWith('%') ? base / 100 * Math.min(el.offsetWidth, el.offsetHeight) : base) * escala;
  const x0 = Math.max(0, r.left), y0 = Math.max(0, r.top);
  const x1 = Math.min(window.innerWidth, r.right), y1 = Math.min(window.innerHeight, r.bottom);
  return { x: x0, y: y0, w: Math.max(0, x1 - x0), h: Math.max(0, y1 - y0), radios: [radio, radio, radio, radio] };
}
// ── Avisos de confirmar (2.8.3) ──────────────────────────────────────────────────
// Con uno abierto, Intro acepta y Esc cancela, y manda sobre cualquier otro atajo (antes
// Intro abría los detalles del rato seleccionado que había detrás).
window.addEventListener('keydown', (e) => {
  if (e.key !== 'Enter' && e.key !== 'Escape') return;
  const pop = document.getElementById('confirmPopup');
  if (!pop || getComputedStyle(pop).display === 'none') return;
  const btn = document.getElementById(e.key === 'Enter' ? 'confirmPopupOkBtn' : 'confirmPopupCancelBtn');
  e.preventDefault(); e.stopImmediatePropagation();
  if (btn && btn.style.display !== 'none') btn.click();
  else if (e.key === 'Escape') {   // aviso de un solo botón: Esc lo cierra igual
    pop.style.display = 'none';
    const fondo = document.getElementById('confirmPopupBackdrop');
    if (fondo) fondo.style.display = 'none';
  }
}, true);

// ── Deshacer / rehacer (2.8.3) ───────────────────────────────────────────────────
// Ctrl+Z deshace el último cambio en tareas, entradas o secciones; Ctrl+Y (o Ctrl+Mayús+Z)
// lo rehace. Lo guarda el proceso principal; aquí solo el atajo y el aviso.
(function () {
  let ipc = null;
  try { ipc = require('electron').ipcRenderer; } catch { return; }
  document.addEventListener('keydown', (e) => {
    if (!(e.ctrlKey || e.metaKey) || e.altKey) return;
    const t = e.target, tag = (t && t.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT' || (t && t.isContentEditable)) return;
    const k = (e.key || '').toLowerCase();
    const tipo = (k === 'z' && !e.shiftKey) ? 'undo' : ((k === 'y' || (k === 'z' && e.shiftKey)) ? 'redo' : null);
    if (!tipo) return;
    e.preventDefault();
    ipc.send('action', { type: tipo });
  });
  ipc.on('undo-hecho', (_, r) => {
    const texto = r.ok ? (r.tipo === 'undo' ? 'Deshecho' : 'Rehecho') : (r.tipo === 'undo' ? 'Nada que deshacer' : 'Nada que rehacer');
    let el = document.getElementById('undoToast');
    if (!el) {
      el = document.createElement('div');
      el.id = 'undoToast';
      el.className = 'cal-toast';
      document.body.appendChild(el);
    }
    el.textContent = texto;
    el.classList.remove('on'); void el.offsetWidth; el.classList.add('on');
    clearTimeout(el._t); el._t = setTimeout(() => el.classList.remove('on'), 1600);
  });
})();

// ── Desplegable propio (2.8.5) ───────────────────────────────────────────────────
// Sustituye a la lista nativa de los <select> (la de Windows, que no pega con la app) por un
// botón y un menú animado. El <select> sigue ahí, escondido, y sigue siendo la fuente de
// verdad: el código de cada página lo lee y lo escribe igual que antes (value, options,
// onchange). Para dejar uno con la lista nativa: <select data-nativo>.
const DD_FLECHA = '<svg class="dd-flecha" width="10" height="6" viewBox="0 0 10 6" fill="none" stroke="currentColor" stroke-width="1.6" stroke-linecap="round" stroke-linejoin="round"><path d="M1 1l4 4 4-4"/></svg>';
const DD_CHECK = '<svg class="dd-check" width="12" height="12" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="3" stroke-linecap="round" stroke-linejoin="round"><path d="M20 6L9 17l-5-5"/></svg>';
let ddAbierto = null;   // { cerrar } del menú abierto (solo uno a la vez)

function mejorarSelect(sel) {
  if (!sel || sel.__dd || sel.multiple || sel.dataset.nativo != null) return;
  sel.__dd = true;
  const btn = document.createElement('button');
  btn.type = 'button';
  btn.className = 'dd-btn';
  btn.setAttribute('aria-haspopup', 'listbox');
  btn.setAttribute('aria-expanded', 'false');
  if (sel.id) btn.dataset.para = sel.id;
  if (sel.title) btn.title = sel.title;
  btn.style.cssText = sel.style.cssText;   // p. ej. flex:1, que la página puso en el select
  btn.innerHTML = '<span class="dd-texto"></span>' + DD_FLECHA;
  const texto = btn.firstChild;
  sel.classList.add('dd-nativo');
  sel.insertAdjacentElement('afterend', btn);

  const pintar = () => {
    const o = sel.options[sel.selectedIndex];
    texto.textContent = o ? o.textContent : '';
    btn.disabled = sel.disabled;
    // Si la página esconde o enseña el select, el botón va con él.
    const oculto = sel.style.display === 'none';
    if (oculto) btn.style.display = 'none';
    else if (btn.style.display === 'none') btn.style.display = '';
  };
  // Lo que la página escriba en el select (value, selectedIndex, opciones) se refleja solo.
  ['value', 'selectedIndex'].forEach(prop => {
    const d = Object.getOwnPropertyDescriptor(HTMLSelectElement.prototype, prop);
    Object.defineProperty(sel, prop, {
      configurable: true,
      get() { return d.get.call(sel); },
      set(v) { d.set.call(sel, v); pintar(); },
    });
  });
  new MutationObserver(pintar).observe(sel, { childList: true, subtree: true, characterData: true, attributes: true, attributeFilter: ['disabled', 'style', 'selected'] });
  sel.addEventListener('change', pintar);
  pintar();

  let menu = null, foco = -1, ops = [];
  const marcarFoco = (i, mover) => {
    foco = i;
    ops.forEach((o, k) => o.classList.toggle('foco', k === i));
    if (mover && ops[i]) ops[i].scrollIntoView({ block: 'nearest' });
  };
  const cerrar = (devolverFoco) => {
    if (!menu) return;
    const m = menu; menu = null; ops = [];
    if (ddAbierto && ddAbierto.cerrar === cerrar) ddAbierto = null;
    btn.classList.remove('abierto');
    btn.setAttribute('aria-expanded', 'false');
    m.classList.remove('abierto');
    setTimeout(() => m.remove(), 180);
    document.removeEventListener('pointerdown', fuera, true);
    window.removeEventListener('resize', cerrarYa);
    window.removeEventListener('blur', cerrarYa);
    document.removeEventListener('scroll', alDesplazar, true);
    if (devolverFoco) btn.focus();
  };
  const cerrarYa = () => cerrar(false);
  const fuera = (e) => { if (menu && !menu.contains(e.target) && !btn.contains(e.target)) cerrar(false); };
  const alDesplazar = (e) => { if (menu && !menu.contains(e.target)) cerrar(false); };
  const elegir = (i) => {
    const cambia = sel.selectedIndex !== i;
    sel.selectedIndex = i;
    cerrar(true);
    if (cambia) {
      sel.dispatchEvent(new Event('input', { bubbles: true }));
      sel.dispatchEvent(new Event('change', { bubbles: true }));
    }
  };
  const abrir = () => {
    if (menu || sel.disabled) return;
    if (ddAbierto) ddAbierto.cerrar(false);
    menu = document.createElement('div');
    menu.className = 'dd-menu';
    menu.setAttribute('role', 'listbox');
    ops = [];
    let grupo = null;
    [...sel.options].forEach((o, i) => {
      if (o.hidden) return;
      const g = o.parentElement && o.parentElement.tagName === 'OPTGROUP' ? o.parentElement : null;
      if (g !== grupo) {
        grupo = g;
        if (g) { const h = document.createElement('div'); h.className = 'dd-grupo'; h.textContent = g.label; menu.appendChild(h); }
      }
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'dd-op' + (i === sel.selectedIndex ? ' elegida' : '');
      b.setAttribute('role', 'option');
      b.setAttribute('aria-selected', i === sel.selectedIndex ? 'true' : 'false');
      b.disabled = o.disabled;
      b.tabIndex = -1;
      const t = document.createElement('span'); t.className = 'dd-op-texto'; t.textContent = o.textContent;
      b.appendChild(t);
      if (i === sel.selectedIndex) b.insertAdjacentHTML('beforeend', DD_CHECK);
      b.addEventListener('click', (e) => { e.stopPropagation(); elegir(i); });
      b.addEventListener('pointermove', () => { const k = ops.indexOf(b); if (k !== foco) marcarFoco(k, false); });
      b.__i = i;
      ops.push(b);
      menu.appendChild(b);
    });
    document.body.appendChild(menu);
    // Debajo del botón; si no cabe, encima. Nunca más alto que el hueco que hay.
    const r = btn.getBoundingClientRect(), M = 8;
    const abajo = window.innerHeight - r.bottom - M, arriba = r.top - M;
    const alto = Math.min(menu.scrollHeight + 2, 320);
    const vaArriba = abajo < Math.min(alto, 160) && arriba > abajo;
    const ancho = Math.max(r.width, 160);
    menu.style.width = ancho + 'px';
    menu.style.left = Math.max(M, Math.min(r.left, window.innerWidth - ancho - M)) + 'px';
    menu.style.maxHeight = Math.max(90, Math.min(alto, (vaArriba ? arriba : abajo) - 4)) + 'px';
    if (vaArriba) { menu.classList.add('arriba'); menu.style.bottom = (window.innerHeight - r.top + 6) + 'px'; }
    else menu.style.top = (r.bottom + 6) + 'px';
    btn.classList.add('abierto');
    btn.setAttribute('aria-expanded', 'true');
    ddAbierto = { cerrar };
    const actual = ops.findIndex(o => o.__i === sel.selectedIndex);
    marcarFoco(actual >= 0 ? actual : 0, true);
    requestAnimationFrame(() => { if (menu) menu.classList.add('abierto'); });
    document.addEventListener('pointerdown', fuera, true);
    window.addEventListener('resize', cerrarYa);
    window.addEventListener('blur', cerrarYa);
    document.addEventListener('scroll', alDesplazar, true);
  };

  btn.addEventListener('click', (e) => { e.stopPropagation(); if (menu) cerrar(true); else abrir(); });
  btn.addEventListener('keydown', (e) => {
    const k = e.key;
    if (!menu) {
      if (k === 'ArrowDown' || k === 'ArrowUp' || k === 'Enter' || k === ' ') { e.preventDefault(); e.stopPropagation(); abrir(); }
      return;
    }
    // Con el menú abierto las teclas son suyas: no llegan a los atajos de la página (Esc
    // cerraría el diálogo de debajo; Intro lo aceptaría).
    const mover = (d) => {
      if (!ops.length) return;
      let i = foco;
      for (let n = 0; n < ops.length; n++) { i = (i + d + ops.length) % ops.length; if (!ops[i].disabled) break; }
      marcarFoco(i, true);
    };
    if (k === 'ArrowDown') mover(1);
    else if (k === 'ArrowUp') mover(-1);
    else if (k === 'Home') marcarFoco(0, true);
    else if (k === 'End') marcarFoco(ops.length - 1, true);
    else if (k === 'Enter' || k === ' ') { if (ops[foco] && !ops[foco].disabled) elegir(ops[foco].__i); }
    else if (k === 'Escape') cerrar(true);
    else if (k === 'Tab') { cerrar(false); return; }
    else if (k.length === 1) {   // una letra: salta a la primera opción que empieza por ella
      const c = k.toLowerCase();
      const i = ops.findIndex(o => !o.disabled && o.textContent.trim().toLowerCase().startsWith(c));
      if (i >= 0) marcarFoco(i, true);
    } else return;
    e.preventDefault(); e.stopPropagation();
  });
}
function mejorarSelects(raiz) { (raiz || document).querySelectorAll('select').forEach(mejorarSelect); }
if (typeof document !== 'undefined' && typeof document.querySelectorAll === 'function') {
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', () => mejorarSelects());
  else mejorarSelects();
}
