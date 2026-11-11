(() => {
  "use strict";

  const DEFAULT_LANG = "en";
  const STORAGE_KEY = "socketee_language";

  const AVAILABLE_LANGUAGES = [
    { code: "en", name: "English", flag: "🇺🇸" },
    { code: "es", name: "Español", flag: "🇪🇸" }
  ];

  let currentLang = DEFAULT_LANG;
  const changeListeners = [];
  const customDictionaries = {};

  // Get dictionary for a language code
  function getLocaleDict(code) {
    if (customDictionaries[code]) {
      return customDictionaries[code];
    }
    if (typeof window !== "undefined" && window.SOCKETEE_LOCALES && window.SOCKETEE_LOCALES[code]) {
      return window.SOCKETEE_LOCALES[code];
    }
    if (typeof require !== "undefined") {
      try {
        return require(`./locales/${code}.js`);
      } catch (e) {
        return null;
      }
    }
    return null;
  }

  // Translation function with parameter interpolation and fallback
  function t(key, params = {}) {
    if (!key) return "";

    const activeDict = getLocaleDict(currentLang);
    const fallbackDict = currentLang !== DEFAULT_LANG ? getLocaleDict(DEFAULT_LANG) : null;

    let text = activeDict && activeDict[key] !== undefined ? activeDict[key] : null;

    if (text === null && fallbackDict && fallbackDict[key] !== undefined) {
      text = fallbackDict[key];
    }

    if (text === null) {
      text = key;
    }

    // Parameter interpolation: {param}
    if (params && typeof params === "object") {
      // Automatic plural helper for {s}: if params.count !== undefined and params.s is not explicitly provided
      if (params.count !== undefined && params.s === undefined) {
        params.s = Number(params.count) === 1 ? "" : "s";
      }

      text = text.replace(/\{([a-zA-Z0-9_-]+)\}/g, (match, paramKey) => {
        return params[paramKey] !== undefined ? params[paramKey] : match;
      });
    }

    return text;
  }

  // Apply translations to all DOM elements marked with data-i18n* attributes
  function applyTranslations(root, defaultParams = { version: "0.4.2" }) {
    if (typeof document === "undefined") return;
    const container = root || document;

    // Text content
    const textEls = container.querySelectorAll("[data-i18n]");
    textEls.forEach(el => {
      const key = el.getAttribute("data-i18n");
      if (key) {
        el.textContent = t(key, defaultParams);
      }
    });

    // HTML content (for elements containing allowed markup like <kbd>)
    const htmlEls = container.querySelectorAll("[data-i18n-html]");
    htmlEls.forEach(el => {
      const key = el.getAttribute("data-i18n-html");
      if (key) {
        el.innerHTML = t(key, defaultParams);
      }
    });

    // Placeholders
    const placeholderEls = container.querySelectorAll("[data-i18n-placeholder]");
    placeholderEls.forEach(el => {
      const key = el.getAttribute("data-i18n-placeholder");
      if (key) {
        el.setAttribute("placeholder", t(key, defaultParams));
      }
    });

    // Title / Tooltip
    const titleEls = container.querySelectorAll("[data-i18n-title]");
    titleEls.forEach(el => {
      const key = el.getAttribute("data-i18n-title");
      if (key) {
        el.setAttribute("title", t(key, defaultParams));
      }
    });

    // Aria-label
    const ariaEls = container.querySelectorAll("[data-i18n-aria-label]");
    ariaEls.forEach(el => {
      const key = el.getAttribute("data-i18n-aria-label");
      if (key) {
        el.setAttribute("aria-label", t(key, defaultParams));
      }
    });

    // Update <html lang="...">
    if (document.documentElement) {
      document.documentElement.setAttribute("lang", currentLang);
    }
  }

  // Update language selector dropdown in UI
  function updateLanguageSelectorUI() {
    if (typeof document === "undefined") return;

    const currentMeta = AVAILABLE_LANGUAGES.find(l => l.code === currentLang) || AVAILABLE_LANGUAGES[0];
    const $label = document.getElementById("currentLangLabel");
    const $flag = document.getElementById("currentLangFlag");

    if ($label) $label.textContent = currentMeta.name;
    if ($flag) $flag.textContent = currentMeta.flag || "🌐";

    const menu = document.getElementById("langDropdownMenu");
    if (menu) {
      menu.innerHTML = "";
      AVAILABLE_LANGUAGES.forEach(lang => {
        const li = document.createElement("li");
        const a = document.createElement("a");
        a.className = `dropdown-item d-flex align-items-center justify-content-between ${lang.code === currentLang ? "active fw-semibold" : ""}`;
        a.href = "javascript:void(0)";
        a.setAttribute("data-lang", lang.code);
        a.innerHTML = `<span>${lang.flag ? lang.flag + " " : ""}${lang.name}</span>${lang.code === currentLang ? ' <span class="ms-2">✓</span>' : ""}`;
        a.onclick = (e) => {
          e.preventDefault();
          setLanguage(lang.code);
        };
        li.appendChild(a);
        menu.appendChild(li);
      });
    }
  }

  // Switch language
  function setLanguage(code) {
    const target = AVAILABLE_LANGUAGES.find(l => l.code === code) ? code : DEFAULT_LANG;
    currentLang = target;

    if (typeof localStorage !== "undefined") {
      try {
        localStorage.setItem(STORAGE_KEY, target);
      } catch (e) {}
    }

    applyTranslations();
    updateLanguageSelectorUI();

    // Trigger all change callbacks
    changeListeners.forEach(listener => {
      try {
        listener(target);
      } catch (err) {
        console.error("Error in language change listener:", err);
      }
    });
  }

  // Register language change listener
  function onLanguageChange(callback) {
    if (typeof callback === "function") {
      changeListeners.push(callback);
    }
  }

  // Register an additional language dynamically
  function registerLanguage(code, name, flag, dictionary) {
    if (!AVAILABLE_LANGUAGES.some(l => l.code === code)) {
      AVAILABLE_LANGUAGES.push({ code, name, flag });
    }
    if (dictionary) {
      customDictionaries[code] = dictionary;
    }
    if (typeof window !== "undefined") {
      window.SOCKETEE_LOCALES = window.SOCKETEE_LOCALES || {};
      if (dictionary) {
        window.SOCKETEE_LOCALES[code] = dictionary;
      }
    }
    updateLanguageSelectorUI();
  }

  // Initialize
  function init() {
    let saved = DEFAULT_LANG;
    if (typeof localStorage !== "undefined") {
      try {
        saved = localStorage.getItem(STORAGE_KEY) || DEFAULT_LANG;
      } catch (e) {
        saved = DEFAULT_LANG;
      }
    }
    setLanguage(saved);
  }

  const i18n = {
    t,
    init,
    setLanguage,
    getLanguage: () => currentLang,
    getLanguages: () => [...AVAILABLE_LANGUAGES],
    registerLanguage,
    applyTranslations,
    onLanguageChange
  };

  if (typeof module !== "undefined" && module.exports) {
    module.exports = i18n;
  }
  if (typeof window !== "undefined") {
    window.i18n = i18n;
    window.t = t;
  }
})();
