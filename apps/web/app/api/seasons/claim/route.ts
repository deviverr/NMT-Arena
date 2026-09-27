import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(
    { error: "Отримання нагород сезонного пропуску вимкнено. Місячні події тепер показують безкоштовні віхи прогресу." },
    { status: 410 }
  );
}
