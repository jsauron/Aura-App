import React, { useEffect, useState } from "react";
import {
  Alert,
  AppState,
  Linking,
  Pressable,
  Switch,
  Text,
  View,
} from "react-native";
import Constants from "expo-constants";
import * as Notifications from "expo-notifications";

type Props = {
  enabled?: boolean;
  busy: boolean;
  ink: string;
  muted: string;
  call: (action: string, params: object) => Promise<boolean>;
};
export function PushControl({ enabled, busy, ink, muted, call }: Props) {
  const [granted, setGranted] = useState<boolean | null>(null),
    [saving, setSaving] = useState(false);
  useEffect(() => {
    let live = true;
    const read = () =>
      Notifications.getPermissionsAsync()
        .then((p) => {
          if (live) setGranted(p.granted);
        })
        .catch(() => {
          if (live) setGranted(false);
        });
    void read();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") void read();
    });
    return () => {
      live = false;
      sub.remove();
    };
  }, []);
  async function toggle(on: boolean) {
    if (saving || busy) return;
    setSaving(true);
    try {
      if (!on) {
        await call("push", { push: null });
        return;
      }
      const projectId =
        Constants.easConfig?.projectId ||
        Constants.expoConfig?.extra?.eas?.projectId;
      if (!projectId || Constants.executionEnvironment === "storeClient")
        return Alert.alert(
          "Notifications",
          "Utilise la version TestFlight pour activer les notifications.",
        );
      const permission = await Notifications.requestPermissionsAsync();
      setGranted(permission.granted);
      if (!permission.granted)
        return Alert.alert(
          "Notifications désactivées",
          "Autorise Aura dans les réglages de ton iPhone.",
          [
            { text: "Annuler", style: "cancel" },
            { text: "Réglages", onPress: () => void Linking.openSettings() },
          ],
        );
      const push = (await Notifications.getExpoPushTokenAsync({ projectId }))
        .data;
      const registered = await call("push", { push, test: true });
      if (registered && enabled === undefined)
        Alert.alert(
          "Notifications activées",
          "Le test à distance sera disponible après la mise à jour du serveur.",
        );
    } catch {
      Alert.alert(
        "Notifications indisponibles",
        "Impossible d’enregistrer cet appareil. Réessaie dans un instant.",
      );
    } finally {
      setSaving(false);
    }
  }
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: "row", gap: 12, alignItems: "center" }}>
        <Text style={{ color: ink, fontWeight: "600", fontSize: 16, flex: 1 }}>
          Notifications
        </Text>
        {enabled === undefined ? (
          <Pressable
            accessibilityRole="button"
            disabled={busy || saving || granted === null}
            onPress={() => toggle(true)}
          >
            <Text style={{ color: ink, fontWeight: "600", padding: 10 }}>
              Activer
            </Text>
          </Pressable>
        ) : (
          <Switch
            accessibilityLabel="Notifications sur cet appareil"
            disabled={busy || saving || granted === null}
            value={!!enabled && !!granted}
            onValueChange={toggle}
          />
        )}
      </View>
      <Text style={{ color: muted, fontSize: 13, lineHeight: 18 }}>
        {enabled === undefined
          ? "Pour les couper, utilise les réglages de ton iPhone."
          : saving
            ? "Synchronisation…"
            : enabled && granted
              ? "Votes, défis et verdicts sur cet appareil."
              : "Active-les pour recevoir une notification de test."}
      </Text>
    </View>
  );
}
