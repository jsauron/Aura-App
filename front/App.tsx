import {
  Media,
  MediaContext,
  MediaField,
  attachmentData,
  type Attachment,
} from "./GifComments";
import { ping } from "./commentGifs";
import { Points, Burst, available } from "./Points";
import { IconControl, useAuraIcon } from "./AuraIcon";
import * as Haptics from "expo-haptics";
import { Feed, Challenge, type Post } from "./Social";
import {
  Halo,
  Graph,
  Podium,
  Effects,
  Scan,
  Code,
  Recap,
  type Extra,
} from "./Extras";
import React, { useEffect, useRef, useState } from "react";
import {
  Alert,
  Animated,
  AppState,
  Image,
  KeyboardAvoidingView,
  Modal,
  FlatList,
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
import { Opening, clearPreview, savePreview, loadPreview } from "./Opening";
import { PushControl } from "./PushControl";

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
  "https://aura-api-eight-murex.vercel.app/api";
type Person = {
  id: number;
  name: string;
  face: string;
  score: number;
  sender?: number;
  accepted?: number;
};
type FriendHistory = {
  name: string;
  score: number;
  events: {
    id: number;
    at: number;
    score: number;
    delta: number;
    media?: string | null;
    reason: string | null;
  }[];
};
type State = Extra & {
  supportsMedia?: boolean;
  maxChange?: number;
  pushEnabled?: boolean;
  feed?: Post[];
  me: Person;
  friends: Person[];
  events: {
    id: number;
    name: string;
    media?: string | null;
    reason: string;
    at: number;
    delta: number;
    emoji: string | null;
    decision: string;
    extraDelta?: number | null;
    adjustmentFor?: number | null;
    revoked?: number;
    challenger?: string | null;
    appealReason?: string | null;
  }[];
};
const quickReactions = ["😂", "❤️", "😭", "🔥", "😡"];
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
  const [value] = useState(() => new Animated.Value(-1000));
  useEffect(() => {
    Animated.timing(value, {
      toValue: score,
      duration: 760,
      useNativeDriver: false,
    }).start();
  }, [score, value]);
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
const FadeArea = Animated.createAnimatedComponent(SafeAreaView);
export default function App() {
  const session = useSession();
  return (
    <SafeAreaProvider>
      {session.opening !== "ready" ? (
        <Opening
          mode={session.mode}
          preview={session.preview}
          failed={session.opening === "failed"}
          retry={session.restore}
        />
      ) : (
        <MediaContext.Provider
          value={{
            enabled: !!session.data?.supportsMedia,
            api,
            getToken: session.getToken,
          }}
        >
          <Home key={session.data?.me.id ?? "guest"} session={session} />
        </MediaContext.Provider>
      )}
    </SafeAreaProvider>
  );
}
const labels: Record<string, string> = {
  pending: "En attente",
  returned: "Points rendus",
  increased: "Retrait augmenté",
  kept: "Retrait maintenu",
  confirmed: "Gain maintenu",
  revoked: "Gain annulé",
  open: "Proposé",
  accepted: "En cours",
  review: "À valider",
  won: "Réussi",
  failed: "Non validé",
  declined: "Refusé",
};
function useSession() {
  const [opening, setOpening] = useState<"loading" | "failed" | "ready">(
    "loading",
  );
  const [preview, setPreview] =
    useState<Awaited<ReturnType<typeof loadPreview>>>();
  const saved = useRef("");

  const [mode, setMode] = useState<string | null>(null);
  const [history, showHistory] = useState<FriendHistory>();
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
    lock = useRef<Promise<void> | null>(null);
  const call = React.useCallback(async function call(
    action: string,
    params: object = {},
    silent = false,
  ) {
    if (action === "push") {
      // Returning from the iOS permission sheet can start a concurrent refresh.
      const session = token.current;
      if (lock.current) await lock.current;
      if (!session || session !== token.current) return false;
    }
    if (lock.current) {
      if (!silent)
        Alert.alert("Synchronisation en cours", "Réessaie dans un instant.");
      return false;
    }
    let release!: () => void;
    lock.current = new Promise<void>((resolve) => {
      release = resolve;
    });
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
        setPreview(undefined);
        saved.current = "";
        await Promise.allSettled([
          Secure.deleteItemAsync("session"),
          clearPreview(),
        ]);
        toggle(true);
        setOpening("ready");
        O(false);
        showHistory(undefined);
        set(undefined);
        go(0);
        S(0);
        R("");
        B("");
        F(faces[0]);
        return action === "logout";
      }
      if (action === "friendHistory") {
        if (
          !res.ok ||
          !result.history ||
          result.history.name !== (params as { name: string }).name
        ) {
          Alert.alert(
            "Historique indisponible",
            res.status === 403
              ? "Vous devez être amis pour consulter cet historique."
              : "Cette version du serveur ne permet pas encore de consulter cet historique.",
          );
          return false;
        }
        showHistory(result.history);
        O(false);
        return true;
      }
      if (!res.ok) {
        if (action === "state") O(true);
        if (!silent) Alert.alert("Aura", result.error);
        return false;
      }
      if (result.token) {
        await Secure.setItemAsync("session", result.token);
        token.current = result.token;
        P("");
      }
      showHistory((current) =>
        current &&
        result.friends.some(
          (f: Person) => f.accepted && f.name === current.name,
        )
          ? current
          : undefined,
      );
      if (!result.me || !Array.isArray(result.friends))
        throw new Error("Invalid state");
      set(result);
      setOpening("ready");
      if (action === "push" && result.testAccepted === false)
        Alert.alert(
          "Test non envoyé",
          "Expo n’a pas accepté le test. Désactive puis réactive les notifications pour réessayer.",
        );
      const stamp = JSON.stringify([
        result.me.id,
        result.me.score,
        result.friends
          .filter((f: Person) => f.accepted)
          .map((f: Person) => [f.id, f.score]),
      ]);
      if (saved.current !== stamp) {
        saved.current = stamp;
        void savePreview(token.current, result.me, result.friends).catch(() => {
          saved.current = "";
        });
      }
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
      lock.current = null;
      release();
      L(false);
    }
  }, []);
  const restore = React.useCallback(
    () =>
      Secure.getItemAsync("session")
        .then(async (t) => {
          if (!t) {
            setOpening("ready");
            return;
          }
          token.current = t;
          setPreview(await loadPreview(t));
          if (!(await call("state", {}, true)) && token.current)
            setOpening("failed");
        })
        .catch(() => setOpening("failed")),
    [call],
  );
  useEffect(() => {
    Secure.getItemAsync("mode")
      .then(setMode)
      .catch(() => {});
    void restore();
  }, [restore]);
  useEffect(() => {
    if (opening === "loading") return;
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
  }, [call, opening]);
  return {
    getToken: () => token.current,
    opening,
    preview,
    restore: () => {
      setOpening("loading");
      void restore();
    },
    data,
    history,
    showHistory,
    page,
    go,
    login,
    toggle,
    name,
    N,
    password,
    P,
    face,
    F,
    friend,
    B,
    selected,
    S,
    delta,
    D,
    reason,
    R,
    busy,
    offline,
    call,
    mode,
    setMode,
  };
}
function Home({ session }: { session: ReturnType<typeof useSession> }) {
  const system = useColorScheme();
  const [fade] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const transition = Animated.timing(fade, {
      toValue: 1,
      duration: 230,
      useNativeDriver: true,
    });
    transition.start();
    return () => transition.stop();
  }, [fade]);
  const [activity, tab] = useState<"Feed" | "Moi" | "À traiter">("Feed");
  const [preparing, setPreparing] = useState(false);
  const [attachment, setAttachment] = useState<Attachment>(null);
  const [manage, setManage] = useState(false);
  const [burst, setBurst] = useState(0);
  const clearBurst = React.useCallback(() => setBurst(0), []);
  const [challenge, setChallenge] = useState<number | null>(null);

  const [appeal, setAppeal] = useState<{ id: number; reason: string } | null>(
    null,
  );
  const [increase, setIncrease] = useState<{
    id: number;
    amount: string;
    reason: string;
  } | null>(null);
  const [reactionId, setReactionId] = useState<number | null>(null);
  const [draftEmoji, setDraftEmoji] = useState("");
  const {
    data,
    history,
    showHistory,
    page,
    go,
    login,
    toggle,
    name,
    N,
    password,
    P,
    face,
    F,
    friend,
    B,
    selected,
    S,
    delta,
    D,
    reason,
    R,
    busy,
    offline,
    call,
    mode,
    setMode,
  } = session;
  const dark = (mode || system) === "dark";
  const ink = dark ? "#faf8ff" : "#211942",
    muted = dark ? "#c5bfde" : "#5f567d",
    accent = dark ? "#bfb2ff" : "#5938cf";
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
        paddingHorizontal: 9,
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
  const iconSetting = useAuraIcon(data?.me.id, data?.me.score);
  const me = data?.me,
    friends = data?.friends.filter((f) => f.accepted) || [],
    target = friends.find((f) => f.id === selected);
  const limit = data?.maxChange === 1000 ? 1000 : 100;
  function remaining(e: { name: string; delta: number }) {
    const friendScore = friends.find((f) => f.name === e.name)?.score;
    return Math.max(
      0,
      Math.min(
        limit + e.delta,
        friendScore === undefined ? 0 : 1000 + friendScore,
      ),
    );
  }
  function sendPoints(f: Person) {
    const note = reason.trim();
    if (!note || note.length > 140)
      return Alert.alert(
        "Ajoute une justification",
        "Explique ton geste en 140 caractères maximum.",
      );
    if (Math.abs(delta) > available(f.score, delta, limit))
      return Alert.alert(
        "Montant indisponible",
        "Choisis un montant compatible avec la jauge de @" + f.name + ".",
      );
    const send = async () => {
      if (
        await call("change", {
          name: f.name,
          reason: note,
          delta,
          media: attachmentData(attachment),
        })
      ) {
        if (attachment && "gif" in attachment) ping(attachment.gif, "onsent");
        setAttachment(null);
        S(0);
        R("");
        if (Math.abs(delta) >= 500) setBurst(delta);
      }
    };
    if (Math.abs(delta) <= 100) return void send();
    Alert.alert(
      signed(delta) + " points pour @" + f.name + " ?",
      f.score +
        " → " +
        (f.score + delta) +
        " · " +
        level(f.score + delta) +
        "\n« " +
        note +
        " »",
      [
        { text: "Annuler", style: "cancel" },
        {
          text: delta < 0 ? "Retirer" : "Donner",
          style: delta < 0 ? "destructive" : "default",
          onPress: send,
        },
      ],
    );
  }
  const opponent = friends.find((f) => f.id === challenge);
  const activeTab = activity === "Feed" && !data?.feed ? "Moi" : activity;
  const pendingQuests =
    data?.quests.filter((q) =>
      q.player === me?.id
        ? ["open", "accepted"].includes(q.status)
        : q.status === "review",
    ) ?? [];
  const pending =
    pendingQuests.length +
    (data?.sent.filter((e) => e.decision === "pending").length ?? 0);
  const socialProps = { call, ink, muted, accent, dark, busy };
  function navigate(
    index: number,
    section: "Feed" | "Moi" | "À traiter" = "Feed",
  ) {
    setManage(false);
    tab(section);
    go(index);
  }
  function myHistory() {
    void Haptics.selectionAsync().catch(() => {});
    navigate(1, "Moi");
  }
  const viewed = history && friends.find((f) => f.name === history.name);
  const reactingTo = data?.events.find((event) => event.id === reactionId);
  function closeReaction() {
    setReactionId(null);
    setDraftEmoji("");
  }
  async function sendReaction() {
    const emoji = draftEmoji.trim();
    if (!reactingTo || !emoji || busy) return;
    if (
      emoji === reactingTo.emoji ||
      (await call("react", {
        name: reactingTo.name,
        ref: reactingTo.id,
        emoji,
      }))
    )
      closeReaction();
  }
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
      {opponent && (
        <Challenge
          {...socialProps}
          extended={!!data?.feed}
          name={opponent.name}
          close={() => setChallenge(null)}
          done={() => {
            setChallenge(null);
            S(0);
            navigate(1, data?.feed ? "Feed" : "Moi");
          }}
        />
      )}
      {viewed && history && (
        <Modal
          visible
          animationType="slide"
          presentationStyle="pageSheet"
          onRequestClose={() => showHistory(undefined)}
        >
          <LinearGradient
            colors={
              dark
                ? ["#292052", "#100e1e", "#103339"]
                : ["#e3dbff", "#f8f6ff", "#caefe9"]
            }
            style={{ flex: 1 }}
          >
            <SafeAreaView
              style={{ flex: 1 }}
              edges={["left", "right", "bottom"]}
            >
              <View style={{ ...row, padding: 18 }}>
                <Avatar face={viewed.face} size={42} />
                <View style={{ flex: 1 }}>
                  {txt("Historique", 22, ink, true)}
                  {txt("@" + history.name, 14, muted)}
                </View>
                {btn("Fermer", () => showHistory(undefined))}
              </View>
              <FlatList
                data={history.events}
                keyExtractor={(e) => String(e.id)}
                contentContainerStyle={{
                  gap: 12,
                  paddingHorizontal: 18,
                  paddingBottom: 30,
                }}
                refreshing={busy}
                onRefresh={() => {
                  void call("friendHistory", { name: history.name });
                }}
                ListHeaderComponent={glass(
                  <>
                    <View style={row}>
                      <View style={{ flex: 1 }}>
                        {txt(signed(history.score), 38, ink, true)}
                        {txt(level(history.score), 16, accent, true)}
                      </View>
                      <Gauge score={history.score} />
                    </View>
                    {history.events.length > 0 && (
                      <>
                        <Graph score={history.score} events={history.events} />
                        {txt(
                          history.events.length === 100
                            ? "100 dernières variations"
                            : "Variations reçues",
                          16,
                          ink,
                          true,
                        )}
                        {txt(
                          "Seuls les motifs que tu as écrits sont visibles.",
                          13,
                          muted,
                        )}
                      </>
                    )}
                  </>,
                )}
                ListEmptyComponent={txt(
                  "Aucune variation pour le moment.",
                  16,
                  muted,
                )}
                renderItem={({ item: e }) =>
                  glass(
                    <>
                      <View style={row}>
                        {txt(
                          signed(e.delta),
                          23,
                          e.delta > 0 ? accent : dark ? "#ff8e99" : "#b51c40",
                          true,
                        )}
                        <View style={{ flex: 1 }}>
                          {txt(
                            "Score après · " + signed(e.score),
                            15,
                            ink,
                            true,
                          )}
                        </View>
                      </View>
                      {e.reason !== null && txt("Toi · " + e.reason)}
                      <Media media={e.media} ink={ink} />
                      {txt(new Date(e.at).toLocaleString("fr-FR"), 13, muted)}
                    </>,
                  )
                }
              />
            </SafeAreaView>
          </LinearGradient>
        </Modal>
      )}
      {reactingTo && (
        <Modal transparent animationType="fade" onRequestClose={closeReaction}>
          <KeyboardAvoidingView
            behavior="padding"
            style={{
              flex: 1,
              justifyContent: "center",
              paddingHorizontal: 22,
              backgroundColor: "#09061d88",
            }}
          >
            <View
              style={{
                padding: 22,
                gap: 14,
                borderRadius: 28,
                backgroundColor: dark ? "#221f38" : "#f8f6ff",
              }}
            >
              {txt("Réagir à @" + reactingTo.name, 19, ink, true)}
              {txt(
                "Choisis un emoji avec la touche 😊 ou 🌐 de ton clavier.",
                15,
                muted,
              )}
              <TextInput
                autoFocus
                accessibilityLabel="Emoji de réaction"
                autoCorrect={false}
                selectTextOnFocus
                placeholder="😊"
                value={draftEmoji}
                onChangeText={setDraftEmoji}
                onSubmitEditing={sendReaction}
                returnKeyType="send"
                style={{
                  textAlign: "center",
                  fontSize: 34,
                  color: ink,
                  backgroundColor: "#9485cf26",
                  borderRadius: 18,
                  padding: 10,
                }}
              />
              {!!draftEmoji.trim() && btn("Envoyer", sendReaction, true)}
              {btn("Annuler", closeReaction)}
            </View>
          </KeyboardAvoidingView>
        </Modal>
      )}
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
      <FadeArea style={{ flex: 1, opacity: fade }}>
        <KeyboardAvoidingView behavior="padding" style={{ flex: 1 }}>
          <ScrollView
            key={page + "-" + activeTab + "-" + manage}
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
                <Pressable
                  accessibilityRole="button"
                  accessibilityLabel={
                    "Mon score " + me.score + " · Voir mon historique"
                  }
                  onPress={myHistory}
                  style={({ pressed }) => ({
                    transform: [{ scale: pressed ? 0.98 : 1 }],
                  })}
                >
                  {glass(
                    <View style={row}>
                      <View style={{ flex: 1, gap: 10 }}>
                        <View style={row}>
                          <Halo score={me.score}>
                            <Avatar face={me.face} />
                          </Halo>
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
                        {txt("Voir mon historique  ›", 14, accent, true)}
                      </View>
                      <View
                        style={{
                          height: 184,
                          justifyContent: "space-between",
                        }}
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
                </Pressable>
                {txt("Classement", 23, ink, true)}
                {board.map((f, i) =>
                  glass(
                    <>
                      <Pressable
                        style={row}
                        onPress={() => {
                          if (f.id === me.id) myHistory();
                          else {
                            S(target === f ? 0 : f.id);
                            setAttachment(null);
                            R("");
                            D(f.score > 980 ? -20 : 20);
                          }
                        }}
                      >
                        {txt("#" + (i + 1), 14, muted)}
                        <Halo score={f.score}>
                          <Avatar face={f.face} size={40} />
                        </Halo>
                        <View style={{ flex: 1 }}>
                          {txt(f === me ? "Moi" : "@" + f.name, 16, ink, true)}
                          {txt(
                            f === me ? level(f.score) : "Points et historique",
                            12,
                            accent,
                          )}
                        </View>
                        {txt(signed(f.score), 18, ink, true)}
                        <Gauge score={f.score} />
                      </Pressable>
                      {target === f && (
                        <>
                          <Points
                            score={f.score}
                            name={f.name}
                            limit={limit}
                            delta={delta}
                            choose={D}
                            level={level}
                            ink={ink}
                            muted={muted}
                            busy={busy}
                            dark={dark}
                          />
                          <MediaField
                            key={f.id}
                            kind="reason"
                            text={reason}
                            onChangeText={R}
                            ink={ink}
                            accent={accent}
                            dark={dark}
                            muted={muted}
                            busy={busy}
                            preparing={setPreparing}
                            value={attachment}
                            choose={setAttachment}
                          />
                          {data.feed &&
                            txt("Visible par vos amis en commun.", 13, muted)}
                          {!preparing &&
                            Math.abs(delta) <=
                              available(f.score, delta, limit) &&
                            btn(
                              "Envoyer " + signed(delta) + " points",
                              () => sendPoints(f),
                              true,
                            )}
                          {btn("Proposer un défi", () => setChallenge(f.id))}
                          {btn("Voir l’historique", () =>
                            call("friendHistory", { name: f.name }),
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

                <View style={{ ...row, flexWrap: "wrap", gap: 6 }}>
                  {(["Feed", "Moi", "À traiter"] as const).map((t) =>
                    btn(
                      t === "À traiter" && pending
                        ? t + " (" + pending + ")"
                        : t,
                      () => navigate(1, t),
                      activeTab === t,
                    ),
                  )}
                </View>
                {!data.feed &&
                  activity === "Feed" &&
                  txt(
                    "Le feed sera disponible après la mise à jour du serveur. En attendant, voici ton historique.",
                    14,
                    muted,
                  )}
                {activeTab === "Feed" ? (
                  data.feed && (
                    <Feed
                      key={me.id}
                      {...socialProps}
                      posts={data.feed}
                      me={me.name}
                      person={(id, name) => {
                        const user = board.find((f) => f.id === id);
                        return (
                          <Pressable
                            style={{
                              ...row,
                              gap: 6,
                              minHeight: 40,
                              maxWidth: "100%",
                            }}
                            disabled={!user}
                            onPress={() =>
                              id === me.id
                                ? myHistory()
                                : call("friendHistory", { name })
                            }
                          >
                            {user && (
                              <Halo score={user.score}>
                                <Avatar face={user.face} size={28} />
                              </Halo>
                            )}
                            <Text
                              numberOfLines={1}
                              style={{
                                color: ink,
                                fontWeight: "600",
                                flexShrink: 1,
                              }}
                            >
                              {id === me.id ? "Moi" : "@" + name}
                            </Text>
                          </Pressable>
                        );
                      }}
                    />
                  )
                ) : (
                  <>
                    {activeTab === "À traiter" &&
                      !pending &&
                      txt("Aucune demande en attente.", 16, muted)}
                    {activeTab === "Moi" && (
                      <>
                        {txt("Mon historique", 22, ink, true)}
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
                                  e.delta > 0
                                    ? accent
                                    : dark
                                      ? "#ff8e99"
                                      : "#b51c40",
                                  true,
                                )}
                                {txt("@" + e.name)}
                              </View>
                              {txt(e.reason)}
                              <Media media={e.media} ink={ink} />
                              <View
                                style={{ ...row, gap: 5, flexWrap: "wrap" }}
                              >
                                {quickReactions.map((emoji) =>
                                  btn(
                                    emoji,
                                    () =>
                                      call("react", {
                                        name: e.name,
                                        ref: e.id,
                                        emoji,
                                      }),
                                    emoji === e.emoji,
                                  ),
                                )}
                                <Pressable
                                  accessibilityRole="button"
                                  accessibilityLabel={
                                    e.emoji && !quickReactions.includes(e.emoji)
                                      ? "Changer ma réaction " + e.emoji
                                      : "Choisir un autre emoji"
                                  }
                                  disabled={busy}
                                  onPress={() => {
                                    setDraftEmoji("");
                                    setReactionId(e.id);
                                  }}
                                  style={({ pressed }) => ({
                                    width: 44,
                                    height: 44,
                                    opacity: pressed ? 0.55 : 1,
                                    borderRadius: 22,
                                    alignItems: "center",
                                    justifyContent: "center",
                                    backgroundColor: "#9485cf26",
                                    borderWidth: 1,
                                    borderColor: accent,
                                  })}
                                >
                                  <View
                                    style={{
                                      width: 18,
                                      height: 2,
                                      borderRadius: 1,
                                      backgroundColor: accent,
                                    }}
                                  />
                                  <View
                                    style={{
                                      position: "absolute",
                                      width: 2,
                                      height: 18,
                                      borderRadius: 1,
                                      backgroundColor: accent,
                                    }}
                                  />
                                </Pressable>
                              </View>
                              {e.emoji &&
                                !quickReactions.includes(e.emoji) &&
                                txt("Ma réaction " + e.emoji, 16, ink)}
                              {!!e.appealReason &&
                                txt(
                                  (e.challenger
                                    ? "Contestation de @" + e.challenger + " · "
                                    : "Ma contestation · ") + e.appealReason,
                                  16,
                                  ink,
                                )}
                              {e.decision
                                ? txt(
                                    e.extraDelta
                                      ? "Retrait porté à " +
                                          (e.delta + e.extraDelta) +
                                          " points"
                                      : labels[e.decision],
                                    14,
                                    accent,
                                  )
                                : e.adjustmentFor
                                  ? txt(
                                      "Supplément après contestation",
                                      14,
                                      accent,
                                    )
                                  : !e.revoked &&
                                    e.delta < 0 &&
                                    (appeal?.id === e.id ? (
                                      <>
                                        {txt(
                                          "Raison de la contestation",
                                          16,
                                          ink,
                                          true,
                                        )}
                                        {data.feed &&
                                          txt(
                                            "Motif visible par vos amis en commun.",
                                            13,
                                            muted,
                                          )}
                                        <TextInput
                                          autoFocus
                                          multiline
                                          maxLength={280}
                                          editable={!busy}
                                          accessibilityLabel="Raison de la contestation"
                                          placeholder="Pourquoi contestes-tu ce retrait ?"
                                          placeholderTextColor={muted}
                                          value={appeal.reason}
                                          onChangeText={(reason) =>
                                            setAppeal({ id: e.id, reason })
                                          }
                                          style={{
                                            minHeight: 88,
                                            maxHeight: 140,
                                            textAlignVertical: "top",
                                            padding: 12,
                                            fontSize: 16,
                                            color: ink,
                                            backgroundColor: "#9485cf26",
                                            borderRadius: 16,
                                          }}
                                        />
                                        {txt(
                                          appeal.reason.length + "/280",
                                          13,
                                          muted,
                                        )}
                                        {!!appeal.reason.trim() &&
                                          btn(
                                            "Envoyer la contestation",
                                            async () => {
                                              if (
                                                await call("appeal", {
                                                  name: e.name,
                                                  ref: e.id,
                                                  appealReason:
                                                    appeal.reason.trim(),
                                                })
                                              )
                                                setAppeal(null);
                                            },
                                            true,
                                          )}
                                        {btn("Annuler", () => setAppeal(null))}
                                      </>
                                    ) : (
                                      btn("Contester", () =>
                                        setAppeal({ id: e.id, reason: "" }),
                                      )
                                    ))}
                              {txt(
                                new Date(e.at).toLocaleString("fr-FR"),
                                13,
                                muted,
                              )}
                            </>,
                            e.id,
                          ),
                        )}

                        {!!data.quests.length &&
                          txt("Mes défis", 21, ink, true)}
                      </>
                    )}
                    {(activeTab === "À traiter"
                      ? pendingQuests
                      : data.quests
                    ).map((q) => {
                      const player = q.player === me.id;
                      const step = (title: string, status: string) =>
                        btn(title, () =>
                          call("quest", { ref: q.id, status, name: q.name }),
                        );
                      return glass(
                        <>
                          {txt(
                            "🏆 +" + q.points + " · " + labels[q.status],
                            18,
                            accent,
                            true,
                          )}
                          {txt(
                            (player ? "De @" : "Pour @") +
                              q.name +
                              " · " +
                              q.title,
                          )}
                          {player && q.status === "open" && (
                            <>
                              {step("Accepter", "accepted")}
                              {step("Refuser", "declined")}
                            </>
                          )}
                          {player &&
                            q.status === "accepted" &&
                            step("Défi relevé", "review")}
                          {!player && q.status === "review" && (
                            <>
                              {step("Valider et récompenser", "won")}
                              {step("Ne pas valider", "failed")}
                            </>
                          )}
                        </>,
                        -q.id,
                      );
                    })}

                    {activeTab === "Moi" &&
                      data.sent.some((e) => e.decision !== "pending") &&
                      txt("Retours sur mes envois", 21, ink, true)}
                    {data.sent
                      .filter((e) =>
                        activeTab === "À traiter"
                          ? e.decision === "pending"
                          : e.decision !== "pending",
                      )
                      .map((e) =>
                        glass(
                          <>
                            {txt(
                              "@" +
                                e.name +
                                " · " +
                                signed(e.delta) +
                                " " +
                                (e.emoji || ""),
                              17,
                              accent,
                              true,
                            )}
                            {txt(e.reason)}
                            <Media media={e.media} ink={ink} />
                            {!!e.appealReason &&
                              txt(
                                "Motif de @" +
                                  (e.challenger || e.name) +
                                  " · " +
                                  e.appealReason,
                                16,
                                ink,
                              )}
                            {e.decision === "pending" && e.delta > 0 ? (
                              <>
                                {txt("Gain contesté")}
                                {btn(
                                  "Maintenir le gain · +" + e.delta,
                                  () =>
                                    call("decide", {
                                      ref: e.id,
                                      name: e.name,
                                      refund: false,
                                    }),
                                  true,
                                )}
                                {btn("Annuler le gain · −" + e.delta, () =>
                                  Alert.alert(
                                    "Annuler ce gain ?",
                                    "Cela retirera " +
                                      e.delta +
                                      " points à @" +
                                      e.name +
                                      ".",
                                    [
                                      { text: "Retour", style: "cancel" },
                                      {
                                        text: "Annuler le gain",
                                        style: "destructive",
                                        onPress: () => {
                                          void call("decide", {
                                            ref: e.id,
                                            name: e.name,
                                            refund: true,
                                          });
                                        },
                                      },
                                    ],
                                  ),
                                )}
                              </>
                            ) : e.decision === "pending" ? (
                              <>
                                {txt("Retrait contesté")}
                                {increase?.id === e.id && remaining(e) > 0 ? (
                                  <>
                                    {txt(
                                      "Points supplémentaires à retirer (1 à " +
                                        remaining(e) +
                                        ")",
                                      15,
                                    )}
                                    <TextInput
                                      autoFocus
                                      keyboardType="number-pad"
                                      accessibilityLabel="Points supplémentaires à retirer"
                                      value={increase.amount}
                                      onChangeText={(amount) =>
                                        setIncrease({
                                          ...increase,
                                          amount: amount.replace(/[^0-9]/g, ""),
                                        })
                                      }
                                      maxLength={3}
                                      placeholder="Montant"
                                      placeholderTextColor={muted}
                                      style={{
                                        padding: 15,
                                        borderRadius: 18,
                                        backgroundColor: "#9386bf21",
                                        fontSize: 16,
                                        color: ink,
                                      }}
                                    />
                                    {data.feed &&
                                      txt(
                                        "Motif visible par vos amis en commun.",
                                        13,
                                        muted,
                                      )}
                                    {field(
                                      "Justifie la hausse",
                                      increase.reason,
                                      (reason) =>
                                        setIncrease({ ...increase, reason }),
                                    )}
                                    {Number(increase.amount) > 0 &&
                                    Number(increase.amount) <= remaining(e) ? (
                                      <>
                                        {txt(
                                          "Retrait total · " +
                                            e.delta +
                                            " → " +
                                            (e.delta -
                                              Number(increase.amount)) +
                                            " points",
                                          16,
                                          ink,
                                          true,
                                        )}
                                        {!!increase.reason.trim() &&
                                          btn(
                                            "Confirmer le retrait supplémentaire",
                                            async () => {
                                              if (
                                                await call("decide", {
                                                  ref: e.id,
                                                  name: e.name,
                                                  increase: Number(
                                                    increase.amount,
                                                  ),
                                                  reason:
                                                    increase.reason.trim(),
                                                })
                                              )
                                                setIncrease(null);
                                            },
                                            true,
                                          )}
                                      </>
                                    ) : (
                                      !!increase.amount &&
                                      txt(
                                        "Choisis entre 1 et " +
                                          remaining(e) +
                                          " points.",
                                        14,
                                        muted,
                                      )
                                    )}
                                    {btn("Annuler", () => setIncrease(null))}
                                  </>
                                ) : (
                                  <>
                                    {btn(
                                      "Annuler le retrait · +" + -e.delta,
                                      () =>
                                        call("decide", {
                                          ref: e.id,
                                          name: e.name,
                                          refund: true,
                                        }),
                                      true,
                                    )}
                                    {btn(
                                      "Maintenir le retrait · " + e.delta,
                                      () =>
                                        call("decide", {
                                          ref: e.id,
                                          name: e.name,
                                          refund: false,
                                        }),
                                    )}
                                    {remaining(e) > 0 &&
                                      btn("Augmenter le retrait", () =>
                                        setIncrease({
                                          id: e.id,
                                          amount: "",
                                          reason: "",
                                        }),
                                      )}
                                  </>
                                )}
                              </>
                            ) : (
                              e.decision &&
                              txt(
                                e.extraDelta
                                  ? "Retrait porté à " +
                                      (e.delta + e.extraDelta) +
                                      " points · " +
                                      e.extraReason
                                  : labels[e.decision],
                              )
                            )}
                          </>,
                          e.id,
                        ),
                      )}
                  </>
                )}
              </>
            ) : page === 2 ? (
              <>
                {txt("Ma saison", 30, ink, true)}
                {glass(
                  <>
                    {txt("Podium de la semaine", 20, ink, true)}
                    {txt("Points nets depuis lundi · UTC", 13, muted)}
                    <Podium list={data.weekly} ink={ink} />
                    {data.weekly.slice(3).map((w, i) => (
                      <View key={w.name}>
                        {txt(
                          "#" +
                            (i + 4) +
                            "  @" +
                            w.name +
                            "   " +
                            signed(w.points),
                        )}
                      </View>
                    ))}
                  </>,
                )}
                {glass(
                  <>
                    {txt("Évolution", 20, ink, true)}
                    {txt(
                      "Mes " + data.events.length + " dernières variations",
                      13,
                      muted,
                    )}
                    <Graph score={me.score} events={data.events} />
                  </>,
                )}
                {glass(
                  <>
                    {txt(
                      "Badges · " + data.badges.length + "/3",
                      20,
                      ink,
                      true,
                    )}
                    {[
                      "🌟 Aura légendaire",
                      "🪨 Boulet du groupe",
                      "🚀 Comeback de l’année",
                    ].map((b, i) => (
                      <View key={b}>
                        {txt(
                          (data.badges.includes(b) ? "✓ " : "🔒 ") + b,
                          16,
                          ink,
                          true,
                        )}
                        {txt(
                          [
                            "Atteindre 1 000",
                            "Descendre à −250",
                            "Revenir à 100 après un score négatif",
                          ][i],
                          13,
                          muted,
                        )}
                      </View>
                    ))}
                  </>,
                )}
                <Recap name={me.name} months={data.months} />
              </>
            ) : manage ? (
              <>
                {btn("‹ Profil", () => navigate(3))}
                {txt("Gérer mon cercle", 24, ink, true)}
                {field("Pseudo de ton ami", friend, B)}
                {btn(
                  "Envoyer une invitation",
                  async () => {
                    if (await call("invite", { name: friend })) B("");
                  },
                  true,
                )}
                <Scan onName={B} />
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

                {txt("Mes amis · " + friends.length, 20, ink, true)}
                {friends.map((f) =>
                  glass(
                    <>
                      <View style={row}>
                        <Avatar face={f.face} size={40} />
                        {txt("@" + f.name, 16, ink, true)}
                      </View>
                      {btn("Retirer du cercle", () =>
                        Alert.alert("Retirer @" + f.name + " ?", undefined, [
                          { text: "Annuler" },
                          {
                            text: "Retirer",
                            style: "destructive",
                            onPress: () => {
                              call("remove", { name: f.name });
                              S(0);
                            },
                          },
                        ]),
                      )}
                    </>,
                    f.id,
                  ),
                )}
                {txt("Mon QR ami", 18, ink, true)}
                <Code name={me.name} />
              </>
            ) : (
              glass(
                <>
                  <Halo score={me.score}>
                    <Avatar face={me.face} size={78} />
                  </Halo>
                  {txt("@" + me.name, 24, ink, true)}
                  {avatar}
                  <IconControl setting={iconSetting} ink={ink} muted={muted} />
                  {btn(
                    "Gérer mon cercle  ›" +
                      (data.friends.some(
                        (f) => !f.accepted && f.sender !== me.id,
                      )
                        ? " 🔵"
                        : ""),
                    () => {
                      setManage(true);
                    },
                  )}
                  <PushControl
                    enabled={data.pushEnabled}
                    ink={ink}
                    muted={muted}
                    busy={busy}
                    call={call}
                  />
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
              {["Cercle", "Activité", "Bilan", "Profil"].map((s, i) =>
                btn(s, () => navigate(i), page === i),
              )}
            </View>
          )}
        </KeyboardAvoidingView>
        <Effects
          events={data?.events}
          weekly={data?.weekly}
          name={me?.name}
          score={me?.score}
          title={level(me?.score ?? 0)}
        />
      </FadeArea>
      {!!burst && <Burst delta={burst} done={clearBurst} />}
    </LinearGradient>
  );
}
