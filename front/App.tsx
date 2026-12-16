import React, { useEffect, useRef, useState } from "react";
import {
  Alert,
  Animated,
  AppState,
  Image,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  useColorScheme,
  View,
  StyleSheet,
  RefreshControl,
} from "react-native";
import { SafeAreaProvider, SafeAreaView } from "react-native-safe-area-context";
import { StatusBar } from "expo-status-bar";
import { BlurView } from "expo-blur";
import { LinearGradient } from "expo-linear-gradient";
import * as Picker from "expo-image-picker";
import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import * as Secure from "expo-secure-store";
import * as Notifications from "expo-notifications";
import Constants from "expo-constants";

Notifications.setNotificationHandler({
  handleNotification: async () => ({
    shouldShowBanner: true,
    shouldShowList: true,
    shouldPlaySound: true,
    shouldSetBadge: false,
  }),
});
const api =
  process.env.EXPO_PUBLIC_API_URL ||
  "http://" +
    (Constants.expoConfig?.hostUri?.split(":")[0] || "localhost") +
    ":3000/api";
type Person = {
  id: number;
  name: string;
  face: string;
  score: number;
  sender?: number;
  accepted?: number;
};
type State = {
  me: Person;
  friends: Person[];
  events: {
    id: number;
    name: string;
    reason: string;
    at: number;
    delta: number;
  }[];
};
const faces = ["🦊", "🐼", "🐯", "🐸", "🐱", "🐨"];
const signed = (n: number) => (n > 0 ? "+" + n : String(n));
const level = (n: number) =>
  n >= 1000
    ? "Légende"
    : n >= 750
      ? "Supernova"
      : n >= 500
        ? "Solaire"
        : n >= 250
          ? "Rayonnant"
          : n > 0
            ? "Étincelle"
            : n === 0
              ? "Neutre"
              : n > -500
                ? "Éclipse"
                : "Trou noir";
const row = { flexDirection: "row", alignItems: "center", gap: 10 } as const;
function Avatar({ face, size = 48 }: { face: string; size?: number }) {
  const style = {
    width: size,
    height: size,
    borderRadius: size / 2,
    backgroundColor: "#9893ee33",
  };
  return face.startsWith("data:") ? (
    <Image style={style} source={{ uri: face }} />
  ) : (
    <View style={[style, { justifyContent: "center", alignItems: "center" }]}>
      <Text style={{ fontSize: size * 0.62 }}>{face}</Text>
    </View>
  );
}
function Gauge({ score, big = false }: { score: number; big?: boolean }) {
  const value = useRef(new Animated.Value(-1000)).current;
  useEffect(() => {
    Animated.timing(value, {
      toValue: score,
      duration: 760,
      useNativeDriver: false,
    }).start();
  }, [score]);
  const h = big ? 184 : 58;
  return (
    <View
      style={{
        height: h,
        width: big ? 48 : 13,
        borderRadius: 32,
        backgroundColor: "#8985aa44",
        borderWidth: 1,
        borderColor: "#ffffff66",
        overflow: "hidden",
        justifyContent: "flex-end",
      }}
    >
      <Animated.View
        style={{
          height: value.interpolate({
            inputRange: [-1000, 1000],
            outputRange: [5, h],
          }),
          backgroundColor: value.interpolate({
            inputRange: [-1000, -650, -250, -1, 0, 1, 250, 600, 1000],
            outputRange: [
              "#090611",
              "#76112c",
              "#ed2948",
              "#ff755f",
              "#a59ebe",
              "#79adff",
              "#7361ff",
              "#21d6b1",
              "#ffca45",
            ],
          }),
        }}
      >
        <LinearGradient
          colors={["#ffffff66", "transparent", "#00000018"]}
          style={StyleSheet.absoluteFill}
        />
      </Animated.View>
      <View
        style={{
          position: "absolute",
          top: "50%",
          height: 1,
          width: "100%",
          backgroundColor: "#ffffffaa",
        }}
      />
    </View>
  );
}
export default function App() {
  return (
    <SafeAreaProvider>
      <Home />
    </SafeAreaProvider>
  );
}
function Home() {
  const system = useColorScheme();
  const [mode, setMode] = useState<string | null>(null),
    dark = (mode || system) === "dark";
  const ink = dark ? "#faf8ff" : "#211942",
    muted = dark ? "#c5bfde" : "#5f567d",
    accent = dark ? "#bfb2ff" : "#5938cf";
  const [data, set] = useState<State>(),
    [page, go] = useState(0),
    [login, toggle] = useState(false),
    [name, N] = useState(""),
    [password, P] = useState(""),
    [face, F] = useState(faces[0]),
    [friend, B] = useState(""),
    [selected, S] = useState(0),
    [delta, D] = useState(20),
    [reason, R] = useState(""),
    [busy, L] = useState(false),
    [offline, O] = useState(false);
  const token = useRef(""),
    lock = useRef(false);
  async function call(action: string, params: object = {}, silent = false) {
    if (lock.current) {
      if (!silent)
        Alert.alert("Synchronisation en cours", "Réessaie dans un instant.");
      return false;
    }
    lock.current = true;
    if (!silent) L(true);
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 12000);
    try {
      const res = await fetch(api, {
        method: "POST",
        headers: {
          "Content-Type": "application/json",
          Authorization: token.current,
        },
        body: JSON.stringify({ action, ...params }),
        signal: controller.signal,
      });
      const result = await res.json();
      if (res.status === 401 || (action === "logout" && res.ok)) {
        token.current = "";
        await Secure.deleteItemAsync("session");
        set(undefined);
        go(0);
        S(0);
        R("");
        B("");
        F(faces[0]);
        return true;
      }
      if (!res.ok) {
        if (!silent) Alert.alert("Aura", result.error);
        return false;
      }
      if (result.token) {
        await Secure.setItemAsync("session", result.token);
        token.current = result.token;
        P("");
      }
      set(result);
      O(false);
      return true;
    } catch {
      O(true);
      if (!silent)
        Alert.alert(
          "Connexion impossible",
          "Vérifie le réseau et le serveur Aura.",
        );
      return false;
    } finally {
      clearTimeout(timeout);
      lock.current = false;
      L(false);
    }
  }
  useEffect(() => {
    Secure.getItemAsync("mode").then(setMode);
    Secure.getItemAsync("session").then((t) => {
      if (t) {
        token.current = t;
        call("state");
      }
    });
    const refresh = () => {
      if (token.current && AppState.currentState === "active")
        call("state", {}, true);
    };
    const timer = setInterval(refresh, 12000);
    const app = AppState.addEventListener("change", refresh);
    const sub = Notifications.addNotificationReceivedListener(refresh);
    return () => {
      clearInterval(timer);
      app.remove();
      sub.remove();
    };
  }, []);
  async function push() {
    try {
      const projectId =
        Constants.easConfig?.projectId ||
        Constants.expoConfig?.extra?.eas?.projectId;
      if (!projectId || Constants.executionEnvironment === "storeClient")
        return Alert.alert(
          "Notifications",
          "Utilise une version iOS configurée avec EAS pour activer les notifications.",
        );
      if (!(await Notifications.requestPermissionsAsync()).granted)
        return Alert.alert("Autorise les notifications dans Réglages.");
      if (
        await call("push", {
          push: (await Notifications.getExpoPushTokenAsync({ projectId })).data,
        })
      )
        Alert.alert("Notifications activées");
    } catch {
      Alert.alert("Enregistrement impossible sur cet appareil.");
    }
  }
  async function choose(f: string) {
    if (data) await call("avatar", { face: f });
    else F(f);
  }
  async function photo() {
    try {
      const pick = await Picker.launchImageLibraryAsync({
        allowsEditing: true,
        aspect: [1, 1],
      });
      if (!pick.canceled) {
        const img = await manipulateAsync(
          pick.assets[0].uri,
          [{ resize: { width: 320 } }],
          { format: SaveFormat.JPEG, compress: 0.78, base64: true },
        );
        await choose("data:image/jpeg;base64," + img.base64);
      }
    } catch {
      Alert.alert("Impossible de charger cette photo.");
    }
  }
  const txt = (s: string, size = 16, color = ink, bold = false) => (
    <Text
      style={{
        fontSize: size,
        color,
        fontWeight: bold ? "700" : "500",
        letterSpacing: size > 28 ? -1.5 : 0,
      }}
    >
      {s}
    </Text>
  );
  const btn = (s: string, onPress: () => void, active = false) => (
    <Pressable
      key={s}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => ({
        paddingHorizontal: 13,
        minHeight: 44,
        borderRadius: 24,
        justifyContent: "center",
        alignItems: "center",
        backgroundColor: active ? ink : "#9485cf26",
        opacity: pressed ? 0.55 : 1,
      })}
    >
      {txt(s, 14, active ? (dark ? "#19142d" : "white") : ink, true)}
    </Pressable>
  );
  const field = (
    placeholder: string,
    value: string,
    onChangeText: (v: string) => void,
    secure = false,
  ) => (
    <TextInput
      {...{ placeholder, value, onChangeText }}
      secureTextEntry={secure}
      autoCapitalize="none"
      autoCorrect={false}
      maxLength={secure ? 128 : 140}
      placeholderTextColor={muted}
      style={{
        padding: 15,
        borderRadius: 18,
        backgroundColor: "#9386bf21",
        fontSize: 16,
        color: ink,
      }}
    />
  );
  const glass = (children: React.ReactNode, key?: number) => (
    <BlurView
      key={key}
      intensity={45}
      tint={dark ? "dark" : "light"}
      style={{
        overflow: "hidden",
        borderRadius: 28,
        borderWidth: 1,
        borderColor: dark ? "#ffffff26" : "#ffffffcc",
      }}
    >
      <View
        style={{
          gap: 14,
          padding: 18,
          backgroundColor: dark ? "#221f3844" : "#ffffff55",
        }}
      >
        {children}
      </View>
    </BlurView>
  );
  const me = data?.me,
    friends = data?.friends.filter((f) => f.accepted) || [],
    target = friends.find((f) => f.id === selected);
  const board = me ? [me, ...friends].sort((a, b) => b.score - a.score) : [];
  const avatar = (
    <>
      <View style={{ ...row, justifyContent: "space-between", gap: 1 }}>
        {faces.map((f) => (
          <Pressable
            key={f}
            onPress={() => choose(f)}
            style={{
              borderRadius: 25,
              borderWidth: 2,
              borderColor: (me?.face || face) === f ? accent : "transparent",
            }}
          >
            <Avatar face={f} size={37} />
          </Pressable>
        ))}
      </View>
      {btn("Choisir une photo", photo)}
    </>
  );
  const next = [0, 1, 250, 500, 750, 1000].find((x) => x > (me?.score || 0));
  return (
    <LinearGradient
      colors={
        dark
          ? ["#292052", "#100e1e", "#103339"]
          : ["#e3dbff", "#f8f6ff", "#caefe9"]
      }
      style={{ flex: 1 }}
    >
      <StatusBar style={dark ? "light" : "dark"} />
      <View
        style={{
          position: "absolute",
          right: -110,
          top: 60,
          width: 330,
          height: 330,
          borderRadius: 200,
          backgroundColor: dark ? "#6551ff33" : "#9895ff44",
        }}
      />
      <SafeAreaView style={{ flex: 1 }}>
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
          <ScrollView
            refreshControl={
              me ? (
                <RefreshControl
                  refreshing={busy}
                  onRefresh={() => {
                    void call("state");
                  }}
                />
              ) : undefined
            }
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={{ padding: 18, gap: 16 }}
          >
            <View style={{ ...row, justifyContent: "space-between" }}>
              {txt("✦ aura", 32, ink, true)}
              {btn(dark ? "☀ Clair" : "☾ Sombre", () => {
                const m = dark ? "light" : "dark";
                setMode(m);
                Secure.setItemAsync("mode", m);
              })}
            </View>
            {offline && txt("Hors ligne · Vérifie ta connexion", 14, muted)}
            {!me || !data ? (
              glass(
                <>
                  {!login && <Avatar face={face} size={80} />}
                  {txt(login ? "Bon retour" : "Crée ton profil", 29, ink, true)}
                  {!login &&
                    txt(
                      "100 points au départ. Tes amis font le reste.",
                      16,
                      muted,
                    )}
                  {field("Pseudo", name, N)}
                  {field("Mot de passe · 8 caractères min.", password, P, true)}
                  {!login && avatar}
                  {btn(
                    login ? "Se connecter" : "Rejoindre Aura",
                    () =>
                      call(login ? "login" : "register", {
                        name,
                        password,
                        face,
                      }),
                    true,
                  )}
                  {btn(login ? "Créer un profil" : "J’ai déjà un compte", () =>
                    toggle(!login),
                  )}
                </>,
              )
            ) : page === 0 ? (
              <>
                {glass(
                  <View style={row}>
                    <View style={{ flex: 1, gap: 10 }}>
                      <View style={row}>
                        <Avatar face={me.face} />
                        {txt("@" + me.name, 15, muted)}
                      </View>
                      {txt(signed(me.score), 51, ink, true)}
                      {txt("✦ " + level(me.score), 19, accent, true)}
                      {txt(
                        next === undefined
                          ? "Niveau maximal"
                          : next - me.score + " pts avant " + level(next),
                        14,
                        muted,
                      )}
                    </View>
                    <View
                      style={{ height: 184, justifyContent: "space-between" }}
                    >
                      {["+1k", "0", "−1k"].map((s) => (
                        <Text key={s} style={{ color: muted, fontSize: 11 }}>
                          {s}
                        </Text>
                      ))}
                    </View>
                    <Gauge score={me.score} big />
                  </View>,
                )}
                {txt("Mon cercle", 24, ink, true)}
                {field("Pseudo de ton ami", friend, B)}
                {btn(
                  "Envoyer une invitation",
                  async () => {
                    if (await call("invite", { name: friend })) B("");
                  },
                  true,
                )}
                {data.friends
                  .filter((f) => !f.accepted)
                  .map((f) =>
                    glass(
                      <>
                        {txt(
                          "@" +
                            f.name +
                            (f.sender === me.id
                              ? " · En attente"
                              : " t’invite"),
                        )}
                        <View style={row}>
                          {f.sender !== me.id &&
                            btn(
                              "Accepter",
                              () => call("accept", { name: f.name }),
                              true,
                            )}
                          {btn(f.sender === me.id ? "Annuler" : "Refuser", () =>
                            call("remove", { name: f.name }),
                          )}
                        </View>
                      </>,
                      f.id,
                    ),
                  )}
                {txt("Classement", 23, ink, true)}
                {board.map((f, i) =>
                  glass(
                    <>
                      <Pressable
                        style={row}
                        onPress={() => {
                          if (f.id !== me.id) {
                            S(target === f ? 0 : f.id);
                            R("");
                            D(20);
                          }
                        }}
                      >
                        {txt("#" + (i + 1), 14, muted)}
                        <Avatar face={f.face} size={40} />
                        <View style={{ flex: 1 }}>
                          {txt(f === me ? "Moi" : "@" + f.name, 16, ink, true)}
                          {txt(
                            f === me ? level(f.score) : "Modifier l’aura",
                            12,
                            accent,
                          )}
                        </View>
                        {txt(signed(f.score), 18, ink, true)}
                        <Gauge score={f.score} />
                      </Pressable>
                      {target === f && (
                        <>
                          <View style={{ ...row, flexWrap: "wrap" }}>
                            {[-50, -20, -5, 5, 20, 50].map((n) =>
                              btn(signed(n), () => D(n), delta === n),
                            )}
                          </View>
                          {field("Pourquoi ? (obligatoire)", reason, R)}
                          {btn(
                            "Envoyer " + signed(delta) + " points",
                            async () => {
                              if (
                                await call("change", {
                                  name: f.name,
                                  reason,
                                  delta,
                                })
                              ) {
                                S(0);
                                R("");
                              }
                            },
                            true,
                          )}
                          {btn("Retirer du cercle", () =>
                            Alert.alert(
                              "Retirer @" + f.name + " ?",
                              undefined,
                              [
                                { text: "Annuler" },
                                {
                                  text: "Retirer",
                                  style: "destructive",
                                  onPress: () => {
                                    call("remove", { name: f.name });
                                    S(0);
                                  },
                                },
                              ],
                            ),
                          )}
                        </>
                      )}
                    </>,
                    f.id,
                  ),
                )}
              </>
            ) : page === 1 ? (
              <>
                {txt("Activité", 30, ink, true)}
                {!data.events.length &&
                  txt(
                    "Les points reçus et leurs justifications apparaîtront ici.",
                    16,
                    muted,
                  )}
                {data.events.map((e) =>
                  glass(
                    <>
                      <View style={row}>
                        {txt(
                          signed(e.delta),
                          23,
                          e.delta > 0 ? accent : dark ? "#ff8e99" : "#b51c40",
                          true,
                        )}
                        {txt("@" + e.name)}
                      </View>
                      {txt(e.reason)}
                      {txt(new Date(e.at).toLocaleString("fr-FR"), 13, muted)}
                    </>,
                    e.id,
                  ),
                )}
              </>
            ) : (
              glass(
                <>
                  <Avatar face={me.face} size={78} />
                  {txt("@" + me.name, 24, ink, true)}
                  {avatar}
                  {btn("Activer les notifications", push, true)}
                  {btn("Se déconnecter", () => call("logout"))}
                </>,
              )
            )}
          </ScrollView>
          {me && (
            <View
              style={{
                ...row,
                justifyContent: "space-evenly",
                paddingVertical: 8,
              }}
            >
              {["Cercle", "Activité", "Profil"].map((s, i) =>
                btn(s, () => go(i), page === i),
              )}
            </View>
          )}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </LinearGradient>
  );
}
