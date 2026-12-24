import React, { useState } from "react";
import { Alert, Pressable, Text, TextInput, View } from "react-native";

type Reaction = { name: string; emoji: string };
export type Comment = {
  name: string;
  body: string;
  at: number;
  media?: string | null;
  commentId?: number;
  reactions?: Reaction[];
};
type Props = {
  reactions: Reaction[];
  me: string;
  busy: boolean;
  ink: string;
  muted: string;
  accent: string;
  send: (emoji: string | null) => Promise<boolean>;
};
const row = {
  flexDirection: "row",
  alignItems: "center",
  flexWrap: "wrap",
  gap: 5,
} as const;
const quick = ["😂", "❤️", "😭", "🔥", "😡"];
export function CommentReactions({
  reactions,
  me,
  busy,
  ink,
  muted,
  accent,
  send,
}: Props) {
  const [mode, setMode] = useState<"closed" | "quick" | "keyboard">("closed");
  const [draft, write] = useState("");
  const mine = reactions.find((r) => r.name === me)?.emoji;
  const groups = new Map<string, string[]>();
  for (const { emoji, name } of reactions) {
    const names = groups.get(emoji) ?? [];
    names.push("@" + name);
    groups.set(emoji, names);
  }
  function close() {
    setMode("closed");
    write("");
  }
  async function react(value: string) {
    const emoji = value.trim();
    if (!busy && emoji && (await send(emoji === mine ? null : emoji))) close();
  }
  function button(emoji: string, names?: string[]) {
    const selected = mine === emoji;
    return (
      <Pressable
        key={emoji}
        disabled={busy}
        accessibilityRole="button"
        accessibilityLabel={
          (selected ? "Retirer ma réaction " : "Réagir avec ") +
          emoji +
          (names ? " · " + names.join(", ") : "")
        }
        accessibilityState={{ selected }}
        onPress={() => react(emoji)}
        onLongPress={
          names ? () => Alert.alert(emoji, names.join(", ")) : undefined
        }
        style={{
          minHeight: 40,
          minWidth: 40,
          paddingHorizontal: 6,
          borderRadius: 22,
          alignItems: "center",
          justifyContent: "center",
          backgroundColor: selected ? "#9485cf40" : "#9485cf18",
          borderWidth: 1,
          borderColor: selected ? accent : "transparent",
        }}
      >
        <Text style={{ fontSize: 19, color: ink }}>
          {emoji}
          {names && (
            <Text style={{ fontSize: 13, fontWeight: "600" }}>
              {" "}
              {names.length}
            </Text>
          )}
        </Text>
      </Pressable>
    );
  }
  return (
    <View style={{ gap: 4 }}>
      <View style={row}>
        {Array.from(groups, ([emoji, names]) => button(emoji, names))}
        <Pressable
          accessibilityRole="button"
          accessibilityState={{ expanded: mode !== "closed" }}
          disabled={busy}
          onPress={() => (mode === "closed" ? setMode("quick") : close())}
          style={{
            minHeight: 38,
            justifyContent: "center",
            paddingHorizontal: 4,
          }}
        >
          <Text
            style={{
              fontSize: 13,
              fontWeight: "600",
              color: mode === "closed" ? accent : muted,
            }}
          >
            {mode === "closed" ? "Réagir" : "Fermer"}
          </Text>
        </Pressable>
      </View>
      {mode === "quick" && (
        <View style={row}>
          {quick.map((e) => button(e))}
          <Pressable
            accessibilityRole="button"
            accessibilityLabel="Choisir un autre emoji"
            onPress={() => setMode("keyboard")}
            style={{
              borderWidth: 1,
              borderColor: muted,
              borderRadius: 22,
              height: 40,
              width: 40,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Text style={{ fontSize: 23, color: ink }}>＋</Text>
          </Pressable>
        </View>
      )}
      {mode === "keyboard" && (
        <View style={row}>
          <TextInput
            accessibilityLabel="Emoji de réaction"
            autoFocus
            placeholder="Un emoji…"
            autoCorrect={false}
            maxLength={64}
            value={draft}
            onChangeText={write}
            onSubmitEditing={() => react(draft)}
            returnKeyType="send"
            placeholderTextColor={muted}
            style={{
              flex: 1,
              minHeight: 44,
              paddingHorizontal: 14,
              fontSize: 19,
              borderRadius: 22,
              color: ink,
              backgroundColor: "#9485cf22",
            }}
          />
          <Pressable
            disabled={!draft.trim() || busy}
            accessibilityRole="button"
            onPress={() => react(draft)}
            style={{ padding: 10 }}
          >
            <Text
              style={{
                fontWeight: "600",
                color: draft.trim() ? accent : muted,
              }}
            >
              {draft.trim() === mine ? "Retirer" : "Envoyer"}
            </Text>
          </Pressable>
        </View>
      )}
    </View>
  );
}
