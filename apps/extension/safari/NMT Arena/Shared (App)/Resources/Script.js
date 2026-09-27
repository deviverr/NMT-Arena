function show(platform, enabled, useSettingsInsteadOfPreferences) {
    document.body.classList.add(`platform-${platform}`);

    if (useSettingsInsteadOfPreferences) {
        document.getElementsByClassName('platform-mac state-on')[0].innerText = "Розширення NMT Arena увімкнено. Керувати ним можна в Safari → Налаштування → Розширення.";
        document.getElementsByClassName('platform-mac state-off')[0].innerText = "Розширення NMT Arena вимкнено. Увімкни його в Safari → Налаштування → Розширення.";
        document.getElementsByClassName('platform-mac state-unknown')[0].innerText = "Увімкни NMT Arena в Safari → Налаштування → Розширення.";
        document.getElementsByClassName('platform-mac open-preferences')[0].innerText = "Закрити й відкрити налаштування Safari…";
    }

    if (typeof enabled === "boolean") {
        document.body.classList.toggle(`state-on`, enabled);
        document.body.classList.toggle(`state-off`, !enabled);
    } else {
        document.body.classList.remove(`state-on`);
        document.body.classList.remove(`state-off`);
    }
}

function openPreferences() {
    webkit.messageHandlers.controller.postMessage("open-preferences");
}

document.querySelector("button.open-preferences").addEventListener("click", openPreferences);
