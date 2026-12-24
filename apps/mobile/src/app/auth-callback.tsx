import { useEffect, useState } from "react";
import { router, useGlobalSearchParams } from "expo-router";
import * as Linking from "expo-linking";
import { Button, Loading, Screen, Text } from "@/components/ui";
import { authErrorMessage } from "@nmt-arena/shared";
import { goHome } from "@/lib/links";
import { completeAuthRedirect } from "@/lib/oauth";
import { supabase } from "@/lib/supabase";

/** Landing route for nmtarena://auth-callback (OAuth / email links opened outside the auth browser). */
export default function AuthCallback() {
  const params = useGlobalSearchParams();
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    const query = new URLSearchParams(Object.entries(params).flatMap(([k, v]) => (typeof v === "string" ? [[k, v]] : []))).toString();
    void completeAuthRedirect(`${Linking.createURL("auth-callback")}?${query}`)
      .then(goHome)
      .catch(async (err) => {
        // An old or repeated link is no problem when the user is already signed in.
        const { data } = await supabase.auth.getSession();
        if (data.session) goHome();
        else setError(authErrorMessage(err, "Не вдалося увійти."));
      });
  }, [params]);
  if (!error) return <Loading />;
  return (
    <Screen>
      <Text variant="h2">Вхід не вдався</Text>
      <Text variant="muted">{error}</Text>
      <Button title="Спробувати ще" onPress={() => router.replace("/login")} />
    </Screen>
  );
}
