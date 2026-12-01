// Carga cada pantalla de la app (src/*.html) con la app de verdad detrás, sin enseñar nada,
// y falla si alguna da un error al cargar.
//
// Por qué existe: en la 2.18 se coló un «async» suelto delante de un comentario en notas.html.
// La sintaxis era válida (check-syntax no lo vio), pero al cargar daba «async is not defined» y
// el resto del código de la página no llegaba a ejecutarse: no se podían crear notas. Solo se ve
// cargando la página de verdad.
//
//   lo lanza tools/check-all.js con el Electron del proyecto (electron tools/check-carga)
const path = require('path'), fs = require('fs'), os = require('os');
const RAIZ = path.join(__dirname, '..', '..');
const T = fs.mkdtempSync(path.join(os.tmpdir(), 'cronota-check-'));
const dir = path.join(T, 'cronota-pruebas'); fs.mkdirSync(dir, { recursive: true });
os.tmpdir = () => T;   // los datos de --pruebas van a esta carpeta de usar y tirar
fs.writeFileSync(path.join(dir, 'imputa-tasks.json'), JSON.stringify({ tasks: [], groups: [], activeTaskId: null, activeSubId: null, notas: [] }));
fs.writeFileSync(path.join(dir, 'imputa-settings.json'), JSON.stringify({ dockMode: false, tutorialSeenSteps: ['x'], uiVersion: 99, lastSeenVersion: '9.9.9', lastSeenWhatsNew: '9.9.9', avisos110: true }));
const electron = require('electron');
['show', 'showInactive', 'focus', 'moveTop'].forEach(m => { electron.BrowserWindow.prototype[m] = function () {}; });
process.argv.push('--pruebas', '--hidden');
let fallos = [];
process.on('uncaughtException', e => fallos.push('main.js: ' + e.message));
require(path.join(RAIZ, 'main.js'));
const salir = (codigo) => { try { fs.rmSync(T, { recursive: true, force: true }); } catch {} electron.app.exit(codigo); };
setTimeout(() => { console.log('Se ha pasado de tiempo'); salir(1); }, 90000);
electron.app.whenReady().then(() => setTimeout(async () => {
  const paginas = fs.readdirSync(path.join(RAIZ, 'src')).filter(f => f.endsWith('.html'));
  for (const f of paginas) {
    const v = new electron.BrowserWindow({ x: -6000, y: 0, width: 1100, height: 800, show: false, webPreferences: { nodeIntegration: true, contextIsolation: false, nodeIntegrationInSubFrames: true, plugins: true } });
    v.webContents.on('console-message', (e, nivel, msg, linea, src) => {
      if (nivel >= 3) fallos.push(f + ': ' + msg + ' (' + String(src || '').split('/').pop() + ':' + linea + ')');
    });
    await v.loadFile(path.join(RAIZ, 'src', f)).catch(e => fallos.push(f + ': no carga (' + e.message + ')'));
    await new Promise(r => setTimeout(r, 900));
    v.destroy();
  }
  if (fallos.length) { fallos.forEach(x => console.log(x)); salir(1); }
  else { console.log(paginas.length + ' pantallas sin errores'); salir(0); }
}, 3000));
