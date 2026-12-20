import React, { useEffect, useState } from "react";
import {
  Animated,
  Pressable,
  ScrollView,
  Text,
  useColorScheme,
  View,
} from "react-native";
import { LinearGradient } from "expo-linear-gradient";
import * as Secure from "expo-secure-store";
import { tint } from "./Extras";

type Member = { name: string; score: number };
type Preview = { me: Member; friends: Member[]; at: number; session: string };
const cacheKey = "aura.preview.v1";
export const clearPreview = () => Secure.deleteItemAsync(cacheKey);
export function savePreview(
  session: string,
  me: Member,
  friends: (Member & { accepted?: number })[],
) {
  const small = ({ name, score }: Member) => ({ name, score });
  const preview: Preview = {
    me: small(me),
    friends: friends
      .filter((f) => f.accepted)
      .slice(0, 24)
      .map(small),
    at: Date.now(),
    session: session.slice(-16),
  };
  return Secure.setItemAsync(cacheKey, JSON.stringify(preview));
}
export async function loadPreview(
  session: string,
): Promise<Preview | undefined> {
  try {
    const value = await Secure.getItemAsync(cacheKey);
    if (!value) return;
    const preview: Preview = JSON.parse(value);
    if (
      preview.session === session.slice(-16) &&
      Date.now() - preview.at < 86400000 &&
      Number.isFinite(preview.me.score) &&
      Array.isArray(preview.friends)
    )
      return preview;
  } catch {
    /* The server can still restore the session without a preview. */
  }
}
export function Opening({
  mode,
  preview,
  failed,
  retry,
}: {
  mode: string | null;
  preview?: Preview;
  failed: boolean;
  retry: () => void;
}) {
  const system = useColorScheme(),
    dark = (mode || system) === "dark";
  const [pulse] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const anim = Animated.loop(
      Animated.sequence(
        [1, 0].map((toValue) =>
          Animated.timing(pulse, {
            toValue,
            duration: 900,
            useNativeDriver: true,
          }),
        ),
      ),
    );
    anim.start();
    return () => anim.stop();
  }, [pulse]);
  const color = preview ? tint(preview.me.score) : "#9164ff",
    ink = dark ? "#fcfaff" : "#211942",
    muted = dark ? "#c5bfde" : "#5f567d";
  const signed = (n: number) => (n > 0 ? "+" + n : String(n));
  return (
    <LinearGradient
      colors={
        dark
          ? ["#100e20", "#221c41", "#121323"]
          : ["#f5f2ff", "#dfdcff", "#e4faf8"]
      }
      style={{ flex: 1 }}
    >
      <ScrollView
        contentContainerStyle={{
          flexGrow: 1,
          alignItems: "center",
          justifyContent: "center",
          paddingVertical: 67,
          paddingHorizontal: 28,
          gap: 16,
        }}
      >
        <View
          style={{
            width: 124,
            height: 124,
            justifyContent: "center",
            alignItems: "center",
          }}
        >
          <Animated.View
            style={{
              position: "absolute",
              width: 118,
              height: 118,
              borderRadius: 59,
              backgroundColor: color,
              opacity: pulse.interpolate({
                inputRange: [0, 1],
                outputRange: [0.13, 0.28],
              }),
              transform: [
                {
                  scale: pulse.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.9, 1.22],
                  }),
                },
              ],
            }}
          />
          <Animated.View
            style={{
              shadowColor: color,
              shadowRadius: 24,
              shadowOpacity: 0.9,
              shadowOffset: { width: 0, height: 4 },
              transform: [
                {
                  scale: pulse.interpolate({
                    inputRange: [0, 1],
                    outputRange: [0.96, 1.06],
                  }),
                },
              ],
            }}
          >
            <LinearGradient
              colors={["#ffffff", color, "#15132b"]}
              start={{ x: 0.2, y: 0.06 }}
              end={{ x: 0.75, y: 1 }}
              style={{
                width: 92,
                height: 92,
                borderRadius: 46,
                borderWidth: 1,
                borderColor: "#ffffff88",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Text style={{ color: "white", fontSize: 39 }}>✦</Text>
            </LinearGradient>
          </Animated.View>
        </View>
        <Text
          style={{
            fontSize: 40,
            fontWeight: "800",
            letterSpacing: -1.7,
            color: ink,
          }}
        >
          aura
        </Text>
        {preview && (
          <Text style={{ color: ink, fontSize: 21, fontWeight: "700" }}>
            @{preview.me.name} · {signed(preview.me.score)}
          </Text>
        )}
        <Text
          accessibilityLiveRegion="polite"
          style={{ color: muted, textAlign: "center" }}
        >
          {failed
            ? "Synchronisation impossible. Vérifie ta connexion."
            : preview
              ? "Actualisation de ton cercle…"
              : "Ouverture d’Aura…"}
        </Text>
        {failed && (
          <Pressable
            accessibilityRole="button"
            onPress={retry}
            style={{
              backgroundColor: ink,
              paddingVertical: 14,
              paddingHorizontal: 28,
              borderRadius: 28,
            }}
          >
            <Text
              style={{ fontWeight: "700", color: dark ? "#15132b" : "white" }}
            >
              Réessayer
            </Text>
          </Pressable>
        )}
        {preview && (
          <View
            style={{
              width: "100%",
              maxWidth: 420,
              borderRadius: 24,
              backgroundColor: dark ? "#ffffff11" : "#ffffff80",
              padding: 18,
              gap: 12,
            }}
          >
            <Text style={{ color: muted, fontSize: 13 }}>
              Dernière synchro ·{" "}
              {new Date(preview.at).toLocaleString("fr-FR", {
                day: "numeric",
                month: "short",
                hour: "2-digit",
                minute: "2-digit",
              })}
            </Text>
            {preview.friends.map((f) => (
              <View
                key={f.name}
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  gap: 8,
                }}
              >
                <Text numberOfLines={1} style={{ color: ink, flexShrink: 1 }}>
                  @{f.name}
                </Text>
                <Text style={{ color: ink, fontWeight: "700" }}>
                  {signed(f.score)}
                </Text>
              </View>
            ))}
          </View>
        )}
      </ScrollView>
    </LinearGradient>
  );
}
