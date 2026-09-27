import { useEffect, useState } from "react";
import { browser } from "wxt/browser";
import { API_URL, PRIVACY_URL } from "../../lib/config";
import { send } from "../../lib/runtime";
import { FairPlayToggle, useStatus } from "../../lib/ui";

const IS_SAFARI = import.meta.env.BROWSER === "safari";
const REQUIRED_ORIGINS = (browser.runtime.getManifest().host_permissions ?? []) as string[];

export function Onboarding() {
  const { status, reload } = useStatus(false);
  const [hostsGranted, setHostsGranted] = useState<boolean | null>(null);

  const checkHosts = () =>
    browser.permissions
      .contains({ origins: REQUIRED_ORIGINS })
      .then(setHostsGranted)
      .catch(() => setHostsGranted(null));

  useEffect(() => {
    void checkHosts();
  }, []);

  return (
    <main className="page">
      <header className="head">
        <img src="/icons/icon_nobg.png" alt="" />
        <div>
          <h1>
            Вітаємо в НМТ Арені! <span className="beta">Бета</span>
          </h1>
          <p className="muted">Проходь тести НМТ на zno.osvita.ua — отримуй XP, стріки, бейджі та місце в рейтингу.</p>
        </div>
      </header>

      {hostsGranted === false ? (
        <section className="card step">
          <h2>Крок 0. Дозволь доступ до сайтів</h2>
          <p>
            {IS_SAFARI
              ? "У Safari розширення працює лише після того, як ти дозволиш доступ до сайтів zno.osvita.ua та nmt-arena.fun. Натисни кнопку нижче або відкрий Safari → Налаштування → Розширення → NMT Arena і вибери «Дозволити завжди» для цих сайтів."
              : "Розширенню потрібен доступ до zno.osvita.ua (щоб бачити результат тесту) та nmt-arena.fun (щоб зберегти XP)."}
          </p>
          <button
            type="button"
            className="btn"
            onClick={() => void browser.permissions.request({ origins: REQUIRED_ORIGINS }).finally(() => void checkHosts())}
          >
            Дозволити доступ
          </button>
        </section>
      ) : null}

      <section className="card step">
        <h2>Крок 1. Підключи акаунт</h2>
        {status?.connected ? (
          <p className="done">Підключено як {status.user?.username}.</p>
        ) : (
          <>
            <p>Увійди або зареєструйся на nmt-arena.fun — розширення підключиться автоматично.</p>
            <div>
              <button type="button" className="btn" onClick={() => void send({ type: "login:open" })}>
                Увійти
              </button>
            </div>
          </>
        )}
      </section>

      <section className="card step">
        <h2>Крок 2. Увімкни режим чесної гри (за бажанням)</h2>
        <FairPlayToggle enabled={Boolean(status?.fairPlay)} onChange={() => void reload(false)} />
        <p className="muted">
          Браузер попросить дозвіл «читати історію веб-перегляду» (tabs). Ми використовуємо його лише під час активного тесту, щоб
          побачити, чи відкрита вкладка ШІ-сервісу (ChatGPT, Gemini тощо). Вміст вкладок не читається і нікуди не надсилається.
          Вимкнути можна будь-коли.
        </p>
      </section>

      <section className="card step">
        <h2>Що збирає розширення</h2>
        <ul>
          <li>Лише на сторінках тестів zno.osvita.ua: кількість правильних відповідей і загальна кількість завдань, назву і адресу тесту.</li>
          <li>Сигнали чесної гри: скільки разів і як довго ти залишав(-ла) вкладку тесту, кількість вставлень/копіювань (без вмісту), час відповідей на завдання, ознаки ШІ-розширень на сторінці тесту.</li>
          <li>У режимі чесної гри — лише ідентифікатори відкритих ШІ-сервісів (наприклад «chatgpt») і час на них під час тесту.</li>
          <li>Токен входу NMT Arena зберігається локально в браузері.</li>
        </ul>
        <p>
          Ми не читаємо інші сайти, не збираємо історію переглядів і не продаємо дані.{" "}
          <a href={PRIVACY_URL} target="_blank" rel="noreferrer">
            Політика конфіденційності
          </a>
          .
        </p>
      </section>

      <section className="card step">
        <h2>Готово!</h2>
        <p>
          Відкрий будь-який тест на{" "}
          <a href="https://zno.osvita.ua/" target="_blank" rel="noreferrer">
            zno.osvita.ua
          </a>{" "}
          — у кутку з’явиться панель NMT Arena. Після «Завершити тест» результат зарахується автоматично.
        </p>
        <p className="muted">
          Профіль і рейтинг — на{" "}
          <a href={API_URL} target="_blank" rel="noreferrer">
            {new URL(API_URL).host}
          </a>
          .
        </p>
      </section>
    </main>
  );
}
