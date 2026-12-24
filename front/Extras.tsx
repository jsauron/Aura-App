import React, { useEffect, useRef, useState } from "react";
import {
  View,
  Text,
  Animated,
  Alert,
  Pressable,
  StyleSheet,
  Platform,
} from "react-native";
import Constants from "expo-constants";
import { CameraView, useCameraPermissions } from "expo-camera";
import QRCode from "react-native-qrcode-svg";
import { LinearGradient } from "expo-linear-gradient";
import Svg, { Polyline, Line } from "react-native-svg";
import { captureRef } from "react-native-view-shot";
import { shareAsync } from "expo-sharing";
import * as Haptics from "expo-haptics";
export const native =
  Platform.OS === "ios" && Constants.executionEnvironment !== "storeClient";
export const tint = (score: number) =>
  score <= -750
    ? "#211831"
    : score < 0
      ? "#fa4259"
      : score === 0
        ? "#aaa4bd"
        : score < 250
          ? "#6da9ff"
          : score < 500
            ? "#965aff"
            : score < 750
              ? "#20d7af"
              : "#ffbb39";
export type Month = { gain: number; loss: number; count: number; peak: number };
export type Extra = {
  weekly: { name: string; points: number }[];
  months: Record<string, Month>;
  badges: string[];
  sent: {
    name: string;
    id: number;
    decision: string;
    extraDelta?: number | null;
    extraReason?: string | null;
    challenger?: string | null;
    appealReason?: string | null;
    emoji: string;
    media?: string | null;
    reason: string;
    delta: number;
  }[];
  quests: {
    id: number;
    name: string;
    status: string;
    title: string;
    points: number;
    player: number;
  }[];
};
function useMotion(loop = false) {
  const [v] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const up = Animated.timing(v, {
      toValue: 1,
      duration: loop ? 1500 : 950,
      useNativeDriver: true,
    });
    const anim = loop
      ? Animated.loop(
          Animated.sequence([
            up,
            Animated.timing(v, {
              toValue: 0,
              duration: 1500,
              useNativeDriver: true,
            }),
          ]),
        )
      : up;
    anim.start();
    return () => anim.stop();
  }, [v, loop]);
  return v;
}
export function Halo({
  score,
  children,
}: {
  score: number;
  children: React.ReactNode;
}) {
  const v = useMotion(true);
  return (
    <View>
      <Animated.View
        style={{
          ...StyleSheet.absoluteFill,
          backgroundColor: tint(score),
          shadowColor: tint(score),
          shadowOpacity: 1,
          shadowRadius: 12,
          borderRadius: 90,
          opacity: v.interpolate({
            inputRange: [0, 1],
            outputRange: [0.5, 0.95],
          }),
          transform: [
            {
              scale: v.interpolate({
                inputRange: [0, 1],
                outputRange: [1.08, 1.22],
              }),
            },
          ],
        }}
      />
      {children}
    </View>
  );
}
function Burst() {
  const v = useMotion();
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      {Array.from({ length: 44 }, (_, i) => (
        <Animated.View
          key={i}
          style={{
            position: "absolute",
            top: -20,
            left: ((i * 37) % 100) + "%",
            width: 8,
            height: 14,
            backgroundColor: ["#ffce48", "#46efda", "#ae7bff", "#ff587c"][
              i % 4
            ],
            opacity: v.interpolate({
              inputRange: [0, 0.75, 1],
              outputRange: [1, 1, 0],
            }),
            transform: [
              { translateY: Animated.multiply(v, 350 + (i % 7) * 70) },
              {
                rotate: v.interpolate({
                  inputRange: [0, 1],
                  outputRange: ["0deg", i * 33 + "deg"],
                }),
              },
            ],
          }}
        />
      ))}
    </View>
  );
}
export function Effects({
  score,
  title,
  events,
  weekly,
  name,
}: {
  score?: number;
  title: string;
  events?: { name: string; delta: number; at: number }[];
  weekly?: Extra["weekly"];
  name?: string;
}) {
  const index = weekly?.findIndex((p) => p.name === name) ?? -1;
  const pulse = useRef({ score, on: false });
  const snapshot = JSON.stringify({
    score: score === undefined ? "—" : String(score),
    title: score === undefined ? "Ouvre Aura" : title,
    recent: (events ?? []).slice(0, 1).map((e) => ({
      name: e.name,
      delta: e.delta,
      time: new Date(e.at).toLocaleTimeString("fr-FR", {
        hour: "2-digit",
        minute: "2-digit",
      }),
    })),
    podium: weekly?.slice(0, 3) ?? [],
    viewer: name ?? "",
    rank:
      index < 0
        ? ""
        : (index === 0 ? "1er" : index + 1 + "e") + " sur " + weekly?.length,
  });
  useEffect(() => {
    if (!native) return;
    let live = true;
    void import("./ScoreWidget")
      .then((widget) => {
        if (!live) return;
        if (pulse.current.score !== score)
          pulse.current = { score, on: !pulse.current.on };
        widget.default.updateSnapshot({
          ...JSON.parse(snapshot),
          pulse: pulse.current.on,
        });
      })
      .catch(() => console.warn("Widget indisponible"));
    return () => {
      live = false;
    };
  }, [snapshot, score]);

  const old = useRef({ score, title }),
    [burst, setBurst] = useState(0);
  useEffect(() => {
    const last = old.current;
    old.current = { score, title };
    if (score === undefined || last.score === undefined || last.score === score)
      return;
    const up = last.score < score;
    Haptics.notificationAsync(
      up
        ? Haptics.NotificationFeedbackType.Success
        : Haptics.NotificationFeedbackType.Warning,
    ).catch(() => {});
    if (up && last.title !== title) setBurst((x) => x + 1);
  }, [score, title]);
  return burst ? <Burst key={burst} /> : null;
}
export function Podium({ list, ink }: { list: Extra["weekly"]; ink: string }) {
  const v = useMotion();
  return (
    <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 6 }}>
      {[1, 0, 2]
        .filter((i) => list[i])
        .map((i) => (
          <Animated.View
            key={i}
            style={{
              flex: 1,
              alignItems: "center",
              opacity: v,
              transform: [
                {
                  translateY: v.interpolate({
                    inputRange: [0, 1],
                    outputRange: [35, 0],
                  }),
                },
              ],
            }}
          >
            <Text numberOfLines={1} style={{ color: ink, fontWeight: "600" }}>
              {list[i].name}
            </Text>
            <LinearGradient
              colors={["#9b86ff", "#5940be"]}
              style={{
                height: [116, 86, 66][i],
                width: "100%",
                borderRadius: 18,
                alignItems: "center",
                justifyContent: "center",
                marginTop: 8,
              }}
            >
              <Text style={{ fontSize: 23 }}>{["🥇", "🥈", "🥉"][i]}</Text>
              <Text style={{ color: "white", fontWeight: "700" }}>
                {list[i].points > 0 ? "+" : ""}
                {list[i].points}
              </Text>
            </LinearGradient>
          </Animated.View>
        ))}
    </View>
  );
}
export function Graph({
  score,
  events,
}: {
  score: number;
  events: { delta: number }[];
}) {
  const values = [score];
  for (const e of events) values.unshift(values[0] - e.delta);
  const min = Math.min(...values, 0) - 10,
    max = Math.max(...values, 0) + 10;
  const y = (n: number) => 110 - ((n - min) * 100) / (max - min);
  if (values.length === 1) values.push(score);
  return (
    <Svg
      width="100%"
      height={120}
      viewBox="0 0 300 120"
      preserveAspectRatio="none"
    >
      <Line
        x1="0"
        x2="300"
        y1={y(0)}
        y2={y(0)}
        stroke="#9792ae"
        strokeDasharray="4 4"
      />
      <Polyline
        points={values
          .map((n, i) => [(i * 300) / (values.length - 1), y(n)].join(","))
          .join(" ")}
        stroke={tint(score)}
        strokeWidth={4}
        fill="none"
        strokeLinejoin="round"
      />
    </Svg>
  );
}
export function Scan({ onName }: { onName: (name: string) => void }) {
  const [permission, ask] = useCameraPermissions(),
    [open, set] = useState(false);
  const read = useRef(false);
  return (
    <>
      <Pressable
        onPress={async () => {
          if (!open && !permission?.granted && !(await ask()).granted)
            return Alert.alert("Autorise la caméra dans Réglages.");
          read.current = false;
          set(!open);
        }}
      >
        <Text style={button}>{open ? "Fermer" : "Scanner un QR Aura"}</Text>
      </Pressable>
      {open && (
        <CameraView
          style={{ height: 260 }}
          barcodeScannerSettings={{ barcodeTypes: ["qr"] }}
          onBarcodeScanned={({ data }) => {
            if (read.current) return;
            const m = /^aura:friend:([a-z0-9_]{3,20})$/.exec(data);
            if (m) {
              read.current = true;
              set(false);
              onName(m[1]);
            }
          }}
        />
      )}
    </>
  );
}
const button = {
  textAlign: "center",
  padding: 13,
  backgroundColor: "#6449ce",
  color: "white",
  borderRadius: 21,
  overflow: "hidden",
  fontWeight: "600",
} as const;
export function Code({ name }: { name: string }) {
  return (
    <View
      style={{
        alignSelf: "center",
        padding: 15,
        backgroundColor: "white",
        borderRadius: 18,
      }}
    >
      <QRCode size={156} value={"aura:friend:" + name} />
    </View>
  );
}
export function Recap({
  name,
  months,
}: {
  name: string;
  months: Extra["months"];
}) {
  const ref = useRef<React.ComponentRef<typeof View>>(null),
    [index, set] = useState(0);
  const keys = Object.keys(months).sort().reverse(),
    key = keys[index] || keys[0],
    m = months[key];
  const date = new Date(key + "-15").toLocaleDateString("fr-FR", {
    month: "long",
    year: "numeric",
  });
  return (
    <>
      <View
        ref={ref}
        collapsable={false}
        style={{ width: "100%", aspectRatio: 9 / 16 }}
      >
        <LinearGradient
          colors={["#1b1044", "#6834d2", "#eb68a0"]}
          style={{
            flex: 1,
            padding: "8%",
            justifyContent: "space-evenly",
            overflow: "hidden",
          }}
        >
          <View
            style={{
              position: "absolute",
              width: "113%",
              aspectRatio: 1,
              borderRadius: 500,
              borderWidth: 46,
              borderColor: "#d4f59444",
              right: "-48%",
              top: "15%",
            }}
          />
          <Text style={{ color: "#dcffa5", fontWeight: "800", fontSize: 19 }}>
            ✦ aura / {date}
          </Text>
          <Text style={{ fontSize: 26, color: "white", fontWeight: "700" }}>
            @{name}
          </Text>
          <View>
            <Text style={{ color: "white" }}>Mon bilan du mois</Text>
            <Text
              adjustsFontSizeToFit
              numberOfLines={1}
              style={{ fontSize: 72, fontWeight: "900", color: "#dcffa5" }}
            >
              {m.gain + m.loss > 0 ? "+" : ""}
              {m.gain + m.loss}
            </Text>
          </View>
          <Text style={{ fontSize: 21, fontWeight: "600", color: "white" }}>
            +{m.gain} reçus · {m.loss} perdus{"\n"}
            {m.count} variations{"\n"}Record ✦ {m.peak}
          </Text>
        </LinearGradient>
      </View>
      {keys.length > 1 && (
        <Pressable onPress={() => set((index + 1) % keys.length)}>
          <Text style={button}>Changer de mois</Text>
        </Pressable>
      )}
      <Pressable
        onPress={async () => {
          try {
            await shareAsync(
              await captureRef(ref, {
                format: "png",
                width: 1080,
                height: 1920,
              }),
              { mimeType: "image/png", UTI: "public.png" },
            );
          } catch {
            Alert.alert("Partage indisponible");
          }
        }}
      >
        <Text style={button}>Partager ma story</Text>
      </Pressable>
    </>
  );
}
