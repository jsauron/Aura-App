import React, { useEffect, useState } from "react";
import { Alert, AppState, Switch, Text, View } from "react-native";
import * as Secure from "expo-secure-store";
import { native } from "./Extras";

import { desiredIcon } from "./iconCalendar";
let switching = Promise.resolve();
async function applyIcon(
  score: number,
  enabled: boolean,
  active: () => boolean,
) {
  if (!native) throw new Error("iOS requis");
  const icons = await import("expo-alternate-app-icons");
  if (!active() || AppState.currentState !== "active") return;
  if (!icons.supportsAlternateIcons) throw new Error("Non pris en charge");
  const current = icons.getAppIconName();
  const name = desiredIcon(new Date(), score, enabled, current);
  if (current !== name) await icons.setAlternateAppIcon(name);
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
    if (enabled === null || score === undefined) return;
    let live = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const sync = () => {
      clearTimeout(timer);
      if (!live || AppState.currentState !== "active") return;
      switching = switching
        .then(() => applyIcon(score, enabled, () => live))
        .then(() => {
          if (live) setError(false);
        })
        .catch(() => {
          if (live) setError(true);
        });
      const now = new Date();
      const midnight = new Date(
        now.getFullYear(),
        now.getMonth(),
        now.getDate() + 1,
      );
      timer = setTimeout(sync, midnight.getTime() - now.getTime() + 250);
    };
    sync();
    const sub = AppState.addEventListener("change", sync);
    return () => {
      live = false;
      clearTimeout(timer);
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
            ? "L’icône suit ton aura et les fêtes à l’ouverture. iOS peut afficher une confirmation."
            : "L’icône reste la même quand ton aura change."}
      </Text>
    </View>
  );
}
