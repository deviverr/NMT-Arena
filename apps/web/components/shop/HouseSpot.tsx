"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { BookOpen, Flame, HeartHandshake, Puzzle, Swords } from "lucide-react";
import { MONOBANK_JAR_URL } from "@/components/legal/meta";

// First-party "spot" shown instead of a Google rewarded ad when the ad script is blocked.
// Everything is served from our own origin (no ad network), so blockers leave it alone and
// AdSense policies are not involved. Class names deliberately avoid ad/promo/sponsor words
// that cosmetic filter lists hide.

type Spot = { icon: typeof BookOpen; title: string; text: string; href: string; cta: string; external?: boolean };

const SPOTS: Spot[] = [
  {
    icon: BookOpen,
    title: "Усе про НМТ в одному місці",
    text: "Реєстрація, дати, шкала 100–200, план підготовки на 12 тижнів і чекліст на день тесту.",
    href: "/resources",
    cta: "Відкрити ресурси"
  },
  {
    icon: Puzzle,
    title: "Розширення для zno.osvita.ua",
    text: "Проходь тести як завжди — XP, стріки й гривеньки нараховуються автоматично.",
    href: "/install",
    cta: "Встановити"
  },
  {
    icon: Swords,
    title: "Виклич друга на дуель",
    text: "Хто краще напише тест — забирає гривеньки. Дух змагання мотивує краще за будильник.",
    href: "/duels",
    cta: "До дуелей"
  },
  {
    icon: Flame,
    title: "Щоденний виклик",
    text: "Нове завдання щодня: предмет, мінімальний бал і бонусний XP. Встигни до опівночі.",
    href: "/challenges",
    cta: "Сьогоднішній виклик"
  },
  {
    icon: HeartHandshake,
    title: "Підтримай НМТ Арену",
    text: "Проєкт безкоштовний і без pay-to-win. Банка Monobank допомагає платити за сервер.",
    href: MONOBANK_JAR_URL,
    cta: "Банка Monobank",
    external: true
  }
];

type Props = {
  seconds: number;
  reward: number;
  onDone: () => void;
  onShowHelp: () => void;
};

export function HouseSpot({ seconds, reward, onDone, onShowHelp }: Props) {
  const spot = useMemo(() => SPOTS[Math.floor(Math.random() * SPOTS.length)] ?? SPOTS[0]!, []);
  const [left, setLeft] = useState(seconds);

  useEffect(() => {
    const started = Date.now();
    const timer = window.setInterval(() => {
      const remainingS = Math.max(0, seconds - Math.floor((Date.now() - started) / 1000));
      setLeft(remainingS);
      if (remainingS === 0) window.clearInterval(timer);
    }, 250);
    return () => window.clearInterval(timer);
  }, [seconds]);

  const Icon = spot.icon;
  const progress = Math.min(100, ((seconds - left) / seconds) * 100);

  return (
    <div className="grid gap-4">
      <div className="rounded-3xl border border-line bg-card p-5">
        <span className="grid size-12 place-items-center rounded-2xl bg-arena-500/15 text-arena-600 dark:text-arena-300">
          <Icon className="size-6" aria-hidden />
        </span>
        <h3 className="mt-3 text-xl font-black">{spot.title}</h3>
        <p className="mt-1 text-sm text-muted">{spot.text}</p>
        {spot.external ? (
          <a className="mt-3 inline-block text-sm font-bold text-arena-600 hover:underline" href={spot.href} target="_blank" rel="noopener noreferrer">
            {spot.cta} →
          </a>
        ) : (
          <Link className="mt-3 inline-block text-sm font-bold text-arena-600 hover:underline" href={spot.href} target="_blank">
            {spot.cta} →
          </Link>
        )}
      </div>

      <div className="h-2 overflow-hidden rounded-full bg-line" aria-hidden>
        <div className="h-full rounded-full bg-arena-500 transition-[width] duration-200" style={{ width: `${progress}%` }} />
      </div>

      <button type="button" className="arena-button disabled:opacity-60" disabled={left > 0} onClick={onDone}>
        {left > 0 ? `Винагорода через ${left} с` : `Забрати +₴ ${reward}`}
      </button>

      <button type="button" className="text-center text-xs font-semibold text-muted hover:underline" onClick={onShowHelp}>
        Хочеш бачити рекламу Google? Дізнайся, як дозволити її на сайті
      </button>
    </div>
  );
}
