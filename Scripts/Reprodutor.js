// =====================================================================
//  Reprodutor de audio para HISE
//
//  Vai no onInit do script de interface:   include("Reprodutor.js");
//  Necesita no Master Chain un "Audio Loop Player" chamado "Player".
//  Ver LEEME.md para os pasos completos.
//
//  - Importar audio (botón ou arrastrar e soltar): wav, mp3, aiff, flac, ogg...
//  - Lista de reprodución: engadir, quitar, baleirar, gardar e abrir (.m3u)
//  - Reprodución simple: toca un arquivo e para. Con "Seguinte en espera"
//    activado, ao rematar deixa cargado o seguinte e espera a que premas Play.
//    O botón Seguinte en modo simple tamén só carga, sen tocar.
//  - Reprodución continua: toca a lista enteira (opcional: repetir lista)
//  - Botón grande de Play, Pausa, Stop, Anterior, Seguinte, -10 s e +10 s
//  - Configuración de audio: driver (ASIO, WASAPI, DirectSound, CoreAudio,
//    ALSA, JACK...), dispositivo, saídas, buffer e frecuencia de mostraxe
// =====================================================================

Content.makeFrontInterface(900, 740);

// Versión do programa (móstrase abaixo, no centro)
const var APP_VERSION = "Audio Player v2.0";

// =====================================================================
// 1. Constantes, player e estado
// =====================================================================

const var PLAYER_ID = "Player";       // nome do Audio Loop Player
const var MIDI_CHANNEL = 16;          // canle MIDI interna para disparar o player
const var MIDI_NOTE = 60;
const var SEEK_SECONDS = 10;
const var TIMER_MS = 40;
const var AUDIO_WILDCARD = "*.wav;*.mp3;*.aif;*.aiff;*.flac;*.ogg;*.m4a;*.wma";
const var LIST_WILDCARD = "*.m3u;*.m3u8";

const var C_BG      = 0xFF16181D;
const var C_PANEL   = 0xFF20232A;
const var C_BUTTON  = 0xFF2C313A;
const var C_HOVER   = 0xFF3A404C;
const var C_ACCENT  = 0xFF2F9E6E;
const var C_ACCENT2 = 0xFF3CC48A;
const var C_TEXT    = 0xFFE6E8EB;
const var C_DIM     = 0xFF8A919C;
const var C_WARN    = 0xFFE0A040;

const var STOPPED = 0;
const var PLAYING = 1;
const var PAUSED  = 2;

const var MODE_SIMPLE = 0;
const var MODE_CONTINUOUS = 1;

const var player = Synth.getAudioSampleProcessor(PLAYER_ID);
const var audioFile = player.getAudioFile(0);

// Sen bucle, sen pitch tracking, velocidade orixinal
player.setAttribute(player.getAttributeIndex("LoopEnabled"), 0);
player.setAttribute(player.getAttributeIndex("PitchTracking"), 0);
player.setAttribute(player.getAttributeIndex("SyncMode"), 1); // FreeRunning
player.setAttribute(player.getAttributeIndex("Reversed"), 0);
player.setAttribute(player.getAttributeIndex("SampleStartMod"), 0);

var playlist = [];        // rutas absolutas
var missing = [];         // 1 se o arquivo non se puido cargar
var currentIndex = -1;    // pista seleccionada
var loadedIndex = -1;     // pista cargada no player
var state = STOPPED;
var mode = MODE_SIMPLE;
var cueNext = true;       // modo simple: preparar o seguinte e esperar Play
var repeatList = false;   // modo continuo: volver ao principio da lista

var totalSamples = 0;
var fileSampleRate = 44100.0;
var rangeStart = 0;       // mostra onde empezou a soar o rango actual
var pausePos = 0;         // posición absoluta (en mostras) cando non soa

var lastIdx = -1.0;
var stallTicks = 0;
var progressed = false;
var lastShownSecond = -1;
var seekPreview = -1.0;   // 0..1 mentres se arrastra a barra

const var buttons = {};
const var buttonList = [];

// Atallos de teclado (configurables desde o botón "Teclado / MIDI")
const var KEY_ACTIONS = ["play", "pause", "stop", "prev", "next"];
const var KEY_LABELS = { "play": "Play / Pausa", "pause": "Pausa", "stop": "Stop", "prev": "Anterior", "next": "Seguinte" };
const var KEY_DEFAULTS = { "play": "spacebar", "pause": "P", "stop": "S", "prev": "cursor left", "next": "cursor right" };
var keyMap = { "play": "spacebar", "pause": "P", "stop": "S", "prev": "cursor left", "next": "cursor right" };
var registeredKeys = [];
var captureAction = "";

// Editor: marcas de comezo/fin e fades por pista (en segundos, sen tocar o arquivo)
var editMap = {};          // ruta -> { "start": s, "end": s (0 = ata o final), "fin": s, "fout": s }
var rangeEnd = 0;          // mostra final do rango que está a soar
var volumeGain = 0.5;      // volume do control (lineal), sen fades
var peaks = [];            // forma de onda da pista cargada (para o editor)
var editorDirty = false;   // pide refrescar o editor

// Control por MIDI: notas ou CC de calquera canle menos a 16 (a interna).
// Código: número de nota (0-127) ou 1000 + número de CC. -1 = sen asignar.
var midiMap = { "play": -1, "pause": -1, "stop": -1, "prev": -1, "next": -1 };
var learnAction = "";
var midiPending = false;
var midiPendingCode = -1;


// ---------------------------------------------------------------------
// Idiomas: galego (gl), castelán (es) e inglés (en).
// Os textos escríbense en galego e T() devolve a tradución.
// ---------------------------------------------------------------------

const var LANGS = ["gl", "es", "en"];
var lang = "gl";

const var STR = {
	"es": {
		"Pausa": "Pausa",
		"Anterior": "Anterior",
		"Seguinte": "Siguiente",
		"Volume": "Volumen",
		"Control do volume": "Control de volumen",
		"Gardar lista": "Guardar lista",
		"A lista está baleira.": "La lista está vacía.",
		"Non se puido gardar a lista.": "No se pudo guardar la lista.",
		"Simple": "Simple",
		"Continua": "Continua",
		"Seguinte en espera": "Siguiente en espera",
		"Repetir lista": "Repetir lista",
		"Importar audio": "Importar audio",
		"Abrir lista": "Abrir lista",
		"Teclado / MIDI": "Teclado / MIDI",
		"Quitar": "Quitar",
		"Baleirar": "Vaciar",
		"Sen arquivo": "Sin archivo",
		"Preme Importar audio ou arrastra arquivos aquí": "Pulsa Importar audio o arrastra archivos aquí",
		"Pista ": "Pista ",
		" de ": " de ",
		"   -   non se puido cargar o arquivo": "   -   no se pudo cargar el archivo",
		"Parado": "Parado",
		"Reproducindo": "Reproduciendo",
		"En pausa": "En pausa",
		"En espera - preme Play": "En espera - pulsa Play",
		"A lista está baleira. Preme Importar audio ou arrastra arquivos á cabeceira.": "La lista está vacía. Pulsa Importar audio o arrastra archivos a la cabecera.",
		"non atopado": "no encontrado",
		"Entradas MIDI (actívaas aquí)": "Entradas MIDI (actívalas aquí)",
		"Configuración de audio": "Configuración de audio",
		"Pechar": "Cerrar",
		"(ningunha)": "(ninguna)",
		"Espazo": "Espacio",
		"Frecha esquerda": "Flecha izquierda",
		"Frecha dereita": "Flecha derecha",
		"Frecha arriba": "Flecha arriba",
		"Frecha abaixo": "Flecha abajo",
		"Atallos de teclado e MIDI": "Atajos de teclado y MIDI",
		"Tecla": "Tecla",
		"Preme unha tecla...": "Pulsa una tecla...",
		"Agardando MIDI...": "Esperando MIDI...",
		"Toca unha nota ou move un control MIDI. Esc cancela e Retroceso borra a asignación.": "Toca una nota o mueve un control MIDI. Esc cancela y Retroceso borra la asignación.",
		"Esc cancela. Retroceso deixa a acción sen tecla.": "Esc cancela. Retroceso deja la acción sin tecla.",
		"Preme Cambiar e despois a tecla (ou combinación con Ctrl, Alt, Maiús).": "Pulsa Cambiar y después la tecla (o combinación con Ctrl, Alt, Mayús).",
		"Cambiar": "Cambiar",
		"(ningún)": "(ninguno)",
		"Nota ": "Nota ",
		"Aprender": "Aprender",
		"Restaurar teclas": "Restaurar teclas",
		"Borrar MIDI": "Borrar MIDI",
		"Play / Pausa": "Play / Pausa",
		"Comezo": "Inicio",
		"Escoitar": "Escuchar",
		"Restablecer": "Restablecer",
		"Arrastra as liñas: abaixo o comezo e o fin, arriba os fades.": "Arrastra las líneas: abajo el inicio y el fin, arriba los fundidos.",
		"Selecciona unha pista para editala.": "Selecciona una pista para editarla.",
		"Atallos de teclado, MIDI e OSC": "Atajos de teclado, MIDI y OSC",
		"Porto OSC:": "Puerto OSC:",
		"Escoitando OSC no porto ": "Escuchando OSC en el puerto ",
		"Erro OSC: ": "Error OSC: ",
		"Porto non válido (1024-65535)": "Puerto no válido (1024-65535)",
		"Enderezos: /reprodutor/play, /pause, /stop, /prev, /next (envía un valor, por exemplo 1)": "Direcciones: /reprodutor/play, /pause, /stop, /prev, /next (envía un valor, por ejemplo 1)"
	},
	"en": {
		"Pausa": "Pause",
		"Anterior": "Previous",
		"Seguinte": "Next",
		"Volume": "Volume",
		"Control do volume": "Volume control",
		"Gardar lista": "Save list",
		"A lista está baleira.": "The list is empty.",
		"Non se puido gardar a lista.": "The list could not be saved.",
		"Simple": "Single",
		"Continua": "Continuous",
		"Seguinte en espera": "Cue next",
		"Repetir lista": "Repeat list",
		"Importar audio": "Import audio",
		"Abrir lista": "Open list",
		"Teclado / MIDI": "Keyboard / MIDI",
		"Quitar": "Remove",
		"Baleirar": "Clear",
		"Sen arquivo": "No file",
		"Preme Importar audio ou arrastra arquivos aquí": "Press Import audio or drag files here",
		"Pista ": "Track ",
		" de ": " of ",
		"   -   non se puido cargar o arquivo": "   -   the file could not be loaded",
		"Parado": "Stopped",
		"Reproducindo": "Playing",
		"En pausa": "Paused",
		"En espera - preme Play": "Ready - press Play",
		"A lista está baleira. Preme Importar audio ou arrastra arquivos á cabeceira.": "The list is empty. Press Import audio or drag files onto the header.",
		"non atopado": "not found",
		"Entradas MIDI (actívaas aquí)": "MIDI inputs (enable them here)",
		"Configuración de audio": "Audio settings",
		"Pechar": "Close",
		"(ningunha)": "(none)",
		"Espazo": "Space",
		"Frecha esquerda": "Left arrow",
		"Frecha dereita": "Right arrow",
		"Frecha arriba": "Up arrow",
		"Frecha abaixo": "Down arrow",
		"Atallos de teclado e MIDI": "Keyboard and MIDI shortcuts",
		"Tecla": "Key",
		"Preme unha tecla...": "Press a key...",
		"Agardando MIDI...": "Waiting for MIDI...",
		"Toca unha nota ou move un control MIDI. Esc cancela e Retroceso borra a asignación.": "Play a note or move a MIDI control. Esc cancels, Backspace clears the assignment.",
		"Esc cancela. Retroceso deixa a acción sen tecla.": "Esc cancels. Backspace leaves the action without a key.",
		"Preme Cambiar e despois a tecla (ou combinación con Ctrl, Alt, Maiús).": "Press Change and then the key (or a combination with Ctrl, Alt, Shift).",
		"Cambiar": "Change",
		"(ningún)": "(none)",
		"Nota ": "Note ",
		"Aprender": "Learn",
		"Restaurar teclas": "Reset keys",
		"Borrar MIDI": "Reset MIDI",
		"Play / Pausa": "Play / Pause",
		"Comezo": "Start",
		"Fin": "End",
		"Escoitar": "Listen",
		"Restablecer": "Reset",
		"Arrastra as liñas: abaixo o comezo e o fin, arriba os fades.": "Drag the lines: start and end at the bottom, fades at the top.",
		"Selecciona unha pista para editala.": "Select a track to edit it.",
		"Atallos de teclado, MIDI e OSC": "Keyboard, MIDI and OSC shortcuts",
		"Porto OSC:": "OSC port:",
		"Escoitando OSC no porto ": "Listening for OSC on port ",
		"Erro OSC: ": "OSC error: ",
		"Porto non válido (1024-65535)": "Invalid port (1024-65535)",
		"Enderezos: /reprodutor/play, /pause, /stop, /prev, /next (envía un valor, por exemplo 1)": "Addresses: /reprodutor/play, /pause, /stop, /prev, /next (send a value, for example 1)"
	}
};

inline function T(text)
{
	if (lang == "gl")
		return text;

	local t = STR[lang][text];
	return isDefined(t) ? t : text;
}

// =====================================================================
// 2. Utilidades
// =====================================================================

inline function fileNameOf(path)
{
	local p = path.replace("\\", "/");
	return p.substring(p.lastIndexOf("/") + 1, p.length);
}

inline function twoDigits(n)
{
	return n < 10 ? "0" + n : "" + n;
}

inline function formatTime(samples)
{
	if (fileSampleRate <= 0)
		return "0:00";

	local secs = Math.floor(Math.max(0, samples) / fileSampleRate);
	local m = Math.floor(secs / 60);
	local s = secs - m * 60;
	return m + ":" + twoDigits(s);
}

inline function getAbsolutePosition()
{
	// Ata que chega o primeiro bloque de audio a posición mostrada aínda é
	// a antiga, así que mentres tanto usamos o inicio do rango.
	if (state == PLAYING && progressed)
		return Math.min(totalSamples, rangeStart + Math.max(0, audioFile.getCurrentlyDisplayedIndex()));

	if (state == PLAYING)
		return rangeStart;

	return pausePos;
}

inline function sendNoteOff()
{
	Synth.noteOffFromUI(MIDI_CHANNEL, MIDI_NOTE);
}

// Chámase desde onNoteOn e onController (fío de audio): só garda o código
// e o temporizador MidiTicker execútao no fío da interface.
inline function queueMidi(code)
{
	midiPendingCode = code;
	midiPending = true;
}

inline function sendNoteOn()
{
	Synth.noteOffFromUI(MIDI_CHANNEL, MIDI_NOTE);
	Synth.playNoteFromUI(MIDI_CHANNEL, MIDI_NOTE, 127);
}

// ---------------------------------------------------------------------
// Editor: axudas
// ---------------------------------------------------------------------

inline function getEdit(index)
{
	local e = { "start": 0, "end": 0, "fin": 0, "fout": 0 };

	if (index >= 0 && index < playlist.length)
	{
		local saved = editMap[playlist[index]];

		if (isDefined(saved))
		{
			e.start = saved.start;
			e.end = saved.end;
			e.fin = saved.fin;
			e.fout = saved.fout;
		}
	}

	return e;
}

// Primeira e última mostra que se tocan na pista cargada
inline function editStartSample()
{
	local e = getEdit(currentIndex);
	return Math.range(Math.round(e.start * fileSampleRate), 0, Math.max(0, totalSamples - 1));
}

inline function editEndSample()
{
	local e = getEdit(currentIndex);

	if (e.end <= 0)
		return totalSamples;

	return Math.range(Math.round(e.end * fileSampleRate), editStartSample() + 1, totalSamples);
}

// Volume final = volume do control x fade
inline function fadeFactor(pos)
{
	local e = getEdit(currentIndex);
	local f = 1.0;
	local s0 = editStartSample();
	local s1 = editEndSample();

	if (e.fin > 0)
		f = Math.min(f, (pos - s0) / (e.fin * fileSampleRate));

	if (e.fout > 0)
		f = Math.min(f, (s1 - pos) / (e.fout * fileSampleRate));

	f = Math.range(f, 0.0, 1.0);
	return f * f;
}

inline function applyGain(pos)
{
	player.setAttribute(player.getAttributeIndex("Gain"), volumeGain * fadeFactor(pos));
}

// =====================================================================
// 3. Compoñentes (os callbacks engádense máis abaixo)
// =====================================================================

const var Background = Content.addPanel("Background", 0, 0);
Background.setPosition(0, 0, 900, 740);

// Logo (Images/logo_mdl.png: letras brancas sobre fondo transparente)
Background.loadImage("{PROJECT_FOLDER}logo_mdl.png", "logo");
Background.set("allowCallbacks", "No Callbacks");
Background.setPaintRoutine(function(g)
{
	g.fillAll(C_BG);
	g.setColour(C_PANEL);
	g.fillRoundedRectangle([20, 300, 860, 396], 8);

	// Logo pequeno abaixo á dereita, debaixo da lista
	g.drawImage("logo", [836, 708, 40, 21], 0, 0);

	// Versión
	g.setColour(C_DIM);
	g.setFont("Arial", 12.0);
	g.drawAlignedText(APP_VERSION, [300, 706, 300, 24], "centred");

	// Etiqueta do control de volume
	g.setColour(C_TEXT);
	g.setFont("Arial Bold", 14.0);
	g.drawAlignedText(T("Volume"), [486, 312, 64, 32], "left");
});

const var Header = Content.addPanel("Header", 0, 0);
Header.setPosition(20, 16, 860, 70);
Header.data.dropHover = false;


const var Progress = Content.addPanel("Progress", 0, 0);
Progress.setPosition(20, 96, 860, 26);
Progress.set("allowCallbacks", "Clicks, Hover & Dragging");

const var Volume = Content.addKnob("Volume", 0, 0);
Volume.set("style", "Horizontal");
Volume.set("mode", "Decibel");
Volume.set("min", -60);
Volume.set("max", 0);
Volume.set("defaultValue", -6);
Volume.set("text", T("Volume"));
Volume.set("itemColour", C_ACCENT);
Volume.set("itemColour2", C_BUTTON);
Volume.set("bgColour", C_BUTTON);
Volume.set("textColour", C_TEXT);
Volume.setPosition(552, 314, 176, 28);
Volume.set("showValuePopup", "Above");
Volume.set("tooltip", T("Control do volume"));

// A lista é un viewport (para a roda do rato e a barra de scroll) cun
// panel dentro que debuxa as filas e permite arrastralas para ordenalas.
const var ROW_H = 24;
const var LIST_W = 828;
const var LIST_H = 288;

const var List = Content.addViewport("List", 0, 0);
List.set("useList", false);
List.set("scrollBarThickness", 12);
List.set("autoHide", false);
List.set("saveInPreset", false);
List.setPosition(36, 396, LIST_W, LIST_H);

const var ListRows = Content.addPanel("ListRows", 0, 0);
ListRows.set("parentComponent", "List");
ListRows.set("allowCallbacks", "Clicks, Hover & Dragging");
ListRows.set("saveInPreset", false);
ListRows.setPosition(0, 0, LIST_W - 14, LIST_H);
ListRows.data.dragFrom = -1;
ListRows.data.dropAt = -1;
ListRows.data.hoverRow = -1;

// =====================================================================
// 4. Botóns debuxados
// =====================================================================

inline function triangle(p, x, y, w, h, pointRight)
{
	if (pointRight)
	{
		p.startNewSubPath(x, y);
		p.lineTo(x + w, y + h / 2);
		p.lineTo(x, y + h);
	}
	else
	{
		p.startNewSubPath(x + w, y);
		p.lineTo(x, y + h / 2);
		p.lineTo(x + w, y + h);
	}

	p.closeSubPath();
}

inline function drawIcon(g, icon, a)
{
	local s = Math.min(a[2], a[3]) * 0.38;
	local cx = a[0] + a[2] / 2;
	local cy = a[1] + a[3] / 2;
	local p = Content.createPath();

	if (icon == "play")
	{
		triangle(p, cx - s * 0.4, cy - s / 2, s * 0.95, s, true);
		g.fillPath(p, 0);
	}
	else if (icon == "pause")
	{
		g.fillRoundedRectangle([cx - s * 0.45, cy - s / 2, s * 0.32, s], 2);
		g.fillRoundedRectangle([cx + s * 0.13, cy - s / 2, s * 0.32, s], 2);
	}
	else if (icon == "stop")
	{
		g.fillRoundedRectangle([cx - s * 0.42, cy - s * 0.42, s * 0.84, s * 0.84], 2);
	}
	else if (icon == "next")
	{
		triangle(p, cx - s * 0.5, cy - s / 2, s * 0.75, s, true);
		g.fillPath(p, 0);
		g.fillRect([cx + s * 0.3, cy - s / 2, s * 0.18, s]);
	}
	else if (icon == "prev")
	{
		triangle(p, cx - s * 0.25, cy - s / 2, s * 0.75, s, false);
		g.fillPath(p, 0);
		g.fillRect([cx - s * 0.48, cy - s / 2, s * 0.18, s]);
	}
	else if (icon == "ffwd")
	{
		triangle(p, cx - s * 0.6, cy - s / 2, s * 0.6, s, true);
		triangle(p, cx, cy - s / 2, s * 0.6, s, true);
		g.fillPath(p, 0);
	}
	else if (icon == "rew")
	{
		triangle(p, cx - s * 0.6, cy - s / 2, s * 0.6, s, false);
		triangle(p, cx, cy - s / 2, s * 0.6, s, false);
		g.fillPath(p, 0);
	}
}

// Crea un botón (panel). onClick é unha función sen argumentos.
inline function makeButton(name, x, y, w, h, icon, label, onClick)
{
	local b = Content.addPanel(name, 0, 0);
	b.setPosition(x, y, w, h);
	b.set("allowCallbacks", "Clicks & Hover");
	b.data.hover = false;
	b.data.down = false;
	b.data.on = false;
	b.data.icon = icon;
	b.data.label = label;
	b.data.round = (name == "PlayButton");
	b.data.onClick = onClick;

	b.setPaintRoutine(function(g)
	{
		var a = this.getLocalBounds(0);

		if (this.data.round)
		{
			g.setColour(this.data.hover ? C_ACCENT2 : C_ACCENT);
			g.fillEllipse(this.getLocalBounds(this.data.down ? 5 : 2));
			g.setColour(0xFFFFFFFF);
		}
		else
		{
			var bg = C_BUTTON;

			if (this.data.on)
				bg = C_ACCENT;
			else if (this.data.hover)
				bg = C_HOVER;

			g.setColour(bg);
			g.fillRoundedRectangle(this.getLocalBounds(this.data.down ? 2 : 0), 6);
			g.setColour(C_TEXT);
		}

		if (this.data.icon != "")
		{
			var iconArea = this.data.label == "" ? a : [0, 0, a[2], a[3] - 16];
			drawIcon(g, this.data.icon, iconArea);
		}

		if (this.data.label != "")
		{
			g.setFont("Arial", 13.0);
			var labelArea = this.data.icon == "" ? a : [0, a[3] - 22, a[2], 18];
			g.drawAlignedText(T(this.data.label), labelArea, "centred");
		}
	});

	b.setMouseCallback(function(event)
	{
		this.data.hover = event.hover;

		if (event.clicked)
			this.data.down = true;

		if (event.mouseUp)
		{
			this.data.down = false;

			if (event.hover)
				this.data.onClick();
		}

		this.repaint();
	});

	buttons[name] = b;
	buttonList.push(b);
	return b;
}

// =====================================================================
// 5. Lóxica do reprodutor
// =====================================================================

inline function refreshList()
{
	ListRows.setPosition(0, 0, LIST_W - 14, Math.max(LIST_H, playlist.length * ROW_H));
	ListRows.repaint();
}

inline function refreshAll()
{
	// o botón grande mostra pausa mentres soa
	if (isDefined(buttons["PlayButton"]))
	{
		buttons["PlayButton"].data.icon = state == PLAYING ? "pause" : "play";
		buttons["PlayButton"].repaint();
	}

	refreshList();
	Header.repaint();
	Progress.repaint();
}

inline function updateOptionButtons()
{
	buttons["ModeSimple"].data.on = (mode == MODE_SIMPLE);
	buttons["ModeContinuous"].data.on = (mode == MODE_CONTINUOUS);

	buttons["CueNextToggle"].set("visible", mode == MODE_SIMPLE);
	buttons["RepeatToggle"].set("visible", mode == MODE_CONTINUOUS);

	buttons["CueNextToggle"].data.on = cueNext;
	buttons["RepeatToggle"].data.on = repeatList;

	buttons["ModeSimple"].repaint();
	buttons["ModeContinuous"].repaint();
	buttons["CueNextToggle"].repaint();
	buttons["RepeatToggle"].repaint();
}

inline function setMode(newMode)
{
	mode = newMode;
	updateOptionButtons();
}

inline function loadTrack(index)
{
	if (index < 0 || index >= playlist.length)
		return false;

	local f = FileSystem.fromAbsolutePath(playlist[index]);

	if (!isDefined(f) || !f.isFile())
	{
		missing[index] = 1;
		loadedIndex = -1;
		totalSamples = 0;
		return false;
	}

	player.setFile(playlist[index]);

	totalSamples = player.getTotalLengthInSamples();
	fileSampleRate = audioFile.getSampleRate();

	if (!isDefined(totalSamples) || totalSamples <= 0)
	{
		missing[index] = 1;
		loadedIndex = -1;
		totalSamples = 0;
		return false;
	}

	if (fileSampleRate <= 0)
		fileSampleRate = 44100.0;

	missing[index] = 0;
	loadedIndex = index;

	// forma de onda para o editor (400 puntos)
	peaks.clear();
	local chans = audioFile.getContent();

	if (chans.length > 0)
	{
		local n = chans[0].length;
		local step = Math.max(1, Math.floor(n / 400));

		for (i = 0; i < 400; i++)
		{
			local m = chans[0].getMagnitude(i * step, step);

			if (chans.length > 1)
				m = Math.max(m, chans[1].getMagnitude(i * step, step));

			peaks.push(m);
		}
	}

	editorDirty = true;
	return true;
}

// Selecciona e carga unha pista sen tocala (queda á espera de Play)
inline function cueTrack(index)
{
	sendNoteOff();
	state = STOPPED;
	currentIndex = index;
	pausePos = 0;
	rangeStart = 0;
	loadTrack(index);
	lastShownSecond = -1;
	refreshAll();
}

inline function startPlayback(fromPos)
{
	if (currentIndex < 0 || currentIndex >= playlist.length)
		return;

	if (loadedIndex != currentIndex)
	{
		if (!loadTrack(currentIndex))
		{
			state = STOPPED;
			refreshAll();
			return;
		}
	}

	local endS = editEndSample();
	local start = Math.range(fromPos, editStartSample(), Math.max(0, endS - 1));

	// O Audio Loop Player sempre empeza no inicio do rango:
	// para continuar desde unha posición movemos o inicio do rango.
	// O final do rango é a marca de fin do editor.
	player.setSampleRange(start, endS);
	rangeStart = start;
	rangeEnd = endS;
	applyGain(start);
	pausePos = start;

	lastIdx = audioFile.getCurrentlyDisplayedIndex();
	stallTicks = 0;
	progressed = false;

	sendNoteOn();
	state = PLAYING;
	refreshAll();
}

// ---------------------------------------------------------------------
// Lista: engadir, quitar, gardar, abrir
// ---------------------------------------------------------------------

const var autoSaveFile = FileSystem.getFolder(FileSystem.AppData).getChildFile("ultima_lista.m3u");

inline function playlistToM3U()
{
	local lines = ["#EXTM3U"];

	for (p in playlist)
	{
		lines.push("#EXTINF:-1," + fileNameOf(p));
		lines.push(p);
	}

	return lines.join("\n") + "\n";
}

inline function autoSave()
{
	autoSaveFile.writeString(playlistToM3U());
}

inline function addFile(path)
{
	if (playlist.indexOf(path) == -1)
	{
		playlist.push(path);
		missing.push(0);
	}
}

inline function playlistChanged()
{
	if (currentIndex < 0 && playlist.length > 0)
		cueTrack(0);
	else
		refreshAll();

	autoSave();
}

inline function resetPlaylist()
{
	sendNoteOff();
	state = STOPPED;
	playlist.clear();
	missing.clear();
	currentIndex = -1;
	loadedIndex = -1;
	totalSamples = 0;
	pausePos = 0;
}

inline function removeSelected()
{
	if (currentIndex < 0 || currentIndex >= playlist.length)
		return;

	sendNoteOff();
	state = STOPPED;

	playlist.removeElement(currentIndex);
	missing.removeElement(currentIndex);

	local newIndex = Math.min(currentIndex, playlist.length - 1);
	currentIndex = -1;
	loadedIndex = -1;
	totalSamples = 0;

	if (newIndex >= 0)
		cueTrack(newIndex);
	else
	{
		audioFile.clear();
		refreshAll();
	}

	autoSave();
}

inline function clearPlaylist()
{
	resetPlaylist();
	audioFile.clear();
	refreshAll();
	autoSave();
}

// Le un .m3u. Se replace == true substitúe a lista actual.
inline function loadPlaylistFile(file, replace)
{
	if (isDefined(file) && file.isFile())
	{
		local text = file.loadAsString();
		local dir = file.getParentDirectory();

		if (replace)
			resetPlaylist();

		for (rawLine in text.split("\n"))
		{
			local line = rawLine.trim();

			if (line != "" && !line.startsWith("#"))
			{
				local entry = FileSystem.fromAbsolutePath(line);

				// rutas relativas á carpeta da lista
				if (!isDefined(entry))
					entry = dir.getChildFile(line);

				addFile(entry.toString(0));
			}
		}

		for (i = 0; i < playlist.length; i++)
		{
			local check = FileSystem.fromAbsolutePath(playlist[i]);
			missing[i] = (isDefined(check) && check.isFile()) ? 0 : 1;
		}
	}
}

inline function savePlaylist()
{
	if (playlist.length == 0)
	{
		Engine.showMessageBox(T("Gardar lista"), T("A lista está baleira."), 0);
		return;
	}

	FileSystem.browse(FileSystem.Music, true, LIST_WILDCARD, function(file)
	{
		var target = file;
		var ext = file.toString(2).toLowerCase();

		if (ext != ".m3u" && ext != ".m3u8")
			target = file.getParentDirectory().getChildFile(file.toString(1) + ".m3u");

		if (!target.writeString(playlistToM3U()))
			Engine.showMessageBox(T("Gardar lista"), T("Non se puido gardar a lista."), 3);
	});
}

inline function openPlaylist()
{
	FileSystem.browse(FileSystem.Music, false, LIST_WILDCARD, function(file)
	{
		loadPlaylistFile(file, true);
		playlistChanged();
	});
}

inline function importAudio()
{
	FileSystem.browseForMultipleFiles(FileSystem.Music, AUDIO_WILDCARD, function(files)
	{
		for (f in files)
			addFile(f.toString(0));

		playlistChanged();
	});
}

// ---------------------------------------------------------------------
// Transporte
// ---------------------------------------------------------------------

inline function play()
{
	if (playlist.length == 0)
	{
		importAudio();
		return;
	}

	if (state == PLAYING)
		return;

	if (currentIndex < 0)
		cueTrack(0);

	startPlayback(pausePos);
}

inline function pause()
{
	if (state != PLAYING)
		return;

	pausePos = getAbsolutePosition();
	sendNoteOff();
	state = PAUSED;
	refreshAll();
}

// Botón grande e tecla de Play: se está soando pon pausa, se non, toca
inline function togglePlay()
{
	if (state == PLAYING)
		pause();
	else
		play();
}

inline function stop()
{
	sendNoteOff();
	state = STOPPED;
	pausePos = 0;
	refreshAll();
}

inline function seekTo(pos)
{
	if (totalSamples <= 0)
		return;

	local p = Math.range(pos, editStartSample(), Math.max(0, editEndSample() - 1));

	if (state == PLAYING)
		startPlayback(p);
	else
	{
		pausePos = p;
		refreshAll();
	}
}

inline function seekRelative(seconds)
{
	seekTo(getAbsolutePosition() + seconds * fileSampleRate);
}

inline function nextIndex()
{
	if (playlist.length == 0)
		return -1;

	if (currentIndex + 1 < playlist.length)
		return currentIndex + 1;

	if (mode == MODE_CONTINUOUS && repeatList)
		return 0;

	return -1;
}

// Modo continuo: toca a seguinte pista que se poida cargar, saltando as que
// faltan. Se non queda ningunha, para.
inline function playNextAvailable()
{
	local n = nextIndex();
	local tries = 0;

	while (n >= 0 && tries < playlist.length)
	{
		cueTrack(n);
		tries = tries + 1;
		n = (loadedIndex == currentIndex) ? -1 : nextIndex();
	}

	if (tries > 0 && loadedIndex == currentIndex)
		startPlayback(0);
	else
		refreshAll();
}

inline function nextTrack()
{
	local n = nextIndex();

	if (n < 0)
		return;

	// Modo simple: o seguinte arquivo queda cargado á espera de Play.
	// Modo continuo: se estaba a soar, segue soando.
	if (mode == MODE_CONTINUOUS && state == PLAYING)
		playNextAvailable();
	else
		cueTrack(n);
}

inline function previousTrack()
{
	if (playlist.length == 0)
		return;

	local wasPlaying = (state == PLAYING);

	// Se xa leva máis de 3 segundos, volve ao principio da mesma pista
	if (getAbsolutePosition() > 3 * fileSampleRate || currentIndex <= 0)
	{
		if (wasPlaying)
			startPlayback(0);
		else
			seekTo(0);

		return;
	}

	cueTrack(currentIndex - 1);

	if (mode == MODE_CONTINUOUS && wasPlaying)
		startPlayback(0);
}

inline function onTrackFinished()
{
	sendNoteOff();
	state = STOPPED;
	pausePos = 0;

	local n = nextIndex();

	if (mode == MODE_SIMPLE)
	{
		// Reprodución simple: para. Con "Seguinte en espera" activo deixa
		// cargado o seguinte arquivo esperando a que se prema Play.
		if (cueNext && n >= 0)
			cueTrack(n);
		else
			refreshAll();
	}
	else
	{
		// Reprodución continua: salta as pistas que falten
		playNextAvailable();
	}
}

// =====================================================================
// 6. Botóns e callbacks
// =====================================================================

// Fila de transporte: [Anterior][-10 s][Pausa]  ( PLAY )  [Stop][+10 s][Seguinte]
const var TY = 140;
const var BIG = 130;

makeButton("PrevButton",  115, TY + 35, 80, 60, "prev",  "Anterior", function() { previousTrack(); });
makeButton("RewButton",   205, TY + 35, 80, 60, "rew",   "-10 s",    function() { seekRelative(-SEEK_SECONDS); });
makeButton("PauseButton", 295, TY + 35, 80, 60, "pause", "Pausa",    function() { pause(); });
makeButton("PlayButton",  450 - BIG / 2, TY, BIG, BIG, "play", "",   function() { togglePlay(); });
makeButton("StopButton",  525, TY + 35, 80, 60, "stop",  "Stop",     function() { stop(); });
makeButton("FfwdButton",  615, TY + 35, 80, 60, "ffwd",  "+10 s",    function() { seekRelative(SEEK_SECONDS); });
makeButton("NextButton",  705, TY + 35, 80, 60, "next",  "Seguinte", function() { nextTrack(); });

// Modo e opcións
const var OY = 312;

makeButton("ModeSimple",     36,  OY, 120, 32, "", "Simple",   function() { setMode(MODE_SIMPLE); });
makeButton("ModeContinuous", 160, OY, 120, 32, "", "Continua", function() { setMode(MODE_CONTINUOUS); });

makeButton("CueNextToggle", 300, OY, 170, 32, "", "Seguinte en espera", function()
{
	cueNext = !cueNext;
	updateOptionButtons();
});

makeButton("RepeatToggle", 300, OY, 170, 32, "", "Repetir lista", function()
{
	repeatList = !repeatList;
	updateOptionButtons();
});

makeButton("AudioSettings", 744, OY, 120, 32, "", "Audio / Driver", function()
{
	Content.getComponent("SettingsPopup").set("visible", true);
	Content.getComponent("EditorButton").set("visible", false); // que non quede por riba da xanela
});

// Lista
const var LY = 356;

makeButton("ImportButton",   36,  LY, 120, 30, "", "Importar audio", function() { importAudio(); });
makeButton("EditorButton",   400, LY, 110, 30, "", "Editor", function()
{
	Content.getComponent("EditorPopup").set("visible", true);
	editorDirty = true;
});
makeButton("OpenListButton", 160, LY, 110, 30, "", "Abrir lista",    function() { openPlaylist(); });
makeButton("SaveListButton", 274, LY, 110, 30, "", "Gardar lista",   function() { savePlaylist(); });
makeButton("KeysButton",     754, LY, 110, 30, "", "Teclado / MIDI", function()
{
	Content.getComponent("KeysPopup").set("visible", true);
	Content.getComponent("EditorButton").set("visible", false); // que non quede por riba da xanela
});
makeButton("RemoveButton",   640, LY, 110, 30, "", "Quitar",         function() { removeSelected(); });
makeButton("ClearButton",    526, LY, 110, 30, "", "Baleirar",       function() { clearPlaylist(); });

// Cabeceira
Header.setPaintRoutine(function(g)
{
	var a = this.getLocalBounds(0);
	g.setColour(this.data.dropHover ? C_HOVER : C_PANEL);
	g.fillRoundedRectangle(a, 8);

	var title = T("Sen arquivo");
	var sub = T("Preme Importar audio ou arrastra arquivos aquí");

	if (currentIndex >= 0 && currentIndex < playlist.length)
	{
		title = fileNameOf(playlist[currentIndex]);
		sub = T("Pista ") + (currentIndex + 1) + T(" de ") + playlist.length;

		if (missing[currentIndex] == 1)
			sub += T("   -   non se puido cargar o arquivo");
	}

	var stateText = T("Parado");

	if (state == PLAYING)
		stateText = T("Reproducindo");
	else if (state == PAUSED)
		stateText = T("En pausa");
	else if (currentIndex >= 0 && missing[currentIndex] != 1)
		stateText = T("En espera - preme Play");

	g.setColour(C_TEXT);
	g.setFont("Arial Bold", 22.0);
	g.drawAlignedText(title, [16, 8, a[2] - 260, 30], "left");

	g.setColour(C_DIM);
	g.setFont("Arial", 14.0);
	g.drawAlignedText(sub, [16, 38, a[2] - 260, 22], "left");

	var pos = seekPreview >= 0 ? seekPreview * totalSamples : getAbsolutePosition();
	g.setColour(C_TEXT);
	g.setFont("Arial Bold", 22.0);
	g.drawAlignedText(formatTime(pos) + " / " + formatTime(totalSamples), [a[2] - 240, 8, 224, 30], "right");

	g.setColour(state == PLAYING ? C_ACCENT2 : (state == PAUSED ? C_WARN : C_DIM));
	g.setFont("Arial", 14.0);
	g.drawAlignedText(stateText, [a[2] - 240, 38, 224, 22], "right");
});

Header.setFileDropCallback("Drop & Hover", AUDIO_WILDCARD + ";" + LIST_WILDCARD, function(event)
{
	this.data.dropHover = event.hover && !event.drop;

	if (event.drop)
	{
		var dropped = [];

		if (typeof event.file == "string")
			dropped.push(event.file);
		else
			dropped = event.file;

		for (path in dropped)
		{
			var lower = path.toLowerCase();

			if (lower.endsWith(".m3u") || lower.endsWith(".m3u8"))
				loadPlaylistFile(FileSystem.fromAbsolutePath(path), false);
			else
				addFile(path);
		}

		playlistChanged();
	}

	this.repaint();
});

// Barra de progreso: clic ou arrastre para moverse no arquivo
Progress.setPaintRoutine(function(g)
{
	var a = this.getLocalBounds(0);

	g.setColour(C_BUTTON);
	g.fillRoundedRectangle([0, 8, a[2], 10], 5);

	var ratio = 0.0;

	if (seekPreview >= 0)
		ratio = seekPreview;
	else if (totalSamples > 0)
		ratio = getAbsolutePosition() / totalSamples;

	ratio = Math.range(ratio, 0.0, 1.0);

	g.setColour(C_ACCENT);
	g.fillRoundedRectangle([0, 8, Math.max(10, a[2] * ratio), 10], 5);

	// marcas de comezo e fin do editor
	if (totalSamples > 0)
	{
		g.setColour(C_WARN);
		g.fillRect([a[2] * editStartSample() / totalSamples - 1, 3, 2, 20]);
		g.fillRect([a[2] * editEndSample() / totalSamples - 1, 3, 2, 20]);
	}

	g.setColour(C_TEXT);
	g.fillEllipse([Math.range(a[2] * ratio - 8, 0, a[2] - 16), 5, 16, 16]);
});

Progress.setMouseCallback(function(event)
{
	if (totalSamples <= 0)
		return;

	var w = this.getWidth();

	if (event.mouseUp)
	{
		seekPreview = -1.0;
		seekTo(Math.floor(Math.range(event.x / w, 0.0, 1.0) * totalSamples));
	}
	else if (event.clicked || event.drag)
	{
		seekPreview = Math.range(event.x / w, 0.0, 1.0);
		this.repaint();
		Header.repaint();
	}
});

// Volume
inline function onVolumeControl(component, value)
{
	volumeGain = Engine.getGainFactorForDecibels(value);
	applyGain(getAbsolutePosition());
}

Volume.setControlCallback(onVolumeControl);

// Clic nunha pista da lista
// Move unha pista da posición "from" ao oco "to" (0..lonxitude da lista)
inline function remapIndex(idx, from, to)
{
	if (idx == from)
		return to;

	if (from < idx && to >= idx)
		return idx - 1;

	if (from > idx && to <= idx)
		return idx + 1;

	return idx;
}

inline function moveTrack(from, gap)
{
	if (from < 0 || from >= playlist.length)
		return;

	local to = gap > from ? gap - 1 : gap;
	to = Math.range(to, 0, playlist.length - 1);

	if (to == from)
		return;

	local path = playlist[from];
	local flag = missing[from];

	playlist.removeElement(from);
	missing.removeElement(from);
	playlist.insert(to, path);
	missing.insert(to, flag);

	// A pista que soa segue soando: só cambia o seu número
	currentIndex = remapIndex(currentIndex, from, to);
	loadedIndex = remapIndex(loadedIndex, from, to);

	refreshAll();
	autoSave();
}

inline function selectRow(idx, forcePlay)
{
	if (idx < 0 || idx >= playlist.length)
		return;

	local wasPlaying = (state == PLAYING);

	if (idx != currentIndex)
		cueTrack(idx);

	// Dobre clic: toca a pista. Clic simple: en modo continuo, se xa
	// soaba, segue soando a nova pista; en modo simple queda en espera.
	if (forcePlay || (wasPlaying && mode == MODE_CONTINUOUS && state != PLAYING))
		startPlayback(0);
}

ListRows.setPaintRoutine(function(g)
{
	var w = this.getWidth();

	g.fillAll(C_BG);

	if (playlist.length == 0)
	{
		g.setColour(C_DIM);
		g.setFont("Arial", 15.0);
		g.drawAlignedText(T("A lista está baleira. Preme Importar audio ou arrastra arquivos á cabeceira."), [0, 0, w, LIST_H], "centred");
		return;
	}

	for (i = 0; i < playlist.length; i++)
	{
		var y = i * ROW_H;
		var bg = (i % 2 == 0) ? C_BG : C_PANEL;

		if (i == currentIndex)
			bg = C_ACCENT;
		else if (i == this.data.hoverRow && this.data.dragFrom < 0)
			bg = C_HOVER;

		if (i == this.data.dragFrom && this.data.dropAt >= 0)
			bg = C_HOVER;

		g.setColour(bg);
		g.fillRect([0, y, w, ROW_H]);

		g.setColour(C_TEXT);

		if (i == currentIndex && state == PLAYING)
		{
			var p = Content.createPath();
			p.startNewSubPath(12, y + 7);
			p.lineTo(21, y + 12);
			p.lineTo(12, y + 17);
			p.closeSubPath();
			g.fillPath(p, 0);
		}
		else if (i == currentIndex && state == PAUSED)
		{
			g.fillRect([12, y + 7, 3, 10]);
			g.fillRect([18, y + 7, 3, 10]);
		}

		g.setFont("Arial", 15.0);
		g.drawAlignedText(twoDigits(i + 1) + ".", [30, y, 34, ROW_H], "right");
		g.drawAlignedText(fileNameOf(playlist[i]), [74, y, w - 200, ROW_H], "left");

		if (missing[i] == 1)
		{
			g.setColour(C_WARN);
			g.drawAlignedText(T("non atopado"), [w - 154, y, 120, ROW_H], "right");
		}

		// asa para arrastrar
		g.setColour(C_DIM);
		g.fillRect([w - 22, y + 8, 12, 2]);
		g.fillRect([w - 22, y + 12, 12, 2]);
		g.fillRect([w - 22, y + 16, 12, 2]);
	}

	// liña onde caerá a pista arrastrada
	if (this.data.dragFrom >= 0 && this.data.dropAt >= 0)
	{
		g.setColour(C_ACCENT2);
		g.fillRect([0, Math.max(0, this.data.dropAt * ROW_H - 2), w, 4]);
	}
});

ListRows.setMouseCallback(function(event)
{
	var n = playlist.length;

	if (event.clicked)
	{
		this.data.dragFrom = Math.floor(event.mouseDownY / ROW_H);

		if (this.data.dragFrom >= n)
			this.data.dragFrom = -1;

		this.data.dropAt = -1;
	}

	if (event.drag && this.data.dragFrom >= 0 && Math.abs(event.dragY) > 4)
	{
		this.data.dropAt = Math.range(Math.round(event.y / ROW_H), 0, n);
		this.repaint();
	}

	if (event.mouseUp)
	{
		var from = this.data.dragFrom;
		var gap = this.data.dropAt;

		this.data.dragFrom = -1;
		this.data.dropAt = -1;

		if (from >= 0 && gap >= 0)
			moveTrack(from, gap);
		else if (from >= 0)
			selectRow(from, false);

		this.repaint();
		return;
	}

	if (event.doubleClick)
	{
		var row = Math.floor(event.y / ROW_H);
		this.data.dragFrom = -1;
		selectRow(row, true);
	}

	if (!event.drag)
	{
		var hr = event.hover ? Math.floor(event.y / ROW_H) : -1;

		if (hr != this.data.hoverRow)
		{
			this.data.hoverRow = hr;
			this.repaint();
		}
	}
});

// Temporizador: barra de progreso e detección do final do arquivo
const var Ticker = Engine.createTimerObject();

Ticker.setTimerCallback(function()
{
	if (state != PLAYING)
		return;

	var idx = audioFile.getCurrentlyDisplayedIndex();

	if (idx != lastIdx)
	{
		progressed = true;
		stallTicks = 0;
	}
	else
		stallTicks++;

	lastIdx = idx;

	var remaining = (rangeEnd - rangeStart) - idx;

	// fades do editor
	applyGain(getAbsolutePosition());

	// O Audio Loop Player cala só ao chegar ao final do arquivo. Cando a
	// posición deixa de avanzar preto do final, damos a pista por rematada.
	if (progressed && stallTicks >= 4 && remaining < fileSampleRate * 0.5)
	{
		onTrackFinished();
		return;
	}

	Progress.repaint();

	var sec = Math.floor(getAbsolutePosition() / fileSampleRate);

	if (sec != lastShownSecond)
	{
		lastShownSecond = sec;
		Header.repaint();
	}
});

// ---------------------------------------------------------------------
// Xanela de configuración de audio. Créase a última para que quede
// por riba de todos os botóns.
// ---------------------------------------------------------------------

// Xanela de configuración de audio (encima de todo)
const var SettingsPopup = Content.addPanel("SettingsPopup", 0, 0);
SettingsPopup.setPosition(150, 80, 600, 460);
SettingsPopup.set("visible", false);
SettingsPopup.set("allowCallbacks", "Clicks Only");
SettingsPopup.setMouseCallback(function(event) {});
SettingsPopup.setPaintRoutine(function(g)
{
	g.fillAll(C_PANEL);
	g.setColour(C_DIM);
	g.setFont("Arial Bold", 14.0);
	g.drawAlignedText(T("Entradas MIDI (actívaas aquí)"), [20, 346, 560, 22], "left");
	g.setColour(C_ACCENT);
	g.drawRect(this.getLocalBounds(0), 1);
	g.setColour(C_TEXT);
	g.setFont("Arial Bold", 18.0);
	g.drawAlignedText(T("Configuración de audio"), [20, 12, 440, 30], "left");
});

const var AudioTile = Content.addFloatingTile("AudioTile", 0, 0);
AudioTile.set("parentComponent", "SettingsPopup");
AudioTile.setPosition(10, 50, 580, 290);
AudioTile.setContentData({
	"Type": "CustomSettings",
	"Font": "Arial",
	"FontSize": 15,
	"ColourData": { "textColour": "0xFFE6E8EB" },
	"Driver": true,
	"Device": true,
	"Output": true,
	"BufferSize": true,
	"SampleRate": true,
	"GlobalBPM": false,
	"StreamingMode": false,
	"GraphicRendering": false,
	"ScaleFactor": true,
	"SustainCC": false,
	"VoiceAmount": false,
	"ClearMidiCC": false,
	"SampleLocation": false,
	"DebugMode": false,
	"ScaleFactorList": [0.75, 1.0, 1.25, 1.5, 2.0]
});

// Entradas MIDI (para controlar o reprodutor desde un teclado, mesa ou conversor DMX-MIDI)
const var MidiInputTile = Content.addFloatingTile("MidiInputTile", 0, 0);
MidiInputTile.set("parentComponent", "SettingsPopup");
MidiInputTile.setPosition(10, 372, 580, 80);
MidiInputTile.setContentData({
	"Type": "MidiSources",
	"Font": "Arial",
	"FontSize": 14,
	"ColourData": { "textColour": "0xFFE6E8EB" }
});

// Botón para pechar a xanela de audio (dentro da xanela)
makeButton("CloseSettings", 0, 0, 100, 30, "", "Pechar", function()
{
	SettingsPopup.set("visible", false);
	Content.getComponent("EditorButton").set("visible", true);
});
buttons["CloseSettings"].set("parentComponent", "SettingsPopup");
buttons["CloseSettings"].setPosition(480, 12, 100, 30);

// ---------------------------------------------------------------------
// Atallos de teclado
// ---------------------------------------------------------------------

const var keysFile = FileSystem.getFolder(FileSystem.AppData).getChildFile("atallos.json");
const var midiFile = FileSystem.getFolder(FileSystem.AppData).getChildFile("midi.json");

inline function runAction(name)
{
	if (name == "play") togglePlay();
	else if (name == "pause") pause();
	else if (name == "stop") stop();
	else if (name == "prev") previousTrack();
	else if (name == "next") nextTrack();
}

const var onShortcut = function(key)
{
	var d = key.description.toLowerCase();

	for (a in KEY_ACTIONS)
	{
		if (keyMap[a] != "" && keyMap[a].toLowerCase() == d)
		{
			runAction(a);
			return;
		}
	}
};

inline function registerShortcuts()
{
	for (k in registeredKeys)
		Content.setKeyPressCallback(k, false);

	registeredKeys.clear();

	for (a in KEY_ACTIONS)
	{
		local k = keyMap[a];

		if (k != "" && registeredKeys.indexOf(k) == -1)
		{
			Content.setKeyPressCallback(k, onShortcut);
			registeredKeys.push(k);
		}
	}
}

inline function saveShortcuts()
{
	keysFile.writeObject(keyMap);
	midiFile.writeObject(midiMap);
}

inline function loadShortcuts()
{
	if (keysFile.isFile())
	{
		local saved = keysFile.loadAsObject();

		if (isDefined(saved))
		{
			for (a in KEY_ACTIONS)
			{
				if (isDefined(saved[a]))
					keyMap[a] = saved[a];
			}
		}
	}
}

inline function keyText(k)
{
	if (k == "")
		return T("(ningunha)");

	if (k == "spacebar") return T("Espazo");
	if (k == "cursor left") return T("Frecha esquerda");
	if (k == "cursor right") return T("Frecha dereita");
	if (k == "cursor up") return T("Frecha arriba");
	if (k == "cursor down") return T("Frecha abaixo");

	return k;
}

const var KeysPopup = Content.addPanel("KeysPopup", 0, 0);
KeysPopup.setPosition(90, 60, 720, 500);
KeysPopup.set("visible", false);
KeysPopup.set("allowCallbacks", "Clicks Only");
KeysPopup.setMouseCallback(function(event) {});
KeysPopup.setConsumedKeyPresses("all");

KeysPopup.setPaintRoutine(function(g)
{
	g.fillAll(C_PANEL);
	g.setColour(C_ACCENT);
	g.drawRect(this.getLocalBounds(0), 1);

	g.setColour(C_TEXT);
	g.setFont("Arial Bold", 18.0);
	g.drawAlignedText(T("Atallos de teclado, MIDI e OSC"), [20, 12, 440, 30], "left");

	g.setColour(C_DIM);
	g.setFont("Arial", 13.0);
	g.drawAlignedText(T("Tecla"), [160, 44, 180, 18], "centred");
	g.drawAlignedText("MIDI", [470, 44, 120, 18], "centred");

	for (i = 0; i < KEY_ACTIONS.length; i++)
	{
		var a = KEY_ACTIONS[i];
		var y = 64 + i * 52;

		g.setColour(C_TEXT);
		g.setFont("Arial", 16.0);
		g.drawAlignedText(T(KEY_LABELS[a]), [30, y, 125, 36], "left");

		g.setColour(captureAction == a ? C_ACCENT : C_BUTTON);
		g.fillRoundedRectangle([160, y, 180, 36], 6);
		g.setColour(C_TEXT);
		g.setFont("Arial Bold", 15.0);
		g.drawAlignedText(captureAction == a ? T("Preme unha tecla...") : keyText(keyMap[a]), [160, y, 180, 36], "centred");

		g.setColour(learnAction == a ? C_ACCENT : C_BUTTON);
		g.fillRoundedRectangle([470, y, 120, 36], 6);
		g.setColour(C_TEXT);
		g.drawAlignedText(learnAction == a ? T("Agardando MIDI...") : midiText(midiMap[a]), [470, y, 120, 36], "centred");
	}

	g.setColour(C_DIM);
	g.setFont("Arial", 13.0);
	g.drawAlignedText(learnAction != "" ? T("Toca unha nota ou move un control MIDI. Esc cancela e Retroceso borra a asignación.") : (captureAction != "" ? T("Esc cancela. Retroceso deixa a acción sen tecla.") : T("Preme Cambiar e despois a tecla (ou combinación con Ctrl, Alt, Maiús).")), [20, 312, 680, 20], "left");

	// OSC
	g.setColour(0x30FFFFFF);
	g.fillRect([20, 340, 680, 1]);
	g.setColour(C_TEXT);
	g.setFont("Arial Bold", 15.0);
	g.drawAlignedText(T("Porto OSC:"), [30, 354, 110, 28], "left");
	g.setColour(oscOk ? C_ACCENT2 : C_WARN);
	g.setFont("Arial", 14.0);
	g.drawAlignedText(oscOk ? T("Escoitando OSC no porto ") + oscPort : oscStatus, [240, 354, 460, 28], "left");
	g.setColour(C_DIM);
	g.setFont("Arial", 13.0);
	g.drawAlignedText(T("Enderezos: /reprodutor/play, /pause, /stop, /prev, /next (envía un valor, por exemplo 1)"), [30, 392, 670, 20], "left");
});

KeysPopup.setKeyPressCallback(function(key)
{
	// Aprendendo MIDI: Esc cancela, Retroceso borra a asignación
	if (!key.isFocusChange && learnAction != "")
	{
		if (key.keyCode == 8)
		{
			midiMap[learnAction] = -1;
			saveShortcuts();
		}

		if (key.keyCode == 8 || key.keyCode == 27)
			learnAction = "";

		this.repaint();
		return;
	}

	if (key.isFocusChange || captureAction == "")
		return;

	if (key.keyCode == 27)            // Esc: cancelar
	{
		captureAction = "";
	}
	else
	{
		var newKey = key.description;

		if (key.keyCode == 8)         // Retroceso: sen tecla
			newKey = "";

		// unha tecla só pode ter unha acción
		for (a in KEY_ACTIONS)
		{
			if (newKey != "" && keyMap[a].toLowerCase() == newKey.toLowerCase())
				keyMap[a] = "";
		}

		keyMap[captureAction] = newKey;
		captureAction = "";
		registerShortcuts();
		saveShortcuts();
	}

	this.repaint();
});

inline function startCapture(action)
{
	captureAction = action;
	learnAction = "";
	KeysPopup.repaint();
	KeysPopup.grabFocus();
}

makeButton("KeyChange_play",  0, 0, 120, 36, "", "Cambiar", function() { startCapture("play"); });
makeButton("KeyChange_pause", 0, 0, 120, 36, "", "Cambiar", function() { startCapture("pause"); });
makeButton("KeyChange_stop",  0, 0, 120, 36, "", "Cambiar", function() { startCapture("stop"); });
makeButton("KeyChange_prev",  0, 0, 120, 36, "", "Cambiar", function() { startCapture("prev"); });
makeButton("KeyChange_next",  0, 0, 120, 36, "", "Cambiar", function() { startCapture("next"); });

for (i = 0; i < KEY_ACTIONS.length; i++)
{
	buttons["KeyChange_" + KEY_ACTIONS[i]].set("parentComponent", "KeysPopup");
	buttons["KeyChange_" + KEY_ACTIONS[i]].setPosition(350, 64 + i * 52, 100, 36);
}

// ---------------------------------------------------------------------
// Control por MIDI
// ---------------------------------------------------------------------

inline function midiText(code)
{
	if (code < 0)
		return T("(ningún)");

	if (code >= 1000)
		return "CC " + (code - 1000);

	return T("Nota ") + code + " (" + Engine.getMidiNoteName(code) + ")";
}

inline function loadMidiMap()
{
	if (midiFile.isFile())
	{
		local saved = midiFile.loadAsObject();

		if (isDefined(saved))
		{
			for (a in KEY_ACTIONS)
			{
				if (isDefined(saved[a]))
					midiMap[a] = saved[a];
			}
		}
	}
}

inline function handleMidiCode(code)
{
	if (learnAction != "")
	{
		// unha nota ou CC só pode ter unha acción
		for (a in KEY_ACTIONS)
		{
			if (midiMap[a] == code)
				midiMap[a] = -1;
		}

		midiMap[learnAction] = code;
		learnAction = "";
		saveShortcuts();
		KeysPopup.repaint();
		return;
	}

	for (a in KEY_ACTIONS)
	{
		if (midiMap[a] == code)
		{
			runAction(a);
			return;
		}
	}
}

inline function startLearn(action)
{
	learnAction = action;
	captureAction = "";
	KeysPopup.repaint();
	KeysPopup.grabFocus();
}

makeButton("MidiLearn_play",  0, 0, 100, 36, "", "Aprender", function() { startLearn("play"); });
makeButton("MidiLearn_pause", 0, 0, 100, 36, "", "Aprender", function() { startLearn("pause"); });
makeButton("MidiLearn_stop",  0, 0, 100, 36, "", "Aprender", function() { startLearn("stop"); });
makeButton("MidiLearn_prev",  0, 0, 100, 36, "", "Aprender", function() { startLearn("prev"); });
makeButton("MidiLearn_next",  0, 0, 100, 36, "", "Aprender", function() { startLearn("next"); });

for (i = 0; i < KEY_ACTIONS.length; i++)
{
	buttons["MidiLearn_" + KEY_ACTIONS[i]].set("parentComponent", "KeysPopup");
	buttons["MidiLearn_" + KEY_ACTIONS[i]].setPosition(600, 64 + i * 52, 100, 36);
}

// O MIDI chega no fío de audio; aquí execútase no fío da interface
const var MidiTicker = Engine.createTimerObject();

MidiTicker.setTimerCallback(function()
{
	if (midiPending)
	{
		midiPending = false;
		handleMidiCode(midiPendingCode);
	}
});

makeButton("KeysDefaults", 0, 0, 160, 32, "", "Restaurar teclas", function()
{
	for (a in KEY_ACTIONS)
		keyMap[a] = KEY_DEFAULTS[a];

	captureAction = "";
	registerShortcuts();
	saveShortcuts();
	KeysPopup.repaint();
});
buttons["KeysDefaults"].set("parentComponent", "KeysPopup");
buttons["KeysDefaults"].setPosition(20, 450, 160, 32);

// ---------------------------------------------------------------------
// Open Sound Control (OSC)
// Enderezos: /reprodutor/play, /reprodutor/pause, /reprodutor/stop,
//            /reprodutor/prev, /reprodutor/next
// HISE só pasa as mensaxes que levan polo menos un argumento: un botón
// que envía 1 ao premer e 0 ao soltar funciona (o 0 ignórase).
// ---------------------------------------------------------------------

const var OSC_DOMAIN = "/reprodutor";
const var oscFile = FileSystem.getFolder(FileSystem.AppData).getChildFile("osc.txt");
const var routing = Engine.getGlobalRoutingManager();

var oscPort = 9000;
var oscOk = false;
var oscStatus = "";

const var onOscMessage = function(address, value)
{
	// botóns: 1 ao premer, 0 ao soltar. Só actuamos co valor positivo.
	if (typeof value == "number" && value <= 0)
		return;

	var action = address.substring(address.lastIndexOf("/") + 1, address.length);

	if (KEY_ACTIONS.indexOf(action) != -1)
		runAction(action);
};

const var onOscError = function(message)
{
	oscOk = false;
	oscStatus = T("Erro OSC: ") + message;
	KeysPopup.repaint();
};

for (a in KEY_ACTIONS)
	routing.addOSCCallback("/" + a, onOscMessage);

const var OscPort = Content.addLabel("OscPort", 0, 0);
OscPort.set("parentComponent", "KeysPopup");
OscPort.setPosition(140, 354, 90, 28);
OscPort.set("editable", true);
OscPort.set("saveInPreset", false);
OscPort.set("fontName", "Arial Bold");
OscPort.set("fontSize", 15);
OscPort.set("alignment", "centred");
OscPort.set("bgColour", C_BUTTON);
OscPort.set("itemColour", C_ACCENT);
OscPort.set("textColour", C_TEXT);
OscPort.set("tooltip", "OSC");

inline function connectOsc(port)
{
	if (!(port >= 1024 && port <= 65535))
	{
		// deixa o porto anterior no campo
		OscPort.set("text", "" + oscPort);
		oscOk = false;
		oscStatus = T("Porto non válido (1024-65535)");
		KeysPopup.repaint();
		return;
	}

	oscPort = port;
	oscOk = true;
	oscStatus = T("Escoitando OSC no porto ") + oscPort;

	routing.connectToOSC({ "Domain": OSC_DOMAIN, "SourcePort": oscPort }, onOscError);

	oscFile.writeString("" + oscPort);
	OscPort.set("text", "" + oscPort);
	KeysPopup.repaint();
}

inline function onOscPortControl(component, value)
{
	connectOsc(parseInt(value));
}

OscPort.setControlCallback(onOscPortControl);

// Borra todas as asignacións MIDI
makeButton("MidiReset", 0, 0, 160, 32, "", "Borrar MIDI", function()
{
	for (a in KEY_ACTIONS)
		midiMap[a] = -1;

	learnAction = "";
	saveShortcuts();
	KeysPopup.repaint();
});
buttons["MidiReset"].set("parentComponent", "KeysPopup");
buttons["MidiReset"].setPosition(190, 450, 160, 32);

makeButton("KeysClose", 0, 0, 100, 32, "", "Pechar", function()
{
	captureAction = "";
	learnAction = "";
	KeysPopup.set("visible", false);
	Content.getComponent("EditorButton").set("visible", true);
});
buttons["KeysClose"].set("parentComponent", "KeysPopup");
buttons["KeysClose"].setPosition(600, 450, 100, 32);

// ---------------------------------------------------------------------
// Selector de idioma (abaixo á esquerda)
// ---------------------------------------------------------------------

const var langFile = FileSystem.getFolder(FileSystem.AppData).getChildFile("idioma.txt");

inline function setLanguage(newLang)
{
	if (LANGS.indexOf(newLang) == -1)
		newLang = "gl";

	lang = newLang;

	Volume.set("text", T("Volume"));
	Volume.set("tooltip", T("Control do volume"));

	buttons["LangGL"].data.on = (lang == "gl");
	buttons["LangES"].data.on = (lang == "es");
	buttons["LangEN"].data.on = (lang == "en");

	for (b in buttonList)
		b.repaint();

	Background.repaint();
	Header.repaint();
	Progress.repaint();
	ListRows.repaint();
	SettingsPopup.repaint();
	KeysPopup.repaint();

	langFile.writeString(lang);
}

makeButton("LangGL", 36,  706, 40, 24, "", "GL", function() { setLanguage("gl"); });
makeButton("LangES", 80,  706, 40, 24, "", "ES", function() { setLanguage("es"); });
makeButton("LangEN", 124, 706, 40, 24, "", "EN", function() { setLanguage("en"); });

// ---------------------------------------------------------------------
// Editor de pista: marcas de comezo e fin, fade in e fade out.
// Non modifica o arquivo: os valores gárdanse en editor.json e
// aplícanse ao reproducir.
// ---------------------------------------------------------------------

const var editFile = FileSystem.getFolder(FileSystem.AppData).getChildFile("editor.json");

inline function saveEdits()
{
	editFile.writeObject(editMap);
}

inline function loadEdits()
{
	if (editFile.isFile())
	{
		local saved = editFile.loadAsObject();

		if (isDefined(saved))
			editMap = saved;
	}
}

inline function setEdit(index, e)
{
	if (index < 0 || index >= playlist.length)
		return;

	if (e.start <= 0 && e.end <= 0 && e.fin <= 0 && e.fout <= 0)
		editMap[playlist[index]] = undefined;
	else
		editMap[playlist[index]] = { "start": e.start, "end": e.end, "fin": e.fin, "fout": e.fout };

	saveEdits();
}

inline function formatTenths(seconds)
{
	local t = Math.round(Math.max(0, seconds) * 10) / 10;
	local m = Math.floor(t / 60);
	local sec = t - m * 60;
	local whole = Math.floor(sec);
	local tenth = Math.round((sec - whole) * 10);
	return m + ":" + twoDigits(whole) + "." + tenth;
}

const var EditorPopup = Content.addPanel("EditorPopup", 0, 0);
EditorPopup.setPosition(70, 140, 760, 400);
EditorPopup.set("visible", false);
EditorPopup.set("allowCallbacks", "Clicks Only");
EditorPopup.setMouseCallback(function(event) {});

EditorPopup.setPaintRoutine(function(g)
{
	g.fillAll(C_PANEL);
	g.setColour(C_ACCENT);
	g.drawRect(this.getLocalBounds(0), 1);

	var name = (currentIndex >= 0 && currentIndex < playlist.length) ? fileNameOf(playlist[currentIndex]) : "";

	g.setColour(C_TEXT);
	g.setFont("Arial Bold", 18.0);
	g.drawAlignedText(T("Editor") + (name != "" ? ": " + name : ""), [20, 12, 580, 30], "left");

	if (loadedIndex < 0 || loadedIndex != currentIndex)
	{
		g.setColour(C_DIM);
		g.setFont("Arial", 15.0);
		g.drawAlignedText(T("Selecciona unha pista para editala."), [20, 120, 720, 30], "centred");
		return;
	}

	var e = getEdit(currentIndex);
	var endSec = e.end > 0 ? e.end : totalSamples / fileSampleRate;

	g.setFont("Arial", 14.0);
	g.setColour(C_TEXT);
	g.drawAlignedText(T("Comezo") + "  " + formatTenths(e.start), [20, 232, 170, 24], "left");
	g.drawAlignedText(T("Fin") + "  " + formatTenths(endSec), [200, 232, 170, 24], "left");
	g.drawAlignedText("Fade in  " + formatTenths(e.fin), [380, 232, 170, 24], "left");
	g.drawAlignedText("Fade out  " + formatTenths(e.fout), [560, 232, 180, 24], "left");

	g.setColour(C_DIM);
	g.setFont("Arial", 13.0);
	g.drawAlignedText(T("Arrastra as liñas: abaixo o comezo e o fin, arriba os fades."), [20, 266, 720, 20], "left");
});

// Forma de onda con marcas arrastrables
const var EditWave = Content.addPanel("EditWave", 0, 0);
EditWave.set("parentComponent", "EditorPopup");
EditWave.setPosition(20, 52, 720, 170);
EditWave.set("allowCallbacks", "Clicks, Hover & Dragging");
EditWave.data.drag = "";

inline function waveX(samplePos, w)
{
	return totalSamples > 0 ? w * samplePos / totalSamples : 0;
}

EditWave.setPaintRoutine(function(g)
{
	var w = this.getWidth();
	var h = this.getHeight();

	g.fillAll(C_BG);

	if (loadedIndex < 0 || loadedIndex != currentIndex || totalSamples <= 0)
		return;

	var e = getEdit(currentIndex);
	var sr = fileSampleRate;
	var x0 = waveX(editStartSample(), w);
	var x1 = waveX(editEndSample(), w);
	var xi = waveX(editStartSample() + e.fin * sr, w);
	var xo = waveX(editEndSample() - e.fout * sr, w);

	// forma de onda
	var n = peaks.length;
	var bw = w / Math.max(1, n);

	for (i = 0; i < n; i++)
	{
		var x = i * bw;
		var ph = Math.max(1, peaks[i] * (h - 10));
		g.setColour((x < x0 || x > x1) ? C_HOVER : C_ACCENT);
		g.fillRect([x, (h - ph) / 2, Math.max(1, bw - 0.5), ph]);
	}

	// zonas fóra das marcas
	g.setColour(0x88000000);
	g.fillRect([0, 0, x0, h]);
	g.fillRect([x1, 0, w - x1, h]);

	// curvas de fade
	g.setColour(C_TEXT);
	if (e.fin > 0) g.drawLine(x0, xi, h - 2, 2, 2.0);
	if (e.fout > 0) g.drawLine(xo, x1, 2, h - 2, 2.0);

	// marcas de comezo e fin (asa abaixo)
	g.setColour(C_WARN);
	g.fillRect([x0 - 1, 0, 2, h]);
	g.fillRect([x1 - 1, 0, 2, h]);
	g.fillRoundedRectangle([x0 - 6, h - 16, 12, 16], 3);
	g.fillRoundedRectangle([x1 - 6, h - 16, 12, 16], 3);

	// asas dos fades (arriba)
	g.setColour(C_TEXT);
	g.fillEllipse([xi - 6, 0, 12, 12]);
	g.fillEllipse([xo - 6, 0, 12, 12]);

	// posición actual
	if (state == PLAYING || state == PAUSED)
	{
		g.setColour(0xFFFFFFFF);
		g.fillRect([waveX(getAbsolutePosition(), w), 0, 1, h]);
	}
});

EditWave.setMouseCallback(function(event)
{
	if (loadedIndex < 0 || loadedIndex != currentIndex || totalSamples <= 0)
		return;

	var w = this.getWidth();
	var h = this.getHeight();
	var sr = fileSampleRate;
	var e = getEdit(currentIndex);
	var total = totalSamples / sr;
	var t = Math.range(event.x / w, 0.0, 1.0) * total;

	if (event.clicked)
	{
		var x0 = waveX(editStartSample(), w);
		var x1 = waveX(editEndSample(), w);
		var xi = waveX(editStartSample() + e.fin * sr, w);
		var xo = waveX(editEndSample() - e.fout * sr, w);

		if (event.mouseDownY < h * 0.4)
			this.data.drag = Math.abs(event.x - xi) <= Math.abs(event.x - xo) ? "fin" : "fout";
		else
			this.data.drag = Math.abs(event.x - x0) <= Math.abs(event.x - x1) ? "start" : "end";
	}

	if ((event.clicked || event.drag) && this.data.drag != "")
	{
		var s0 = e.start;
		var s1 = e.end > 0 ? e.end : total;

		if (this.data.drag == "start")
			e.start = Math.range(t, 0, s1 - 0.1);
		else if (this.data.drag == "end")
			e.end = Math.range(t, s0 + 0.1, total);
		else if (this.data.drag == "fin")
			e.fin = Math.range(t - s0, 0, s1 - s0);
		else if (this.data.drag == "fout")
			e.fout = Math.range(s1 - t, 0, s1 - s0);

		// fin no final do arquivo = sen marca de fin
		if (e.end >= total - 0.05)
			e.end = 0;

		// os fades non poden pasar da zona marcada
		var len = (e.end > 0 ? e.end : total) - e.start;
		e.fin = Math.min(e.fin, len);
		e.fout = Math.min(e.fout, len - e.fin);

		setEdit(currentIndex, e);
		this.repaint();
		EditorPopup.repaint();
		Progress.repaint();
	}

	if (event.mouseUp)
	{
		var changedRange = (this.data.drag == "start" || this.data.drag == "end");
		this.data.drag = "";

		// se está a soar, aplica o novo rango desde onde vai
		if (changedRange && state == PLAYING)
			startPlayback(getAbsolutePosition());
	}
});

makeButton("EditListen", 0, 0, 130, 32, "", "Escoitar", function()
{
	if (loadedIndex >= 0 && loadedIndex == currentIndex)
		startPlayback(editStartSample());
});
buttons["EditListen"].set("parentComponent", "EditorPopup");
buttons["EditListen"].setPosition(20, 350, 130, 32);

makeButton("EditReset", 0, 0, 130, 32, "", "Restablecer", function()
{
	setEdit(currentIndex, { "start": 0, "end": 0, "fin": 0, "fout": 0 });
	EditWave.repaint();
	EditorPopup.repaint();
	Progress.repaint();

	if (state == PLAYING)
		startPlayback(getAbsolutePosition());
});
buttons["EditReset"].set("parentComponent", "EditorPopup");
buttons["EditReset"].setPosition(160, 350, 130, 32);

makeButton("EditClose", 0, 0, 100, 32, "", "Pechar", function()
{
	EditorPopup.set("visible", false);
});
buttons["EditClose"].set("parentComponent", "EditorPopup");
buttons["EditClose"].setPosition(640, 350, 100, 32);

// refresco do editor (cambio de pista, posición)
const var EditorTicker = Engine.createTimerObject();

EditorTicker.setTimerCallback(function()
{
	if (!EditorPopup.get("visible"))
		return;

	if (editorDirty)
	{
		editorDirty = false;
		EditorPopup.repaint();
	}

	EditWave.repaint();
});

// =====================================================================
// 7. Inicio
// =====================================================================

updateOptionButtons();

Volume.setValue(-6);
volumeGain = Engine.getGainFactorForDecibels(-6);
applyGain(0);

loadShortcuts();
loadMidiMap();
loadEdits();

setLanguage(langFile.isFile() ? langFile.loadAsString().trim() : "gl");
registerShortcuts();
MidiTicker.startTimer(20);

connectOsc(oscFile.isFile() ? parseInt(oscFile.loadAsString().trim()) : 9000);

// A última lista gárdase soa e recupérase ao abrir o programa
if (autoSaveFile.isFile())
	loadPlaylistFile(autoSaveFile, true);

if (playlist.length > 0)
	cueTrack(0);
else
	refreshAll();

Ticker.startTimer(TIMER_MS);
EditorTicker.startTimer(80);
