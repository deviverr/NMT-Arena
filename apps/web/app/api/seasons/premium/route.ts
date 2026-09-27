import { NextResponse } from "next/server";

export async function POST() {
  return NextResponse.json(
    { error: "Платні сезонні пропуски вимкнено. Сезони тепер мають лише безкоштовний прогрес." },
    { status: 410 }
  );
}
