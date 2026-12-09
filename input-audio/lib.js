/*!
 * Input audio — Web Component nativo "input-audio"
 * Campo de texto con dictado por voz que inserta el texto en la posición del cursor.
 * Solicita el micrófono con getUserMedia antes de dictar (iframes con sandbox).
 * Con el atributo "auto-dictate" dicta al enfocar el campo y se detiene al salir.
 * Sin Shadow DOM · Sin dependencias · Sin acceso a datos de la app.
 */
(function () {
  "use strict";

  if (typeof window === "undefined" || typeof document === "undefined") return;
  if (typeof customElements === "undefined" || typeof HTMLElement === "undefined") return;
  if (customElements.get("input-audio")) return;

  var SVG_NS = "http://www.w3.org/2000/svg";
  var stylesReady = false;
  var fieldSeq = 0;

  var CSS_TEXT = [
    "input-audio{display:block}",
    "input-audio .ia-status:empty{display:none}",
    "input-audio .ia-mic.is-listening{animation:ia-mic-pulse 1.4s ease-in-out infinite}",
    "@keyframes ia-mic-pulse{0%,100%{box-shadow:0 0 0 0 rgba(220,53,69,.45)}50%{box-shadow:0 0 0 .35rem rgba(220,53,69,0)}}",
    "input-audio .ia-group{position:relative}",
    "input-audio .ia-rec{position:absolute;right:3.2rem;top:50%;transform:translateY(-50%);display:none;align-items:center;gap:.25rem;padding:.12rem .4rem;border-radius:1rem;background:#fff;color:#dc3545;font-size:.66rem;font-weight:700;letter-spacing:.04em;line-height:1;pointer-events:none;box-shadow:0 0 0 1px rgba(220,53,69,.28);z-index:2}",
    "input-audio.is-recording .ia-rec{display:inline-flex}",
    "input-audio.is-recording .ia-field{padding-right:6rem}",
    "input-audio .ia-rec-dot{width:.45rem;height:.45rem;border-radius:50%;background:#dc3545;animation:ia-rec-blink 1s ease-in-out infinite}",
    "@keyframes ia-rec-blink{0%,100%{opacity:1}50%{opacity:.2}}",
    "@media (prefers-reduced-motion: reduce){input-audio .ia-mic.is-listening{animation:none}input-audio .ia-rec-dot{animation:none}}"
  ].join("\n");

  function ensureStyles() {
    if (stylesReady) return;
    stylesReady = true;
    if (document.getElementById("ia-input-audio-styles")) return;
    var style = document.createElement("style");
    style.id = "ia-input-audio-styles";
    style.textContent = CSS_TEXT;
    (document.head || document.documentElement).appendChild(style);
  }

  function createIcon(kind) {
    var svg = document.createElementNS(SVG_NS, "svg");
    svg.setAttribute("viewBox", "0 0 16 16");
    svg.setAttribute("width", "1em");
    svg.setAttribute("height", "1em");
    svg.setAttribute("fill", "currentColor");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");

    if (kind === "stop") {
      var square = document.createElementNS(SVG_NS, "path");
      square.setAttribute("d", "M4 4h8v8H4z");
      svg.appendChild(square);
      return svg;
    }

    var capsule = document.createElementNS(SVG_NS, "path");
    capsule.setAttribute("d", "M5 3a3 3 0 0 1 6 0v5a3 3 0 0 1-6 0z");
    var stand = document.createElementNS(SVG_NS, "path");
    stand.setAttribute("d", "M3.5 6.5A.5.5 0 0 1 4 7v1a4 4 0 0 0 8 0V7a.5.5 0 0 1 1 0v1a5 5 0 0 1-4.5 4.975V15h3a.5.5 0 0 1 0 1h-7a.5.5 0 0 1 0-1h3v-2.025A5 5 0 0 1 3 8V7a.5.5 0 0 1 .5-.5");
    svg.appendChild(capsule);
    svg.appendChild(stand);
    return svg;
  }

  class InputAudio extends HTMLElement {
    static get observedAttributes() {
      return ["value", "placeholder", "label", "lang", "disabled", "readonly", "multiline", "rows"];
    }

    constructor() {
      super();
      this._built = false;
      this._field = null;
      this._group = null;
      this._micBtn = null;
      this._statusEl = null;
      this._labelEl = null;
      this._recEl = null;
      this._value = "";
      this._valueSet = false;
      this._caret = 0;
      this._listening = false;
      this._pending = false;
      this._stopReason = null;
      this._startToken = 0;
      this._recognition = null;
      this._statusTone = "info";
      this._supported = !!(window.SpeechRecognition || window.webkitSpeechRecognition);

      this._onMicClick = this._onMicClick.bind(this);
      this._onMicMouseDown = this._onMicMouseDown.bind(this);
      this._onFieldInput = this._onFieldInput.bind(this);
      this._onFieldChange = this._onFieldChange.bind(this);
      this._onCaretActivity = this._onCaretActivity.bind(this);
      this._onFieldBlur = this._onFieldBlur.bind(this);
      this._onFieldFocus = this._onFieldFocus.bind(this);
    }

    connectedCallback() {
      ensureStyles();
      if (!this._built) this._build();
      this._syncLabel();
      this._applyFieldAttributes();
      this._updateMicState();
    }

    disconnectedCallback() {
      this.stop("detach");
    }

    attributeChangedCallback(name, oldValue, newValue) {
      if (oldValue === newValue) return;
      if (!this._built) return;

      if (name === "multiline") {
        this._rebuildField();
        return;
      }
      if (name === "rows") {
        if (this._field && this._field.tagName === "TEXTAREA") {
          this._field.rows = this._rowsValue();
        }
        return;
      }
      if (name === "value") {
        var text = newValue == null ? "" : String(newValue);
        if (this._field.value !== text) {
          this._field.value = text;
          this._value = text;
          this._caret = text.length;
        }
        return;
      }
      if (name === "label") {
        this._syncLabel();
        return;
      }
      if (name === "lang") {
        return;
      }
      if (name === "disabled" || name === "readonly") {
        this._applyFieldAttributes();
        if (newValue !== null && (this._listening || this._pending)) {
          this.stop(name);
        }
        this._updateMicAvailability();
        return;
      }
      if (name === "placeholder") {
        this._applyFieldAttributes();
      }
    }

    /* ------------------------- API pública ------------------------- */

    get value() {
      return this._value;
    }

    set value(next) {
      var text = next == null ? "" : String(next);
      this._value = text;
      this._valueSet = true;
      if (this._field) {
        this._field.value = text;
        this._caret = text.length;
        if (document.activeElement === this._field) {
          try {
            this._field.setSelectionRange(this._caret, this._caret);
          } catch (err) {
            /* sin selección disponible */
          }
        }
      }
    }

    get listening() {
      return this._listening;
    }

    get supported() {
      return this._supported;
    }

    get input() {
      return this._field;
    }

    focus(options) {
      if (this._field && typeof this._field.focus === "function") {
        try {
          this._field.focus(options);
        } catch (err) {
          this._field.focus();
        }
        return;
      }
      HTMLElement.prototype.focus.call(this, options);
    }

    start() {
      if (this._listening || this._pending) return true;

      if (this.hasAttribute("disabled") || this.hasAttribute("readonly")) {
        this._fail("blocked", "El campo está deshabilitado o es de solo lectura.");
        return false;
      }
      if (window.isSecureContext === false) {
        this._fail("insecure-context", "El dictado requiere HTTPS o localhost.");
        return false;
      }

      var Ctor = window.SpeechRecognition || window.webkitSpeechRecognition;
      if (!Ctor) {
        this._fail("not-supported", "Este navegador no permite dictado por voz. Prueba con Chrome, Edge o Safari.");
        return false;
      }

      this._saveCaret();
      this._pending = true;
      this._stopReason = null;
      this._setStatus("Solicitando micrófono…", "info");
      this._updateMicState();

      var self = this;
      var token = ++this._startToken;

      // En iframes con sandbox el reconocimiento no puede pedir el micrófono
      // por su cuenta. Se solicita primero con getUserMedia y se suelta la
      // pista; después se inicia el dictado.
      this._requestMicPermission().then(function (allowed) {
        if (token !== self._startToken) return;
        if (!allowed) {
          self._pending = false;
          self._updateMicState();
          return;
        }
        self._startRecognition(Ctor);
      });

      return true;
    }

    _requestMicPermission() {
      var devices = null;
      try { devices = navigator.mediaDevices; } catch (err) { devices = null; }
      if (!devices || typeof devices.getUserMedia !== "function") return Promise.resolve(true);

      var self = this;
      var request;
      try {
        request = devices.getUserMedia({ audio: true });
      } catch (err) {
        self._failMicrophone(err);
        return Promise.resolve(false);
      }

      return Promise.resolve(request).then(function (stream) {
        try {
          var tracks = stream && typeof stream.getTracks === "function" ? stream.getTracks() : [];
          tracks.forEach(function (track) {
            try { track.stop(); } catch (err) { /* pista ya cerrada */ }
          });
        } catch (err) { /* sin pistas que cerrar */ }
        return true;
      }).catch(function (err) {
        self._failMicrophone(err);
        return false;
      });
    }

    _failMicrophone(err) {
      var name = err && err.name ? String(err.name) : "";
      var message;
      if (name === "NotAllowedError" || name === "PermissionDeniedError") {
        message = "Permiso de micrófono denegado. Habilítalo para este sitio y vuelve a intentarlo.";
      } else if (name === "NotFoundError" || name === "DevicesNotFoundError") {
        message = "No se encontró un micrófono disponible.";
      } else if (name === "NotReadableError" || name === "TrackStartError") {
        message = "El micrófono está en uso por otra aplicación.";
      } else if (name === "SecurityError") {
        message = "El navegador bloqueó el micrófono. La app debe abrirse por HTTPS y el iframe debe permitir microphone.";
      } else {
        message = "No se pudo acceder al micrófono. Revisa el permiso del navegador.";
      }
      this._fail("not-allowed", message);
    }

    _startRecognition(Ctor) {
      var recognition;
      try {
        recognition = new Ctor();
      } catch (err) {
        this._recognition = null;
        this._pending = false;
        this._updateMicState();
        this._fail("start-failed", "No se pudo iniciar el dictado por voz.");
        return;
      }

      recognition.lang = this._resolveLang();
      recognition.continuous = true;
      recognition.interimResults = true;
      recognition.maxAlternatives = 1;

      this._recognition = recognition;

      var self = this;

      recognition.addEventListener("start", function () {
        if (self._recognition !== recognition) return;
        self._pending = false;
        self._listening = true;
        self._setStatus(self.hasAttribute("auto-dictate")
          ? "Grabando… se detiene al salir del campo."
          : "Escuchando… vuelve a pulsar el micrófono para detener.", "info");
        self._updateMicState();
        self._emit("dictationstart", { lang: recognition.lang });
        self._focusOwnedControl();
      });

      recognition.addEventListener("result", function (event) {
        if (self._recognition !== recognition) return;
        var finalText = "";
        var interimText = "";
        var hasFinal = false;

        for (var i = event.resultIndex; i < event.results.length; i++) {
          var result = event.results[i];
          if (!result || !result[0]) continue;
          var chunk = result[0].transcript || "";
          if (result.isFinal) {
            finalText += chunk;
            hasFinal = true;
          } else {
            interimText += chunk;
          }
        }

        if (hasFinal) {
          var clean = self._normalize(finalText);
          if (clean) self._insertAtCaret(clean, "dictation");
        }

        if (self._listening) {
          var preview = self._normalize(interimText);
          self._setStatus(preview ? preview : "Escuchando…", "info");
        }

        self._emit("dictationresult", {
          transcript: finalText || interimText,
          isFinal: hasFinal,
          value: self._value
        });
      });

      recognition.addEventListener("error", function (event) {
        if (self._recognition !== recognition) return;
        var code = event.error || "error";
        if (code === "aborted") {
          if (!self._stopReason) self._stopReason = "aborted";
          return;
        }
        var message = self._messageForError(code);
        self._setStatus(message, "error");
        self._emit("dictationerror", { code: code, message: message });
      });

      recognition.addEventListener("end", function () {
        if (self._recognition !== recognition) return;
        var wasActive = self._listening || self._pending;
        self._recognition = null;
        self._pending = false;
        self._listening = false;
        self._updateMicState();
        if (self._statusTone !== "error") self._setStatus("", "info");
        if (wasActive) {
          self._emit("dictationend", { reason: self._stopReason || "end" });
        }
        self._stopReason = null;
      });

      try {
        recognition.start();
      } catch (err) {
        if (this._recognition === recognition) this._recognition = null;
        this._pending = false;
        this._updateMicState();
        this._fail("start-failed", "No se pudo iniciar el dictado por voz.");
      }
    }

    stop(reason) {
      this._stopReason = reason || "user";
      this._startToken++;
      var recognition = this._recognition;
      if (recognition) {
        try {
          recognition.stop();
        } catch (err) {
          try {
            recognition.abort();
          } catch (err2) {
            /* nada más que hacer */
          }
        }
        return this;
      }
      this._pending = false;
      this._listening = false;
      this._updateMicState();
      if (this._statusTone !== "error") this._setStatus("", "info");
      return this;
    }

    toggle() {
      if (this._listening || this._pending) this.stop("user");
      else this.start();
      return this;
    }

    /* ------------------------- Construcción ------------------------- */

    _build() {
      this.textContent = "";
      this._labelEl = null;

      this._group = document.createElement("div");
      this._group.className = "input-group ia-group";

      this._field = this._createField();
      this._field.id = "ia-field-" + (++fieldSeq);
      this._group.appendChild(this._field);

      this._recEl = document.createElement("span");
      this._recEl.className = "ia-rec";
      this._recEl.setAttribute("aria-hidden", "true");
      var recDot = document.createElement("span");
      recDot.className = "ia-rec-dot";
      this._recEl.appendChild(recDot);
      this._recEl.appendChild(document.createTextNode("REC"));
      this._group.appendChild(this._recEl);

      this._micBtn = document.createElement("button");
      this._micBtn.type = "button";
      this._micBtn.className = "btn btn-outline-secondary ia-mic";
      this._micBtn.setAttribute("aria-pressed", "false");
      this._micBtn.addEventListener("click", this._onMicClick);
      this._micBtn.addEventListener("mousedown", this._onMicMouseDown);
      this._group.appendChild(this._micBtn);

      this.appendChild(this._group);

      this._statusEl = document.createElement("div");
      this._statusEl.className = "ia-status form-text text-muted";
      this._statusEl.setAttribute("role", "status");
      this._statusEl.setAttribute("aria-live", "polite");
      this.appendChild(this._statusEl);

      this._wireField(this._field);
      this._built = true;

      this._syncLabel();
      this._applyFieldAttributes();
      this._applyInitialValue();
      this._updateMicState();
    }

    _createField() {
      var multiline = this.hasAttribute("multiline");
      var field = document.createElement(multiline ? "textarea" : "input");
      if (multiline) {
        field.rows = this._rowsValue();
      } else {
        field.setAttribute("type", "text");
      }
      field.className = "form-control ia-field";
      return field;
    }

    _rowsValue() {
      var raw = parseInt(this.getAttribute("rows"), 10);
      if (!raw || raw < 1) return 3;
      return Math.min(raw, 20);
    }

    _wireField(field) {
      field.addEventListener("input", this._onFieldInput);
      field.addEventListener("change", this._onFieldChange);
      field.addEventListener("keyup", this._onCaretActivity);
      field.addEventListener("mouseup", this._onCaretActivity);
      field.addEventListener("select", this._onCaretActivity);
      field.addEventListener("focus", this._onFieldFocus);
      field.addEventListener("focusout", this._onFieldBlur);
    }

    _unwireField(field) {
      field.removeEventListener("input", this._onFieldInput);
      field.removeEventListener("change", this._onFieldChange);
      field.removeEventListener("keyup", this._onCaretActivity);
      field.removeEventListener("mouseup", this._onCaretActivity);
      field.removeEventListener("select", this._onCaretActivity);
      field.removeEventListener("focus", this._onFieldFocus);
      field.removeEventListener("focusout", this._onFieldBlur);
    }

    _rebuildField() {
      if (!this._built) return;
      var old = this._field;
      var value = old.value;
      var caret = old.selectionStart != null ? old.selectionStart : this._caret;
      var focused = document.activeElement === old;

      this._unwireField(old);
      var field = this._createField();
      field.id = old.id;
      field.value = value;
      this._group.replaceChild(field, old);
      this._field = field;
      this._wireField(field);
      this._applyFieldAttributes();

      this._value = value;
      this._caret = Math.min(caret, value.length);

      if (focused) {
        try {
          field.focus();
          field.setSelectionRange(this._caret, this._caret);
        } catch (err) {
          /* sin selección disponible */
        }
      }
      this._updateMicState();
    }

    _applyInitialValue() {
      var initial = this._valueSet
        ? this._value
        : (this.hasAttribute("value") ? this.getAttribute("value") : "");
      this._value = initial == null ? "" : String(initial);
      this._field.value = this._value;
      this._caret = this._value.length;
    }

    _applyFieldAttributes() {
      if (!this._field) return;
      var placeholder = this.getAttribute("placeholder");
      if (placeholder == null) this._field.removeAttribute("placeholder");
      else this._field.setAttribute("placeholder", placeholder);

      this._field.disabled = this.hasAttribute("disabled");
      this._field.readOnly = this.hasAttribute("readonly");
    }

    _syncLabel() {
      if (!this._built) return;
      var text = this.getAttribute("label");
      if (text == null || text === "") {
        if (this._labelEl) {
          this._labelEl.remove();
          this._labelEl = null;
        }
        return;
      }
      if (!this._labelEl) {
        this._labelEl = document.createElement("label");
        this._labelEl.className = "form-label";
        this.insertBefore(this._labelEl, this.firstChild);
      }
      this._labelEl.textContent = text;
      this._labelEl.setAttribute("for", this._field.id);
    }

    /* ------------------------- Micrófono ------------------------- */

    _onMicMouseDown(event) {
      if (document.activeElement === this._field) event.preventDefault();
    }

    _onMicClick() {
      if (this._listening || this._pending) this.stop("user");
      else this.start();
    }

    _focusOwnedControl() {
      var active = document.activeElement;
      if (active === this._micBtn || active === this) {
        try {
          this._field.focus();
          this._field.setSelectionRange(this._caret, this._caret);
        } catch (err) {
          /* sin selección disponible */
        }
      }
    }

    _resolveLang() {
      return this.getAttribute("lang") ||
        (this._field && this._field.getAttribute("lang")) ||
        document.documentElement.getAttribute("lang") ||
        navigator.language ||
        "es-ES";
    }

    _updateMicState() {
      if (!this._micBtn) return;
      var active = this._listening || this._pending;
      this.classList.toggle("is-recording", this._listening);
      this._micBtn.classList.toggle("is-listening", active);
      this._micBtn.classList.toggle("btn-danger", active);
      this._micBtn.classList.toggle("btn-outline-secondary", !active);
      this._micBtn.setAttribute("aria-pressed", active ? "true" : "false");
      this._renderMicIcon(active);
      this._updateMicAvailability();
    }

    _updateMicAvailability() {
      if (!this._micBtn) return;
      var blocked = this.hasAttribute("disabled") || this.hasAttribute("readonly");
      this._micBtn.disabled = blocked || !this._supported;

      var label;
      if (!this._supported) label = "Dictado no disponible en este navegador";
      else if (blocked) label = "Dictado desactivado";
      else if (this._listening || this._pending) label = "Detener dictado";
      else label = "Iniciar dictado por voz";

      this._micBtn.setAttribute("aria-label", label);
      this._micBtn.setAttribute("title", label);
    }

    _renderMicIcon(active) {
      if (!this._micBtn) return;
      while (this._micBtn.firstChild) this._micBtn.removeChild(this._micBtn.firstChild);
      this._micBtn.appendChild(createIcon(active ? "stop" : "mic"));
    }

    /* ------------------------- Texto y cursor ------------------------- */

    _onFieldInput(event) {
      event.stopPropagation();
      this._value = this._field.value;
      this._saveCaret();
      this._emit("input", { value: this._value, source: "user" });
    }

    _onFieldChange(event) {
      event.stopPropagation();
      this._value = this._field.value;
      this._emit("change", { value: this._value, source: "user" });
    }

    _onCaretActivity() {
      this._saveCaret();
    }

    _onFieldFocus() {
      if (!this.hasAttribute("auto-dictate")) return;
      if (!this._supported) return;
      if (this._listening || this._pending) return;
      this.start();
    }

    _onFieldBlur() {
      this._saveCaret();
      if (this.hasAttribute("auto-dictate") && (this._listening || this._pending)) {
        this.classList.remove("is-recording");
        this.stop("blur");
      }
    }

    _saveCaret() {
      if (!this._field) return;
      if (document.activeElement === this._field && this._field.selectionStart != null) {
        this._caret = this._field.selectionStart;
      }
    }

    _normalize(text) {
      return String(text == null ? "" : text).replace(/\s+/g, " ").trim();
    }

    _insertAtCaret(text, source) {
      var field = this._field;
      if (!field) return;

      var piece = this._normalize(text);
      if (!piece) return;

      var current = field.value;
      var max = current.length;
      var start = field.selectionStart;
      var end = field.selectionEnd;
      var focused = document.activeElement === field;

      if (!focused || start == null || end == null) {
        start = Math.min(this._caret, max);
        end = start;
      }
      start = Math.max(0, Math.min(start, max));
      end = Math.max(start, Math.min(end, max));

      var before = start > 0 ? current.charAt(start - 1) : "";
      var after = current.charAt(end);

      if (before && !/\s/.test(before) && before !== "(" && before !== "[" && before !== "¿" && before !== "¡") {
        if (!/^[.,;:!?)…%]/.test(piece)) piece = " " + piece;
      }
      if (after && !/\s/.test(after) && !/[.,;:!?)…%]/.test(after) && !/[.,;:!?)…%]$/.test(piece)) {
        piece = piece + " ";
      }

      if (typeof field.setRangeText === "function") {
        field.setRangeText(piece, start, end, "end");
      } else {
        field.value = current.slice(0, start) + piece + current.slice(end);
        try {
          field.setSelectionRange(start + piece.length, start + piece.length);
        } catch (err) {
          /* sin selección disponible */
        }
      }

      var caret = field.selectionStart;
      this._caret = caret == null ? start + piece.length : caret;
      this._value = field.value;

      this._emit("input", { value: this._value, source: source || "dictation" });
      this._emit("change", {
        value: this._value,
        source: source || "dictation",
        transcript: piece.trim()
      });
    }

    /* ------------------------- Utilidades ------------------------- */

    _emit(name, detail) {
      this.dispatchEvent(new CustomEvent(name, { detail: detail, bubbles: true }));
    }

    _setStatus(text, tone) {
      if (!this._statusEl) return;
      this._statusTone = tone || "info";
      this._statusEl.textContent = text == null ? "" : String(text);
      this._statusEl.classList.toggle("text-danger", this._statusTone === "error");
      this._statusEl.classList.toggle("text-muted", this._statusTone !== "error");
    }

    _fail(code, message) {
      this._setStatus(message, "error");
      this._emit("dictationerror", { code: code, message: message });
    }

    _messageForError(code) {
      switch (code) {
        case "not-allowed":
        case "service-not-allowed":
          return "Permiso de micrófono denegado. Habilítalo en el navegador.";
        case "audio-capture":
          return "No se encontró un micrófono disponible.";
        case "network":
          return "El servicio de dictado no está disponible (error de red).";
        case "no-speech":
          return "No se detectó voz. Inténtalo de nuevo.";
        case "language-not-supported":
          return "El idioma configurado no es compatible con el dictado.";
        case "bad-grammar":
          return "No se pudo interpretar el dictado.";
        default:
          return "El dictado se detuvo por un error (" + code + ").";
      }
    }
  }

  // La librería ya solicita el micrófono antes de iniciar el dictado.
  InputAudio.prototype.micPermissionHandled = true;
  InputAudio.prototype.focusDictationHandled = true;

  customElements.define("input-audio", InputAudio);
})();