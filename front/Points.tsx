import React, { useEffect, useRef, useState } from "react";
import {
  Animated,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from "react-native";
import { BlurView } from "expo-blur";
import * as Haptics from "expo-haptics";

const presets = [-50, -20, -5, 5, 20, 50];
const row = { flexDirection: "row", alignItems: "center", gap: 6 } as const;
const center = { alignItems: "center", justifyContent: "center" } as const;
const signed = (n: number) => (n > 0 ? "+" + n : String(n));
export const available = (score: number, sign: number, limit: number) =>
  Math.min(limit, 1000 - Math.sign(sign) * score);

type Props = {
  score: number;
  name: string;
  limit: number;
  delta: number;
  choose: (n: number) => void;
  dark: boolean;
  ink: string;
  muted: string;
  busy: boolean;
  level: (n: number) => string;
};
export function Points(props: Props) {
  const { score, delta, choose, limit, ink, muted, dark, busy, name, level } =
    props;
  const [open, setOpen] = useState(false),
    [sign, setSign] = useState(1),
    [raw, setRaw] = useState("");
  const width = useRef(0),
    tick = useRef(-1);
  const max = available(score, sign, limit),
    amount = Number(raw),
    ok = amount > 0 && amount <= max;
  const after = score + (ok ? sign * amount : 0);
  const tint = (n: number) =>
    n < 0 ? (dark ? "#ff96a6" : "#b42349") : dark ? "#69f0c3" : "#006d55";
  const color = tint(sign),
    soft = "#9286cf25",
    active = dark ? "#171427" : "white";
  const [fill] = useState(() => new Animated.Value((score + 1000) / 2000));
  useEffect(() => {
    const anim = Animated.timing(fill, {
      toValue: (after + 1000) / 2000,
      duration: 220,
      useNativeDriver: false,
    });
    anim.start();
    return () => anim.stop();
  }, [after, fill]);
  const close = () => setOpen(false);
  function pick(n: number) {
    setRaw(String(n));
    if (tick.current !== Math.floor(n / 50)) {
      tick.current = Math.floor(n / 50);
      void Haptics.selectionAsync().catch(() => {});
    }
  }
  function slide(x: number) {
    if (max > 0 && width.current > 28)
      pick(
        1 +
          Math.round(
            Math.min(1, Math.max(0, (x - 14) / (width.current - 28))) *
              (max - 1),
          ),
      );
  }
  const ratio =
    max > 1 ? Math.min(1, Math.max(0, (amount - 1) / (max - 1))) : 0;
  const custom = !presets.includes(delta);
  return (
    <>
      <View
        style={{ ...row, flexWrap: "wrap", justifyContent: "space-between" }}
      >
        {presets.map((n) => {
          const disabled = busy || Math.abs(n) > available(score, n, limit);
          return (
            <Pressable
              key={n}
              disabled={disabled}
              accessibilityRole="button"
              accessibilityState={{ selected: n === delta, disabled }}
              onPress={() => choose(n)}
              style={{
                ...center,
                minHeight: 44,
                minWidth: 36,
                flexGrow: 1,
                borderRadius: 22,
                opacity: disabled ? 0.32 : 1,
                backgroundColor: delta === n ? tint(n) : soft,
              }}
            >
              <Text
                style={{
                  color: delta === n ? active : tint(n),
                  fontWeight: "700",
                }}
              >
                {signed(n)}
              </Text>
            </Pressable>
          );
        })}
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Personnaliser les points"
          disabled={busy}
          onPress={() => {
            Keyboard.dismiss();
            const dir = available(score, delta, limit)
              ? Math.sign(delta)
              : -Math.sign(delta);
            setSign(dir);
            setRaw(
              String(Math.min(Math.abs(delta), available(score, dir, limit))),
            );
            setOpen(true);
          }}
          style={{
            ...center,
            height: 44,
            width: 44,
            borderRadius: 22,
            borderWidth: 1.5,
            borderColor: custom ? tint(delta) : muted,
            backgroundColor: soft,
          }}
        >
          <Text style={{ fontSize: 25, color: custom ? tint(delta) : ink }}>
            ＋
          </Text>
        </Pressable>
      </View>
      <Text
        style={{
          color:
            Math.abs(delta) > available(score, delta, limit)
              ? muted
              : tint(delta),
          fontWeight: "600",
          textAlign: "center",
        }}
      >
        {Math.abs(delta) > available(score, delta, limit)
          ? "Choisis un autre montant pour rester dans la jauge."
          : signed(delta) +
            " points  ·  " +
            score +
            " → " +
            (score + delta) +
            "  ·  " +
            level(score + delta)}
      </Text>
      <Modal
        visible={open}
        transparent
        animationType="slide"
        onRequestClose={close}
      >
        <KeyboardAvoidingView
          behavior="padding"
          style={{
            flex: 1,
            justifyContent: "flex-end",
            backgroundColor: "#100b254d",
          }}
        >
          <Pressable
            accessibilityLabel="Fermer"
            style={StyleSheet.absoluteFill}
            onPress={close}
          />
          <BlurView
            intensity={90}
            tint={dark ? "dark" : "light"}
            style={{
              maxHeight: "94%",
              borderTopLeftRadius: 34,
              borderTopRightRadius: 34,
              overflow: "hidden",
            }}
          >
            <ScrollView
              keyboardShouldPersistTaps="handled"
              contentContainerStyle={{
                padding: 22,
                paddingBottom: 38,
                gap: 14,
                backgroundColor: dark ? "#17132aca" : "#f8f7ffdd",
              }}
            >
              <View
                style={{
                  alignSelf: "center",
                  width: 42,
                  height: 5,
                  borderRadius: 5,
                  backgroundColor: muted,
                }}
              />
              <Text
                style={{
                  textAlign: "center",
                  fontSize: 21,
                  fontWeight: "700",
                  color: ink,
                }}
              >
                Aura de @{name}
              </Text>
              <View
                style={{
                  ...row,
                  padding: 4,
                  backgroundColor: soft,
                  borderRadius: 24,
                }}
              >
                {[-1, 1].map((dir) => (
                  <Pressable
                    key={dir}
                    disabled={!available(score, dir, limit)}
                    accessibilityRole="button"
                    accessibilityState={{ selected: dir === sign }}
                    style={{
                      ...center,
                      flex: 1,
                      minHeight: 44,
                      borderRadius: 22,
                      opacity: available(score, dir, limit) ? 1 : 0.35,
                      backgroundColor: sign === dir ? color : "transparent",
                    }}
                    onPress={() => {
                      setSign(dir);
                      if (amount > available(score, dir, limit))
                        pick(available(score, dir, limit));
                    }}
                  >
                    <Text
                      style={{
                        fontWeight: "700",
                        color: sign === dir ? active : ink,
                      }}
                    >
                      {dir > 0 ? "Donner" : "Retirer"}
                    </Text>
                  </Pressable>
                ))}
              </View>
              <View style={{ ...row, justifyContent: "center" }}>
                <Text style={{ fontSize: 38, color }}>
                  {sign > 0 ? "+" : "−"}
                </Text>
                <TextInput
                  accessibilityLabel="Nombre de points"
                  keyboardType="number-pad"
                  selectTextOnFocus
                  value={raw}
                  onChangeText={(v) => setRaw(v.replace(/[^0-9]/g, ""))}
                  placeholder="0"
                  placeholderTextColor={muted}
                  style={{
                    color,
                    fontSize: 48,
                    fontWeight: "700",
                    minWidth: 62,
                    maxWidth: "78%",
                    textAlign: "center",
                    fontVariant: ["tabular-nums"],
                  }}
                />
              </View>
              <View
                accessibilityRole="adjustable"
                accessibilityLabel="Montant"
                accessibilityValue={{
                  min: 1,
                  max: Math.max(1, max),
                  now: Math.max(1, Math.min(amount, max)),
                }}
                accessibilityActions={[
                  { name: "increment" },
                  { name: "decrement" },
                ]}
                onAccessibilityAction={(e) =>
                  pick(
                    Math.max(
                      1,
                      Math.min(
                        max,
                        amount +
                          (e.nativeEvent.actionName === "increment" ? 1 : -1),
                      ),
                    ),
                  )
                }
                style={{
                  height: 44,
                  justifyContent: "center",
                  paddingHorizontal: 14,
                }}
                onLayout={(e) => (width.current = e.nativeEvent.layout.width)}
                onStartShouldSetResponder={() => true}
                onResponderTerminationRequest={() => false}
                onResponderGrant={(e) => slide(e.nativeEvent.locationX)}
                onResponderMove={(e) => slide(e.nativeEvent.locationX)}
              >
                <View
                  pointerEvents="none"
                  style={{ height: 7, borderRadius: 6, backgroundColor: soft }}
                >
                  <View
                    style={{
                      backgroundColor: color,
                      width: `${ratio * 100}%`,
                      borderRadius: 6,
                      height: 7,
                    }}
                  />
                  <View
                    style={{
                      position: "absolute",
                      left: `${ratio * 100}%`,
                      marginLeft: -14,
                      top: -11,
                      width: 28,
                      height: 28,
                      borderRadius: 14,
                      backgroundColor: "white",
                      borderWidth: 2,
                      borderColor: color,
                    }}
                  />
                </View>
              </View>
              <View style={row}>
                {[
                  ...new Set(
                    [10, 100, 500, max].filter((n) => n > 0 && n <= max),
                  ),
                ].map((n) => (
                  <Pressable
                    key={n}
                    style={{
                      ...center,
                      flex: 1,
                      minHeight: 44,
                      borderRadius: 20,
                      backgroundColor: soft,
                    }}
                    onPress={() => pick(n)}
                  >
                    <Text style={{ color: ink, fontWeight: "600" }}>{n}</Text>
                  </Pressable>
                ))}
              </View>
              <Text
                style={{
                  color: ok ? ink : muted,
                  textAlign: "center",
                  fontWeight: "600",
                }}
              >
                {ok
                  ? score +
                    " → " +
                    after +
                    "  ·  " +
                    (level(score) === level(after)
                      ? level(after)
                      : level(score) + " → " + level(after))
                  : max
                    ? "Choisis entre 1 et " + max + " points"
                    : "Limite atteinte. Change le sens du geste."}
              </Text>
              <View
                style={{
                  height: 8,
                  borderRadius: 5,
                  backgroundColor: soft,
                  overflow: "hidden",
                }}
              >
                <Animated.View
                  style={{
                    height: 8,
                    backgroundColor: color,
                    width: fill.interpolate({
                      inputRange: [0, 1],
                      outputRange: ["0%", "100%"],
                    }),
                  }}
                />
                <View
                  style={{
                    position: "absolute",
                    left: "50%",
                    width: 2,
                    height: 8,
                    backgroundColor: ink,
                  }}
                />
              </View>
              {limit === 100 && (
                <Text style={{ textAlign: "center", color: muted }}>
                  Serveur actuel · 100 points maximum par geste
                </Text>
              )}
              <Pressable
                disabled={!ok || busy}
                onPress={() => {
                  choose(sign * amount);
                  close();
                }}
                style={{
                  ...center,
                  backgroundColor: color,
                  opacity: ok ? 1 : 0.4,
                  minHeight: 52,
                  borderRadius: 26,
                }}
              >
                <Text
                  style={{ color: active, fontWeight: "700", fontSize: 17 }}
                >
                  Confirmer {ok ? signed(sign * amount) : ""}
                </Text>
              </Pressable>
              <Pressable onPress={close} style={{ ...center, minHeight: 44 }}>
                <Text style={{ color: muted }}>Annuler</Text>
              </Pressable>
            </ScrollView>
          </BlurView>
        </KeyboardAvoidingView>
      </Modal>
    </>
  );
}

export function Burst({ delta, done }: { delta: number; done: () => void }) {
  const [t] = useState(() => new Animated.Value(0));
  const legendary = Math.abs(delta) === 1000;
  useEffect(() => {
    void Haptics.notificationAsync(
      Haptics.NotificationFeedbackType.Success,
    ).catch(() => {});
    const anim = Animated.timing(t, {
      toValue: 1,
      duration: legendary ? 1900 : 1300,
      useNativeDriver: true,
    });
    anim.start(({ finished }) => {
      if (finished) done();
    });
    return () => anim.stop();
  }, [done, legendary, t]);
  const color = legendary ? "#ffda76" : delta > 0 ? "#79ffd8" : "#ff8fa8";
  return (
    <Animated.View
      pointerEvents="none"
      style={{
        ...StyleSheet.absoluteFill,
        ...center,
        zIndex: 20,
        opacity: t.interpolate({
          inputRange: [0, 0.12, 0.76, 1],
          outputRange: [0, 1, 1, 0],
        }),
      }}
    >
      {Array.from({ length: legendary ? 24 : 12 }, (_, i) => {
        const a = (i * Math.PI) / 6 + (i >= 12 ? Math.PI / 12 : 0),
          r = i >= 12 ? 190 : 143;
        return (
          <Animated.Text
            key={i}
            style={{
              position: "absolute",
              fontSize: 24,
              color,
              transform: [
                { translateX: Animated.multiply(t, Math.cos(a) * r) },
                { translateY: Animated.multiply(t, Math.sin(a) * r) },
              ],
            }}
          >
            ✦
          </Animated.Text>
        );
      })}
      <Animated.View
        style={{
          ...center,
          backgroundColor: "#19142df5",
          borderRadius: 32,
          padding: 22,
          transform: [
            {
              scale: t.interpolate({
                inputRange: [0, 0.2, 0.34, 1],
                outputRange: [0.6, 1.12, 1, 1],
              }),
            },
          ],
        }}
      >
        <Text style={{ color, fontSize: 36, fontWeight: "800" }}>
          {legendary ? "👑 " : ""}
          {signed(delta)}
        </Text>
        <Text style={{ color: "white" }}>
          {legendary
            ? "Geste légendaire"
            : delta > 0
              ? "Coup de boost"
              : "Chute d’aura"}
        </Text>
      </Animated.View>
    </Animated.View>
  );
}
