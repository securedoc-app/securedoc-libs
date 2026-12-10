/* VoxField 1.0 — dictado por voz para controles de formulario.
 * Un solo archivo, sin build, sin imports y sin dependencias externas.
 * Expone únicamente window.VoxField.
 *
 * Atributos: dictated (manual), dictatedon (automático), dictated-lang.
 * Comandos de voz: borrar, siguiente, anterior.
 * Tipos: text, search, textarea, number, tel, email, date, month, time,
 * color y select de una sola opción.
 */
(function () {
  "use strict";

  const VERSION = "1.0.0";
  const ALLOWED = new Set([
    "text",
    "search",
    "number",
    "tel",
    "email",
    "date",
    "month",
    "time",
    "color",
    "textarea",
    "select",
  ]);
  const EXCLUDED = new Set([
    "password",
    "hidden",
    "file",
    "submit",
    "reset",
    "button",
    "image",
    "range",
    "checkbox",
    "radio",
    "chklist",
    "url",
  ]);
  const controls = new Map();
  let activeSession = null;
  let sessionId = 0;
  let statusId = 0;

  const Recognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;

  const STYLES = `/* VoxField 1.0 — estilos incluidos. */
.voxfield {
  display: block;
  position: relative;
  width: 100%;
  vertical-align: top;
}

.voxfield > input,
.voxfield > textarea,
.voxfield > select {
  width: 100%;
  min-width: 0;
  padding-right: 44px !important;
}

/* Deja espacio para el micrófono y para el icono nativo del control. */
.voxfield[data-voxfield-type="date"] > input,
.voxfield[data-voxfield-type="month"] > input,
.voxfield[data-voxfield-type="time"] > input,
.voxfield[data-voxfield-type="select"] > select {
  padding-right: 72px !important;
}

.voxfield > input[type="number"]::-webkit-inner-spin-button,
.voxfield > input[type="number"]::-webkit-outer-spin-button {
  -webkit-appearance: none;
  margin: 0;
}

.voxfield > input[type="search"]::-webkit-search-cancel-button {
  -webkit-appearance: none;
}

.voxfield-mic {
  position: absolute;
  top: 50%;
  right: 10px;
  z-index: 2;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 30px;
  height: 30px;
  padding: 0;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: #4b5c5e;
  cursor: pointer;
  transform: translateY(-50%);
}

.voxfield[data-voxfield-type="textarea"] .voxfield-mic {
  top: 10px;
  transform: none;
}

.voxfield[data-voxfield-type="date"] .voxfield-mic,
.voxfield[data-voxfield-type="month"] .voxfield-mic,
.voxfield[data-voxfield-type="time"] .voxfield-mic,
.voxfield[data-voxfield-type="select"] .voxfield-mic {
  right: 34px;
}

.voxfield[data-voxfield-type="color"] {
  width: 140px;
  max-width: 100%;
}

.voxfield[data-voxfield-mode="auto"] .voxfield-mic {
  color: rgb(85, 205, 95);
}

.voxfield[data-voxfield-mode="manual"] .voxfield-mic {
  color: #4b5c5e;
}

.voxfield .voxfield-mic[aria-pressed="true"] {
  color: #d32f2f;
}

.voxfield[data-voxfield-mode="auto"] .voxfield-mic:hover:not(:disabled) {
  background: #f0fbf2;
  color: rgb(62, 174, 73);
}

.voxfield[data-voxfield-mode="manual"] .voxfield-mic:hover:not(:disabled) {
  background: #f2f5f4;
  color: #2f3f41;
}

.voxfield .voxfield-mic[aria-pressed="true"]:hover:not(:disabled) {
  background: #fff0f0;
  color: #b71c1c;
}

.voxfield-mic:focus-visible {
  outline: 2px solid #0b6b6244;
  outline-offset: 2px;
}

.voxfield-mic:disabled {
  opacity: 0.45;
  cursor: not-allowed;
}

.voxfield-mic svg {
  display: block;
  width: 16px;
  height: 16px;
  fill: none;
  stroke: currentColor;
  stroke-width: 2;
  stroke-linecap: round;
  stroke-linejoin: round;
  pointer-events: none;
}

.voxfield-status {
  position: absolute;
  top: calc(100% + 5px);
  right: 0;
  left: auto;
  z-index: 30;
  width: min(360px, calc(100vw - 44px));
  padding: 5px 9px;
  border: 1px solid #c8d5d0;
  border-radius: 6px;
  background: #f2faf7;
  color: #0b4f49;
  box-shadow: 0 5px 14px rgba(17, 35, 38, 0.14);
  font: 11px/1.3 system-ui, sans-serif;
  font-weight: 500;
  text-align: right;
  pointer-events: none;
}

.voxfield-status[hidden] {
  display: none;
}

.voxfield[data-voxfield-state="starting"] .voxfield-status,
.voxfield[data-voxfield-state="listening"] .voxfield-status {
  border-color: #a9d3c8;
  background: #eef9f5;
  color: #0b5f57;
}

.voxfield[data-voxfield-state="applied"] .voxfield-status {
  border-color: #b9ddc3;
  background: #f0faf3;
  color: #1d6b35;
}

.voxfield[data-voxfield-state="error"] .voxfield-status {
  border-color: #e5b3c0;
  background: #fff4f7;
  color: #8f2d25;
}

.voxfield[data-voxfield-state="listening"] .voxfield-mic,
.voxfield[data-voxfield-state="starting"] .voxfield-mic {
  box-shadow: 0 0 0 4px rgba(211, 47, 47, 0.1);
}

/* Expresiones aritméticas en campos numéricos */
.voxfield > input.voxfield-expr-valid {
  background-color: #e8f7e9 !important;
  border-color: #86c995 !important;
}

.voxfield > input.voxfield-expr-pending {
  background-color: #fff7cc !important;
  border-color: #d8bd55 !important;
}

.voxfield > input.voxfield-expr-invalid {
  background-color: #ffd9e2 !important;
  border-color: #d06a84 !important;
}
`;
  let stylesReady = false;

  function injectStyles() {
    if (stylesReady) return;
    stylesReady = true;
    const style = document.createElement("style");
    style.setAttribute("data-voxfield-styles", "");
    style.textContent = STYLES;
    (document.head || document.documentElement).append(style);
  }

  const clean = (value) =>
    String(value == null ? "" : value)
      .toLowerCase()
      .normalize("NFD")
      .replace(/[\u0300-\u036f]/g, "")
      .replace(/\s+/g, " ")
      .trim();

  const baseLang = (value) =>
    String(value || "")
      .toLowerCase()
      .split(/[-_]/)[0];
  const trimPunctuation = (value) =>
    String(value)
      .replace(/^[.,;:!?¡¿]+|[.,;:!?¡¿]+$/g, "")
      .trim();
  const typeOf = (el) => {
    if (el.tagName === "TEXTAREA") return "textarea";
    if (el.tagName === "SELECT") return el.multiple ? "select-multiple" : "select";
    return el.type || "text";
  };

  function languageOf(el) {
    return el.getAttribute("dictated-lang") || navigator.language || "es";
  }

  function createMicIcon() {
    const ns = "http://www.w3.org/2000/svg";
    const svg = document.createElementNS(ns, "svg");
    svg.setAttribute("viewBox", "0 0 24 24");
    svg.setAttribute("aria-hidden", "true");
    svg.setAttribute("focusable", "false");
    const capsule = document.createElementNS(ns, "rect");
    capsule.setAttribute("x", "9");
    capsule.setAttribute("y", "2");
    capsule.setAttribute("width", "6");
    capsule.setAttribute("height", "11");
    capsule.setAttribute("rx", "3");
    const arc = document.createElementNS(ns, "path");
    arc.setAttribute("d", "M5 10a7 7 0 0 0 14 0");
    const stem = document.createElementNS(ns, "line");
    stem.setAttribute("x1", "12");
    stem.setAttribute("y1", "17");
    stem.setAttribute("x2", "12");
    stem.setAttribute("y2", "21");
    const base = document.createElementNS(ns, "line");
    base.setAttribute("x1", "8");
    base.setAttribute("y1", "21");
    base.setAttribute("x2", "16");
    base.setAttribute("y2", "21");
    svg.append(capsule, arc, stem, base);
    return svg;
  }

  function focusNext(el) {
    const nodes = Array.from(
      document.querySelectorAll(
        "input, textarea, select, button, a[href], [tabindex]",
      ),
    ).filter((node) => {
      if (node === el) return true;
      if (node.disabled || node.tabIndex < 0) return false;
      if (node.classList.contains("voxfield-mic")) return false;
      if (node.type === "hidden") return false;
      return node.getClientRects().length > 0;
    });
    const index = nodes.indexOf(el);
    if (index >= 0 && nodes[index + 1]) nodes[index + 1].focus();
  }

  /* ------------------------------------------------------------------ */
  /* Números hablados (español e inglés)                                 */
  /* ------------------------------------------------------------------ */

  const ES_UNITS = {
    cero: 0,
    uno: 1,
    un: 1,
    una: 1,
    dos: 2,
    tres: 3,
    cuatro: 4,
    cinco: 5,
    seis: 6,
    siete: 7,
    ocho: 8,
    nueve: 9,
    diez: 10,
    once: 11,
    doce: 12,
    trece: 13,
    catorce: 14,
    quince: 15,
    dieciseis: 16,
    diecisiete: 17,
    dieciocho: 18,
    diecinueve: 19,
    veintiuno: 21,
    veintiun: 21,
    veintidos: 22,
    veintitres: 23,
    veinticuatro: 24,
    veinticinco: 25,
    veintiseis: 26,
    veintisiete: 27,
    veintiocho: 28,
    veintinueve: 29,
  };
  const ES_TENS = {
    veinte: 20,
    treinta: 30,
    cuarenta: 40,
    cincuenta: 50,
    sesenta: 60,
    setenta: 70,
    ochenta: 80,
    noventa: 90,
  };
  const ES_HUNDREDS = {
    cien: 100,
    ciento: 100,
    doscientos: 200,
    trescientos: 300,
    cuatrocientos: 400,
    quinientos: 500,
    seiscientos: 600,
    setecientos: 700,
    ochocientos: 800,
    novecientos: 900,
  };

  function esSmall(tokens, i) {
    const token = tokens[i];
    if (token === undefined) return null;
    if (ES_UNITS[token] !== undefined) {
      return { value: ES_UNITS[token], next: i + 1 };
    }
    if (ES_TENS[token] !== undefined) {
      let value = ES_TENS[token];
      let next = i + 1;
      if (
        tokens[next] === "y" &&
        ES_UNITS[tokens[next + 1]] !== undefined &&
        ES_UNITS[tokens[next + 1]] < 10
      ) {
        value += ES_UNITS[tokens[next + 1]];
        next += 2;
      }
      return { value, next };
    }
    return null;
  }

  function esUnder1000(tokens, i) {
    const token = tokens[i];
    if (ES_HUNDREDS[token] !== undefined) {
      if (token === "cien") return { value: 100, next: i + 1 };
      let value = ES_HUNDREDS[token];
      let next = i + 1;
      if (tokens[next] === "y") next += 1;
      const rest = esSmall(tokens, next);
      if (rest) {
        value += rest.value;
        next = rest.next;
      }
      return { value, next };
    }
    return esSmall(tokens, i);
  }

  function esCardinalAt(tokens, i) {
    let total = 0;
    let next = i;
    const group = esUnder1000(tokens, i);
    if (group) {
      total = group.value;
      next = group.next;
    } else if (tokens[i] !== "mil") {
      return null;
    } else {
      total = 1;
    }
    if (tokens[next] === "mil") {
      total *= 1000;
      next += 1;
      const rest = esUnder1000(tokens, next);
      if (rest) {
        total += rest.value;
        next = rest.next;
      }
    }
    return { value: total, next };
  }

  const EN_UNITS = {
    zero: 0,
    one: 1,
    two: 2,
    three: 3,
    four: 4,
    five: 5,
    six: 6,
    seven: 7,
    eight: 8,
    nine: 9,
    ten: 10,
    eleven: 11,
    twelve: 12,
    thirteen: 13,
    fourteen: 14,
    fifteen: 15,
    sixteen: 16,
    seventeen: 17,
    eighteen: 18,
    nineteen: 19,
  };
  const EN_TENS = {
    twenty: 20,
    thirty: 30,
    forty: 40,
    fifty: 50,
    sixty: 60,
    seventy: 70,
    eighty: 80,
    ninety: 90,
  };

  function enSmall(tokens, i) {
    const token = tokens[i];
    if (token === undefined) return null;
    if (EN_UNITS[token] !== undefined) {
      return { value: EN_UNITS[token], next: i + 1 };
    }
    if (EN_TENS[token] !== undefined) {
      let value = EN_TENS[token];
      let next = i + 1;
      if (EN_UNITS[tokens[next]] !== undefined && EN_UNITS[tokens[next]] < 10) {
        value += EN_UNITS[tokens[next]];
        next += 1;
      }
      return { value, next };
    }
    return null;
  }

  function enUnder1000(tokens, i) {
    let value;
    let next;
    if (
      tokens[i] === "a" &&
      (tokens[i + 1] === "hundred" || tokens[i + 1] === "thousand")
    ) {
      value = 1;
      next = i + 1;
    } else {
      const small = enSmall(tokens, i);
      if (!small) return null;
      value = small.value;
      next = small.next;
    }
    if (tokens[next] === "hundred") {
      if (value < 1 || value > 9) return null;
      value *= 100;
      next += 1;
      if (tokens[next] === "and") next += 1;
      const rest = enSmall(tokens, next);
      if (rest) {
        value += rest.value;
        next = rest.next;
      }
    }
    return { value, next };
  }

  function enCardinalAt(tokens, i) {
    let total = 0;
    let next = i;
    const group = enUnder1000(tokens, i);
    if (group) {
      total = group.value;
      next = group.next;
    } else if (tokens[i] !== "thousand") {
      return null;
    } else {
      total = 1;
    }
    if (tokens[next] === "thousand") {
      total *= 1000;
      next += 1;
      const rest = enUnder1000(tokens, next);
      if (rest) {
        total += rest.value;
        next = rest.next;
      }
    }
    return { value: total, next };
  }

  function cardinalAt(tokens, i, lang) {
    if (lang === "es") return esCardinalAt(tokens, i);
    if (lang === "en") return enCardinalAt(tokens, i);
    return null;
  }

  const DECIMAL_WORDS = new Set(["coma", "punto", "point"]);
  const DIGIT_WORDS = {
    es: [
      "cero",
      "uno",
      "dos",
      "tres",
      "cuatro",
      "cinco",
      "seis",
      "siete",
      "ocho",
      "nueve",
    ],
    en: [
      "zero",
      "one",
      "two",
      "three",
      "four",
      "five",
      "six",
      "seven",
      "eight",
      "nine",
    ],
  };

  function parseNumberExact(text, lang) {
    let source = trimPunctuation(clean(text));
    if (!source) throw new Error("No hay una cifra.");
    let sign = 1;
    const negative = source.match(/^(menos|negative|minus)\s+/);
    if (negative) {
      sign = -1;
      source = source.slice(negative[0].length);
    }
    if (/^[+-]?\d+(?:[.,]\d+)?$/.test(source)) {
      return sign * Number(source.replace(",", "."));
    }
    if (lang !== "es" && lang !== "en") {
      throw new Error(
        "Para palabras, usa español o inglés; también puedes dictar cifras.",
      );
    }
    const tokens = source.split(/\s+/);
    let decimalIndex = -1;
    for (let i = 0; i < tokens.length; i++) {
      if (DECIMAL_WORDS.has(tokens[i])) {
        if (decimalIndex >= 0)
          throw new Error("Hay más de un separador decimal.");
        decimalIndex = i;
      }
    }

    function integerFrom(parts) {
      if (!parts.length) throw new Error("Falta la parte entera.");
      const parsed = cardinalAt(parts, 0, lang);
      if (!parsed || parsed.next !== parts.length) {
        throw new Error("No se reconoció un número completo.");
      }
      return parsed.value;
    }

    if (decimalIndex >= 0) {
      const integer = integerFrom(tokens.slice(0, decimalIndex));
      const fractionTokens = tokens.slice(decimalIndex + 1);
      if (!fractionTokens.length) throw new Error("Falta la parte decimal.");
      const digits = DIGIT_WORDS[lang];
      let fraction;
      if (fractionTokens.length === 1 && /^\d+$/.test(fractionTokens[0])) {
        fraction = fractionTokens[0];
      } else if (fractionTokens.every((token) => digits.includes(token))) {
        fraction = fractionTokens
          .map((token) => digits.indexOf(token))
          .join("");
      } else {
        fraction = String(integerFrom(fractionTokens));
      }
      const value = Number(String(integer) + "." + fraction);
      if (!Number.isFinite(value)) throw new Error("Número no válido.");
      return sign * value;
    }

    const value = integerFrom(tokens);
    if (!Number.isFinite(value)) throw new Error("Número no válido.");
    if (!Number.isSafeInteger(value))
      throw new Error("Cifra fuera de la precisión segura.");
    return sign * value;
  }

  const NUMBER_VOCAB = {
    es: new Set([
      ...Object.keys(ES_UNITS),
      ...Object.keys(ES_TENS),
      ...Object.keys(ES_HUNDREDS),
      "mil",
      "y",
      "menos",
      "negative",
      "minus",
      ...DECIMAL_WORDS,
    ]),
    en: new Set([
      ...Object.keys(EN_UNITS),
      ...Object.keys(EN_TENS),
      "hundred",
      "thousand",
      "and",
      "minus",
      "negative",
      ...DECIMAL_WORDS,
    ]),
  };
  const NUMBER_WEAK = new Set([
    "un",
    "una",
    "menos",
    "negative",
    "minus",
    "y",
    "and",
    "coma",
    "punto",
    "point",
  ]);
  const FILLERS = new Set([
    "mi",
    "mis",
    "el",
    "la",
    "los",
    "las",
    "un",
    "una",
    "unos",
    "unas",
    "es",
    "son",
    "correo",
    "email",
    "e-mail",
    "electronico",
    "telefono",
    "numero",
    "fecha",
    "hora",
    "color",
    "por",
    "favor",
    "para",
    "de",
    "del",
    "hola",
    "buenos",
    "dias",
    "gracias",
    "the",
    "is",
    "are",
    "my",
    "phone",
    "number",
    "date",
    "time",
    "please",
    "hello",
  ]);

  function isNumericToken(token, lang) {
    if (/^[+-]?\d+(?:[.,]\d+)?$/.test(token)) return true;
    return Boolean(NUMBER_VOCAB[lang] && NUMBER_VOCAB[lang].has(token));
  }

  function numericRuns(text, lang) {
    const tokens = clean(text)
      .split(/\s+/)
      .map(trimPunctuation)
      .filter(Boolean);
    const runs = [];
    let current = [];
    for (const token of tokens) {
      if (isNumericToken(token, lang)) current.push(token);
      else if (current.length) {
        runs.push(current);
        current = [];
      }
    }
    if (current.length) runs.push(current);
    return runs.filter((run) =>
      run.some(
        (token) =>
          /^[+-]?\d/.test(token) ||
          (NUMBER_VOCAB[lang] &&
            NUMBER_VOCAB[lang].has(token) &&
            !NUMBER_WEAK.has(token)),
      ),
    );
  }

  function parseNumberText(text, lang) {
    const code = baseLang(lang) || "es";
    const runs = numericRuns(text, code);
    for (const run of runs) {
      try {
        return parseNumberExact(run.join(" "), code);
      } catch {
        /* se intenta separar por conectores */
      }
      if (run.some((token) => token === "y" || token === "and")) {
        let part = [];
        for (const token of run) {
          if (token === "y" || token === "and") {
            if (part.length) {
              try {
                return parseNumberExact(part.join(" "), code);
              } catch {
                /* siguiente parte */
              }
              part = [];
            }
          } else {
            part.push(token);
          }
        }
        if (part.length) {
          try {
            return parseNumberExact(part.join(" "), code);
          } catch {
            /* sin número */
          }
        }
      }
    }
    throw new Error("No se encontró un número en lo dictado.");
  }

  /* ------------------------------------------------------------------ */
  /* Teléfono                                                            */
  /* ------------------------------------------------------------------ */

  function parsePhoneText(text, lang) {
    let source = clean(text);
    if (!source) throw new Error("Faltan cifras del teléfono.");
    {
      const words = source.split(/\s+/);
      while (words.length && FILLERS.has(words[0])) words.shift();
      source = words.join(" ");
    }
    if (!source) throw new Error("Faltan cifras del teléfono.");
    let plus = false;
    if (source.startsWith("+")) {
      plus = true;
      source = source.slice(1).trim();
    } else {
      const first = source.split(/\s+/)[0];
      if (["mas", "plus", "mais", "piu"].includes(first)) {
        plus = true;
        source = source.slice(first.length).trim();
      }
    }
    if (source.includes("+")) throw new Error("Solo se admite un + inicial.");
    source = source
      .replace(/\b(?:guion|dash|tiret|trattino|hifen)\b/g, " ")
      .replace(/[()[\],;:.\-]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    if (!source) throw new Error("Faltan cifras del teléfono.");

    const tokens = source.split(/\s+/);
    const blocks = [];
    const zeroWord = baseLang(lang) === "en" ? "zero" : "cero";
    const connector = baseLang(lang) === "en" ? "and" : "y";
    const forbidden = new Set([
      "por",
      "dividido",
      "dividir",
      "menos",
      "times",
      "divided",
      "minus",
      "entre",
      "partido",
      "percent",
      "porcento",
    ]);
    for (const token of tokens) {
      if (forbidden.has(token)) {
        throw new Error("Ese operador no pertenece a un teléfono.");
      }
    }
    const filtered = numericRuns(tokens.join(" "), baseLang(lang)).flat();
    if (!filtered.length)
      throw new Error("No se reconoció ningún bloque de cifras.");
    for (let i = 0; i < filtered.length; ) {
      const token = filtered[i];
      if (/^\d+$/.test(token)) {
        blocks.push(token);
        i += 1;
        continue;
      }
      // «noventa y cero»: el cero es un bloque, no se absorbe en 90.
      if (filtered[i + 1] === connector && filtered[i + 2] === zeroWord) {
        const tens = cardinalAt([token], 0, baseLang(lang));
        if (
          tens &&
          tens.value >= 10 &&
          tens.value < 100 &&
          tens.value % 10 === 0
        ) {
          blocks.push(String(tens.value));
          i += 1;
          continue;
        }
      }
      const number = cardinalAt(filtered, i, baseLang(lang));
      if (number) {
        blocks.push(String(number.value));
        i = number.next;
        continue;
      }
      if (/\d/.test(token))
        throw new Error("Bloque telefónico no reconocido: " + token + ".");
      i += 1; // palabra de conversación
    }
    if (!blocks.length)
      throw new Error("No se reconoció ningún bloque de cifras.");
    return (plus ? "+" : "") + blocks.join("");
  }

  /* ------------------------------------------------------------------ */
  /* Fecha, hora, correo y color                                         */
  /* ------------------------------------------------------------------ */

  const MONTHS = {
    es: [
      "enero",
      "febrero",
      "marzo",
      "abril",
      "mayo",
      "junio",
      "julio",
      "agosto",
      "septiembre",
      "octubre",
      "noviembre",
      "diciembre",
    ],
    en: [
      "january",
      "february",
      "march",
      "april",
      "may",
      "june",
      "july",
      "august",
      "september",
      "october",
      "november",
      "december",
    ],
  };

  const pad = (n) => String(n).padStart(2, "0");

  function isoDate(year, month, day, now = new Date()) {
    const date = new Date(year, month - 1, day, 12, 0, 0, 0);
    if (
      date.getFullYear() !== year ||
      date.getMonth() !== month - 1 ||
      date.getDate() !== day
    ) {
      throw new Error("Fecha inexistente.");
    }
    return `${year}-${pad(month)}-${pad(day)}`;
  }

  function parseDateText(text, type, lang) {
    const s = trimPunctuation(clean(text));
    const tokens = s.split(/\s+/).filter(Boolean);
    const now = new Date();
    const code = MONTHS[baseLang(lang)] ? baseLang(lang) : "es";
    const months = MONTHS[code];
    const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
    const relative = {
      es: { hoy: 0, manana: 1, ayer: -1 },
      en: { today: 0, tomorrow: 1, yesterday: -1 },
    }[code];
    const relativeToken = tokens.find((token) => relative[token] !== undefined);
    if (type === "date" && relativeToken !== undefined) {
      const date = new Date(today);
      date.setDate(date.getDate() + relative[relativeToken]);
      return `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;
    }
    const monthValue = s.match(/\b(\d{4})-(0[1-9]|1[0-2])\b/);
    if (type === "month" && monthValue)
      return `${monthValue[1]}-${monthValue[2]}`;
    const iso = s.match(/\b(\d{4})-(\d{2})-(\d{2})\b/);
    if (type === "date" && iso)
      return isoDate(Number(iso[1]), Number(iso[2]), Number(iso[3]));
    const numeric = s.match(/\b(\d{1,2})[/-](\d{1,2})[/-](\d{4})\b/);
    if (numeric) {
      const day = Number(numeric[1]);
      const month = Number(numeric[2]);
      const year = Number(numeric[3]);
      if (type === "month")
        return `${String(year).padStart(4, "0")}-${pad(month)}`;
      return isoDate(year, month, day);
    }
    const monthIndex = months.findIndex((month) => tokens.includes(month));
    if (monthIndex >= 0) {
      const yearToken = tokens.find((token) => /^\d{4}$/.test(token));
      const year = yearToken ? Number(yearToken) : now.getFullYear();
      if (type === "month")
        return `${String(year).padStart(4, "0")}-${pad(monthIndex + 1)}`;
      const dayToken = tokens.find((token) => /^\d{1,2}$/.test(token));
      if (!dayToken) throw new Error("Falta el día de la fecha.");
      return isoDate(year, monthIndex + 1, Number(dayToken));
    }
    throw new Error("Fecha o mes no reconocido.");
  }

  function parseTimeText(text, lang) {
    let s = trimPunctuation(clean(text));
    let period = null;
    if (/\b(?:noche|night)\b/.test(s)) period = "night";
    else if (/\b(?:tarde|pm|evening|afternoon)\b/.test(s)) period = "pm";
    else if (/\b(?:manana|morning|am)\b/.test(s)) period = "am";
    const timeWords = new Set([
      "media",
      "cuarto",
      "half",
      "quarter",
      "tarde",
      "noche",
      "manana",
      "am",
      "pm",
      "afternoon",
      "evening",
      "morning",
      "night",
      "y",
      "and",
      "de",
      "la",
      "las",
      "del",
      "en",
      "horas",
      "hora",
      "at",
      "the",
      "in",
      "a",
    ]);
    const code = baseLang(lang);
    let filtered = s
      .split(/\s+/)
      .filter(
        (token) =>
          timeWords.has(token) ||
          /^\d{1,2}:\d{2}$/.test(token) ||
          /^\d{1,2}$/.test(token) ||
          isNumericToken(token, code),
      );
    if (
      filtered.some((token) => token === "un" || token === "una") &&
      filtered.some(
        (token) =>
          token !== "un" &&
          token !== "una" &&
          (isNumericToken(token, code) || /^\d{1,2}:\d{2}$/.test(token)),
      )
    ) {
      filtered = filtered.filter((token) => token !== "un" && token !== "una");
    }
    s = filtered
      .join(" ")
      .replace(/\b(?:de|la|las|del|en|horas|hora|y|and|at|the|in|a)\b/g, " ")
      .replace(
        /\b(?:noche|night|tarde|pm|evening|afternoon|manana|morning|am)\b/g,
        " ",
      )
      .replace(/\s+/g, " ")
      .trim();

    let hour;
    let minute = 0;
    const colon = s.match(/^(\d{1,2}):(\d{2})$/);
    if (colon) {
      hour = Number(colon[1]);
      minute = Number(colon[2]);
    } else {
      const tokens = s.split(/\s+/).filter(Boolean);
      if (!tokens.length) throw new Error("Hora no reconocida.");
      if (/^\d{1,2}$/.test(tokens[0])) {
        hour = Number(tokens[0]);
        tokens.shift();
      } else {
        const parsed = cardinalAt(tokens, 0, baseLang(lang));
        if (!parsed) throw new Error("Hora no reconocida.");
        hour = parsed.value;
        tokens.splice(0, parsed.next);
      }
      if (tokens[0] === "media" || tokens[0] === "half") minute = 30;
      else if (tokens[0] === "cuarto" || tokens[0] === "quarter") minute = 15;
      else if (tokens[0] && /^\d{1,2}$/.test(tokens[0]))
        minute = Number(tokens[0]);
      else if (tokens[0]) {
        const spokenMinute = cardinalAt(tokens, 0, code);
        if (spokenMinute && spokenMinute.value < 60)
          minute = spokenMinute.value;
      }
    }
    if (
      !Number.isInteger(hour) ||
      hour < 0 ||
      hour > 23 ||
      minute < 0 ||
      minute > 59
    ) {
      throw new Error("Hora fuera de rango.");
    }
    if (period && hour >= 1 && hour <= 12) {
      if (period === "night") {
        if (hour === 12) hour = 0;
        else if (hour >= 6) hour += 12;
      } else if (period === "pm") {
        hour = hour === 12 ? 12 : hour + 12;
      } else if (hour === 12 && baseLang(lang) === "en") {
        hour = 0;
      }
    }
    return `${pad(hour)}:${pad(minute)}`;
  }

  const COLORS = {
    blanco: "#ffffff",
    white: "#ffffff",
    negro: "#000000",
    black: "#000000",
    rojo: "#ff0000",
    red: "#ff0000",
    verde: "#008000",
    green: "#008000",
    azul: "#0000ff",
    blue: "#0000ff",
    amarillo: "#ffff00",
    yellow: "#ffff00",
    cian: "#00ffff",
    cyan: "#00ffff",
    magenta: "#ff00ff",
    magenta: "#ff00ff",
    gris: "#808080",
    gray: "#808080",
    grisClaro: "#d3d3d3",
    lightGray: "#d3d3d3",
    grisOscuro: "#a9a9a9",
    darkGray: "#a9a9a9",
    plata: "#c0c0c0",
    silver: "#c0c0c0",
    oro: "#ffd700",
    gold: "#ffd700",
    naranja: "#ffa500",
    orange: "#ffa500",
    naranjaOscuro: "#ff8c00",
    darkOrange: "#ff8c00",
    rosa: "#ffc0cb",
    pink: "#ffc0cb",
    rosaIntenso: "#ff1493",
    deepPink: "#ff1493",
    fucsia: "#ff00ff",
    fuchsia: "#ff00ff",
    purpura: "#800080",
    purple: "#800080",
    violeta: "#ee82ee",
    violet: "#ee82ee",
    indigo: "#4b0082",
    indigo: "#4b0082",
    lavanda: "#e6e6fa",
    lavender: "#e6e6fa",
    lila: "#c8a2c8",
    lilac: "#c8a2c8",
    marron: "#a52a2a",
    brown: "#a52a2a",
    chocolate: "#d2691e",
    chocolate: "#d2691e",
    beige: "#f5f5dc",
    beige: "#f5f5dc",
    marfil: "#fffff0",
    ivory: "#fffff0",
    crema: "#fffdd0",
    cream: "#fffdd0",
    caqui: "#f0e68c",
    khaki: "#f0e68c",
    oliva: "#808000",
    olive: "#808000",
    verdeLima: "#00ff00",
    lime: "#00ff00",
    verdeBosque: "#228b22",
    forestGreen: "#228b22",
    verdeMar: "#2e8b57",
    seaGreen: "#2e8b57",
    verdeMenta: "#98ff98",
    mintGreen: "#98ff98",
    verdeEsmeralda: "#50c878",
    emerald: "#50c878",
    turquesa: "#40e0d0",
    turquoise: "#40e0d0",
    aguamarina: "#7fffd4",
    aquamarine: "#7fffd4",
    azulMarino: "#000080",
    navy: "#000080",
    azulReal: "#4169e1",
    royalBlue: "#4169e1",
    azulCielo: "#87ceeb",
    skyBlue: "#87ceeb",
    azulAcero: "#4682b4",
    steelBlue: "#4682b4",
    azulCobalto: "#0047ab",
    cobaltBlue: "#0047ab",
    carmesi: "#dc143c",
    crimson: "#dc143c",
    granate: "#800000",
    maroon: "#800000",
    coral: "#ff7f50",
    coral: "#ff7f50",
    salmon: "#fa8072",
    salmon: "#fa8072",
    tomate: "#ff6347",
    tomato: "#ff6347",
    durazno: "#ffdab9",
    peach: "#ffdab9",
    ambar: "#ffbf00",
    amber: "#ffbf00",
    carbon: "#36454f",
    charcoal: "#36454f",
  };

  function parseEmailText(text) {
    const words = String(text).toLowerCase().split(/\s+/).filter(Boolean);
    const value = words
      .filter((word) => !FILLERS.has(word))
      .join(" ")
      .replace(/\b(?:arroba|at)\b/g, "@")
      .replace(/\b(?:guion bajo|underscore)\b/g, "_")
      .replace(/\b(?:guion|hyphen)\b/g, "-")
      .replace(/\b(?:punto|dot|point)\b/g, ".")
      .replace(/\s+/g, "")
      .replace(/^[.,;:]+|[.,;:]+$/g, "");
    if (!/^[^@\s]+@[^@\s]+\.[^@\s]+$/.test(value)) {
      throw new Error("Correo incompleto o no válido.");
    }
    return value;
  }

  function parseColorText(text) {
    for (const token of clean(text).split(/\s+/)) {
      const word = trimPunctuation(token);
      if (/^#[0-9a-f]{6}$/.test(word)) return word;
      if (COLORS[word]) return COLORS[word];
    }
    throw new Error(
      "Color no reconocido. Usa rojo, azul, verde, negro, blanco, amarillo, naranja o #RRGGBB.",
    );
  }

  /* ------------------------------------------------------------------ */
  /* Expresiones aritméticas                                             */
  /* ------------------------------------------------------------------ */

  const EXPR_VALID = "voxfield-expr-valid";
  const EXPR_PENDING = "voxfield-expr-pending";
  const EXPR_INVALID = "voxfield-expr-invalid";

  const EXPR_PHRASES = new Map([
    ["abre parentesis", "("],
    ["abrir parentesis", "("],
    ["parentesis izquierdo", "("],
    ["cierra parentesis", ")"],
    ["cerrar parentesis", ")"],
    ["parentesis derecho", ")"],
    ["multiplicado por", "*"],
    ["multiplicada por", "*"],
    ["multiplicar por", "*"],
    ["dividido entre", "/"],
    ["dividido por", "/"],
    ["dividir entre", "/"],
    ["sumado a", "+"],
    ["resta de", "-"],
  ]);

  const EXPR_WORDS = new Map([
    ["mas", "+"],
    ["suma", "+"],
    ["sumar", "+"],
    ["plus", "+"],
    ["menos", "-"],
    ["resta", "-"],
    ["restar", "-"],
    ["minus", "-"],
    ["por", "*"],
    ["multiplicado", "*"],
    ["multiplicada", "*"],
    ["multiplicar", "*"],
    ["veces", "*"],
    ["times", "*"],
    ["x", "*"],
    ["entre", "/"],
    ["dividido", "/"],
    ["dividir", "/"],
    ["over", "/"],
    ["abre", "("],
    ["open", "("],
    ["cierra", ")"],
    ["close", ")"],
  ]);

  function isExpressionField(el) {
    return el.dataset.voxfieldExpression === "true";
  }

  function formatExpression(value) {
    return String(value)
      .replace(/\s+/g, " ")
      .replace(/\s*([()+\-*/])\s*/g, " $1 ")
      .replace(/\s+/g, " ")
      .trim();
  }

  function expressionFromSpeech(text, lang) {
    const source = clean(text).replace(/[×]/g, "x").replace(/[÷]/g, "/");
    const tokens = source.match(/\d+(?:[.,]\d+)?|[a-z]+|[()+\-*/]/g) || [];
    const code = baseLang(lang);
    const out = [];
    let i = 0;
    while (i < tokens.length) {
      let phrase = false;
      for (const length of [2, 3]) {
        const key = tokens.slice(i, i + length).join(" ");
        if (EXPR_PHRASES.has(key)) {
          out.push(EXPR_PHRASES.get(key));
          i += length;
          phrase = true;
          break;
        }
      }
      if (phrase) continue;

      const token = tokens[i];
      if (EXPR_WORDS.has(token)) {
        out.push(EXPR_WORDS.get(token));
        i += 1;
        continue;
      }
      if (/^[()]+$/.test(token) || /^[+\-*/]$/.test(token)) {
        out.push(token);
        i += 1;
        continue;
      }
      if (token === "coma" || token === "punto" || token === "point") {
        out.push(".");
        i += 1;
        continue;
      }
      if (/^\d/.test(token)) {
        out.push(token.replace(",", "."));
        i += 1;
        continue;
      }
      const number = cardinalAt(tokens, i, code);
      if (number) {
        out.push(String(number.value));
        i = number.next;
        continue;
      }
      i += 1;
    }
    if (!out.length) return "";
    return formatExpression(out.join(" ").replace(/\s*\.\s*/g, "."));
  }

  function evaluateExpression(text) {
    const source = String(text).replace(/\s+/g, "").replace(/,/g, ".");
    if (!source) return { ok: false, empty: true, value: null };
    let index = 0;
    const invalid = () => {
      throw new Error("expresión inválida");
    };

    function number() {
      const match = source.slice(index).match(/^(?:\d+(?:\.\d*)?|\.\d+)/);
      if (!match) invalid();
      index += match[0].length;
      return Number(match[0]);
    }

    function factor() {
      if (source[index] === "+") {
        index += 1;
        return factor();
      }
      if (source[index] === "-") {
        index += 1;
        return -factor();
      }
      if (source[index] === "(") {
        index += 1;
        const value = sum();
        if (source[index] !== ")") invalid();
        index += 1;
        return value;
      }
      return number();
    }

    function term() {
      let value = factor();
      while (source[index] === "*" || source[index] === "/") {
        const operator = source[index];
        index += 1;
        const right = factor();
        if (operator === "/" && right === 0) invalid();
        value = operator === "*" ? value * right : value / right;
      }
      return value;
    }

    function sum() {
      let value = term();
      while (source[index] === "+" || source[index] === "-") {
        const operator = source[index];
        index += 1;
        const right = term();
        value = operator === "+" ? value + right : value - right;
      }
      return value;
    }

    try {
      const value = sum();
      if (index !== source.length || !Number.isFinite(value)) invalid();
      return { ok: true, empty: false, value };
    } catch {
      return { ok: false, empty: false, value: null };
    }
  }

  function setExpressionClasses(el, state) {
    el.classList.remove(EXPR_VALID, EXPR_PENDING, EXPR_INVALID);
    if (state) el.classList.add(state);
  }

  function validateExpression(c) {
    if (!isExpressionField(c.el)) return;
    const value = c.el.value;
    if (!value.trim()) {
      setExpressionClasses(c.el, null);
      c.el.removeAttribute("aria-invalid");
      return;
    }
    const result = evaluateExpression(value);
    setExpressionClasses(c.el, result.ok ? EXPR_VALID : EXPR_PENDING);
    c.el.removeAttribute("aria-invalid");
  }

  function startExpressionMode(c) {
    if (!c.numeric) return;
    const el = c.el;
    const wasNumber = el.type === "number";
    if (wasNumber) {
      const value = el.value;
      el.type = "text";
      el.value = value;
      el.dataset.voxfieldExpression = "true";
      try {
        el.setSelectionRange(0, value.length);
      } catch {
        /* algunos navegadores no permiten selección */
      }
    } else if (isExpressionField(el)) {
      try {
        el.setSelectionRange(0, el.value.length);
      } catch {
        /* algunos navegadores no permiten selección */
      }
    } else {
      el.dataset.voxfieldExpression = "true";
    }
    el.classList.remove(EXPR_INVALID);
    el.removeAttribute("aria-invalid");
    validateExpression(c);
    clearInterval(c.expressionTimer);
    c.expressionTimer = setInterval(() => validateExpression(c), 500);
  }

  function stopExpressionMode(c) {
    clearInterval(c.expressionTimer);
    c.expressionTimer = null;
  }

  function markExpressionInvalid(el, expression) {
    el.type = "text";
    el.value = expression;
    setExpressionClasses(el, EXPR_INVALID);
    el.setAttribute("aria-invalid", "true");
    el.dataset.voxfieldExpression = "true";
  }

  function expressionConstraintMessage(el, rounded) {
    const validity = el.validity;
    if (validity.rangeOverflow && el.max !== "") {
      return "Resultado: " + rounded + ". Debe ser ≤ " + el.max + ".";
    }
    if (validity.rangeUnderflow && el.min !== "") {
      return "Resultado: " + rounded + ". Debe ser ≥ " + el.min + ".";
    }
    if (validity.stepMismatch) {
      if (el.step === "1") {
        return "Resultado: " + rounded + ". Debe ser un número entero.";
      }
      return "Resultado: " + rounded + ". No cumple step=" + el.step + ".";
    }
    return (
      "Resultado: " +
      rounded +
      ". " +
      (el.validationMessage || "No es válido para este campo.")
    );
  }

  function finishExpression(c) {
    if (!c.numeric || !isExpressionField(c.el)) return;
    const el = c.el;
    const expression = el.value;
    stopExpressionMode(c);

    if (!expression.trim()) {
      el.type = "number";
      el.value = "";
      el.removeAttribute("aria-invalid");
      setExpressionClasses(el, null);
      delete el.dataset.voxfieldExpression;
      return;
    }

    const result = evaluateExpression(expression);
    if (!result.ok) {
      markExpressionInvalid(el, expression);
      setStatus(c, "La expresión no es válida. Corrige el texto.", "error");
      showStatusFor(c, 3000);
      return;
    }

    const rounded = Number(result.value.toPrecision(12));
    el.type = "number";
    el.value = String(rounded);
    if (el.value === "") {
      el.type = "text";
      el.value = expression;
      markExpressionInvalid(el, expression);
      setStatus(c, "No se pudo colocar el resultado en el campo.", "error");
      return;
    }

    if (!el.checkValidity()) {
      // La expresión se pudo evaluar: mostramos igualmente el resultado, pero
      // señalamos que no cumple las restricciones del campo (min/max/step).
      el.removeAttribute("aria-invalid");
      setExpressionClasses(el, EXPR_INVALID);
      el.setAttribute("aria-invalid", "true");
      delete el.dataset.voxfieldExpression;
      setStatus(c, expressionConstraintMessage(el, rounded), "error");
      showStatusFor(c, 3000);
      dispatch(el);
      return;
    }

    el.removeAttribute("aria-invalid");
    setExpressionClasses(el, null);
    delete el.dataset.voxfieldExpression;
    setStatus(c, "Resultado: " + el.value, "applied");
    hideStatus(c);
    dispatch(el);
  }

  function insertExpression(c, text, lang) {
    const expression = expressionFromSpeech(text, lang);
    if (!expression) return false;
    const el = c.el;
    const beforeValue = el.value;
    const start =
      el.selectionStart == null ? el.value.length : el.selectionStart;
    const end = el.selectionEnd == null ? start : el.selectionEnd;
    let insertion = expression;
    if (start > 0 && !/[\s(]$/.test(el.value.slice(0, start))) {
      insertion = " " + insertion;
    }
    if (end < el.value.length && !/^[\s)]/.test(el.value.slice(end))) {
      insertion += " ";
    }
    el.setRangeText(insertion, start, end, "end");
    dispatch(el);
    rememberUndo(c, beforeValue, el.value, start, end);
    validateExpression(c);
    return true;
  }

  /* ------------------------------------------------------------------ */
  /* Aplicar al campo                                                    */
  /* ------------------------------------------------------------------ */

  function dispatch(el) {
    el.dispatchEvent(new Event("input", { bubbles: true }));
    el.dispatchEvent(new Event("change", { bubbles: true }));
  }

  function setValue(el, value) {
    const old = el.value;
    el.value = value;
    if ((value !== "" && el.value === "") || !el.checkValidity()) {
      const message =
        el.validationMessage || "El valor no es válido para este campo.";
      el.value = old;
      throw new Error(message);
    }
    dispatch(el);
    return el.value;
  }

  function insertText(el, text) {
    if (!text) return;
    const start =
      el.selectionStart == null ? el.value.length : el.selectionStart;
    const end = el.selectionEnd == null ? start : el.selectionEnd;
    const next = el.value.slice(0, start) + text + el.value.slice(end);
    if (el.maxLength >= 0 && next.length > el.maxLength) {
      throw new Error("El texto supera maxlength.");
    }
    el.setRangeText(text, start, end, "end");
    dispatch(el);
  }

  /* ------------------------------------------------------------------ */
  /* Select de una sola opción                                           */
  /* ------------------------------------------------------------------ */

  function normalizeSelectSpeech(value) {
    let text = clean(value)
      .replace(/[^a-z0-9\s]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
    for (let i = 0; i < 2; i++) {
      text = text.replace(/^(?:el|la|los|las|un|una)\s+/, "");
      text = text.replace(
        /^(?:pais|pais de|opcion|opcion de|selecciona|seleccionar|quiero|elegir)\s+/,
        "",
      );
    }
    return text;
  }

  function findSelectOption(select, spokenText) {
    const spoken = normalizeSelectSpeech(spokenText);
    if (!spoken) return { option: null, ambiguous: false };
    const entries = Array.from(select.options)
      .filter((option) => !option.disabled && option.value !== "")
      .map((option) => ({
        option,
        text: normalizeSelectSpeech(option.textContent || ""),
      }))
      .filter((entry) => entry.text);

    const exact = entries.find((entry) => entry.text === spoken);
    if (exact) return { option: exact.option, ambiguous: false };

    const prefixed = entries.filter((entry) => entry.text.startsWith(spoken));
    if (prefixed.length === 1) {
      return { option: prefixed[0].option, ambiguous: false };
    }
    if (prefixed.length > 1) {
      return { option: null, ambiguous: true };
    }

    const contained = entries
      .filter((entry) => spoken.startsWith(entry.text))
      .sort((a, b) => b.text.length - a.text.length);
    if (contained.length) {
      return { option: contained[0].option, ambiguous: false };
    }
    return { option: null, ambiguous: false };
  }

  function flushSelect(c) {
    if (!c.selectTimer && !c.selectText) return;
    clearTimeout(c.selectTimer);
    c.selectTimer = null;
    const text = c.selectText;
    c.selectText = "";
    if (!text.trim()) return;
    const result = findSelectOption(c.el, text);
    if (!result.option) {
      setStatus(
        c,
        result.ambiguous
          ? "Hay varias opciones. Di más del nombre."
          : "No se encontró una opción.",
        "listening",
      );
      return;
    }
    const beforeValue = c.el.value;
    c.el.value = result.option.value;
    rememberUndo(c, beforeValue, c.el.value);
    dispatch(c.el);
    setStatus(
      c,
      "Seleccionado: " + (result.option.textContent || "").trim(),
      "applied",
    );
  }

  function scheduleSelect(c, text) {
    if (!text.trim()) return;
    c.selectText = c.selectText ? c.selectText + " " + text : text;
    clearTimeout(c.selectTimer);
    c.selectTimer = setTimeout(() => flushSelect(c), 500);
    setStatus(c, "Esperando 0,5 s para seleccionar…", "listening");
  }

  const VOICE_COMMANDS = new Map([
    ["borrar", "delete"],
    ["borra", "delete"],
    ["eliminar", "delete"],
    ["elimina", "delete"],
    ["borrar lo ultimo", "delete"],
    ["borra lo ultimo", "delete"],
    ["elimina lo ultimo", "delete"],
    ["delete", "delete"],
    ["siguiente", "next"],
    ["siguiente campo", "next"],
    ["campo siguiente", "next"],
    ["next", "next"],
    ["anterior", "previous"],
    ["campo anterior", "previous"],
    ["anterior campo", "previous"],
    ["previous", "previous"],
    ["atras", "previous"],
  ]);

  function detectVoiceCommand(text) {
    let value = trimPunctuation(clean(text));
    value = value
      .replace(/^(?:por favor|oye|ok)\s+/, "")
      .replace(/\s+por favor$/, "");
    return VOICE_COMMANDS.get(value) || null;
  }

  function rememberUndo(c, beforeValue, afterValue, beforeStart, beforeEnd) {
    if (!c || beforeValue === afterValue) return;
    c.undoStack.push({
      beforeValue,
      afterValue,
      beforeStart: beforeStart == null ? null : beforeStart,
      beforeEnd: beforeEnd == null ? beforeStart : beforeEnd,
    });
    if (c.undoStack.length > 50) c.undoStack.shift();
  }

  function removeLastWord(el) {
    const value = el.value;
    const position =
      el.selectionStart == null ? value.length : el.selectionStart;
    const before = value.slice(0, position).replace(/\s+$/, "");
    if (!before) return false;
    const cut = before.replace(/\S+$/, "");
    const after = value.slice(position).replace(/^\s+/, "");
    el.value = cut + after;
    try {
      el.setSelectionRange(cut.length, cut.length);
    } catch {
      /* el control no admite selección */
    }
    dispatch(el);
    return true;
  }

  function deleteLastDictation(c) {
    const el = c.el;
    const entry = c.undoStack.pop();
    if (entry && el.value === entry.afterValue) {
      el.value = entry.beforeValue;
      if (entry.beforeStart != null) {
        try {
          el.setSelectionRange(entry.beforeStart, entry.beforeEnd);
        } catch {
          /* el control no admite selección */
        }
      }
      dispatch(el);
      if (isExpressionField(el)) validateExpression(c);
      return true;
    }

    const type = typeOf(el);
    if (type === "select") {
      const empty = Array.from(el.options).find((option) => option.value === "");
      if (empty) el.value = empty.value;
      else el.selectedIndex = -1;
      dispatch(el);
      return true;
    }
    if (
      isExpressionField(el) ||
      type === "text" ||
      type === "search" ||
      type === "textarea"
    ) {
      if (removeLastWord(el)) return true;
      el.value = "";
      dispatch(el);
      if (isExpressionField(el)) validateExpression(c);
      return true;
    }
    el.value = "";
    dispatch(el);
    return true;
  }

  function moveToField(el, direction) {
    const nodes = Array.from(
      document.querySelectorAll("input, textarea, select"),
    ).filter((node) => {
      if (node.disabled || node.readOnly || node.tabIndex < 0) return false;
      if (
        node.tagName === "INPUT" &&
        ["hidden", "button", "submit", "reset", "image"].includes(node.type)
      ) {
        return false;
      }
      return node.getClientRects().length > 0;
    });
    const index = nodes.indexOf(el);
    const target = nodes[index + direction];
    if (target) {
      target.focus();
      return true;
    }
    return false;
  }

  function runVoiceCommand(c, command) {
    if (command === "delete") {
      if (c.selectTimer) {
        clearTimeout(c.selectTimer);
        c.selectTimer = null;
        c.selectText = "";
      }
      deleteLastDictation(c);
      return;
    }
    if (command === "next") moveToField(c.el, 1);
    if (command === "previous") moveToField(c.el, -1);
  }

  function processField(el, text) {
    const type = typeOf(el);
    const lang = baseLang(languageOf(el));
    const command = detectVoiceCommand(text);
    if (command) {
      const control = controls.get(el);
      if (control) runVoiceCommand(control, command);
      return { keepListening: command === "delete", message: "" };
    }
    if (isExpressionField(el)) {
      const control = controls.get(el);
      if (control && insertExpression(control, text, lang)) {
        return { keepListening: true, message: "Expresión agregada." };
      }
      return { keepListening: true, message: "No se reconoció una expresión." };
    }
    if (type === "select") {
      const control = controls.get(el);
      if (control) scheduleSelect(control, text);
      return { keepListening: true, message: "Esperando 0,5 s…" };
    }
    if (type === "text" || type === "search" || type === "textarea") {
      const control = controls.get(el);
      const beforeValue = el.value;
      const beforeStart = el.selectionStart;
      const beforeEnd = el.selectionEnd;
      insertText(el, text);
      rememberUndo(control, beforeValue, el.value, beforeStart, beforeEnd);
      return { keepListening: true, message: "Texto insertado." };
    }
    let value;
    if (type === "number") value = String(parseNumberText(text, lang));
    else if (type === "tel") value = parsePhoneText(text, lang);
    else if (type === "email") value = parseEmailText(text);
    else if (type === "date" || type === "month")
      value = parseDateText(text, type, lang);
    else if (type === "time") value = parseTimeText(text, lang);
    else if (type === "color") value = parseColorText(text);
    else throw new Error("Tipo de campo no admitido.");
    const control = controls.get(el);
    const beforeValue = el.value;
    const actual = setValue(el, value);
    rememberUndo(control, beforeValue, actual);
    return {
      keepListening: false,
      message: "Aplicado: " + actual,
      value: actual,
    };
  }

  /* ------------------------------------------------------------------ */
  /* Interfaz y sesiones                                                 */
  /* ------------------------------------------------------------------ */

  function hideStatus(c) {
    clearTimeout(c.statusTimer);
    c.statusTimer = null;
    c.status.hidden = true;
  }

  function showStatusFor(c, milliseconds) {
    clearTimeout(c.statusTimer);
    c.status.hidden = false;
    c.statusTimer = setTimeout(() => {
      c.status.hidden = true;
      c.statusTimer = null;
    }, milliseconds);
  }

  function showTranscript(c, text) {
    if (!text) return;
    clearTimeout(c.statusTimer);
    c.statusTimer = null;
    c.wrap.dataset.voxfieldState = "listening";
    c.status.textContent = text;
    c.status.hidden = false;
  }

  function setStatus(c, message, state) {
    clearTimeout(c.statusTimer);
    c.statusTimer = null;
    c.wrap.dataset.voxfieldState = state;
    c.status.textContent = message;
    c.status.hidden = state !== "error";
    if (state === "error") showStatusFor(c, 3000);
    const listening = Boolean(
      (activeSession && activeSession.el === c.el) ||
        (c.reconnecting && c.wrap.contains(document.activeElement)),
    );
    c.button.setAttribute("aria-pressed", String(listening));
    c.button.setAttribute(
      "aria-label",
      (listening ? "Detener dictado" : "Dictar") +
        " · " +
        (c.mode === "auto" ? "automático" : "manual"),
    );
  }

  function attach(el) {
    injectStyles();
    if (controls.has(el)) return;
    if (!el || !["INPUT", "TEXTAREA", "SELECT"].includes(el.tagName)) return;
    const type = typeOf(el);
    if (el.getAttribute("type") === "chklist") return;
    if (EXCLUDED.has(type) || !ALLOWED.has(type)) return;
    if (el.disabled || el.readOnly) return;

    const mode = el.hasAttribute("dictatedon") ? "auto" : "manual";
    const wrap = document.createElement("span");
    wrap.className = "voxfield";
    wrap.dataset.voxfieldMode = mode;
    wrap.dataset.voxfieldType = type;
    wrap.dataset.voxfieldState = "idle";
    el.parentNode.insertBefore(wrap, el);
    wrap.append(el);

    const button = document.createElement("button");
    button.type = "button";
    button.className = "voxfield-mic";
    button.append(createMicIcon());
    // En AUTO el dictado empieza al enfocar; se evita que Tab caiga primero
    // en el botón y se pueda pasar de una nota a la siguiente con una sola tecla.
    if (mode === "auto") button.tabIndex = -1;

    const status = document.createElement("span");
    status.className = "voxfield-status";
    status.id = "voxfield-status-" + ++statusId;
    status.setAttribute("role", "status");
    status.setAttribute("aria-live", "polite");
    const originalDescribedBy = el.getAttribute("aria-describedby");
    el.setAttribute(
      "aria-describedby",
      (originalDescribedBy ? originalDescribedBy + " " : "") + status.id,
    );

    wrap.append(button, status);
    const controller = new AbortController();
    const signal = controller.signal;
    const c = {
      el,
      wrap,
      button,
      status,
      mode,
      controller,
      originalDescribedBy,
      suppressed: false,
      session: null,
      numeric: type === "number",
      expressionTimer: null,
      statusTimer: null,
      reconnecting: false,
      selectTimer: null,
      selectText: "",
      undoStack: [],
    };
    controls.set(el, c);

    if (!Recognition) {
      button.disabled = true;
      setStatus(
        c,
        "Reconocimiento no disponible; usa entrada manual.",
        "error",
      );
    } else {
      setStatus(
        c,
        mode === "auto"
          ? "Se activa al enfocar."
          : "Pulsa el micrófono para dictar.",
        "idle",
      );
    }

    button.addEventListener(
      "click",
      () => {
        if (activeSession && activeSession.el === el) {
          stopSession(activeSession, "manual", "Micrófono detenido.");
        } else if (c.reconnecting) {
          clearTimeout(c.restartTimer);
          c.restartTimer = null;
          c.reconnecting = false;
          c.suppressed = true;
          setStatus(c, "Micrófono detenido.", "stopped");
        } else {
          c.suppressed = false;
          el.focus();
          startSession(c);
        }
      },
      { signal },
    );

    el.addEventListener(
      "focus",
      () => {
        // El micrófono pertenece al campo enfocado: al entrar en otro campo se
        // apaga el anterior de inmediato y, si corresponde, empieza el nuevo.
        if (activeSession && activeSession.el !== el) {
          stopSession(activeSession, "blur", "Micrófono detenido.");
        }
        if (c.numeric) startExpressionMode(c);
        if (mode === "auto" && !c.suppressed && !activeSession) startSession(c);
      },
      { signal },
    );

    wrap.addEventListener(
      "focusout",
      () => {
        // El foco pertenece al conjunto input + botón. Si sigue dentro del
        // contenedor (por ejemplo, en el micrófono), no se cierra la sesión.
        setTimeout(() => {
          if (wrap.contains(document.activeElement)) return;
          const active =
            activeSession && activeSession.el === el ? activeSession : null;
          if (active) {
            flushInterim(c, active);
            stopSession(active, "blur", "Micrófono detenido.");
          }
          clearTimeout(c.restartTimer);
          c.restartTimer = null;
          c.reconnecting = false;
          if (
            !active &&
            (c.wrap.dataset.voxfieldState === "starting" ||
              c.wrap.dataset.voxfieldState === "listening")
          ) {
            setStatus(c, "Micrófono detenido.", "stopped");
          }
          if (c.numeric) finishExpression(c);
          flushSelect(c);
          if (c.wrap.dataset.voxfieldState === "error") showStatusFor(c, 3000);
          else hideStatus(c);
          c.suppressed = false;
        }, 0);
      },
      { signal },
    );

    el.addEventListener(
      "input",
      () => {
        if (isExpressionField(el)) validateExpression(c);
      },
      { signal },
    );

    el.addEventListener(
      "keydown",
      (event) => {
        if (
          event.key === "Tab" &&
          !event.shiftKey &&
          activeSession &&
          activeSession.el === el
        ) {
          event.preventDefault();
          const session = activeSession;
          if (session.pendingAdvance) return;
          // Si no se dictó nada, Tab solo pasa al siguiente campo sin error.
          if (!session.speechStarted && !session.interim && !session.hadFinal) {
            advanceNow(c, session);
            return;
          }
          if (session.hadFinal && !session.interim) {
            advanceNow(c, session);
            return;
          }
          session.pendingAdvance = true;
          setStatus(c, "Procesando…", "starting");
          try {
            session.recognition.stop();
          } catch {
            /* el motor pudo haber terminado */
          }
          clearTimeout(session.advanceTimer);
          session.advanceTimer = setTimeout(() => {
            if (activeSession === session && session.pendingAdvance) {
              flushInterim(c, session);
              advanceNow(c, session);
            }
          }, 2000);
          return;
        }
        if (
          (event.key === "Enter" || event.key === "Escape") &&
          activeSession &&
          activeSession.el === el
        ) {
          event.preventDefault();
          stopSession(activeSession, "manual", "Micrófono detenido.");
        }
      },
      { signal },
    );

    return c;
  }

  function advanceNow(c, session) {
    session.pendingAdvance = false;
    clearTimeout(session.advanceTimer);
    session.advanceTimer = null;
    if (activeSession === session) {
      stopSession(session, "blur", "Micrófono detenido.");
    } else {
      session.stopped = true;
    }
    focusNext(c.el);
  }

  function flushInterim(c, session) {
    if (!session || session.hadFinal) return;
    const heard = session.interim.trim();
    if (!heard) return;
    session.interim = "";
    if (isExpressionField(c.el)) {
      processField(c.el, heard);
      return;
    }
    if (["text", "search", "textarea"].includes(typeOf(c.el))) return;
    try {
      processField(c.el, heard);
    } catch {
      /* el valor provisional no era válido */
    }
  }

  function startSession(c, options = {}) {
    if (!Recognition) {
      setStatus(
        c,
        "Reconocimiento no disponible; usa entrada manual.",
        "error",
      );
      return;
    }
    if (!c.wrap.contains(document.activeElement)) return;
    if (activeSession)
      stopSession(activeSession, "switch", "Micrófono detenido.");
    clearTimeout(c.restartTimer);
    c.restartTimer = null;
    c.reconnecting = false;
    if (!options.resume) c.restartCount = 0;
    const recognition = new Recognition();
    const session = {
      id: ++sessionId,
      el: c.el,
      recognition,
      finalIndexes: new Set(),
      interim: "",
      hadFinal: false,
      stopped: false,
      pendingAdvance: false,
      advanceTimer: null,
      readyTimer: null,
      audioStarted: false,
      speechStarted: false,
    };
    activeSession = session;
    c.session = session;
    c.suppressed = false;
    recognition.lang = languageOf(c.el);
    recognition.continuous = c.numeric
      ? false
      : ["text", "search", "textarea"].includes(typeOf(c.el));
    recognition.interimResults = true;
    recognition.maxAlternatives = 1;
    setStatus(
      c,
      options.resume
        ? "Micrófono listo. Habla ahora."
        : "Preparando micrófono…",
      "starting",
    );

    recognition.addEventListener("start", () => {
      if (activeSession !== session) return;
      clearTimeout(session.readyTimer);
      session.readyTimer = setTimeout(() => {
        if (activeSession === session && !session.audioStarted) {
          session.audioStarted = true;
          setStatus(c, "Escuchando…", "listening");
        }
      }, 1200);
    });

    recognition.addEventListener("audiostart", () => {
      if (activeSession !== session) return;
      session.audioStarted = true;
      clearTimeout(session.readyTimer);
      setStatus(c, "Micrófono listo. Habla ahora.", "listening");
    });

    recognition.addEventListener("speechstart", () => {
      if (activeSession !== session) return;
      session.speechStarted = true;
    });

    recognition.addEventListener("result", (event) => {
      if (activeSession !== session || session.stopped) return;
      let interim = "";
      const finals = [];
      for (let i = event.resultIndex; i < event.results.length; i++) {
        const result = event.results[i];
        if (!result) continue;
        if (result.isFinal) {
          if (!session.finalIndexes.has(i)) {
            session.finalIndexes.add(i);
            finals.push(result[0] ? result[0].transcript : "");
          }
        } else if (result[0] && result[0].transcript) {
          interim = result[0].transcript;
        }
      }
      if (interim && activeSession === session) {
        session.interim = interim;
        c.restartCount = 0;
        showTranscript(c, interim);
      }
      for (const text of finals) {
        if (activeSession !== session || !text.trim()) continue;
        session.hadFinal = true;
        session.interim = "";
        c.restartCount = 0;
        try {
          const result = processField(c.el, text);
          setStatus(
            c,
            result.message +
              (result.keepListening ? " Sigue dictando." : " · Escuchando…"),
            "listening",
          );
          if (session.pendingAdvance) {
            advanceNow(c, session);
            return;
          }
        } catch (error) {
          session.pendingAdvance = false;
          clearTimeout(session.advanceTimer);
          session.advanceTimer = null;
          setStatus(
            c,
            'No se pudo interpretar "' + text + '": ' + error.message,
            "error",
          );
        }
      }
    });

    recognition.addEventListener("error", (event) => {
      if (activeSession !== session || session.stopped) return;
      const code = event.error || "unknown";
      if (session.pendingAdvance) {
        flushInterim(c, session);
        advanceNow(c, session);
        return;
      }
      const recoverable = ["no-speech", "network", "aborted", "audio-busy"];
      if (recoverable.includes(code)) {
        restartAfter(c, session, 1800);
        return;
      }
      const message =
        {
          "not-allowed": "Permiso de micrófono rechazado.",
          "service-not-allowed": "Servicio de reconocimiento no permitido.",
          "audio-capture": "No se encontró un micrófono.",
          "language-not-supported":
            "Idioma no disponible en el reconocimiento.",
        }[code] || "Reconocimiento interrumpido: " + code;
      stopSession(session, "error", message);
    });

    recognition.addEventListener("end", () => {
      if (activeSession !== session || session.stopped) return;
      clearTimeout(session.readyTimer);
      if (session.pendingAdvance) {
        activeSession = null;
        const hadFinal = session.hadFinal;
        const pendingText = session.interim.trim();
        session.pendingAdvance = false;
        clearTimeout(session.advanceTimer);
        session.advanceTimer = null;
        if (!hadFinal && !pendingText) {
          c.suppressed = true;
          setStatus(
            c,
            "No se reconoció la nota. Pulsa el micrófono para repetir o Tab para saltar.",
            "error",
          );
          return;
        }
        flushInterim(c, session);
        advanceNow(c, session);
        return;
      }
      activeSession = null;
      if (document.activeElement !== c.el) {
        c.suppressed = false;
        setStatus(c, "Micrófono detenido.", "stopped");
        return;
      }
      // Aprovecha un provisional si el motor terminó sin resultado final.
      const heard = session.interim.trim();
      if (heard && !session.hadFinal) {
        try {
          const result = processField(c.el, heard);
          if (result.keepListening) {
            setStatus(c, 'Texto insertado desde "' + heard + '".', "listening");
          } else {
            setStatus(c, result.message + " · Escuchando…", "listening");
          }
        } catch (error) {
          setStatus(
            c,
            'Escuché "' + heard + '", pero no es válido: ' + error.message,
            "error",
          );
        }
      }
      // Si el foco sigue en el campo, la escucha continúa.
      restartAfter(c, session, 1800);
    });

    try {
      recognition.start();
    } catch (error) {
      activeSession = null;
      c.session = null;
      setStatus(c, "No se pudo iniciar: " + error.message, "error");
    }
  }

  function restartAfter(c, session, delay) {
    if (activeSession === session) activeSession = null;
    if (session) {
      session.stopped = true;
      try {
        session.recognition.abort();
      } catch {
        /* ya terminó */
      }
    }
    if (document.activeElement !== c.el || c.suppressed) {
      c.reconnecting = false;
      setStatus(c, "Micrófono detenido.", "stopped");
      return;
    }
    c.restartCount += 1;
    if (c.restartCount > 8) {
      c.suppressed = true;
      c.reconnecting = false;
      setStatus(
        c,
        "No se pudo mantener el micrófono. Pulsa el botón para reintentar.",
        "error",
      );
      return;
    }
    c.reconnecting = true;
    setStatus(c, "Micrófono listo. Habla ahora.", "starting");
    clearTimeout(c.restartTimer);
    c.restartTimer = setTimeout(() => {
      c.restartTimer = null;
      if (!activeSession && document.activeElement === c.el && !c.suppressed) {
        startSession(c, { resume: true });
      }
    }, delay);
  }

  function stopSession(session, reason, message) {
    if (!session) return;
    if (activeSession === session) activeSession = null;
    session.stopped = true;
    const c = controls.get(session.el);
    if (c) c.reconnecting = false;
    if (c) {
      clearTimeout(c.restartTimer);
      c.restartTimer = null;
    }
    if (session.advanceTimer) {
      clearTimeout(session.advanceTimer);
      session.advanceTimer = null;
    }
    clearTimeout(session.readyTimer);
    try {
      session.recognition.abort();
    } catch {
      /* el navegador puede lanzar si ya terminó */
    }
    if (!c) return;
    if (reason === "applied") {
      c.suppressed = true;
      setStatus(c, message, "applied");
    } else if (reason === "error") {
      c.suppressed = true;
      setStatus(c, message, "error");
    } else if (reason === "blur") {
      c.suppressed = false;
      setStatus(c, "Micrófono detenido.", "stopped");
    } else {
      c.suppressed = true;
      setStatus(c, "Micrófono detenido.", "stopped");
    }
  }

  let globalListenersBound = false;

  function bindGlobalStop() {
    if (globalListenersBound) return;
    globalListenersBound = true;
    const stopOnLeave = () => {
      if (activeSession) {
        stopSession(activeSession, "blur", "Micrófono detenido.");
      }
      for (const c of controls.values()) {
        clearTimeout(c.restartTimer);
        c.restartTimer = null;
        if (c.reconnecting) {
          c.reconnecting = false;
          setStatus(c, "Micrófono detenido.", "stopped");
        }
      }
    };
    window.addEventListener("blur", stopOnLeave);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) stopOnLeave();
    });
  }

  function init(scope = document) {
    if (!scope || typeof scope.querySelectorAll !== "function") {
      throw new TypeError("VoxField.init requiere un documento o elemento.");
    }
    injectStyles();
    bindGlobalStop();
    scope
      .querySelectorAll(
        "input[dictated],input[dictatedon],textarea[dictated],textarea[dictatedon],select[dictated],select[dictatedon]",
      )
      .forEach(attach);
    return api;
  }

  function destroy() {
    if (activeSession)
      stopSession(activeSession, "switch", "Micrófono detenido.");
    for (const [el, c] of controls) {
      clearTimeout(c.restartTimer);
      clearTimeout(c.selectTimer);
      hideStatus(c);
      stopExpressionMode(c);
      c.controller.abort();
      if (c.originalDescribedBy === null)
        el.removeAttribute("aria-describedby");
      else el.setAttribute("aria-describedby", c.originalDescribedBy);
      if (c.wrap.parentNode) c.wrap.replaceWith(el);
    }
    controls.clear();
  }

  const api = {
    version: VERSION,

    async init(scope = document) {
      init(scope);
      return api;
    },

    async start(el) {
      if (!el || el.nodeType !== 1) {
        throw new TypeError("VoxField.start requiere un elemento.");
      }
      if (!Recognition) {
        throw new Error("El reconocimiento de voz no está disponible.");
      }
      const c = controls.get(el) || attach(el);
      if (!c) {
        throw new Error("El elemento no es un control admitido por VoxField.");
      }
      el.focus();
      if (!c.wrap.contains(document.activeElement)) {
        throw new Error("No se pudo enfocar el campo para dictar.");
      }
      if (!activeSession || activeSession.el !== el) startSession(c);
      return el;
    },

    async stop() {
      if (activeSession) {
        stopSession(activeSession, "manual", "Micrófono detenido.");
      }
      for (const c of controls.values()) {
        if (c.reconnecting) {
          clearTimeout(c.restartTimer);
          c.restartTimer = null;
          c.reconnecting = false;
          setStatus(c, "Micrófono detenido.", "stopped");
        }
      }
      return api;
    },

    async destroy() {
      destroy();
      return api;
    },

    parseNumber: parseNumberText,
    parsePhone: parsePhoneText,
    parseDate: parseDateText,
    parseTime: parseTimeText,
  };

  window.VoxField = api;
  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", () => init(), { once: true });
  } else {
    init();
  }
})();