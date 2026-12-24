import type { Comment } from "./CommentReactions";
import React, { useEffect, useRef, useState } from "react";
import {
  ActivityIndicator,
  FlatList,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  Text,
  TextInput,
  View,
} from "react-native";
import { SafeAreaView } from "react-native-safe-area-context";
import {
  configured,
  decode,
  encode,
  giphy,
  ping,
  type Gif,
} from "./commentGifs";

type Theme = { ink: string; muted: string; accent: string; dark: boolean };
const row = { flexDirection: "row", alignItems: "center", gap: 8 } as const;
const brand = (
  <View
    style={{
      alignSelf: "center",
      backgroundColor: "#000",
      paddingHorizontal: 8,
      borderRadius: 8,
    }}
  >
    <Image
      source={require("./assets/comments/giphy.png")}
      accessibilityLabel="Powered by GIPHY"
      resizeMode="contain"
      style={{ width: 145, height: 36 }}
    />
  </View>
);

function useResults(ids: string | null, query = "", offset = 0) {
  const [retry, setRetry] = useState(0);
  const request = JSON.stringify([ids, query, offset, retry]);
  const [result, setResult] = useState<{
    request: string;
    gifs: Gif[];
    error?: string;
  }>();
  useEffect(() => {
    if (!configured || ids === "") return;
    const controller = new AbortController();
    let live = true;
    const timer = setTimeout(
      () => {
        void giphy(
          ids === null ? { query, offset } : { ids: ids.split(",") },
          controller.signal,
        )
          .then((gifs) => {
            if (live) setResult({ request, gifs });
          })
          .catch((error) => {
            if (live)
              setResult({
                request,
                gifs: [],
                error: error.message?.includes("Quota")
                  ? error.message
                  : "Impossible de charger les GIF.",
              });
          });
      },
      ids === null && query ? 550 : 0,
    );
    const timeout = setTimeout(() => controller.abort(), 15000);
    return () => {
      live = false;
      clearTimeout(timer);
      clearTimeout(timeout);
      controller.abort();
    };
  }, [request, ids, query, offset]);
  return {
    current: result?.request === request ? result : undefined,
    reload: () => setRetry((n) => n + 1),
  };
}

function Tile({ gif, select }: { gif: Gif; select: (gif: Gif) => void }) {
  const sent = useRef(false);
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={gif.title}
      style={{
        width: "49%",
        borderRadius: 14,
        overflow: "hidden",
        backgroundColor: "#9485cf22",
      }}
      onPress={() => {
        ping(gif, "onclick");
        select(gif);
      }}
    >
      <Image
        source={gif.image}
        onLoad={() => {
          if (!sent.current) {
            sent.current = true;
            ping(gif, "onload");
          }
        }}
        resizeMode="contain"
        style={{ width: "100%", height: 138 }}
      />
    </Pressable>
  );
}
function Picker({
  ink,
  muted,
  dark,
  accent,
  close,
  select,
}: Theme & { close: () => void; select: (gif: Gif) => void }) {
  const [query, type] = useState(""),
    [offset, page] = useState(0);
  const { current, reload } = useResults(null, query.trim(), offset);
  return (
    <Modal
      animationType="slide"
      presentationStyle="pageSheet"
      onRequestClose={close}
    >
      <KeyboardAvoidingView
        behavior="padding"
        style={{ flex: 1, backgroundColor: dark ? "#17152c" : "#f7f6ff" }}
      >
        <SafeAreaView
          edges={["bottom", "left", "right"]}
          style={{ flex: 1, gap: 14, padding: 16 }}
        >
          <View style={{ ...row, justifyContent: "space-between" }}>
            <Text style={{ color: ink, fontSize: 22, fontWeight: "700" }}>
              {query.trim() ? "Résultats" : "GIF tendance"}
            </Text>
            <Pressable onPress={close} style={{ padding: 10 }}>
              <Text style={{ color: accent, fontSize: 16 }}>Fermer</Text>
            </Pressable>
          </View>
          <TextInput
            accessibilityLabel="Rechercher un GIF"
            placeholder="Rechercher un GIF…"
            placeholderTextColor={muted}
            maxLength={50}
            autoCorrect={false}
            returnKeyType="search"
            clearButtonMode="while-editing"
            value={query}
            onChangeText={(v) => {
              type(v);
              page(0);
            }}
            style={{
              backgroundColor: "#9485cf22",
              color: ink,
              borderRadius: 18,
              padding: 14,
              fontSize: 17,
            }}
          />
          {brand}
          {!current ? (
            <ActivityIndicator color={accent} />
          ) : current.error ? (
            <Pressable onPress={reload}>
              <Text style={{ color: ink, textAlign: "center", padding: 18 }}>
                {current.error} Réessayer
              </Text>
            </Pressable>
          ) : (
            <FlatList
              key={JSON.stringify([query, offset])}
              data={current.gifs}
              keyExtractor={(g) => g.id}
              initialNumToRender={6}
              numColumns={2}
              columnWrapperStyle={{
                justifyContent: "space-between",
                marginBottom: 8,
              }}
              keyboardDismissMode="on-drag"
              keyboardShouldPersistTaps="handled"
              renderItem={({ item }) => <Tile gif={item} select={select} />}
              ListEmptyComponent={
                <Text style={{ color: muted, textAlign: "center" }}>
                  Aucun GIF trouvé
                </Text>
              }
              ListFooterComponent={
                <View style={{ ...row, justifyContent: "space-around" }}>
                  {offset > 0 && (
                    <Pressable
                      style={{ padding: 14 }}
                      onPress={() => page(offset - 20)}
                    >
                      <Text style={{ color: accent }}>Précédents</Text>
                    </Pressable>
                  )}
                  {current.gifs.length === 20 && offset < 4980 && (
                    <Pressable
                      style={{ padding: 14 }}
                      onPress={() => page(offset + 20)}
                    >
                      <Text style={{ color: accent }}>Suivants</Text>
                    </Pressable>
                  )}
                </View>
              }
            />
          )}
        </SafeAreaView>
      </KeyboardAvoidingView>
    </Modal>
  );
}

export function CommentBox({
  visible,
  busy,
  send,
  ...theme
}: Theme & {
  visible: boolean;
  busy: boolean;
  send: (body: string) => Promise<boolean>;
}) {
  const [open, show] = useState(false),
    [gif, setGif] = useState<Gif | null>(null),
    [draft, write] = useState("");
  if (!visible) return null;
  const { ink, accent, muted } = theme;
  const body = encode(gif, draft);
  const valid = !!body && body.length <= 280 && !busy;
  return (
    <View style={{ gap: 6 }}>
      {gif && (
        <View style={row}>
          <Image
            accessibilityLabel={gif.title}
            source={gif.image}
            resizeMode="contain"
            style={{ width: 145, height: 108, borderRadius: 14 }}
          />
          <Pressable
            disabled={busy}
            onPress={() => setGif(null)}
            style={{ padding: 10 }}
          >
            <Text style={{ color: accent }}>Retirer le GIF</Text>
          </Pressable>
        </View>
      )}
      <View style={row}>
        <View
          style={{
            ...row,
            flex: 1,
            backgroundColor: "#9485cf21",
            borderRadius: 18,
            paddingLeft: 12,
          }}
        >
          <TextInput
            style={{
              flex: 1,
              fontSize: 16,
              color: ink,
              minHeight: 46,
              maxHeight: 130,
              paddingVertical: 12,
            }}
            placeholder="Ton commentaire…"
            placeholderTextColor={muted}
            maxLength={280}
            multiline
            value={draft}
            onChangeText={write}
            editable={!busy}
          />
          {configured && (
            <Pressable
              accessibilityLabel="Ajouter un GIF"
              accessibilityRole="button"
              disabled={busy}
              style={{
                paddingHorizontal: 10,
                minHeight: 44,
                justifyContent: "center",
              }}
              onPress={() => {
                Keyboard.dismiss();
                show(true);
              }}
            >
              <Text
                style={{
                  fontWeight: "800",
                  fontSize: 13,
                  color: accent,
                  borderColor: accent,
                  borderWidth: 1.6,
                  borderRadius: 6,
                  paddingHorizontal: 4,
                  paddingVertical: 2,
                }}
              >
                GIF
              </Text>
            </Pressable>
          )}
        </View>
        <Pressable
          accessibilityRole="button"
          style={{ minHeight: 44, justifyContent: "center" }}
          disabled={!valid}
          onPress={async () => {
            if (valid && (await send(body))) {
              if (gif) ping(gif, "onsent");
              setGif(null);
              write("");
            }
          }}
        >
          <Text style={{ color: valid ? accent : muted, fontWeight: "600" }}>
            Envoyer
          </Text>
        </Pressable>
      </View>
      {body.length > 280 && (
        <Text style={{ color: muted }}>
          Raccourcis la légende de {body.length - 280} caractères pour inclure
          le GIF.
        </Text>
      )}
      {open && (
        <Picker
          {...theme}
          close={() => show(false)}
          select={(g) => {
            setGif(g);
            show(false);
          }}
        />
      )}
    </View>
  );
}

export function Thread({
  renderReactions,
  comments,
  ink,
  muted,
  header,
}: {
  comments: Comment[];
  renderReactions: (comment: Comment) => React.ReactNode;
  ink: string;
  muted: string;
  header: (at: number) => string;
}) {
  const rows = comments.map((c) => ({ ...c, ...decode(c.body) }));
  const ids = [...new Set(rows.flatMap((r) => (r.id ? [r.id] : [])))].join(",");
  const { current, reload } = useResults(ids);
  return (
    <>
      {rows.map((c, i) => {
        const gif = c.id ? current?.gifs.find((g) => g.id === c.id) : null;
        return (
          <View key={c.commentId ?? c.at + "-" + i} style={{ gap: 4 }}>
            <Text style={{ color: muted, fontSize: 13 }}>
              @{c.name} · {header(c.at)}
            </Text>
            {gif ? (
              <Image
                source={gif.image}
                accessibilityLabel={gif.title}
                resizeMode="contain"
                style={{
                  width: "100%",
                  maxWidth: 240,
                  height: 158,
                  borderRadius: 14,
                  backgroundColor: "#9485cf15",
                }}
              />
            ) : c.id ? (
              <Text style={{ color: muted }}>
                {configured && !current
                  ? "Chargement du GIF…"
                  : "GIF indisponible"}
              </Text>
            ) : null}
            {!!c.text && (
              <Text style={{ color: ink, fontSize: 16 }}>{c.text}</Text>
            )}
            {renderReactions(c)}
          </View>
        );
      })}
      {ids && configured ? brand : null}
      {current?.error && (
        <Pressable onPress={reload}>
          <Text style={{ color: ink }}>Réessayer de charger les GIF</Text>
        </Pressable>
      )}
    </>
  );
}
