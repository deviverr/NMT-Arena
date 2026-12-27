import { redirect } from "next/navigation";
import { signedInDestination } from "@/lib/redirect";
import { createServerSupabase } from "@/lib/supabase/server";
import { LoginForm } from "./LoginForm";

export const dynamic = "force-dynamic";

export default async function LoginPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const destination = signedInDestination(await searchParams);
  if (destination) {
    const { data } = await createServerSupabase().auth.getUser().catch(() => ({ data: { user: null } }));
    if (data.user) redirect(destination);
  }
  return <LoginForm />;
}
