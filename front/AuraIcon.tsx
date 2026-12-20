import React, { useEffect, useState } from "react";
import { Alert, AppState, Switch, Text, View } from "react-native";
import * as Secure from "expo-secure-store";
import { native } from "./Extras";

export function iconFor(score: number) {
  return score <= -750
    ? "Night"
    : score < 0
      ? "Ruby"
      : score === 0
        ? "Mist"
        : score < 250
          ? null
          : score < 500
            ? "Nova"
            : score < 750
              ? "Mint"
              : "Sun";
}
let switching = false;
async function applyIcon(score: number) {
  if (!native) throw new Error("iOS requis");
  if (switching) return;
  switching = true;
  try {
    const icons = await import("expo-alternate-app-icons");
    if (!icons.supportsAlternateIcons) throw new Error("Non pris en charge");
    const name = iconFor(score);
    if (icons.getAppIconName() !== name) await icons.setAlternateAppIcon(name);
  } finally {
    switching = false;
  }
}
export function useAuraIcon(id: number | undefined, score: number | undefined) {
  const key = id ? "aura.autoIcon." + id : null;
  const [preference, setPreference] = useState<{
    key: string;
    enabled: boolean;
  }>();
  const enabled = preference?.key === key ? preference.enabled : null;
  const [error, setError] = useState(false);
  useEffect(() => {
    if (!native || !key) return;
    let live = true;
    Secure.getItemAsync(key)
      .then((value) => {
        if (live) {
          setError(false);
          setPreference({ key, enabled: value !== "off" });
        }
      })
      .catch(() => {
        if (live) setError(true);
      });
    return () => {
      live = false;
    };
  }, [key]);
  useEffect(() => {
    if (!enabled || score === undefined) return;
    let live = true;
    const sync = () => {
      if (AppState.currentState === "active")
        void applyIcon(score)
          .then(() => {
            if (live) setError(false);
          })
          .catch(() => {
            if (live) setError(true);
          });
    };
    sync();
    const sub = AppState.addEventListener("change", (state) => {
      if (state === "active") sync();
    });
    return () => {
      live = false;
      sub.remove();
    };
  }, [enabled, score]);
  async function toggle(on: boolean) {
    if (!key) return;
    try {
      await Secure.setItemAsync(key, on ? "on" : "off");
      setError(false);
      setPreference({ key, enabled: on });
    } catch {
      Alert.alert("Impossible d’enregistrer ce réglage.");
    }
  }
  return { enabled, error, toggle };
}
export function IconControl({
  setting,
  ink,
  muted,
}: {
  setting: ReturnType<typeof useAuraIcon>;
  ink: string;
  muted: string;
}) {
  if (!native) return null;
  return (
    <View style={{ gap: 6 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
        <Text style={{ flex: 1, color: ink, fontSize: 16, fontWeight: "600" }}>
          Icône automatique
        </Text>
        <Switch
          accessibilityLabel="Adapter automatiquement l’icône à mon aura"
          value={!!setting.enabled}
          onValueChange={setting.toggle}
          disabled={setting.enabled === null}
        />
      </View>
      <Text style={{ color: muted, fontSize: 13, lineHeight: 18 }}>
        {setting.error
          ? "Icône indisponible. Réessaie à la prochaine ouverture."
          : setting.enabled
            ? "L’icône suit ton aura à l’ouverture et quand ton score change. iOS peut afficher une confirmation."
            : "L’icône reste la même quand ton aura change."}
      </Text>
    </View>
  );
}
