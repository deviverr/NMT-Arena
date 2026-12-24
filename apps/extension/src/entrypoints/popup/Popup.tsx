import { useCallback, useEffect, useMemo, useState, type ReactNode } from "react";
import {
  Award,
  Backpack,
  BarChart3,
  CalendarDays,
  Chrome,
  ExternalLink,
  Flame,
  LayoutDashboard,
  LogOut,
  Medal,
  MessageCircle,
  Moon,
  RefreshCw,
  Settings,
  ShieldCheck,
  Sun,
  Trophy,
  User
} from "lucide-react";
import { getLevel } from "@nmt-arena/shared";
import { browser } from "wxt/browser";
import { API_URL } from "../../lib/config";
import type { ExtensionDashboard } from "../../lib/dashboard";
import { send } from "../../lib/runtime";
import type { Theme } from "../../lib/storage";
import { FAIR_PLAY_TEXT, setFairPlay, useStatus } from "../../lib/ui";

type Tab = "profile" | "stats" | "leaderboard" | "badges" | "inventory" | "challenges" | "settings";

const tabs: Array<{ id: Tab; label: string; icon: typeof User }> = [
  { id: "profile", label: "Проф.", icon: User },
  { id: "stats", label: "Стат.", icon: BarChart3 },
  { id: "leaderboard", label: "Топ", icon: Trophy },
  { id: "badges", label: "Бейджі", icon: Medal },
  { id: "inventory", label: "Інв.", icon: Backpack },
  { id: "challenges", label: "Викл.", icon: Award },
  { id: "settings", label: "Ще", icon: Settings }
];

const STATUS_LABEL = { clean: "чесна гра", reduced: "XP зменшено", voided: "не зараховано" } as const;
const REFRESH_MS = 30_000;

const isTheme = (v: unknown): v is Theme => v === "system" || v === "light" || v === "dark";

/** Opens site links in a new tab (works the same in Chrome, Firefox and Safari popups). */
function SiteLink({ path, className = "button secondary", children }: { path: string; className?: string; children: ReactNode }) {
  const href = path.startsWith("http") ? path : `${API_URL}${path}`;
  return (
    <a
      className={className}
      href={href}
      target="_blank"
      rel="noreferrer"
      onClick={(e) => {
        e.preventDefault();
        void browser.tabs.create({ url: href });
        window.close();
      }}
    >
      {children}
    </a>
  );
}

export function Popup() {
  const { status, reload } = useStatus(true);
  const [dashboard, setDashboard] = useState<ExtensionDashboard | null>(null);
  const [tab, setTab] = useState<Tab>("profile");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [theme, setThemeState] = useState<Theme>("system");
  const [fairPlayBusy, setFairPlayBusy] = useState(false);
  const [resending, setResending] = useState(false);
  const version = browser.runtime.getManifest().version;
  const connected = Boolean(status?.connected);

  useEffect(() => {
    void browser.storage.local.get("theme").then((v) => {
      const value = (v as { theme?: unknown }).theme;
      if (isTheme(value)) setThemeState(value);
    });
  }, []);

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);

  const refreshDashboard = useCallback(async (force: boolean) => {
    setBusy(true);
    const reply = await send({ type: "dashboard:get", refresh: force });
    setBusy(false);
    if (!reply) return;
    if (reply.ok) {
      setDashboard(reply.dashboard);
      setError(reply.stale ? "Не вдалося оновити дані — показано збережені." : null);
    } else if (reply.reason === "not_connected") {
      setDashboard(null);
    } else {
      if (reply.dashboard) setDashboard(reply.dashboard);
      setError(reply.message ?? "Не вдалося оновити дані");
    }
  }, []);

  useEffect(() => {
    if (!connected) {
      setDashboard(null);
      return;
    }
    void refreshDashboard(false).then(() => refreshDashboard(true));
    const onVisibility = () => {
      if (document.visibilityState === "visible") void refreshDashboard(false);
    };
    const interval = window.setInterval(() => void refreshDashboard(true), REFRESH_MS);
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [connected, status?.user?.id, refreshDashboard]);

  const earnedBadges = useMemo(() => (dashboard?.badges ?? []).filter((badge) => badge.earned_at), [dashboard]);

  function chooseTheme(next: Theme) {
    setThemeState(next);
    void browser.storage.local.set({ theme: next });
  }

  function openLogin(provider?: "google" | "discord") {
    void send({ type: "login:open", provider }).then(() => window.close());
  }

  function resend() {
    setResending(true);
    void send({ type: "unsent:retry" }).then(() => setResending(false));
  }

  function logout() {
    void send({ type: "auth:logout" }).then(() => {
      setDashboard(null);
      setTab("profile");
      void reload(false);
    });
  }

  if (!status) {
    return (
      <main className="popup">
        <Hero />
        <p className="muted">Завантаження…</p>
      </main>
    );
  }

  const me = status.me;
  const p = dashboard?.profile;
  const username = p?.username || me?.username || status.user?.username || "";
  const displayName = p?.display_name || me?.display_name || username || "Акаунт підключено";
  const avatarUrl = p?.avatar_url || me?.avatar_url || null;
  const totalXp = p?.total_xp ?? me?.total_xp ?? 0;
  const rank = p?.current_rank ?? me?.current_rank ?? "";
  const streak = p?.current_streak ?? me?.current_streak ?? 0;
  const coins = p?.coin_balance ?? status.coins ?? 0;
  const lastResult = status.lastResult;

  return (
    <main className="popup">
      <Hero>
        {connected && (
          <button type="button" className="iconButton" onClick={() => void Promise.all([refreshDashboard(true), reload(true)])} aria-label="Оновити">
            <RefreshCw size={17} className={busy ? "spin" : ""} />
          </button>
        )}
      </Hero>

      {connected ? (
        <>
          <nav className="tabs" aria-label="Розділи розширення">
            {tabs.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.id}
                  type="button"
                  className={tab === item.id ? "tab active" : "tab"}
                  onClick={() => setTab(item.id)}
                  title={item.label}
                  aria-pressed={tab === item.id}
                >
                  <Icon size={15} />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {error && <p className="error">{error}</p>}

          {tab === "profile" && (
            <section className="card">
              <div className="avatar">{avatarUrl ? <img src={avatarUrl} alt="" /> : (username.slice(0, 2).toUpperCase() || "NA")}</div>
              <h2>{displayName}</h2>
              <p className="muted">
                {username ? `@${username}` : ""}
                {` · Рівень ${getLevel(totalXp)}`}
                {rank ? ` · ${rank}` : ""}
              </p>
              <div className="stats">
                <div>
                  <strong>{totalXp.toLocaleString("uk-UA")}</strong>
                  <span>
                    <Trophy size={11} /> XP
                  </span>
                </div>
                <div>
                  <strong>{coins.toLocaleString("uk-UA")} ₴</strong>
                  <span>гривеньки</span>
                </div>
                <div>
                  <strong>{streak}</strong>
                  <span>
                    <Flame size={11} /> стрік
                  </span>
                </div>
              </div>
              {me?.active_sanction ? (
                <p className="sanction">
                  Діє обмеження
                  {me.active_sanction.expires_at ? ` до ${new Date(me.active_sanction.expires_at).toLocaleString("uk-UA")}` : ""}.
                </p>
              ) : null}
              {status.unsent > 0 ? (
                <div className="lastResult" aria-label="Ненадіслані результати">
                  <strong>Ненадіслані результати: {status.unsent}</strong>
                  <p>Ми зберегли їх і спробуємо надіслати ще раз автоматично протягом 6 годин.</p>
                  <button type="button" className="button secondary" disabled={resending} onClick={resend}>
                    <RefreshCw size={16} className={resending ? "spin" : ""} />
                    {resending ? "Надсилаю…" : "Надіслати ще раз"}
                  </button>
                </div>
              ) : null}
              {lastResult ? (
                <div className="lastResult" aria-label="Остання сесія">
                  <div className="row">
                    <strong>Остання сесія</strong>
                    {lastResult.result ? (
                      <span className={`statusBadge ${lastResult.result.integrity.status}`}>{STATUS_LABEL[lastResult.result.integrity.status]}</span>
                    ) : (
                      <span className="statusBadge voided">помилка</span>
                    )}
                  </div>
                  <p>
                    {lastResult.title ?? lastResult.test_key} · {lastResult.score}/{lastResult.total}
                  </p>
                  <p>
                    {lastResult.result
                      ? `${lastResult.result.integrity.status === "voided" ? "XP не нараховано" : `+${lastResult.result.xp_earned} XP`}${
                          lastResult.result.coins_earned ? ` · +${lastResult.result.coins_earned} ₴` : ""
                        } — ${lastResult.result.integrity.message}`
                      : lastResult.error}
                  </p>
                </div>
              ) : null}
              <SiteLink path={username ? `/profile/${encodeURIComponent(username)}` : "/profile/me"} className="button">
                <ExternalLink size={16} />
                Відкрити профіль
              </SiteLink>
            </section>
          )}

          {tab === "stats" && (
            <section className="card">
              <div className="stats compact">
                <div>
                  <strong>{p?.tests_completed ?? me?.tests_completed ?? 0}</strong>
                  <span>тестів</span>
                </div>
                <div>
                  <strong>{p?.longest_streak ?? 0}</strong>
                  <span>кращий стрік</span>
                </div>
                <div>
                  <strong>{dashboard?.inventory?.count ?? 0}</strong>
                  <span>інвентар</span>
                </div>
              </div>
              <h2>Останні тести</h2>
              <div className="list">
                {(dashboard?.recent_sessions ?? []).length === 0 ? (
                  <p className="muted">Поки немає збережених тестів.</p>
                ) : (
                  dashboard?.recent_sessions.map((session) => (
                    <div className="rowItem" key={session.id}>
                      <span>
                        {session.subjects?.icon ?? "🧪"} {session.subjects?.name_ua ?? "НМТ"}
                      </span>
                      <strong>
                        {session.score}/{session.total_questions} · +{session.xp_earned} XP
                      </strong>
                    </div>
                  ))
                )}
              </div>
              <SiteLink path="/stats">
                <BarChart3 size={16} />
                Уся статистика
              </SiteLink>
            </section>
          )}

          {tab === "leaderboard" && (
            <section className="card">
              <h2>Лідерборд</h2>
              <div className="list">
                {(dashboard?.leaderboard ?? []).length === 0 ? (
                  <p className="muted">Рейтинг поки порожній.</p>
                ) : (
                  dashboard?.leaderboard.map((row, index) => (
                    <div className="rowItem" key={row.username}>
                      <span>
                        {index + 1}. {row.display_name ?? row.username}
                      </span>
                      <strong>{row.total_xp.toLocaleString("uk-UA")} XP</strong>
                    </div>
                  ))
                )}
              </div>
              <SiteLink path="/leaderboard">
                <Trophy size={16} />
                Повний топ
              </SiteLink>
            </section>
          )}

          {tab === "badges" && (
            <section className="card">
              <h2>
                Бейджі {earnedBadges.length}/{dashboard?.badges.length ?? 0}
              </h2>
              <div className="badgeGrid">
                {(dashboard?.badges ?? []).slice(0, 12).map((badge) => (
                  <div
                    key={badge.slug}
                    className={badge.earned_at ? "badge earned" : "badge"}
                    title={badge.description_ua ?? badge.descriptionUa ?? undefined}
                  >
                    <span>{badge.emoji}</span>
                    <strong>{badge.name_ua ?? badge.nameUa}</strong>
                    {!badge.earned_at && badge.progress && <i style={{ width: `${Math.max(0, Math.min(100, badge.progress.percent))}%` }} />}
                  </div>
                ))}
              </div>
              <SiteLink path="/badges">
                <Medal size={16} />
                Усі бейджі
              </SiteLink>
            </section>
          )}

          {tab === "inventory" && (
            <section className="card">
              <h2>Інвентар {dashboard?.inventory?.count ?? 0}</h2>
              <div className="list">
                {(dashboard?.inventory?.recent ?? []).length === 0 ? (
                  <p className="muted">Поки немає предметів або нагород.</p>
                ) : (
                  dashboard?.inventory?.recent.map((item) => (
                    <div className="rowItem" key={item.id}>
                      <span>{item.title_ua}</span>
                      <strong>{item.amount_coins ? `${item.amount_coins > 0 ? "+" : ""}${item.amount_coins} ₴` : item.event_type}</strong>
                    </div>
                  ))
                )}
              </div>
              <SiteLink path="/inventory">
                <Backpack size={16} />
                Відкрити інвентар
              </SiteLink>
            </section>
          )}

          {tab === "challenges" && (
            <section className="card">
              <h2>Щоденний виклик</h2>
              {dashboard?.season?.cycle && (
                <div className="seasonBox">
                  <div className="seasonHead">
                    <CalendarDays size={16} />
                    <strong>{dashboard.season.cycle.name_ua}</strong>
                  </div>
                  <div className="progress">
                    <span style={{ width: `${dashboard.season.cycle.percent_elapsed}%` }} />
                  </div>
                  <p>{dashboard.season.cycle.days_left} дн. до фінішу циклу</p>
                </div>
              )}
              {dashboard?.season?.event && (
                <div className="seasonBox event">
                  <div className="seasonHead">
                    <Trophy size={16} />
                    <strong>{dashboard.season.event.name_ua}</strong>
                  </div>
                  <div className="progress">
                    <span style={{ width: `${dashboard.season.event.percent_elapsed}%` }} />
                  </div>
                  <p>
                    {dashboard.season.event.xp_in_season.toLocaleString("uk-UA")} XP у події · {dashboard.season.event.days_left} дн. залишилось
                  </p>
                  <div className="milestones">
                    {dashboard.season.event.milestones.map((milestone) => (
                      <span key={milestone.xp_required} className={milestone.reached ? "done" : ""}>
                        {milestone.label}
                      </span>
                    ))}
                  </div>
                </div>
              )}
              {dashboard?.daily_challenge ? (
                <div className="challenge">
                  <strong>
                    {dashboard.daily_challenge.subjects?.icon} {dashboard.daily_challenge.title_ua}
                  </strong>
                  <p>{dashboard.daily_challenge.description_ua}</p>
                  <span>
                    {dashboard.daily_challenge.min_score_percent}%+ · {dashboard.daily_challenge.xp_reward} XP
                  </span>
                </div>
              ) : (
                <p className="muted">Сьогоднішній виклик ще не створено.</p>
              )}
              <SiteLink path="/challenges">
                <Award size={16} />
                Виклики
              </SiteLink>
            </section>
          )}

          {tab === "settings" && (
            <section className="card">
              <h2>Налаштування</h2>
              <ThemeRow theme={theme} onChange={chooseTheme} />
              <label className="fairPlay">
                <span>
                  <strong>
                    <ShieldCheck size={13} /> Режим чесної гри
                  </strong>
                  <small>
                    Розширення бачить лише, чи відкриті вкладки ШІ-сервісів під час тесту, не читає їх вміст. Чесні сесії отримують позначку
                    «чесна гра».
                  </small>
                </span>
                <input
                  type="checkbox"
                  className="switch"
                  role="switch"
                  aria-label={FAIR_PLAY_TEXT}
                  aria-checked={status.fairPlay}
                  checked={status.fairPlay}
                  disabled={fairPlayBusy}
                  onChange={(e) => {
                    const want = e.currentTarget.checked;
                    setFairPlayBusy(true);
                    void setFairPlay(want).then(() => {
                      setFairPlayBusy(false);
                      void reload(false);
                    });
                  }}
                />
              </label>
              <SiteLink path="/profile/edit" className="button">
                <LayoutDashboard size={16} />
                Редагувати профіль
              </SiteLink>
              <SiteLink path="/settings">
                <Settings size={16} />
                Налаштування сайту
              </SiteLink>
              <SiteLink path="/shop">
                <ExternalLink size={16} />
                Крамниця на сайті
              </SiteLink>
              <button type="button" className="button secondary" onClick={logout}>
                <LogOut size={16} />
                Вийти
              </button>
            </section>
          )}
        </>
      ) : (
        <section className="card">
          <h2>Увійди, щоб збирати XP</h2>
          <p className="muted">Після входу розширення автоматично збереже результат тесту на zno.osvita.ua.</p>
          <button type="button" className="button" onClick={() => openLogin("google")}>
            <Chrome size={16} />
            Увійти через Google
          </button>
          <button type="button" className="button secondary" onClick={() => openLogin("discord")}>
            <MessageCircle size={16} />
            Увійти через Discord
          </button>
          <div className="divider" />
          <button type="button" className="button secondary" onClick={() => openLogin()}>
            <ExternalLink size={16} />
            Пошта / реєстрація
          </button>
          <ThemeRow theme={theme} onChange={chooseTheme} />
        </section>
      )}

      <footer>
        Версія {version} · Працює на zno.osvita.ua
        <div className="linkRow">
          <a
            href="#"
            onClick={(e) => {
              e.preventDefault();
              void browser.tabs.create({ url: browser.runtime.getURL("/onboarding.html") });
              window.close();
            }}
          >
            Як це працює
          </a>
          <SiteLink path="/privacy-policy" className="">
            Конфіденційність
          </SiteLink>
        </div>
      </footer>
    </main>
  );
}

function Hero({ children }: { children?: ReactNode }) {
  return (
    <section className="hero">
      <img className="logo" src="/icons/icon_nobg.png" alt="" />
      <div>
        <h1>НМТ Арена</h1>
        <p>
          XP для реальних тестів <span className="beta">Бета</span>
        </p>
      </div>
      {children}
    </section>
  );
}

function ThemeRow({ theme, onChange }: { theme: Theme; onChange: (t: Theme) => void }) {
  return (
    <div className="themeRow" role="group" aria-label="Тема">
      <button type="button" className={theme === "system" ? "active" : ""} onClick={() => onChange("system")}>
        <Settings size={14} />
        Системна
      </button>
      <button type="button" className={theme === "light" ? "active" : ""} onClick={() => onChange("light")}>
        <Sun size={14} />
        Світла
      </button>
      <button type="button" className={theme === "dark" ? "active" : ""} onClick={() => onChange("dark")}>
        <Moon size={14} />
        Темна
      </button>
    </div>
  );
}
