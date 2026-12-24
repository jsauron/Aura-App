import { CommentReactions, type Comment } from "./CommentReactions";
import { CommentBox, Thread, Media } from "./GifComments";
import React, { useEffect, useRef, useState } from "react";
import {
  Alert,
  Animated,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
} from "react-native";
import { BlurView } from "expo-blur";
export type Post = {
  id: number;
  at: number;
  actor: number;
  target: number;
  author: string;
  recipient: string;
  kind: string;
  media?: string | null;
  body: string;
  amount: number | null;
  milestones: string[];
  canAppeal?: number;
  decision?: string | null;
  reactions: { name: string; emoji: string }[];
  comments: Comment[];
};
type Props = {
  dark: boolean;
  ink: string;
  muted: string;
  accent: string;
  busy: boolean;
  call: (action: string, params: object) => Promise<boolean>;
};
const row = {
  flexDirection: "row",
  alignItems: "center",
  gap: 8,
  flexWrap: "wrap",
} as const;
const titles: Record<string, string> = {
  change: "Points d’aura",
  appeal: "⚖️ Retrait contesté",
  circleAppeal: "⚖️ Contestation du cercle",
  confirmed: "Gain maintenu",
  revoked: "Gain annulé",
  increased: "Retrait augmenté",
  kept: "Retrait maintenu",
  returned: "Points rendus",
  challenge: "🏆 Défi proposé",
  won: "🏆 Défi remporté",
};
const time = (at: number) =>
  new Date(at).toLocaleTimeString("fr-FR", {
    hour: "2-digit",
    minute: "2-digit",
  });
function day(at: number) {
  const d = new Date(at),
    now = new Date();
  if (d.toDateString() === now.toDateString()) return "Aujourd’hui";
  now.setDate(now.getDate() - 1);
  return d.toDateString() === now.toDateString()
    ? "Hier"
    : d.toLocaleDateString("fr-FR", {
        day: "numeric",
        month: "long",
        year: "numeric",
      });
}
function Card({
  post: p,
  me,
  person,
  dark,
  ink,
  muted,
  accent,
  busy,
  call,
}: Props & {
  post: Post;
  me: string;
  person: (id: number, name: string) => React.ReactNode;
}) {
  const [appealing, setAppealing] = useState(false);
  const [reason, setReason] = useState("");
  const [thread, toggle] = useState(false),
    [custom, choose] = useState(false),
    [emoji, setEmoji] = useState("");
  const [opacity] = useState(() => new Animated.Value(0));
  useEffect(() => {
    const anim = Animated.timing(opacity, {
      toValue: 1,
      duration: 270,
      useNativeDriver: true,
    });
    anim.start();
    return () => anim.stop();
  }, [opacity]);
  const positive = (p.amount ?? 0) > 0;
  const color =
    p.kind === "challenge" ||
    p.kind === "appeal" ||
    p.kind === "circleAppeal" ||
    !p.amount
      ? accent
      : positive
        ? dark
          ? "#75f5cb"
          : "#00654c"
        : dark
          ? "#ffabb2"
          : "#aa2045";
  const mine = p.reactions.find((r) => r.name === me)?.emoji;
  const react = async (value: string) => {
    if (!value.trim() || busy) return;
    if (
      value.trim() === mine ||
      (await call("feedReact", { ref: p.id, emoji: value.trim() }))
    ) {
      choose(false);
      setEmoji("");
    }
  };
  const pill = {
    minHeight: 44,
    paddingHorizontal: 12,
    borderRadius: 22,
    backgroundColor: "#9485cf26",
    alignItems: "center",
    justifyContent: "center",
  } as const;
  const input = {
    backgroundColor: "#9485cf21",
    padding: 12,
    borderRadius: 16,
    color: ink,
    fontSize: 16,
    flex: 1,
    minHeight: 44,
  };
  return (
    <Animated.View
      style={{
        opacity,
        transform: [
          {
            translateY: opacity.interpolate({
              inputRange: [0, 1],
              outputRange: [8, 0],
            }),
          },
        ],
      }}
    >
      <BlurView
        intensity={45}
        tint={dark ? "dark" : "light"}
        style={{
          borderRadius: 26,
          overflow: "hidden",
          borderWidth: 1,
          borderColor: dark ? "#ffffff28" : "#ffffffcc",
        }}
      >
        <View
          style={{
            backgroundColor: dark ? "#19162f88" : "#ffffff88",
            padding: 16,
            gap: 12,
          }}
        >
          <View style={{ ...row, justifyContent: "space-between" }}>
            <Text style={{ color, fontWeight: "700" }}>{titles[p.kind]}</Text>
            <Text style={{ color: muted }}>{time(p.at)}</Text>
          </View>
          <View style={row}>
            {person(p.actor, p.author)}
            <Text style={{ color: muted }}>→</Text>
            {person(p.target, p.recipient)}
          </View>
          {p.amount !== null && (
            <Text style={{ color, fontSize: 21, fontWeight: "800" }}>
              {p.kind === "challenge"
                ? "À gagner · "
                : p.kind === "appeal" || p.kind === "circleAppeal"
                  ? "En jeu · "
                  : ""}
              {positive ? "+" : ""}
              {p.amount} aura
            </Text>
          )}
          <Text style={{ color: ink, fontSize: 17, lineHeight: 23 }}>
            {p.body}
          </Text>
          <Media media={p.media} ink={ink} />
          {p.decision && (
            <Text style={{ color: accent, fontWeight: "600" }}>
              {p.decision === "pending"
                ? "⚖️ Contestation en cours"
                : titles[p.decision]}
            </Text>
          )}
          {!!p.canAppeal &&
            (appealing ? (
              <View style={{ gap: 10 }}>
                <Text style={{ color: ink, fontWeight: "600" }}>
                  Raison de la contestation
                </Text>
                <Text style={{ color: muted }}>
                  Ton pseudo et ton motif seront visibles dans le fil des amis
                  communs. @{p.author} prendra la décision.
                </Text>
                <TextInput
                  accessibilityLabel="Raison de la contestation"
                  placeholder="Pourquoi contestes-tu ce geste ?"
                  placeholderTextColor={muted}
                  multiline
                  maxLength={280}
                  autoFocus
                  value={reason}
                  onChangeText={setReason}
                  style={{
                    ...input,
                    flex: undefined,
                    minHeight: 78,
                    textAlignVertical: "top",
                  }}
                />
                <View style={row}>
                  <Pressable
                    accessibilityRole="button"
                    style={pill}
                    disabled={busy}
                    onPress={() => {
                      setAppealing(false);
                      setReason("");
                    }}
                  >
                    <Text style={{ color: ink }}>Annuler</Text>
                  </Pressable>
                  <Pressable
                    accessibilityRole="button"
                    style={{
                      ...pill,
                      opacity: busy || !reason.trim() ? 0.45 : 1,
                    }}
                    disabled={busy || !reason.trim()}
                    onPress={async () => {
                      if (
                        await call("circleAppeal", {
                          ref: p.id,
                          appealReason: reason.trim(),
                        })
                      ) {
                        setAppealing(false);
                        setReason("");
                      }
                    }}
                  >
                    <Text style={{ color: accent, fontWeight: "700" }}>
                      Envoyer
                    </Text>
                  </Pressable>
                </View>
              </View>
            ) : (
              <Pressable
                accessibilityRole="button"
                style={{ ...pill, alignSelf: "flex-start" }}
                disabled={busy}
                onPress={() => setAppealing(true)}
              >
                <Text style={{ color: accent, fontWeight: "600" }}>
                  ⚖️ Contester {positive ? "ce gain" : "ce retrait"}
                </Text>
              </Pressable>
            ))}
          {p.milestones.map((m) => (
            <Text key={m} style={{ color: accent, fontWeight: "700" }}>
              @{p.recipient} · {m}
            </Text>
          ))}
          <View style={row}>
            {Array.from(
              new Set([...p.reactions.map((r) => r.emoji), "😂", "🔥", "❤️"]),
            ).map((e) => {
              const names = p.reactions
                .filter((r) => r.emoji === e)
                .map((r) => "@" + r.name);
              return (
                <Pressable
                  key={e}
                  disabled={busy}
                  accessibilityRole="button"
                  accessibilityState={{ selected: mine === e }}
                  onPress={() => react(e)}
                  onLongPress={() =>
                    names.length && Alert.alert(e, names.join(", "))
                  }
                  style={{
                    ...pill,
                    borderWidth: 1,
                    borderColor: mine === e ? accent : "transparent",
                  }}
                >
                  <Text style={{ fontSize: 16, color: ink }}>
                    {e}
                    {names.length ? " " + names.length : ""}
                  </Text>
                </Pressable>
              );
            })}
            <Pressable
              accessibilityRole="button"
              accessibilityLabel="Autre emoji"
              style={{ ...pill, width: 44, paddingHorizontal: 0 }}
              onPress={() => choose(!custom)}
            >
              <Text style={{ color: accent, fontSize: 24 }}>+</Text>
            </Pressable>
          </View>
          {custom && (
            <View style={row}>
              <TextInput
                style={input}
                placeholder="Un emoji"
                placeholderTextColor={muted}
                autoFocus
                value={emoji}
                onChangeText={setEmoji}
                onSubmitEditing={() => react(emoji)}
              />
              <Pressable
                disabled={busy}
                style={pill}
                onPress={() => react(emoji)}
              >
                <Text style={{ color: accent }}>Réagir</Text>
              </Pressable>
            </View>
          )}
          <View style={{ ...row, justifyContent: "space-between" }}>
            <Pressable
              onPress={() => toggle(!thread)}
              style={{ justifyContent: "center", minHeight: 38 }}
            >
              <Text style={{ color: accent, fontWeight: "600" }}>
                {thread
                  ? "Masquer"
                  : p.comments.length
                    ? "Commentaires (" + p.comments.length + ")"
                    : "Commenter"}
              </Text>
            </Pressable>
            {!!p.reactions.length && (
              <Pressable
                style={{ justifyContent: "center", minHeight: 38 }}
                onPress={() =>
                  Alert.alert(
                    "Réactions",
                    p.reactions.map((r) => r.emoji + "  @" + r.name).join("\n"),
                  )
                }
              >
                <Text style={{ color: muted }}>Qui a réagi ?</Text>
              </Pressable>
            )}
          </View>
          {thread && (
            <>
              <Thread
                comments={p.comments}
                renderReactions={(c) =>
                  c.commentId !== undefined &&
                  c.reactions && (
                    <CommentReactions
                      reactions={c.reactions}
                      me={me}
                      ink={ink}
                      muted={muted}
                      accent={accent}
                      busy={busy}
                      send={(emoji) =>
                        call("commentReact", {
                          ref: p.id,
                          commentId: c.commentId,
                          emoji,
                        })
                      }
                    />
                  )
                }
                ink={ink}
                muted={muted}
                header={(at) => day(at) + " à " + time(at)}
              />
            </>
          )}
          <CommentBox
            visible={thread}
            busy={busy}
            ink={ink}
            muted={muted}
            accent={accent}
            dark={dark}
            send={(body, media) => call("comment", { ref: p.id, body, media })}
          />
        </View>
      </BlurView>
    </Animated.View>
  );
}
export function Feed({
  posts,
  ...props
}: Omit<React.ComponentProps<typeof Card>, "post"> & { posts: Post[] }) {
  const [limit, more] = useState(10);
  return (
    <>
      <Text style={{ color: props.muted }}>
        {posts.length
          ? "Tes échanges et ceux entre amis de ton cercle."
          : "Les prochaines activités de ton cercle apparaîtront ici."}
      </Text>
      {posts.slice(0, limit).map((p, i) => (
        <React.Fragment key={p.id}>
          {(!i || day(posts[i - 1].at) !== day(p.at)) && (
            <Text style={{ fontSize: 18, fontWeight: "700", color: props.ink }}>
              {day(p.at)}
            </Text>
          )}
          <Card {...props} post={p} />
        </React.Fragment>
      ))}
      {limit < posts.length && (
        <Pressable style={{ padding: 14 }} onPress={() => more(limit + 10)}>
          <Text style={{ textAlign: "center", color: props.accent }}>
            Voir plus
          </Text>
        </Pressable>
      )}
    </>
  );
}

export function Challenge({
  name,
  close,
  done,
  extended,
  call,
  ink,
  muted,
  accent,
  busy,
  dark,
}: Props & {
  name: string;
  close: () => void;
  done: () => void;
  extended: boolean;
}) {
  const [reason, setReason] = useState(""),
    [amount, setAmount] = useState("20");
  const delta = Number(amount),
    valid = !!reason.trim() && delta >= 1 && delta <= 100;
  const box = {
    backgroundColor: "#9485cf23",
    borderRadius: 16,
    padding: 14,
    color: ink,
    fontSize: 16,
  };
  const sending = useRef(false);
  async function send() {
    if (!valid || busy || sending.current) return;
    sending.current = true;
    try {
      if (await call("challenge", { name, reason: reason.trim(), delta }))
        done();
    } finally {
      sending.current = false;
    }
  }
  return (
    <Modal transparent animationType="fade" onRequestClose={close}>
      <KeyboardAvoidingView
        behavior="padding"
        style={{
          flex: 1,
          backgroundColor: "#08052288",
          justifyContent: "center",
          padding: 18,
        }}
      >
        <ScrollView
          style={{
            flexGrow: 0,
            borderRadius: 28,
            backgroundColor: dark ? "#221f38" : "#fbfaff",
          }}
          contentContainerStyle={{ padding: 20, gap: 14 }}
          keyboardShouldPersistTaps="handled"
        >
          <Text style={{ color: ink, fontSize: 23, fontWeight: "800" }}>
            🏆 Proposer un défi
          </Text>
          <Text style={{ color: accent }}>À @{name}</Text>
          <TextInput
            autoFocus
            multiline
            maxLength={140}
            accessibilityLabel="Proposition du défi"
            placeholder="Quel est ton défi ?"
            placeholderTextColor={muted}
            style={{ ...box, minHeight: 84 }}
            value={reason}
            onChangeText={setReason}
          />
          <Text style={{ color: ink, fontWeight: "600" }}>
            Récompense en aura
          </Text>
          <View style={row}>
            {(extended ? [5, 10, 20, 50, 100] : [5, 20, 50]).map((n) => (
              <Pressable
                key={n}
                onPress={() => setAmount(String(n))}
                style={{
                  paddingVertical: 13,
                  minWidth: 44,
                  alignItems: "center",
                  borderRadius: 22,
                  backgroundColor: delta === n ? ink : "#9485cf26",
                }}
              >
                <Text
                  style={{
                    color: delta === n ? (dark ? "#221f38" : "white") : ink,
                  }}
                >
                  +{n}
                </Text>
              </Pressable>
            ))}
          </View>
          {extended && (
            <TextInput
              keyboardType="number-pad"
              maxLength={3}
              accessibilityLabel="Récompense personnalisée"
              selectTextOnFocus
              value={amount}
              onChangeText={(s) => setAmount(s.replace(/\D/g, ""))}
              placeholder="1 à 100 points"
              placeholderTextColor={muted}
              style={box}
            />
          )}
          {extended && (
            <Text style={{ color: muted }}>
              1 à 100 points · Visible par vos amis en commun.
            </Text>
          )}
          <Pressable
            disabled={!valid || busy}
            onPress={send}
            style={{
              padding: 16,
              borderRadius: 22,
              opacity: valid && !busy ? 1 : 0.45,
              backgroundColor: ink,
            }}
          >
            <Text
              style={{
                textAlign: "center",
                fontWeight: "700",
                color: dark ? "#221f38" : "white",
              }}
            >
              Envoyer le défi
            </Text>
          </Pressable>
          <Pressable disabled={busy} onPress={close} style={{ padding: 12 }}>
            <Text style={{ color: accent, textAlign: "center" }}>Annuler</Text>
          </Pressable>
        </ScrollView>
      </KeyboardAvoidingView>
    </Modal>
  );
}
