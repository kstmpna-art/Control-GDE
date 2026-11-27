var API_URL = 'https://script.google.com/macros/s/AKfycbybL3vV5KrC4diqmmPeqK3ggDpXvfRnNTCHn73Ai9gUynstyiKWs53-XnkyS4OE-zmB/exec';
var registros = [];
var cargando = false;
var state = { view: 'list', tab: 'panel', selectedId: null, previousSelectedId: null, filterText: '', filterEstado: 'todos', filterVenceDias: null, filterArchivos: false, filterRefEx: false, filterDireccion: '', filterFechaDesde: '', filterFechaHasta: '', page: 1, perPage: 20, sortColumn: 'fecha', sortDirection: 'desc' };

function showToast(msg) {
  var t = document.getElementById('toast');
  t.textContent = msg;
  t.style.display = 'block';
  clearTimeout(t._timeout);
  t._timeout = setTimeout(function () { t.style.display = 'none'; }, 2800);
}

async function apiGet(action, params) {
  var url = API_URL + '?action=' + action;
  if (params) Object.keys(params).forEach(function (k) { url += '&' + k + '=' + encodeURIComponent(params[k]); });
  var res = await fetch(url);
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return res.json();
}

async function apiPost(action, data) {
  var body = Object.assign({ action: action }, data);
  var res = await fetch(API_URL, {
    method: 'POST',
    redirect: 'follow',
    body: JSON.stringify(body)
  });
  if (!res.ok) throw new Error('HTTP ' + res.status);
  return res.json();
}

function cargarUsuario() {
  var nombre = localStorage.getItem('usuario_nombre');
  if (nombre) {
    document.getElementById('user-email').textContent = nombre;
    return;
  }
  mostrarSelectorUsuario();
}

function mostrarSelectorUsuario() {
  var overlay = document.createElement('div');
  overlay.id = 'user-overlay';
  overlay.style.cssText = 'position:fixed;inset:0;background:rgba(16,36,62,0.5);display:flex;align-items:center;justify-content:center;z-index:99;';
  overlay.innerHTML = '<div style="background:#fff;border-radius:14px;padding:28px;width:340px;text-align:center;">' +
    '<p style="font-size:16px;font-weight:700;margin:0 0 6px;">¿Quién sos?</p>' +
    '<p style="font-size:13px;color:var(--ink-soft);margin:0 0 18px;">Elegí tu usuario para continuar</p>' +
    '<select id="user-select" style="width:100%;height:42px;border:1px solid var(--border);border-radius:8px;padding:0 12px;font-size:14px;font-family:inherit;margin-bottom:16px;">' +
    '<option value="">Seleccionar...</option>' +
    '<option value="KLOSTER, Jesús Emanuel">KLOSTER, Jesús Emanuel</option>' +
    '<option value="BENTOS, Leandro Hernán">BENTOS, Leandro Hernán</option>' +
    '<option value="SANTANA, Maximiliano Sebastián">SANTANA, Maximiliano Sebastián</option>' +
    '<option value="STIER, Karen Belén">STIER, Karen Belén</option>' +
    '</select>' +
    '<button id="user-ok-btn" style="width:100%;height:42px;background:var(--accent);color:#fff;border:none;border-radius:8px;font-size:14px;font-weight:600;cursor:pointer;">Entrar</button>' +
    '</div>';
  document.body.appendChild(overlay);
  document.getElementById('user-ok-btn').addEventListener('click', function () {
    var val = document.getElementById('user-select').value;
    if (!val) { showToast('Elegí un usuario'); return; }
    localStorage.setItem('usuario_nombre', val);
    document.getElementById('user-email').textContent = val;
    overlay.remove();
  });
}

document.getElementById('logout-btn').addEventListener('click', function () {
  localStorage.removeItem('usuario_nombre');
  location.reload();
});

function cargarRegistros() {
  if (cargando) return Promise.resolve();
  cargando = true;
  var ultimoCache = localStorage.getItem('registros_cache');
  var versionCache = localStorage.getItem('registros_cache_v');
  var cacheActual = 'v2';
  if (ultimoCache && versionCache === cacheActual) {
    try {
      var datosCache = JSON.parse(ultimoCache);
      if (Array.isArray(datosCache)) {
        registros = datosCache;
        render();
      }
    } catch (e) {}
  } else {
    mostrarSpinner();
  }
  return apiGet('getRegistros').then(function (data) {
    if (Array.isArray(data)) {
      registros = data;
      try {
        localStorage.setItem('registros_cache', JSON.stringify(data));
        localStorage.setItem('registros_cache_v', cacheActual);
      } catch (e) {}
      render();
      detectarYEnviarAlertas();
    } else if (data && data.error) {
      showToast('Error del servidor: ' + data.error);
    } else {
      showToast('Error: respuesta inesperada del servidor');
    }
  }).catch(function (err) {
    showToast('Error al cargar datos: ' + err.message);
  }).finally(function () {
    cargando = false;
    ocultarSpinner();
  });
}

function mostrarSpinner() {
  if (document.getElementById('loading-spinner')) return;
  var div = document.createElement('div');
  div.id = 'loading-spinner';
  div.innerHTML = '<div class="spinner"></div><p>Cargando registros...</p>';
  document.body.appendChild(div);
}

function ocultarSpinner() {
  var s = document.getElementById('loading-spinner');
  if (s) s.remove();
}

function detectarYEnviarAlertas() {
  var urgentes = registros.filter(function (n) {
    return n.estado === 'espera' && n.diasVence !== null && n.diasVence <= 5 && n.diasVence >= 0;
  });
  if (urgentes.length === 0) return;

  var alertas = urgentes.map(function (n) {
    return {
      id: n.id,
      numero: n.numero,
      referencia: n.referencia,
      fechaLimite: n.fechaLimite,
      diasVence: n.diasVence,
      estado: n.estado,
      archivoUrl: n.archivoUrl || ''
    };
  });

  apiPost('enviarAlertasEmail', { alertas: alertas }).catch(function () {});
}

function estadoInfo(e) {
  if (e === 'pendiente') return { cls: 'badge-pendiente', label: 'Pendiente' };
  if (e === 'espera') return { cls: 'badge-espera', label: 'Espera resp.' };
  if (e === 'cumplido') return { cls: 'badge-cumplido', label: 'Cumplido' };
  if (e === 'firmado') return { cls: 'badge-firmado', label: 'Firmado' };
  if (e === 'finalizado') return { cls: 'badge-finalizado', label: 'Finalizado' };
  if (e === 'en_tramite') return { cls: 'badge-en-tramite', label: 'En trámite' };
  return { cls: 'badge-tomado', label: 'Tom. conoc.' };
}

function parseFecha(dmy) {
  if (!dmy) return null;
  var parts = dmy.split('/');
  return new Date(parts[2], parts[1] - 1, parts[0]);
}

/* Resalta las coincidencias de la búsqueda dentro de un texto plano.
   color: color de fondo del <mark>. Devuelve el texto escapado con <mark>. */
function resaltar(texto, query, color) {
  texto = texto || '';
  var esc = String(texto).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  var q = (query || '').trim();
  if (!q) return esc;
  var qEsc = q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
  try {
    return esc.replace(new RegExp('(' + qEsc + ')', 'gi'), '<mark style="background:' + color + '; padding:0 2px; border-radius:2px;">$1</mark>');
  } catch (e) {
    return esc;
  }
}

/* Indica si un valor coincide con la búsqueda (para resaltar inputs). */
function matcheaValor(valor, query) {
  var q = (query || '').trim().toLowerCase();
  if (!q) return false;
  return (valor || '').toLowerCase().indexOf(q) > -1;
}

/* Determina si la nota coincide con la búsqueda por un archivo interno.
   Devuelve: 'nota' (archivo original), 'respuesta' (archivo de respuesta), o null. */
function matchPorArchivo(n, query) {
  var q = (query || '').trim().toLowerCase();
  if (!q) return null;
  if ((n.archivoNombre || '').toLowerCase().indexOf(q) > -1) return 'nota';
  var porResp = (n.destinatarios || []).some(function (d) {
    return (d.archivoNombre || '').toLowerCase().indexOf(q) > -1;
  });
  return porResp ? 'respuesta' : null;
}

function filteredRegistros() {
  var t = state.filterText.toLowerCase();
  var filtered = registros.filter(function (n) {
    var matchText = !t || (n.numero || '').toLowerCase().indexOf(t) > -1 ||
      (n.referencia || '').toLowerCase().indexOf(t) > -1 ||
      (n.observaciones || '').toLowerCase().indexOf(t) > -1 ||
      (n.archivoNombre || '').toLowerCase().indexOf(t) > -1 ||
      (n.destinatarios || []).some(function (d) {
        return (d.archivoNombre || '').toLowerCase().indexOf(t) > -1 ||
          (d.nombre || '').toLowerCase().indexOf(t) > -1 ||
          (d.dependencia || '').toLowerCase().indexOf(t) > -1;
      });
    var matchEstado = state.filterEstado === 'todos' || n.estado === state.filterEstado;
    if (state.filterArchivos) {
      var tieneArchivo = n.archivoUrl || (n.destinatarios || []).some(function (d) { return d.archivoUrl; });
      if (!tieneArchivo) return false;
    }
    if (state.filterRefEx) {
      if (n.direccion !== 'Expediente') return false;
    }
    if (state.filterDireccion) {
      if (n.direccion !== state.filterDireccion) return false;
    }
    if (state.filterVenceDias) {
      matchEstado = matchEstado && n.estado === 'espera' && n.diasVence !== null && n.diasVence <= state.filterVenceDias && n.diasVence >= 0;
    }
    var matchFecha = true;
    if (state.filterFechaDesde && n.fecha) {
      var parts = n.fecha.split('/');
      var fechaReg = parts[2] + '-' + parts[1] + '-' + parts[0];
      matchFecha = matchFecha && fechaReg >= state.filterFechaDesde;
    }
    if (state.filterFechaHasta && n.fecha) {
      var parts = n.fecha.split('/');
      var fechaReg = parts[2] + '-' + parts[1] + '-' + parts[0];
      matchFecha = matchFecha && fechaReg <= state.filterFechaHasta;
    }
    return matchText && matchEstado && matchFecha;
  });

  filtered.sort(function (a, b) {
    var valA, valB;
    if (state.sortColumn === 'fecha') {
      if (!a.fecha && !b.fecha) return 0;
      if (!a.fecha) return -1;
      if (!b.fecha) return 1;
      valA = parseFecha(a.fecha);
      valB = parseFecha(b.fecha);
    } else if (state.sortColumn === 'fechaLimite') {
      if (!a.fechaLimite && !b.fechaLimite) return 0;
      if (!a.fechaLimite) return -1;
      if (!b.fechaLimite) return 1;
      valA = parseFecha(a.fechaLimite);
      valB = parseFecha(b.fechaLimite);
    } else {
      return 0;
    }
    if (!valA && !valB) return 0;
    if (!valA) return -1;
    if (!valB) return 1;
    var cmp = valA - valB;
    return state.sortDirection === 'asc' ? cmp : -cmp;
  });

  return filtered;
}

function render() {
  var root = document.getElementById('view-root');
  root.innerHTML = state.view === 'list' ? listHtml() : detailHtml();
  bindEvents();
}

function listHtml() {
  var alertasRoja = registros.filter(function (n) { return n.estado === 'espera' && n.diasVence !== null && n.diasVence <= 3 && n.diasVence >= 0; });
  var alertasAmarilla = registros.filter(function (n) { return n.estado === 'espera' && n.diasVence !== null && n.diasVence <= 5 && n.diasVence > 3; });
  var counts = { pendiente: 0, espera: 0, cumplido: 0, tomado: 0, firmado: 0, finalizado: 0, en_tramite: 0 };
  var dirEntrada = 0, dirSalida = 0, dirExpediente = 0;
  registros.forEach(function (n) {
    if (counts[n.estado] !== undefined) counts[n.estado]++;
    if (n.direccion === 'Entrada') dirEntrada++;
    else if (n.direccion === 'Salida') dirSalida++;
    else if (n.direccion === 'Expediente') dirExpediente++;
  });

  var html = '';
  if (state.tab === 'panel') {
    if (alertasRoja.length > 0) {
      var textoRoja = state.filterEstado === 'espera' && state.filterVenceDias === 3
        ? 'Mostrando ' + alertasRoja.length + ' registro(s) que vencen en 3 días o menos. Hacé clic para ver todos.'
        : 'URGENTE: ' + alertasRoja.length + ' registro' + (alertasRoja.length > 1 ? 's' : '') + ' vence' + (alertasRoja.length > 1 ? 'n' : '') + ' en 3 días o menos. Hacé clic para ver.';
      html += '<div class="alert-banner alert-roja" style="display:flex; cursor:pointer; margin-bottom:6px;" id="alerta-urgente">';
      html += '<span>' + textoRoja + '</span>';
      html += '</div>';
    }
    if (alertasAmarilla.length > 0) {
      var textoAmarilla = state.filterEstado === 'espera' && state.filterVenceDias === 5
        ? 'Mostrando ' + alertasAmarilla.length + ' registro(s) que vencen en 5 días. Hacé clic para ver todos.'
        : alertasAmarilla.length + ' registro' + (alertasAmarilla.length > 1 ? 's' : '') + ' vence' + (alertasAmarilla.length > 1 ? 'n' : '') + ' en los próximos 5 días. Hacé clic para ver.';
      html += '<div class="alert-banner" style="display:flex; cursor:pointer; margin-bottom:6px;" id="alerta-aviso">';
      html += '<span>' + textoAmarilla + '</span>';
      html += '</div>';
    }
    html += '<div class="panels-grid">';

    html += '<div class="panel-card">';
    html += '<div class="panel-title">Notas</div>';
    html += '<div class="panel-items">';
    html += panelItem('Pendientes', counts.pendiente, 'pendiente');
    html += panelItem('Espera de Resp.', counts.espera, 'espera');
    html += panelItem('Entrada', dirEntrada, 'dir-entrada');
    html += panelItem('Salida', dirSalida, 'dir-salida');
    html += '</div>';
    html += '<div class="panel-more">';
    html += '<button class="panel-hamburger" id="panel-hamburger" title="Más estados">&#9776;</button>';
    html += '<div class="panel-extra" id="panel-extra" style="display:none;">';
    html += panelItem('Cumplidos', counts.cumplido, 'cumplido');
    html += panelItem('Tomado', counts.tomado, 'tomado');
    html += panelItem('Firmados', counts.firmado, 'firmado');
    html += '</div></div>';
    html += '</div>';

    html += '<div class="panel-card">';
    html += '<div class="panel-title">Expedientes</div>';
    html += '<div class="panel-items">';
    html += panelItem('En trámite', counts.en_tramite, 'en_tramite');
    html += panelItem('Finalizados', counts.finalizado, 'finalizado');
    html += panelItem('Total Exp.', dirExpediente, 'ref-ex');
    html += '</div>';
    html += '</div>';

    html += '</div>';
  }
  var totalArchivos = 0;
  registros.forEach(function (n) {
    if (n.archivoUrl) totalArchivos++;
    (n.destinatarios || []).forEach(function (d) { if (d.archivoUrl) totalArchivos++; });
  });
  html += '<div class="toolbar">';
  html += '<input type="text" id="search-input" placeholder="Buscar por número, asunto, nombre de archivo o destinatario" value="' + state.filterText + '">';
  html += '<select id="estado-filter">';
  ['todos', 'pendiente', 'espera', 'cumplido', 'tomado', 'firmado', 'finalizado', 'en_tramite', 'dir:Entrada', 'dir:Salida', 'dir:Expediente'].forEach(function (e) {
    var label, selected;
    if (e.indexOf('dir:') === 0) {
      label = e.substring(4);
      selected = state.filterEstado === 'todos' && state.filterDireccion === e.substring(4) && !state.filterArchivos && !state.filterRefEx;
    } else {
      label = e === 'todos' ? 'Todos los estados' : estadoInfo(e).label;
      selected = state.filterEstado === e;
    }
    html += '<option value="' + e + '"' + (selected ? ' selected' : '') + '>' + label + '</option>';
  });
  html += '</select>';
  if (state.tab === 'registros') {
    html += '<input type="date" id="fecha-desde" value="' + state.filterFechaDesde + '" style="width:140px;" title="Fecha desde">';
    html += '<input type="date" id="fecha-hasta" value="' + state.filterFechaHasta + '" style="width:140px;" title="Fecha hasta">';
    html += '<button class="btn-primary" id="btn-buscar-fecha" style="padding:0 14px;">Buscar</button>';
    html += '<button class="btn-secondary" id="btn-limpiar-fecha" style="padding:0 14px;">Limpiar</button>';
  }
  html += '<div class="archivos-counter kpi-card" data-estado="total-archivos" title="Clic para filtrar archivos"><span>&#128196;</span> <strong>' + totalArchivos + '</strong> archivos</div>';
  html += '<button class="btn-primary" id="new-btn">+ Nuevo registro</button>';
html += '<button class="btn btn-danger" id="export-btn">Exportar</button>';
html += '<button class="btn btn-success" id="refresh-btn">Actualizar</button>';
  html += '</div>';
  if (state.tab === 'panel') {
    html += '<div class="dropzone" id="dropzone"><div class="icon">&#8593;</div><p>Arrastrá una o varias notas/oficios (PDF, Word) para crear registros automáticamente, o hacé clic para seleccionar</p><input type="file" id="quick-file-input" multiple style="display:none;"></div>';
  }
  html += tableHtml();
  return html;
}

function panelItem(label, value, tipo) {
  var colors = {
    pendiente: { bg: 'var(--amber-bg)', border: 'var(--amber)', icon: '&#9888;' },
    espera: { bg: 'var(--coral-bg)', border: 'var(--coral)', icon: '&#8987;' },
    cumplido: { bg: 'var(--green-bg)', border: 'var(--green)', icon: '&#10003;' },
    tomado: { bg: 'var(--indigo-bg)', border: 'var(--indigo)', icon: '&#128203;' },
    firmado: { bg: '#E0F2F1', border: '#00695C', icon: '&#9997;' },
    finalizado: { bg: '#E8F5E9', border: '#2E7D32', icon: '&#127919;' },
    en_tramite: { bg: '#FFEBEE', border: '#C62828', icon: '&#128679;' },
    'dir-entrada': { bg: '#E8F5E9', border: '#2E7D32', icon: '&#8594;' },
    'dir-salida': { bg: '#F3E5F5', border: '#7B1FA2', icon: '&#8592;' },
    'ref-ex': { bg: '#FCE4EC', border: '#C62828', icon: '&#128204;' },
    'total-archivos': { bg: '#FFF3E0', border: '#E65100', icon: '&#128196;' }
  };
  var c = colors[tipo] || { bg: 'var(--surface)', border: 'var(--border)', icon: '' };
  var isActive = tipo === 'total-archivos' ? state.filterArchivos : tipo === 'ref-ex' ? state.filterRefEx : tipo === 'dir-entrada' ? state.filterDireccion === 'Entrada' : tipo === 'dir-salida' ? state.filterDireccion === 'Salida' : state.filterEstado === tipo;
  var activeStyle = isActive ? 'border:2px solid ' + c.border + ';' : 'border:2px solid transparent;';
  return '<div class="panel-item kpi-card" data-estado="' + tipo + '" style="cursor:pointer;' + activeStyle + ' background:' + c.bg + ';"><span class="panel-item-icon">' + c.icon + '</span><span class="panel-item-label">' + label + '</span><span class="panel-item-value" style="color:' + c.border + ';">' + value + '</span></div>';
}

function kpiCard(label, value, estado, span) {
  var isActive = estado === 'total-archivos' ? state.filterArchivos : estado === 'ref-ex' ? state.filterRefEx : state.filterEstado === estado;
  var colors = {
    pendiente: { bg: 'var(--amber-bg)', border: 'var(--amber)', icon: '&#9888;' },
    espera: { bg: 'var(--coral-bg)', border: 'var(--coral)', icon: '&#8987;' },
    cumplido: { bg: 'var(--green-bg)', border: 'var(--green)', icon: '&#10003;' },
    tomado: { bg: 'var(--indigo-bg)', border: 'var(--indigo)', icon: '&#128203;' },
    firmado: { bg: '#E0F2F1', border: '#00695C', icon: '&#9997;' },
    finalizado: { bg: '#E8F5E9', border: '#2E7D32', icon: '&#127919;' },
    en_tramite: { bg: '#FFEBEE', border: '#C62828', icon: '&#128679;' },
    'total-archivos': { bg: '#FFF3E0', border: '#E65100', icon: '&#128196;' },
    'ref-ex': { bg: '#FCE4EC', border: '#C62828', icon: '&#128204;' }
  };
  var c = colors[estado] || { bg: 'var(--surface)', border: 'var(--border)', icon: '' };
  var activeStyle = isActive ? 'border:2px solid ' + c.border + ';' : 'border:2px solid transparent;';
  var spanStyle = span ? 'grid-column: span 2; text-align: center;' : '';
  return '<div class="kpi-card" data-estado="' + estado + '" style="cursor:pointer;' + activeStyle + spanStyle + ' background:' + c.bg + ';"><p class="kpi-label">' + c.icon + ' ' + label + '</p><p class="kpi-value" style="color:' + c.border + ';">' + value + '</p></div>';
}

function getSortIcon(column) {
  if (state.sortColumn !== column) return '';
  return state.sortDirection === 'asc' ? ' &#9650;' : ' &#9660;';
}

function tableHtml() {
  var allRows = filteredRegistros();
  var totalRows = allRows.length;
  var totalPages = Math.ceil(totalRows / state.perPage);
  if (state.page > totalPages) state.page = totalPages || 1;
  var start = (state.page - 1) * state.perPage;
  var rows = allRows.slice(start, start + state.perPage);

  var html = '<div class="table-wrap"><table><thead><tr>' +
    '<th>Nº ref.</th>' +
    '<th class="sortable" data-column="fecha">Fecha' + getSortIcon('fecha') + '</th>' +
    '<th>Entrada/Salida</th>' +
    '<th>Asunto</th>' +
    '<th>Estado</th>' +
    '<th class="sortable" data-column="fechaLimite">Vence' + getSortIcon('fechaLimite') + '</th>' +
    '<th>Observaciones</th>' +
    '</tr></thead><tbody>';
  if (rows.length === 0) {
    html += '<tr><td colspan="7" class="empty-state">No hay registros para este filtro.</td></tr>';
  }
  rows.forEach(function (n) {
    var st = estadoInfo(n.estado);
    var vence = n.fechaLimite ? '<span class="' + (n.diasVence !== null && n.diasVence <= 5 ? 'vence-danger' : 'vence-normal') + '">' + n.fechaLimite + '</span>' : '<span class="vence-normal">—</span>';
    var dirBg = n.direccion === 'Salida' ? '#8E24AA' : n.direccion === 'Expediente' ? '#1565C0' : '#43A047';
    var dirColor = '#fff';
    var rowBg = n.direccion === 'Expediente' ? '#FFE082' : (n.estado === 'cumplido' ? 'var(--green-bg)' : (n.estado === 'espera' ? 'var(--coral-bg)' : ''));
    var rowStyle = rowBg ? ' style="background:' + rowBg + ';"' : '';
    html += '<tr class="note-row" data-id="' + n.id + '"' + rowStyle + '>';
    var matchArchivo = state.filterText ? matchPorArchivo(n, state.filterText) : null;
    var iconoArchivo = matchArchivo === 'nota'
      ? ' <span title="Hay un archivo con ese nombre" style="color:#E65100; font-size:13px; cursor:help;">&#128196;</span>'
      : matchArchivo === 'respuesta'
      ? ' <span title="Hay un archivo de respuesta con ese nombre" style="color:#AD1457; font-size:13px; cursor:help;">&#128206;</span>'
      : '';
    html += '<td>' + n.numero + iconoArchivo + '</td>';
    html += '<td style="color:var(--ink-soft);">' + n.fecha + '</td>';
    html += '<td><select class="direccion-rapido" data-id="' + n.id + '" style="height:26px; border:1px solid var(--border); border-radius:5px; padding:2px 4px; font-size:11.5px; font-family:inherit; background:' + dirBg + '; color:' + dirColor + ';"><option value="Entrada"' + (n.direccion === 'Entrada' ? ' selected' : '') + '>Entrada</option><option value="Salida"' + (n.direccion === 'Salida' ? ' selected' : '') + '>Salida</option><option value="Expediente"' + (n.direccion === 'Expediente' ? ' selected' : '') + '>Expediente</option></select></td>';
    html += '<td>' + (n.referencia || '') + '</td>';
    var esExp = n.direccion === 'Expediente';
    var estadosDisp = esExp ? ['tomado', 'finalizado', 'en_tramite'] : ['pendiente', 'espera', 'tomado', 'cumplido', 'firmado'];
    var opcionesEstado = estadosDisp.map(function(e) { return '<option value="' + e + '"' + (n.estado === e ? ' selected' : '') + '>' + estadoInfo(e).label + '</option>'; }).join('');
    html += '<td><select class="estado-rapido" data-id="' + n.id + '" style="height:26px; border:1px solid var(--border); border-radius:5px; padding:2px 4px; font-size:11.5px; font-family:inherit; background:' + (st.cls === 'badge-pendiente' ? 'var(--amber-bg)' : st.cls === 'badge-espera' ? 'var(--coral-bg)' : st.cls === 'badge-cumplido' ? 'var(--green-bg)' : st.cls === 'badge-firmado' ? '#E0F2F1' : st.cls === 'badge-finalizado' ? '#E8F5E9' : st.cls === 'badge-en-tramite' ? '#FFEBEE' : 'var(--indigo-bg)') + '; color:' + (st.cls === 'badge-pendiente' ? 'var(--amber)' : st.cls === 'badge-espera' ? 'var(--coral)' : st.cls === 'badge-cumplido' ? 'var(--green)' : st.cls === 'badge-firmado' ? '#00695C' : st.cls === 'badge-finalizado' ? '#2E7D32' : st.cls === 'badge-en-tramite' ? '#C62828' : 'var(--indigo)') + ';">' + opcionesEstado + '</select></td>';
    html += '<td>' + vence + '</td>';
    html += '<td style="color:var(--ink-soft);">' + (n.observaciones || '—') + '</td>';
    html += '</tr>';
  });
  html += '</tbody></table></div>';

  if (totalRows > 0) {
    html += '<div style="display:flex; justify-content:space-between; align-items:center; margin-top:12px; font-size:13px; color:var(--ink-soft);">';
    html += '<div>Mostrando ' + (start + 1) + '-' + Math.min(start + state.perPage, totalRows) + ' de ' + totalRows + ' registros</div>';
    html += '<div style="display:flex; gap:6px; align-items:center;">';
    html += '<select id="per-page-select" style="height:30px; border:1px solid var(--border); border-radius:6px; padding:2px 6px; font-size:12px; font-family:inherit;">';
    [10, 20, 50, 100].forEach(function (v) {
      html += '<option value="' + v + '"' + (state.perPage === v ? ' selected' : '') + '>' + v + '</option>';
    });
    html += '</select>';
    html += '<button class="btn-secondary page-btn" data-page="1" style="height:30px; padding:0 8px; font-size:12px; min-width:30px;">&#171;</button>';
    html += '<button class="btn-secondary page-btn" data-page="' + (state.page - 1) + '" style="height:30px; padding:0 8px; font-size:12px; min-width:30px;">&#8249;</button>';
    html += '<span style="padding:0 8px;">Página ' + state.page + ' de ' + totalPages + '</span>';
    html += '<button class="btn-secondary page-btn" data-page="' + (state.page + 1) + '" style="height:30px; padding:0 8px; font-size:12px; min-width:30px;">&#8250;</button>';
    html += '<button class="btn-secondary page-btn" data-page="' + totalPages + '" style="height:30px; padding:0 8px; font-size:12px; min-width:30px;">&#187;</button>';
    html += '</div></div>';
  }
  return html;
}

function detailHtml() {
  var n = registros.find(function (x) { return x.id === state.selectedId; });
  if (!n) return listHtml();
  var st = estadoInfo(n.estado);
  var contestaron = n.destinatarios.filter(function (d) { return d.estado === 'cumplido'; }).length;

  // Colores y query para resaltar coincidencias de búsqueda
  var Q = (state.filterText || '').trim();
  var C_NOTA = '#FFF59D';   // amarillo: campos de la nota original
  var C_RESP = '#F8BBD0';   // rosa: campos de respuesta / destinatario

  var dirBg = n.direccion === 'Salida' ? '#8E24AA' : n.direccion === 'Expediente' ? '#1565C0' : '#43A047';
  var dirColor = '#fff';
  var html = '<div style="display:flex; justify-content:space-between; align-items:center;">';
  html += '<div style="display:flex; gap:12px; align-items:center;">';
  html += '<div class="back-link" id="back-btn">&#8592; Volver al listado</div>';
  if (state.previousSelectedId) {
    var notaAnterior = registros.find(function (x) { return x.id === state.previousSelectedId; });
    if (notaAnterior) {
      html += '<div class="back-link" id="back-to-main-btn" style="color:var(--accent);">&#8592; Volver a ' + notaAnterior.numero + '</div>';
    }
  }
  html += '</div>';
  html += '<div style="display:flex; gap:8px;">';
  html += '<button class="btn-secondary" id="refresh-detail-btn">Actualizar</button>';
  html += '<button class="btn-danger" id="delete-btn">Eliminar registro</button>';
  html += '</div>';
  html += '</div>';
  html += '<div class="card">';
  var esExp = n.direccion === 'Expediente';
  var estadosDisp = esExp ? ['tomado', 'finalizado', 'en_tramite'] : ['pendiente', 'espera', 'tomado', 'cumplido', 'firmado'];
  var opcionesEstado = estadosDisp.map(function(e) { return '<option value="' + e + '"' + (n.estado === e ? ' selected' : '') + '>' + estadoInfo(e).label + '</option>'; }).join('');
  html += '<div class="detail-header"><div><p class="detail-label">Nota Nº</p><input type="text" id="det-numero" value="' + (n.numero || '') + '" style="border:1px solid var(--border); border-radius:6px; padding:6px 10px; font-family:inherit; font-size:17px; font-weight:700; width:320px;' + (matcheaValor(n.numero, Q) ? ' background:' + C_NOTA + ';' : '') + '"></div><div style="display:flex; gap:8px; align-items:center;"><select id="det-direccion" style="height:30px; border:1px solid var(--border); border-radius:6px; padding:4px 8px; font-family:inherit; font-size:13px; font-weight:600; background:' + dirBg + '; color:' + dirColor + ';"><option value="Entrada"' + (n.direccion === 'Entrada' ? ' selected' : '') + '>Entrada</option><option value="Salida"' + (n.direccion === 'Salida' ? ' selected' : '') + '>Salida</option><option value="Expediente"' + (n.direccion === 'Expediente' ? ' selected' : '') + '>Expediente</option></select><select id="det-estado" style="height:30px; border:1px solid var(--border); border-radius:6px; padding:4px 8px; font-family:inherit; font-size:13px; font-weight:600; background:' + (st.cls === 'badge-pendiente' ? 'var(--amber-bg)' : st.cls === 'badge-espera' ? 'var(--coral-bg)' : st.cls === 'badge-cumplido' ? 'var(--green-bg)' : st.cls === 'badge-firmado' ? '#E0F2F1' : st.cls === 'badge-finalizado' ? '#E8F5E9' : st.cls === 'badge-en-tramite' ? '#FFEBEE' : 'var(--indigo-bg)') + '; color:' + (st.cls === 'badge-pendiente' ? 'var(--amber)' : st.cls === 'badge-espera' ? 'var(--coral)' : st.cls === 'badge-cumplido' ? 'var(--green)' : st.cls === 'badge-firmado' ? '#00695C' : st.cls === 'badge-finalizado' ? '#2E7D32' : st.cls === 'badge-en-tramite' ? '#C62828' : 'var(--indigo)') + ';">' + opcionesEstado + '</select></div></div>';
  html += '<table class="detail-table">';
  html += '<tr><td>Referencia</td><td><div id="det-referencia" class="ref-readonly" title="Doble clic para editar">' + (n.referencia ? resaltar(n.referencia, Q, C_NOTA) : '—') + '</div></td></tr>';
  html += '<tr><td>Fecha</td><td><input type="date" id="det-fecha" value="' + dmyToIso(n.fecha) + '" style="border:1px solid var(--border); border-radius:6px; padding:4px 8px; font-family:inherit; font-size:13px;"></td></tr>';
  html += '<tr><td>Vence respuesta</td><td><input type="date" id="det-fechalimite" value="' + dmyToIso(n.fechaLimite) + '" style="border:1px solid var(--border); border-radius:6px; padding:4px 8px; font-family:inherit; font-size:13px;">' + (n.diasVence !== null && n.fechaLimite ? ' <span class="vence-danger">(' + n.diasVence + ' días)</span>' : '') + '</td></tr>';
  if (n.archivoUrl) {
    html += '<tr><td>Archivo original</td><td><a class="file-link" href="' + n.archivoUrl + '" target="_blank">' + (n.archivoNombre ? resaltar(n.archivoNombre, Q, C_NOTA) : 'Ver archivo') + '</a></td></tr>';
  }
  html += '</table></div>';

  // MOSTRAR TODAS LAS NOTAS VINCULADAS
  var todasVinculadas = [];

  // 1. Nota a la que está vinculada ESTA nota (si existe)
  if (n.notaVinculadaId) {
    var vn = registros.find(function (x) { return x.id === n.notaVinculadaId; });
    if (vn) {
      todasVinculadas.push({ nota: vn, tipo: 'vinculada_a', label: 'Esta nota está vinculada a:' });
    }
  }

  // 2. Notas que están vinculadas A ESTA nota
  var notasQueLaVinculan = registros.filter(function (x) { return x.notaVinculadaId === n.id; });
  notasQueLaVinculan.forEach(function (x) {
    todasVinculadas.push({ nota: x, tipo: 'vinculada_desde', label: 'Tiene esta nota vinculada:' });
  });

  if (todasVinculadas.length > 0) {
    html += '<div class="card" style="background:var(--accent-bg); border-left:3px solid var(--accent); margin-top:10px; padding:12px;">';
    html += '<p style="font-size:13px; font-weight:700; margin:0 0 8px;">Notas vinculadas (' + todasVinculadas.length + ')</p>';
    todasVinculadas.forEach(function (item) {
      var vn = item.nota;
      var stVn = estadoInfo(vn.estado);
      var icono = item.tipo === 'vinculada_a' ? '&#8599;' : '&#8601;';
      html += '<div style="display:flex; align-items:center; justify-content:space-between; padding:6px 0; border-bottom:1px solid rgba(0,0,0,0.08);">';
      html += '<div>';
      html += '<p style="font-size:11px; color:var(--ink-soft); margin:0;">' + item.label + '</p>';
      html += '<p style="margin:2px 0 0; font-weight:700; cursor:pointer; font-size:13px;" class="nota-vinculada-link" data-id="' + vn.id + '">';
      html += icono + ' ' + vn.numero + ' — ' + (vn.referencia || 'Sin referencia') + '</p>';
      html += '</div>';
      html += '<div style="display:flex; align-items:center; gap:6px;">';
      html += '<span class="badge ' + stVn.cls + '" style="font-size:10px;">' + stVn.label + '</span>';
      if (item.tipo === 'vinculada_a') {
        html += '<button class="btn-danger desvincular-btn-actual" style="padding:3px 8px; font-size:10px;">X</button>';
      }
      html += '</div>';
      html += '</div>';
    });
    html += '</div>';
  }

  // BOTÓN VINCULAR
  html += '<button class="btn-secondary" id="vincular-btn" style="margin-top:10px;">Vincular nota</button>';

  html += '<p style="font-size:14px; font-weight:700; margin:10px 0 0 0;">Destinatarios (' + contestaron + ' de ' + n.destinatarios.length + ' contestaron)</p>';
  n.destinatarios.forEach(function (d) {
    var ds = estadoInfo(d.estado);
    html += '<div class="dest-row">';
    html += '<div style="display:flex; gap:8px; align-items:center;">';
    html += '<input type="text" class="dest-nombre-input" data-id="' + d.id + '" value="' + (d.nombre || '').replace(/"/g, '&quot;') + '" style="border:1px solid var(--border); border-radius:4px; padding:4px 8px; font-family:inherit; font-size:13px; font-weight:600; width:220px;' + (matcheaValor(d.nombre, Q) ? ' background:' + C_RESP + ';' : '') + '">';
    html += '<input type="text" class="dest-dep-input" data-id="' + d.id + '" value="' + (d.dependencia || '').replace(/"/g, '&quot;') + '" style="border:1px solid var(--border); border-radius:4px; padding:4px 8px; font-family:inherit; font-size:12px; width:120px;' + (matcheaValor(d.dependencia, Q) ? ' background:' + C_RESP + ';' : '') + '">';
    html += '</div>';
    html += '<div style="display:flex; align-items:center; gap:10px;">';
    if (d.estado === 'cumplido') {
      html += '<input type="date" class="dest-fecha-resp-input" data-id="' + d.id + '" value="' + dmyToIso(d.fechaRespuesta) + '" style="border:1px solid var(--border); border-radius:4px; padding:3px 6px; font-family:inherit; font-size:12px; width:130px;">';
      html += '<a class="file-link" href="' + (d.archivoUrl || '#') + '" target="_blank">' + (d.archivoNombre ? resaltar(d.archivoNombre, Q, C_RESP) : 'Ver respuesta') + '</a>';
      if (d.archivoUrl) {
        html += '<button class="btn-secondary quitar-resp-btn" data-id="' + d.id + '" style="padding:3px 8px; font-size:11px; color:#C62828; border-color:#C62828;" title="Quitar solo el archivo de respuesta (vuelve a pendiente)">&#10005; Quitar adjunto</button>';
      }
    } else {
      html += '<input type="file" style="display:none;" class="dest-file-input" data-id="' + d.id + '">';
      html += '<button class="btn-secondary attach-btn" data-id="' + d.id + '">Adjuntar respuesta</button>';
    }
    html += '<span class="badge ' + ds.cls + '">' + ds.label + '</span>';
    html += '<button class="btn-danger delete-dest-btn" data-id="' + d.id + '" style="padding:4px 8px; font-size:11px;">X</button>';
    html += '</div></div>';
  });
  html += '<div id="add-dest-form" style="display:none; margin-top:10px; padding:12px; background:var(--bg); border-radius:8px; border:1px solid var(--border);">';
  html += '<p style="font-size:13px; font-weight:600; margin:0 0 8px;">Nuevo destinatario</p>';
  html += '<div style="display:flex; gap:8px; align-items:center;">';
  html += '<input type="text" id="new-dest-nombre" placeholder="Nombre y apellido" style="flex:1; padding:6px 10px; border:1px solid var(--border); border-radius:6px; font-family:inherit; font-size:13px;">';
  html += '<input type="text" id="new-dest-dep" placeholder="Dependencia (ej: DTRA#PNA)" style="width:150px; padding:6px 10px; border:1px solid var(--border); border-radius:6px; font-family:inherit; font-size:13px;">';
  html += '<button class="btn-primary" id="save-dest-btn" style="padding:6px 12px;">Agregar</button>';
  html += '<button class="btn-secondary" id="cancel-dest-btn" style="padding:6px 12px;">Cancelar</button>';
  html += '</div></div>';
  html += '<div style="display:flex; gap:8px; align-items:center; margin-top:10px;">';
  if (n.archivoUrl) {
    html += '<button class="btn-secondary" id="extraer-dest-btn" title="Lee el PDF en Drive e intenta detectar la sección de destinatarios (OCR)">Extraer destinatarios del PDF</button>';
  }
  html += '<button class="btn-secondary" id="add-dest-detail-btn">+ Agregar destinatario</button>';
  html += '</div>';
  html += '<div class="card"><label style="font-size:12.5px; color:var(--ink-soft); font-weight:500; display:block; margin-bottom:6px;">Observaciones generales (se guarda automáticamente)</label><textarea id="obs-input"' + (matcheaValor(n.observaciones, Q) ? ' style="background:' + C_NOTA + ';"' : '') + '>' + (n.observaciones || '') + '</textarea></div>';
  return html;
}

function fileToBase64(file, cb) {
  var reader = new FileReader();
  reader.onload = function () {
    var base64 = reader.result.split(',')[1];
    cb({ base64: base64, nombre: file.name, tipo: file.type || 'application/octet-stream' });
  };
  reader.readAsDataURL(file);
}

async function extraerTextoPDF(file) {
  if (!window.pdfjsLib) return '';
  if (file.type !== 'application/pdf' && !file.name.toLowerCase().endsWith('.pdf')) return '';
  try {
    var buf = await file.arrayBuffer();
    var pdf = await pdfjsLib.getDocument({ data: buf }).promise;
    var texto = '';
    for (var i = 1; i <= pdf.numPages; i++) {
      var page = await pdf.getPage(i);
      var content = await page.getTextContent();
      texto += lineasDePagina_(content.items) + '\n';
    }
    return texto;
  } catch (e) {
    return '';
  }
}

/* Convierte los ítems de pdf.js en renglones reales.
   Antes todo se unía con espacios y perdíamos los cortes de línea,
   por lo que "Referencia:" casi nunca coincidía al inicio de un renglón. */
function lineasDePagina_(items) {
  if (!items || items.length === 0) return '';
  var i, it;
  var grupos = [];
  var actual = null;

  // 1) Si pdf.js marca el fin de cada renglón (hasEOL), usamos eso.
  var usaEOL = false;
  for (i = 0; i < items.length; i++) {
    if (items[i].hasEOL) { usaEOL = true; break; }
  }

  if (usaEOL) {
    for (i = 0; i < items.length; i++) {
      it = items[i];
      if (actual === null) { actual = []; grupos.push(actual); }
      if (it.str) actual.push(it.str);
      if (it.hasEOL) actual = null;
    }
  } else {
    // 2) Si no, agrupamos por coordenada Y (mismo renglón = misma altura).
    var lastY = null;
    for (i = 0; i < items.length; i++) {
      it = items[i];
      var y = (it.transform && typeof it.transform[5] === 'number') ? it.transform[5] : null;
      if (actual === null || (y !== null && lastY !== null && Math.abs(y - lastY) > 2)) {
        actual = [];
        grupos.push(actual);
      }
      if (it.str) actual.push(it.str);
      if (y !== null) lastY = y;
    }
  }

  // Descartamos grupos vacíos (artefactos) para no inventar líneas en blanco.
  return grupos
    .filter(function (g) { return g.length > 0; })
    .map(function (g) { return g.join(' '); })
    .join('\n');
}

function parsearTextoFrontend(texto) {
  var resultado = { numero: '', referencia: '', fecha: '', fechaLimite: '' };
  if (!texto) return resultado;
  var meses = { enero: 1, febrero: 2, marzo: 3, abril: 4, mayo: 5, junio: 6, julio: 7, agosto: 8,
    septiembre: 9, setiembre: 9, octubre: 10, noviembre: 11, diciembre: 12 };
  var t = texto.replace(/\r\n/g, '\n').replace(/\r/g, '\n');
  var lineas = t.split('\n');

  var mNumero = t.match(/N[uú]mero\s*:\s*([A-Z]{2,4}-\d{4}-\d{5,}[-#%A-Z]*)/i);
  if (mNumero && mNumero[1].trim()) {
    resultado.numero = mNumero[1].replace(/%/g, '#').replace(/\s+/g, '').trim();
  }
  if (!resultado.numero) {
    var mNum2 = t.match(/N[uú]mero\s*:\s*([^\n]*?)(?=\s*Referencia|\s*Asunto|\s*\n)/i);
    if (mNum2 && mNum2[1].trim() && !mNum2[1].match(/Referencia|Asunto/i)) {
      resultado.numero = mNum2[1].replace(/%/g, '#').replace(/\s+/g, '').trim();
    }
  }

  var capturando = false;
  var refLineas = [];
  var vaciasSeguidas = 0;
  for (var i = 0; i < lineas.length; i++) {
    var lin = lineas[i].trim();
    if (/^Referencia\s*:/i.test(lin) || /^Asunto\s*:/i.test(lin)) {
      capturando = true;
      vaciasSeguidas = 0;
      var despues = lin.replace(/^Referencia\s*:\s*/i, '').replace(/^Asunto\s*:\s*/i, '').trim();
      if (despues) refLineas.push(despues);
      continue;
    }
    if (capturando) {
      if (/^A\s*:/i.test(lin) || /^Con Copia/i.test(lin) || /^De mi/i.test(lin)) break;
      if (lin === '') {
        // Si ya capturamos texto, el bloque terminó (como hasta ahora).
        // Si todavía no capturamos nada, toleramos renglones en blanco
        // por si el valor viene más abajo.
        if (refLineas.length > 0) break;
        vaciasSeguidas++;
        if (vaciasSeguidas > 2) break;
        continue;
      }
      vaciasSeguidas = 0;
      refLineas.push(lin);
      if (refLineas.length >= 8) break; // tope de seguridad
    }
  }
  if (refLineas.length > 0) {
    resultado.referencia = refLineas.join(' ').replace(/\s+/g, ' ').trim().substring(0, 200);
  }

  var mFecha = t.match(/(\d{1,2})\s+de\s+(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)\s+de\s+(\d{4})/i);
  if (mFecha) {
    var mes = meses[mFecha[2].toLowerCase()] || 0;
    resultado.fecha = ('0' + mFecha[1]).slice(-2) + '/' + ('0' + mes).slice(-2) + '/' + mFecha[3];
  }

  var mLimite = t.match(/(?:vence|vencimiento|fecha\s+l[ií]mite|plazo)\s*(?:el|:)?\s*(\d{1,2})\s+de\s+(enero|febrero|marzo|abril|mayo|junio|julio|agosto|septiembre|setiembre|octubre|noviembre|diciembre)\s+de\s+(\d{4})/i);
  if (mLimite) {
    var mesL = meses[mLimite[2].toLowerCase()] || 0;
    resultado.fechaLimite = ('0' + mLimite[1]).slice(-2) + '/' + ('0' + mesL).slice(-2) + '/' + mLimite[3];
  }

  return resultado;
}

function bindEvents() {
  if (state.view === 'list') {
    document.querySelectorAll('.note-row').forEach(function (row) {
      row.addEventListener('click', function (e) {
        if (e.target.classList.contains('estado-rapido') || e.target.classList.contains('direccion-rapido')) return;
        state.selectedId = row.getAttribute('data-id');
        state.previousSelectedId = null;
        state.view = 'detail';
        render();
      });
    });
    var searchDebounce = null;
    var search = document.getElementById('search-input');
    search.addEventListener('input', function () {
      var cursorPos = search.selectionStart;
      clearTimeout(searchDebounce);
      searchDebounce = setTimeout(function () {
        state.filterText = search.value;
        state.page = 1;
        render();
        var newSearch = document.getElementById('search-input');
        newSearch.focus();
        newSearch.setSelectionRange(cursorPos, cursorPos);
      }, 250);
    });
    document.querySelectorAll('.kpi-card').forEach(function (card) {
      card.addEventListener('click', function () {
        var estado = card.getAttribute('data-estado');
        if (estado === 'total-archivos') {
          state.filterArchivos = !state.filterArchivos;
          state.filterRefEx = false;
          state.filterEstado = 'todos';
          state.filterDireccion = '';
          state.filterVenceDias = null;
          document.getElementById('estado-filter').value = 'todos';
        } else if (estado === 'ref-ex') {
          state.filterRefEx = !state.filterRefEx;
          state.filterArchivos = false;
          state.filterEstado = 'todos';
          state.filterDireccion = '';
          state.filterVenceDias = null;
          document.getElementById('estado-filter').value = 'todos';
        } else if (estado === 'dir-entrada' || estado === 'dir-salida') {
          var dir = estado === 'dir-entrada' ? 'Entrada' : 'Salida';
          if (state.filterDireccion === dir) {
            state.filterDireccion = '';
          } else {
            state.filterDireccion = dir;
          }
          state.filterEstado = 'todos';
          state.filterArchivos = false;
          state.filterRefEx = false;
          state.filterVenceDias = null;
          document.getElementById('estado-filter').value = 'todos';
        } else if (state.filterEstado === estado && !state.filterArchivos && !state.filterRefEx) {
          state.filterEstado = 'todos';
          document.getElementById('estado-filter').value = 'todos';
        } else {
          state.filterEstado = estado;
          state.filterArchivos = false;
          state.filterRefEx = false;
          state.filterDireccion = '';
          state.filterVenceDias = null;
          document.getElementById('estado-filter').value = estado;
        }
        state.page = 1;
        render();
      });
    });
    var hamBtn = document.getElementById('panel-hamburger');
    if (hamBtn) {
      hamBtn.addEventListener('click', function (e) {
        e.stopPropagation();
        var extra = document.getElementById('panel-extra');
        extra.style.display = extra.style.display === 'none' ? 'grid' : 'none';
      });
    }
    document.getElementById('estado-filter').addEventListener('change', function (e) {
      var val = e.target.value;
      if (val.indexOf('dir:') === 0) {
        state.filterDireccion = val.substring(4);
        state.filterEstado = 'todos';
        state.filterArchivos = false;
        state.filterRefEx = false;
        state.filterVenceDias = null;
      } else {
        state.filterEstado = val;
        state.filterDireccion = '';
        state.filterArchivos = false;
        state.filterRefEx = false;
        state.filterVenceDias = null;
      }
      state.page = 1;
      render();
    });
    document.getElementById('new-btn').addEventListener('click', openModal);
    document.getElementById('export-btn').addEventListener('click', openExportModal);
    document.getElementById('refresh-btn').addEventListener('click', function () { cargarRegistros(); showToast('Actualizando...'); });
    var dz = document.getElementById('dropzone');
    if (dz) {
      var qfi = document.getElementById('quick-file-input');
      dz.addEventListener('click', function () { qfi.click(); });
      dz.addEventListener('dragover', function (e) { e.preventDefault(); dz.classList.add('drag'); });
      dz.addEventListener('dragleave', function () { dz.classList.remove('drag'); });
      dz.addEventListener('drop', function (e) {
        e.preventDefault();
        dz.classList.remove('drag');
        if (e.dataTransfer.files.length) handleQuickFiles(e.dataTransfer.files);
      });
      qfi.addEventListener('change', function () {
        if (qfi.files.length) handleQuickFiles(qfi.files);
      });
    }
    var alertaUrgente = document.getElementById('alerta-urgente');
    if (alertaUrgente) {
      alertaUrgente.addEventListener('click', function () {
        if (state.filterEstado === 'espera' && state.filterVenceDias === 3) {
          state.filterEstado = 'todos';
          state.filterVenceDias = null;
          document.getElementById('estado-filter').value = 'todos';
          showToast('Mostrando todos los registros');
        } else {
          state.filterEstado = 'espera';
          state.filterVenceDias = 3;
          document.getElementById('estado-filter').value = 'espera';
          showToast('Mostrando registros que vencen en 3 días o menos');
        }
        state.page = 1;
        render();
      });
    }
    var alertaAviso = document.getElementById('alerta-aviso');
    if (alertaAviso) {
      alertaAviso.addEventListener('click', function () {
        if (state.filterEstado === 'espera' && state.filterVenceDias === 5) {
          state.filterEstado = 'todos';
          state.filterVenceDias = null;
          document.getElementById('estado-filter').value = 'todos';
          showToast('Mostrando todos los registros');
        } else {
          state.filterEstado = 'espera';
          state.filterVenceDias = 5;
          document.getElementById('estado-filter').value = 'espera';
          showToast('Mostrando registros que vencen en 5 días o menos');
        }
        state.page = 1;
        render();
      });
    }
    document.querySelectorAll('th.sortable').forEach(function (th) {
      th.addEventListener('click', function () {
        var col = th.getAttribute('data-column');
        if (state.sortColumn === col) {
          state.sortDirection = state.sortDirection === 'asc' ? 'desc' : 'asc';
        } else {
          state.sortColumn = col;
          state.sortDirection = 'desc';
        }
        state.page = 1;
        render();
      });
    });
    bindTableClicks();
    document.querySelectorAll('.page-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var p = parseInt(btn.getAttribute('data-page'));
        if (p >= 1) { state.page = p; render(); }
      });
    });
    var pps = document.getElementById('per-page-select');
    if (pps) {
      pps.addEventListener('change', function () {
        state.perPage = parseInt(pps.value);
        state.page = 1;
        render();
      });
    }
    var fd = document.getElementById('fecha-desde');
    if (fd) {
      fd.addEventListener('change', function () {
        state.filterFechaDesde = fd.value;
      });
    }
    var fh = document.getElementById('fecha-hasta');
    if (fh) {
      fh.addEventListener('change', function () {
        state.filterFechaHasta = fh.value;
      });
    }
    var btnBuscar = document.getElementById('btn-buscar-fecha');
    if (btnBuscar) {
      btnBuscar.addEventListener('click', function () {
        state.page = 1;
        render();
      });
    }
    var btnLimpiar = document.getElementById('btn-limpiar-fecha');
    if (btnLimpiar) {
      btnLimpiar.addEventListener('click', function () {
        state.filterFechaDesde = '';
        state.filterFechaHasta = '';
        state.page = 1;
        render();
      });
    }
  } else {
    document.getElementById('back-btn').addEventListener('click', function () {
      state.view = 'list';
      state.previousSelectedId = null;
      render();
    });
    document.getElementById('refresh-detail-btn').addEventListener('click', function () { cargarRegistros(); showToast('Actualizando...'); });

    // Botón Vincular nota
    var vincularBtn = document.getElementById('vincular-btn');
    if (vincularBtn) {
      vincularBtn.addEventListener('click', function () {
        openVincularModal();
      });
    }

    // Botón Desvincular
    document.querySelectorAll('.desvincular-btn-actual').forEach(function (btn) {
      btn.addEventListener('click', function (e) {
        e.stopPropagation();
        if (confirm('¿Desvincular esta nota?')) {
          desvincularNota();
        }
      });
    });

    // Botón Extraer destinatarios del PDF (OCR bajo demanda)
    var extraerDestBtn = document.getElementById('extraer-dest-btn');
    if (extraerDestBtn) {
      extraerDestBtn.addEventListener('click', async function () {
        var n = registros.find(function (x) { return x.id === state.selectedId; });
        if (!n || !n.archivoUrl) { showToast('Este registro no tiene archivo adjunto'); return; }
        if (!confirm('Se leerá el archivo en Drive para detectar destinatarios (puede tardar unos segundos).\n\nLos destinatarios existentes no se modifican ni se duplican.\n\n¿Continuar?')) return;
        extraerDestBtn.disabled = true;
        extraerDestBtn.textContent = 'Leyendo PDF...';
        try {
          var res = await apiPost('extraerYActualizar', { notaId: n.id });
          if (res && res.ok) {
            var agregados = res.destinatariosAgregados || 0;
            showToast(agregados > 0
              ? 'Destinatarios extraídos: ' + agregados + ' nuevo(s)'
              : 'No se detectaron destinatarios nuevos');
            if (res.aviso) showToast(res.aviso);
            await cargarRegistros();
            state.view = 'detail';
            render();
          } else {
            showToast('Error: ' + ((res && res.error) || 'No se pudo extraer'));
            extraerDestBtn.disabled = false;
            extraerDestBtn.textContent = 'Extraer destinatarios del PDF';
          }
        } catch (e) {
          showToast('Error: ' + e.message);
          extraerDestBtn.disabled = false;
          extraerDestBtn.textContent = 'Extraer destinatarios del PDF';
        }
      });
    }

    // Link a nota vinculada (clickeable)
    document.querySelectorAll('.nota-vinculada-link').forEach(function (el) {
      el.addEventListener('click', function () {
        state.previousSelectedId = state.selectedId;
        state.selectedId = el.getAttribute('data-id');
        state.view = 'detail';
        render();
      });
    });

    // Botón volver a nota principal
    var backToMainBtn = document.getElementById('back-to-main-btn');
    if (backToMainBtn) {
      backToMainBtn.addEventListener('click', function () {
        state.selectedId = state.previousSelectedId;
        state.previousSelectedId = null;
        state.view = 'detail';
        render();
      });
    }

    document.querySelectorAll('.attach-btn').forEach(function (btn) {
      btn.addEventListener('click', function () {
        var input = document.querySelector('.dest-file-input[data-id="' + btn.getAttribute('data-id') + '"]');
        input.click();
      });
    });
    document.querySelectorAll('.quitar-resp-btn').forEach(function (btn) {
      btn.addEventListener('click', async function (e) {
        e.stopPropagation();
        if (!confirm('¿Quitar el archivo de respuesta?\n\nEl destinatario volverá a estado Pendiente y podrás adjuntar otro.')) return;
        var destId = btn.getAttribute('data-id');
        try {
          showToast('Quitando adjunto...');
          await apiPost('quitarRespuestaDestinatario', { destinatarioId: destId });
          showToast('Adjunto quitado');
          await cargarRegistros();
          state.view = 'detail';
          render();
        } catch (err) { showToast('Error: ' + err.message); }
      });
    });
    document.querySelectorAll('.dest-file-input').forEach(function (input) {
      input.addEventListener('change', function () {
        if (!input.files.length) return;
        var destId = input.getAttribute('data-id');
        var file = input.files[0];
        fileToBase64(file, async function (archivoData) {
          var duplicados = await apiPost('verificarArchivoDuplicado', { nombreArchivo: file.name });
          if (duplicados && duplicados.length > 0) {
            var fechaDup = new Date(duplicados[0].fecha).toLocaleDateString('es-AR');
            if (!confirm('Ya existe un archivo llamado "' + file.name + '" en Drive (subido el ' + fechaDup + ').\n\n¿Desea subir de todas formas?')) {
              input.value = '';
              return;
            }
          }
          showToast('Subiendo respuesta...');
          apiPost('marcarRespuestaDestinatario', { destinatarioId: destId, archivo: archivoData }).then(function () {
            showToast('Respuesta registrada');
            cargarRegistros();
          }).catch(function (e) { showToast('Error: ' + e.message); });
        });
      });
    });
    document.getElementById('obs-input').addEventListener('blur', function (e) {
      var n = registros.find(function (x) { return x.id === state.selectedId; });
      var nuevo = e.target.value;
      if (nuevo !== (n.observaciones || '')) {
        n.observaciones = nuevo;
        apiPost('actualizarRegistro', { id: n.id, cambios: { observaciones: nuevo } }).catch(function (e) { showToast('Error: ' + e.message); });
      }
    });
    document.getElementById('det-direccion').addEventListener('change', function (e) {
      var n = registros.find(function (x) { return x.id === state.selectedId; });
      var nueva = e.target.value;
      n.direccion = nueva;
      var esExp = nueva === 'Expediente';
      var estadosValidos = esExp ? ['tomado', 'finalizado', 'en_tramite'] : ['pendiente', 'espera', 'tomado', 'cumplido', 'firmado'];
      var cambios = { Direccion: nueva };
      if (estadosValidos.indexOf(n.estado) === -1) {
        n.estado = esExp ? 'tomado' : 'pendiente';
        cambios.Estado = n.estado;
      }
      render();
      apiPost('actualizarRegistro', { id: n.id, cambios: cambios }).catch(function (e) { showToast('Error: ' + e.message); });
    });
    document.getElementById('det-estado').addEventListener('change', function (e) {
      var n = registros.find(function (x) { return x.id === state.selectedId; });
      var nuevoEstado = e.target.value;
      n.estado = nuevoEstado;
      render();
      apiPost('actualizarRegistro', { id: n.id, cambios: { Estado: nuevoEstado } }).catch(function (e) { showToast('Error: ' + e.message); });
    });
    document.getElementById('det-numero').addEventListener('blur', function (e) {
      var n = registros.find(function (x) { return x.id === state.selectedId; });
      var nuevo = e.target.value.trim();
      if (nuevo !== n.numero) {
        n.numero = nuevo;
        apiPost('actualizarRegistro', { id: n.id, cambios: { Numero: nuevo } }).then(function () {
          showToast('Número actualizado');
        }).catch(function (e) { showToast('Error: ' + e.message); });
      }
    });
    document.getElementById('det-referencia').addEventListener('dblclick', function (e) {
      var div = e.target;
      var n = registros.find(function (x) { return x.id === state.selectedId; });
      var valorActual = n.referencia || '';
      div.contentEditable = true;
      div.className = '';
      div.style.cssText = 'border:1px solid var(--accent); border-radius:6px; padding:6px 10px; font-family:inherit; font-size:13.5px; min-height:20px; outline:none; background:#fff;';
      div.textContent = valorActual;
      div.focus();
      var sel = window.getSelection();
      var range = document.createRange();
      range.selectNodeContents(div);
      range.collapse(false);
      sel.removeAllRanges();
      sel.addRange(range);

      function guardarRef() {
        div.contentEditable = false;
        div.className = 'ref-readonly';
        div.style.cssText = '';
        div.title = 'Doble clic para editar';
        var nueva = div.textContent.trim();
        if (nueva !== valorActual) {
          n.referencia = nueva;
          div.textContent = nueva || '—';
          apiPost('actualizarRegistro', { id: n.id, cambios: { Referencia: nueva } }).then(function () {
            showToast('Referencia actualizada');
          }).catch(function (err) { showToast('Error: ' + err.message); });
        }
      }
      div.addEventListener('blur', guardarRef, { once: true });
      div.addEventListener('keydown', function (ev) {
        if (ev.key === 'Enter' && !ev.shiftKey) { ev.preventDefault(); div.blur(); }
        if (ev.key === 'Escape') { div.textContent = valorActual; div.blur(); }
      });
    });
    document.getElementById('det-fecha').addEventListener('change', function (e) {
      var n = registros.find(function (x) { return x.id === state.selectedId; });
      var nueva = isoToDmy(e.target.value);
      n.fecha = nueva;
      apiPost('actualizarRegistro', { id: n.id, cambios: { fecha: nueva } }).then(function () {
        showToast('Fecha actualizada');
      }).catch(function (e) { showToast('Error: ' + e.message); });
    });
    document.getElementById('det-fechalimite').addEventListener('change', async function (e) {
      var n = registros.find(function (x) { return x.id === state.selectedId; });
      var nueva = isoToDmy(e.target.value);
      n.fechaLimite = nueva;
      try {
        await apiPost('actualizarRegistro', { id: n.id, cambios: { fechaLimite: nueva } });
        showToast('Fecha de vencimiento actualizada');
        await cargarRegistros();
      } catch (e) { showToast('Error: ' + e.message); }
    });
    document.getElementById('delete-btn').addEventListener('click', async function () {
      var n = registros.find(function (x) { return x.id === state.selectedId; });
      if (!confirm('¿Eliminar el registro ' + n.numero + '? Esta acción no se puede deshacer.')) return;
      try {
        showToast('Eliminando registro...');
        await apiPost('eliminarRegistro', { id: n.id });
        showToast('Registro eliminado');
        state.view = 'list';
        await cargarRegistros();
      } catch (e) { showToast('Error: ' + e.message); }
    });
    document.getElementById('add-dest-detail-btn').addEventListener('click', function () {
      document.getElementById('add-dest-form').style.display = 'block';
      document.getElementById('add-dest-detail-btn').style.display = 'none';
      document.getElementById('new-dest-nombre').focus();
    });
    document.getElementById('cancel-dest-btn').addEventListener('click', function () {
      document.getElementById('add-dest-form').style.display = 'none';
      document.getElementById('add-dest-detail-btn').style.display = 'block';
      document.getElementById('new-dest-nombre').value = '';
      document.getElementById('new-dest-dep').value = '';
    });
    document.getElementById('save-dest-btn').addEventListener('click', async function () {
      var nombre = document.getElementById('new-dest-nombre').value.trim();
      var dep = document.getElementById('new-dest-dep').value.trim();
      if (!nombre) { showToast('Ingresá el nombre'); return; }
      var n = registros.find(function (x) { return x.id === state.selectedId; });
      try {
        showToast('Agregando destinatario...');
        await apiPost('agregarDestinatario', { notaId: n.id, nombre: nombre, dependencia: dep });
        showToast('Destinatario agregado');
        await cargarRegistros();
        state.view = 'detail';
        render();
      } catch (e) { showToast('Error: ' + e.message); }
    });
    document.querySelectorAll('.delete-dest-btn').forEach(function (btn) {
      btn.addEventListener('click', async function (e) {
        e.stopPropagation();
        if (!confirm('¿Eliminar este destinatario?')) return;
        var destId = btn.getAttribute('data-id');
        try {
          showToast('Eliminando destinatario...');
          await apiPost('eliminarDestinatario', { destinatarioId: destId });
          showToast('Destinatario eliminado');
          await cargarRegistros();
          state.view = 'detail';
          render();
        } catch (e) { showToast('Error: ' + e.message); }
      });
    });
    document.querySelectorAll('.dest-nombre-input').forEach(function (input) {
      input.addEventListener('blur', function () {
        var destId = input.getAttribute('data-id');
        var nuevo = input.value.trim();
        if (nuevo) apiPost('actualizarDestinatario', { destinatarioId: destId, campo: 'Nombre', valor: nuevo }).catch(function (e) { showToast('Error: ' + e.message); });
      });
    });
    document.querySelectorAll('.dest-dep-input').forEach(function (input) {
      input.addEventListener('blur', function () {
        var destId = input.getAttribute('data-id');
        var nuevo = input.value.trim();
        apiPost('actualizarDestinatario', { destinatarioId: destId, campo: 'Dependencia', valor: nuevo }).catch(function (e) { showToast('Error: ' + e.message); });
      });
    });
    document.querySelectorAll('.dest-fecha-resp-input').forEach(function (input) {
      input.addEventListener('change', function () {
        var destId = input.getAttribute('data-id');
        var nueva = isoToDmy(input.value);
        apiPost('actualizarDestinatario', { destinatarioId: destId, campo: 'FechaRespuesta', valor: nueva }).then(function () {
          showToast('Fecha de respuesta actualizada');
        }).catch(function (e) { showToast('Error: ' + e.message); });
      });
    });
  }
}

function bindTableClicks() {
  document.querySelectorAll('.note-row').forEach(function (row) {
    row.addEventListener('click', function (e) {
      if (e.target.classList.contains('estado-rapido') || e.target.classList.contains('direccion-rapido')) return;
      state.selectedId = row.getAttribute('data-id');
      state.view = 'detail';
      render();
    });
  });
  document.querySelectorAll('.direccion-rapido').forEach(function (sel) {
    sel.addEventListener('change', function (e) {
      e.stopPropagation();
      var id = sel.getAttribute('data-id');
      var nueva = sel.value;
      var n = registros.find(function (x) { return x.id === id; });
      if (n) n.direccion = nueva;
      var esExp = nueva === 'Expediente';
      var estadosValidos = esExp ? ['tomado', 'finalizado', 'en_tramite'] : ['pendiente', 'espera', 'tomado', 'cumplido', 'firmado'];
      var cambios = { Direccion: nueva };
      if (n && estadosValidos.indexOf(n.estado) === -1) {
        n.estado = esExp ? 'tomado' : 'pendiente';
        cambios.Estado = n.estado;
      }
      render();
      apiPost('actualizarRegistro', { id: id, cambios: cambios }).catch(function (e) { showToast('Error: ' + e.message); });
    });
  });
  document.querySelectorAll('.estado-rapido').forEach(function (sel) {
    sel.addEventListener('change', function (e) {
      e.stopPropagation();
      var id = sel.getAttribute('data-id');
      var nuevoEstado = sel.value;
      var n = registros.find(function (x) { return x.id === id; });
      if (n) n.estado = nuevoEstado;
      render();
      apiPost('actualizarRegistro', { id: id, cambios: { Estado: nuevoEstado } }).catch(function (e) { showToast('Error: ' + e.message); });
    });
  });
}

async function handleQuickFiles(fileList) {
  var files = Array.prototype.slice.call(fileList);
  var total = files.length;
  var procesados = 0;
  var errores = 0;
  var omitidos = 0;
  if (total === 0) return;

  var creados = 0;
  showToast('Procesando 0 de ' + total);

  // FASE A: extracción de texto + subida en paralelo (concurrencia 3).
  // Los duplicados NO se resuelven acá: se guardan para la fase B,
  // porque los confirm() bloquean y hay que resolverlos en orden.
  var resultados = new Array(total);
  var siguiente = 0;
  async function trabajador() {
    while (siguiente < total) {
      var i = siguiente++;
      var file = files[i];
      try {
        var textoPDF = await extraerTextoPDF(file);
        var datosExtraidos = parsearTextoFrontend(textoPDF);
        var archivoData = await new Promise(function (resolve) {
          fileToBase64(file, resolve);
        });
        var res = await apiPost('crearRegistroDesdeArchivo', { archivo: archivoData, direccion: 'Entrada', creadoPor: localStorage.getItem('usuario_nombre') || '', datosExtraidos: datosExtraidos });
        if (res.duplicadoDrive || res.duplicado) {
          // Solo retenemos el base64 si hace falta reintentar.
          resultados[i] = { file: file, archivoData: archivoData, datosExtraidos: datosExtraidos, res: res };
        } else {
          resultados[i] = { file: file, res: res };
        }
        creados++;
      } catch (e) {
        resultados[i] = { file: file, error: e.message };
      }
      showToast('Procesando ' + creados + ' de ' + total);
    }
  }
  var trabajadores = [];
  for (var w = 0; w < Math.min(3, total); w++) trabajadores.push(trabajador());
  await Promise.all(trabajadores);

  // FASE B: resolver duplicados en serie y en el mismo orden de siempre.
  for (var i = 0; i < total; i++) {
    var r = resultados[i];
    if (!r) continue;
    if (r.error) {
      errores++;
      showToast('Error con ' + r.file.name + ': ' + r.error);
      continue;
    }
    try {
      var res = r.res;
      if (res.duplicadoDrive) {
        var fechaDup = new Date(res.archivoExistente.fecha).toLocaleDateString('es-AR');
        if (!confirm('Ya existe un archivo llamado "' + r.file.name + '" en Drive (subido el ' + fechaDup + ').\n\n¿Desea reemplazarlo?')) {
          omitidos++;
          showToast('Omitido: ' + r.file.name);
          continue;
        }
        res = await apiPost('crearRegistroDesdeArchivo', { archivo: r.archivoData, direccion: 'Entrada', creadoPor: localStorage.getItem('usuario_nombre') || '', forzar: true, datosExtraidos: r.datosExtraidos });
      }
      if (res.duplicado) {
        if (confirm('Ya existe un registro con el número ' + res.numero + '. ¿Desea reemplazarlo?')) {
          await apiPost('eliminarRegistroPorNumero', { numero: res.numero });
          showToast('Registro anterior eliminado, creando nuevo...');
          await apiPost('crearRegistroDesdeArchivo', { archivo: r.archivoData, direccion: 'Entrada', creadoPor: localStorage.getItem('usuario_nombre') || '', forzar: true, datosExtraidos: r.datosExtraidos });
        } else {
          showToast('Se omitió: ' + res.numero);
        }
      }
      procesados++;
    } catch (e) {
      errores++;
      showToast('Error con ' + r.file.name + ': ' + e.message);
    }
  }
  if (errores > 0) {
    showToast(procesados + ' ok, ' + errores + ' con error, ' + omitidos + ' omitidos');
  } else if (omitidos > 0) {
    showToast(procesados + ' procesados, ' + omitidos + ' omitidos');
  } else {
    showToast(total + ' archivos procesados.');
  }
  await cargarRegistros();
}

function dmyToIso(dmy) {
  if (!dmy) return '';
  var p = dmy.split('/');
  return p[2] + '-' + p[1] + '-' + p[0];
}
function isoToDmy(iso) {
  if (!iso) return '';
  var p = iso.split('-');
  return p[2] + '/' + p[1] + '/' + p[0];
}
function hoyIso() {
  var d = new Date();
  return d.getFullYear() + '-' + ('0' + (d.getMonth() + 1)).slice(-2) + '-' + ('0' + d.getDate()).slice(-2);
}

function openModal() {
  document.getElementById('modal-overlay').classList.add('open');
  document.getElementById('dest-inputs').innerHTML = '';
  document.getElementById('f-fecha').value = hoyIso();
  addDestRow();
}
function closeModal() {
  document.getElementById('modal-overlay').classList.remove('open');
  document.getElementById('f-numero').value = '';
  document.getElementById('f-referencia').value = '';
  document.getElementById('f-obs').value = '';
  document.getElementById('f-archivo').value = '';
}
function addDestRow() {
  var wrap = document.getElementById('dest-inputs');
  var row = document.createElement('div');
  row.className = 'dest-input-row';
  row.innerHTML = '<input type="text" placeholder="Nombre" class="dest-nombre"><input type="text" placeholder="Dependencia" class="dest-dep">';
  wrap.appendChild(row);
}

document.getElementById('add-dest-btn').addEventListener('click', addDestRow);
document.getElementById('cancel-modal-btn').addEventListener('click', closeModal);
document.getElementById('f-estado').addEventListener('change', function (e) {
  document.getElementById('f-fechalimite-wrap').style.display = e.target.value === 'espera' ? 'block' : 'none';
});
document.getElementById('f-direccion').addEventListener('change', function (e) {
  var sel = document.getElementById('f-estado');
  var esExp = e.target.value === 'Expediente';
  var estados = esExp ? ['tomado', 'finalizado', 'en_tramite'] : ['pendiente', 'espera', 'tomado', 'cumplido', 'firmado'];
  sel.innerHTML = estados.map(function(est) { return '<option value="' + est + '">' + estadoInfo(est).label + '</option>'; }).join('');
  document.getElementById('f-fechalimite-wrap').style.display = 'none';
});

document.getElementById('save-modal-btn').addEventListener('click', async function () {
  var numero = document.getElementById('f-numero').value.trim();
  if (!numero) { showToast('Ingresá un número de referencia'); return; }

  var destinatarios = [];
  document.querySelectorAll('.dest-input-row').forEach(function (row) {
    var nombre = row.querySelector('.dest-nombre').value.trim();
    var dep = row.querySelector('.dest-dep').value.trim();
    if (nombre) destinatarios.push({ nombre: nombre, dependencia: dep });
  });

  var fechaLimiteRaw = document.getElementById('f-fechalimite').value;
  var fechaLimite = fechaLimiteRaw ? isoToDmy(fechaLimiteRaw) : '';
  var fechaRaw = document.getElementById('f-fecha').value;
  var fecha = fechaRaw ? isoToDmy(fechaRaw) : '';

  var fileInput = document.getElementById('f-archivo');
  async function procesarGuardado(archData) {
    if (archData && archData.nombre) {
      var duplicados = await apiPost('verificarArchivoDuplicado', { nombreArchivo: archData.nombre });
      if (duplicados && duplicados.length > 0) {
        var fechaDup = new Date(duplicados[0].fecha).toLocaleDateString('es-AR');
        if (!confirm('Ya existe un archivo llamado "' + archData.nombre + '" en Drive (subido el ' + fechaDup + ').\n\n¿Desea reemplazarlo?')) {
          showToast('Se canceló el guardado');
          return;
        }
      }
    }
    apiGet('existeNumero', { numero: numero }).then(function (existe) {
      if (existe) {
        if (confirm('Ya existe un registro con el número ' + numero + '. ¿Desea reemplazarlo?')) {
          apiPost('eliminarRegistroPorNumero', { numero: numero }).then(function () {
            showToast('Registro anterior eliminado, creando nuevo...');
            guardarLayout(archData);
          }).catch(function (e) { showToast('Error: ' + e.message); });
        } else {
          showToast('Se canceló el guardado');
        }
      } else {
        guardarLayout(archData);
      }
    }).catch(function (e) { showToast('Error: ' + e.message); });
  }
  async function guardarLayout(archData) {
    var data = {
      numero: numero,
      referencia: document.getElementById('f-referencia').value.trim(),
      direccion: document.getElementById('f-direccion').value,
      estado: document.getElementById('f-estado').value,
      fecha: fecha,
      fechaLimite: fechaLimite,
      observaciones: document.getElementById('f-obs').value.trim(),
      destinatarios: destinatarios,
      archivo: archData,
      creadoPor: localStorage.getItem('usuario_nombre') || ''
    };
    try {
      showToast('Guardando registro...');
      await apiPost('crearRegistro', { data: data });
      showToast('Registro guardado');
      closeModal();
      await cargarRegistros();
    } catch (e) {
      showToast('Error al guardar: ' + e.message);
    }
  }
  if (fileInput.files.length) {
    fileToBase64(fileInput.files[0], procesarGuardado);
  } else {
    procesarGuardado(null);
  }
});

var notaVinculadaSeleccionada = null;

function openVincularModal() {
  notaVinculadaSeleccionada = null;
  var overlay = document.createElement('div');
  overlay.id = 'vincular-overlay';
  overlay.style.cssText = 'position:fixed;inset:0;background:rgba(16,36,62,0.8);display:flex;align-items:center;justify-content:center;z-index:100;';
  overlay.innerHTML = '<div style="background:#fff;border-radius:14px;padding:28px;width:400px;max-width:90%;text-align:left;">' +
    '<p style="font-size:16px;font-weight:700;margin:0 0 10px;">Vincular nota</p>' +
    '<p style="font-size:13px;color:var(--ink-soft);margin:0 0 18px;">Escribí el número de nota o palabra clave para buscar. Seleccioná una nota de la lista.</p>' +
    '<input type="text" id="buscar-nota-input" placeholder="Escribí para buscar..." autofocus style="width:100%;height:40px;border:1px solid var(--border);border-radius:8px;padding:0 12px;font-size:14px;margin-bottom:12px;">' +
    '<div id="resultados-busqueda" style="max-height:250px;overflow-y:auto;border:1px solid var(--border);border-radius:8px;padding:8px;margin-bottom:16px;min-height:60px;"></div>' +
    '<p id="nota-seleccionada-text" style="font-size:12px;color:var(--accent);margin:0 0 12px;display:none;"></p>' +
    '<button id="btn-cancelar-vincular" style="width:100%;height:40px;background:var(--surface);color:var(--ink);border:1px solid var(--border);border-radius:8px;font-size:14px;margin-bottom:10px;">Cancelar</button>' +
    '<button id="btn-confimar-vincular" style="width:100%;height:40px;background:var(--accent);color:#fff;border:none;border-radius:8px;font-size:14px;" disabled>Vincular</button>' +
    '</div>';
  document.body.appendChild(overlay);

  document.getElementById('btn-cancelar-vincular').addEventListener('click', function () {
    overlay.remove();
  });

  document.getElementById('btn-confimar-vincular').addEventListener('click', function () {
    if (notaVinculadaSeleccionada) {
      confirmarVinculacion(notaVinculadaSeleccionada);
      overlay.remove();
    }
  });

  var input = document.getElementById('buscar-nota-input');
  var debounceTimer = null;

  input.addEventListener('input', function () {
    clearTimeout(debounceTimer);
    debounceTimer = setTimeout(function () {
      var query = input.value.trim();
      if (query.length >= 2) {
        buscarNotasVincular(query);
      } else {
        document.getElementById('resultados-busqueda').innerHTML = '<p style="font-size:12px;color:var(--ink-soft);padding:8px;">Escribí al menos 2 caracteres para buscar</p>';
        document.getElementById('btn-confimar-vincular').disabled = true;
        notaVinculadaSeleccionada = null;
        document.getElementById('nota-seleccionada-text').style.display = 'none';
      }
    }, 200);
  });

  input.addEventListener('keypress', function (e) {
    if (e.key === 'Enter') {
      e.preventDefault();
    }
  });

  setTimeout(function () {
    input.focus();
    document.getElementById('resultados-busqueda').innerHTML = '<p style="font-size:12px;color:var(--ink-soft);padding:8px;">Escribí al menos 2 caracteres para buscar</p>';
  }, 50);
}

function buscarNotasVincular(query) {
  var contenedor = document.getElementById('resultados-busqueda');
  if (!contenedor) return;

  var q = query.toLowerCase();
  var resultados = registros.filter(function (n) {
    return n.id !== state.selectedId &&
      ((n.numero || '').toLowerCase().indexOf(q) > -1 ||
       (n.referencia || '').toLowerCase().indexOf(q) > -1 ||
       (n.observaciones || '').toLowerCase().indexOf(q) > -1);
  });

  if (resultados.length === 0) {
    contenedor.innerHTML = '<p style="font-size:13px;color:var(--ink-soft);padding:8px;">No se encontraron notas con "' + query + '"</p>';
    document.getElementById('btn-confimar-vincular').disabled = true;
    notaVinculadaSeleccionada = null;
    document.getElementById('nota-seleccionada-text').style.display = 'none';
    return;
  }

  var html = '';
  resultados.forEach(function (n) {
    var st = n.estado ? estadoInfo(n.estado) : { label: '', cls: '' };
    var selectedStyle = notaVinculadaSeleccionada === n.id ? 'background:var(--accent-bg);border:1px solid var(--accent);' : '';
    html += '<div class="resultado-vincular-item" style="padding:8px 10px;border-bottom:1px solid var(--border);cursor:pointer;border-radius:6px;margin-bottom:4px;' + selectedStyle + '" data-id="' + n.id + '">';
    html += '<div style="display:flex;justify-content:space-between;align-items:center;">';
    html += '<strong style="font-size:13px;">' + n.numero + '</strong>';
    html += '<span class="badge ' + st.cls + '" style="font-size:10px;padding:2px 6px;">' + st.label + '</span>';
    html += '</div>';
    html += '<p style="font-size:12px;color:var(--ink-soft);margin:4px 0 0;white-space:nowrap;overflow:hidden;text-overflow:ellipsis;max-width:100%;">' + (n.referencia || 'Sin referencia') + '</p>';
    if (n.fecha) {
      html += '<p style="font-size:11px;color:var(--ink-faint);margin:2px 0 0;">Fecha: ' + n.fecha + '</p>';
    }
    html += '</div>';
  });
  contenedor.innerHTML = html;

  document.querySelectorAll('.resultado-vincular-item').forEach(function (el) {
    el.addEventListener('click', function () {
      var notaId = el.getAttribute('data-id');
      notaVinculadaSeleccionada = notaId;

      document.querySelectorAll('.resultado-vincular-item').forEach(function (item) {
        item.style.background = '';
        item.style.border = '1px solid transparent';
      });
      el.style.background = 'var(--accent-bg)';
      el.style.border = '1px solid var(--accent)';

      var notaSeleccionada = registros.find(function (x) { return x.id === notaId; });
      if (notaSeleccionada) {
        var textoSeleccion = document.getElementById('nota-seleccionada-text');
        textoSeleccion.textContent = '✓ Seleccionada: ' + notaSeleccionada.numero + ' — ' + (notaSeleccionada.referencia || '');
        textoSeleccion.style.display = 'block';
      }

      document.getElementById('btn-confimar-vincular').disabled = false;
    });
  });
}

function confirmarVinculacion(notaId) {
  apiPost('vincularNotas', { notaId: state.selectedId, notaVinculadaId: notaId }).then(function (res) {
    if (res.ok) {
      showToast('Notas vinculadas');
      cargarRegistros();
      var n = registros.find(function (x) { return x.id === state.selectedId; });
      if (n) render();
    } else {
      showToast('Error: ' + (res.error || 'Desconocido'));
    }
  }).catch(function (e) { showToast('Error: ' + e.message); });
}

function desvincularNota() {
  apiPost('desvincularNotas', { notaId: state.selectedId }).then(function (res) {
    if (res.ok) {
      showToast('Nota desvinculada');
      cargarRegistros();
      render();
    } else {
      showToast('Error: ' + (res.error || 'Desconocido'));
    }
  }).catch(function (e) { showToast('Error: ' + e.message); });
}

function bindTabs() {
  document.querySelectorAll('.tab-link').forEach(function (tab) {
    tab.addEventListener('click', function () {
      document.querySelectorAll('.tab-link').forEach(function (t) { t.classList.remove('active'); });
      tab.classList.add('active');
      state.tab = tab.getAttribute('data-tab');
      state.view = 'list';
      render();
    });
  });
}

function openExportModal() {
  document.getElementById('export-modal-overlay').classList.add('open');
  var hoy = new Date();
  var primerDia = new Date(hoy);
  primerDia.setDate(hoy.getDate() - hoy.getDay() + 1);
  var ultimoDia = new Date(primerDia);
  ultimoDia.setDate(primerDia.getDate() + 6);
  document.getElementById('export-fecha-desde').value = primerDia.toISOString().split('T')[0];
  document.getElementById('export-fecha-hasta').value = ultimoDia.toISOString().split('T')[0];
}

function closeExportModal() {
  document.getElementById('export-modal-overlay').classList.remove('open');
}

function fechaHoraExportacion() {
  var now = new Date();
  var dia = ('0' + now.getDate()).slice(-2);
  var mes = ('0' + (now.getMonth() + 1)).slice(-2);
  var anio = now.getFullYear();
  var horas = ('0' + now.getHours()).slice(-2);
  var minutos = ('0' + now.getMinutes()).slice(-2);
  var segundos = ('0' + now.getSeconds()).slice(-2);
  return dia + '/' + mes + '/' + anio + ' ' + horas + ':' + minutos + ':' + segundos;
}

function estadoLabel(estado) {
  var labels = { pendiente: 'Pendiente', espera: 'Espera resp.', cumplido: 'Cumplido', tomado: 'Tom. conoc.', firmado: 'Firmado', finalizado: 'Finalizado', en_tramite: 'En trámite' };
  return labels[estado] || estado;
}

async function exportarExcel(registros, fechaDesde, fechaHasta) {
  var encabezados = [
    'N° Ref', 'Tipo', 'Dirección', 'Referencia', 'Fecha', 'Fecha Límite', 'Estado', 'Observaciones',
    'Dest. Nombre', 'Dest. Dependencia', 'Dest. Estado', 'Dest. Fecha Resp.', 'Dest. Observaciones'
  ];

  var filas = [];
  registros.forEach(function (n) {
    if (n.destinatarios.length === 0) {
      filas.push([n.numero, n.tipo, n.direccion, n.referencia, n.fecha, n.fechaLimite, estadoLabel(n.estado), n.observaciones || '', '', '', '', '', '']);
    } else {
      n.destinatarios.forEach(function (d, idx) {
        if (idx === 0) {
          filas.push([n.numero, n.tipo, n.direccion, n.referencia, n.fecha, n.fechaLimite, estadoLabel(n.estado), n.observaciones || '', d.nombre, d.dependencia, estadoLabel(d.estado), d.fechaRespuesta, d.observaciones || '']);
        } else {
          filas.push(['', '', '', '', '', '', '', '', d.nombre, d.dependencia, estadoLabel(d.estado), d.fechaRespuesta, d.observaciones || '']);
        }
      });
    }
  });

  var ws_data = [encabezados].concat(filas);
  ws_data.push([]);
  ws_data.push(['Exportado el: ' + fechaHoraExportacion()]);

  var ws = XLSX.utils.aoa_to_sheet(ws_data);
  ws['!cols'] = [
    { wch: 15 }, { wch: 10 }, { wch: 12 }, { wch: 40 }, { wch: 12 }, { wch: 12 }, { wch: 15 }, { wch: 30 },
    { wch: 30 }, { wch: 20 }, { wch: 15 }, { wch: 15 }, { wch: 25 }
  ];

  var wb = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(wb, ws, 'Registros');
  XLSX.writeFile(wb, 'Exportacion_' + fechaDesde + '_' + fechaHasta + '.xlsx');
}

async function exportarPDF(registros, fechaDesde, fechaHasta) {
  var doc = new jspdf.jsPDF({ orientation: 'portrait', unit: 'mm', format: 'a4' });
  var pageW = 210;
  var marginL = 15;
  var marginR = 15;
  var contentW = pageW - marginL - marginR;

  function drawTitle(yPos) {
    doc.setFontSize(16);
    doc.setFont(undefined, 'bold');
    doc.text('Exportacion de Registros', pageW / 2, yPos, { align: 'center' });
    doc.setFontSize(10);
    doc.setFont(undefined, 'normal');
    doc.setTextColor(100, 100, 100);
    doc.text('Periodo: ' + fechaDesde + ' al ' + fechaHasta, pageW / 2, yPos + 7, { align: 'center' });
    doc.text('Exportado: ' + fechaHoraExportacion(), pageW / 2, yPos + 13, { align: 'center' });
    doc.setTextColor(0, 0, 0);
    return yPos + 25;
  }

  var y = drawTitle(20);

  registros.forEach(function (n, idx) {
    var refH = 0;
    if (n.referencia) {
      var tmpRef = doc.splitTextToSize(n.referencia, contentW - 10);
      refH = tmpRef.length > 1 ? 14 : 8;
    }
    var obsH = n.observaciones ? 8 : 0;
    var destH = n.destinatarios.length > 0 ? 10 + (n.destinatarios.length * 8) : 0;
    var blockH = 22 + refH + obsH + destH;

    if (y + blockH > 270) {
      doc.addPage();
      y = 20;
    }

    // Fondo del bloque
    doc.setFillColor(240, 245, 248);
    doc.roundedRect(marginL, y, contentW, blockH, 3, 3, 'F');

    // Línea superior color
    doc.setFillColor(27, 138, 152);
    doc.rect(marginL, y, contentW, 1.5, 'F');

    var lineY = y + 10;

    // Número
    doc.setFontSize(12);
    doc.setFont(undefined, 'bold');
    doc.text(n.numero || 'S/N', marginL + 5, lineY);

    // Fecha (a la derecha)
    doc.setFontSize(9);
    doc.setFont(undefined, 'normal');
    doc.setTextColor(100, 100, 100);
    doc.text('Fecha: ' + (n.fecha || '-') + (n.fechaLimite ? '  |  Vence: ' + n.fechaLimite : ''), pageW - marginR - 5, lineY, { align: 'right' });
    doc.setTextColor(0, 0, 0);

    lineY += 8;

    // Estado (nueva línea)
    var stInfo = estadoInfo(n.estado);
    doc.setFontSize(9);
    doc.setFont(undefined, 'normal');
    doc.text('Estado: ' + stInfo.label, marginL + 5, lineY);

    lineY += 10;

    // Referencia
    if (n.referencia) {
      doc.setFontSize(9.5);
      doc.setFont(undefined, 'bold');
      var refLines = doc.splitTextToSize(n.referencia, contentW - 10);
      doc.text(refLines.slice(0, 2), marginL + 5, lineY);
      lineY += refH;
    }

    // Observaciones
    if (n.observaciones) {
      doc.setFontSize(8);
      doc.setFont(undefined, 'italic');
      doc.setTextColor(80, 80, 80);
      var obsLines = doc.splitTextToSize('Obs: ' + n.observaciones, contentW - 10);
      doc.text(obsLines.slice(0, 1), marginL + 5, lineY);
      doc.setTextColor(0, 0, 0);
      lineY += 8;
    }

    // Destinatarios
    if (n.destinatarios.length > 0) {
      doc.setFontSize(8);
      doc.setFont(undefined, 'normal');
      doc.setFillColor(220, 230, 235);
      doc.rect(marginL + 5, lineY - 2, contentW - 10, 6, 'F');
      doc.setFont(undefined, 'bold');
      doc.text('Destinatarios:', marginL + 7, lineY + 2);
      doc.setFont(undefined, 'normal');
      lineY += 10;

      n.destinatarios.forEach(function (d) {
        doc.setFontSize(8);
        var destText = '  - ' + (d.nombre || '') + (d.dependencia ? ' (' + d.dependencia + ')' : '') + ' [' + estadoLabel(d.estado) + ']';
        doc.text(destText, marginL + 7, lineY + 2);
        lineY += 8;
      });
    }

    y += blockH + 10;
  });

  doc.setFontSize(7);
  doc.setTextColor(150, 150, 150);
  doc.text('Sistema de Control de Oficios, Notas e Informes', pageW / 2, 290, { align: 'center' });

  doc.save('Exportacion_' + fechaDesde + '_' + fechaHasta + '.pdf');
}

async function ejecutarExportacion() {
  var fechaDesde = document.getElementById('export-fecha-desde').value;
  var fechaHasta = document.getElementById('export-fecha-hasta').value;
  var formato = document.getElementById('export-formato').value;

  if (!fechaDesde || !fechaHasta) {
    showToast('Seleccioná ambas fechas');
    return;
  }

  try {
    showToast('Filtrando registros...');

    var filtrados = registros.filter(function (n) {
      if (!n.fecha) return false;
      var parts = n.fecha.split('/');
      var fechaReg = parts[2] + '-' + parts[1] + '-' + parts[0];
      if (fechaDesde && fechaReg < fechaDesde) return false;
      if (fechaHasta && fechaReg > fechaHasta) return false;
      return true;
    });

    var registrosExport = filtrados.map(function (n) {
      return {
        numero: n.numero,
        tipo: n.tipo || '',
        direccion: n.direccion || 'Entrada',
        referencia: n.referencia || '',
        fecha: n.fecha || '',
        fechaLimite: n.fechaLimite || '',
        estado: n.estado,
        observaciones: n.observaciones || '',
        destinatarios: (n.destinatarios || []).map(function (d) {
          return {
            nombre: d.nombre,
            dependencia: d.dependencia || '',
            estado: d.estado,
            fechaRespuesta: d.fechaRespuesta || '',
            observaciones: d.observaciones || ''
          };
        })
      };
    });

    if (registrosExport.length === 0) {
      showToast('No hay registros en ese período');
      return;
    }

    showToast('Exportando ' + registrosExport.length + ' registros...');

    if (formato === 'excel') {
      await exportarExcel(registrosExport, fechaDesde, fechaHasta);
    } else {
      await exportarPDF(registrosExport, fechaDesde, fechaHasta);
    }

    showToast('Exportación completada');
    closeExportModal();
  } catch (e) {
    showToast('Error: ' + e.message);
  }
}

document.getElementById('export-modal-overlay').addEventListener('click', function (e) {
  if (e.target === this) closeExportModal();
});
document.getElementById('cancel-export-btn').addEventListener('click', closeExportModal);
document.getElementById('confirm-export-btn').addEventListener('click', ejecutarExportacion);

cargarUsuario();
document.getElementById('user-email').addEventListener('click', function () {
  localStorage.removeItem('usuario_nombre');
  mostrarSelectorUsuario();
});
bindTabs();
cargarRegistros();
