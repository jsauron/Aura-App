import * as Library from "expo-image-picker";
import { manipulateAsync, SaveFormat } from "expo-image-manipulator";
import type { Comment } from "./CommentReactions";
import React, { useEffect, useRef, useState } from "react";
import {
  Alert,
  ActivityIndicator,
  FlatList,
  Image,
  Keyboard,
  KeyboardAvoidingView,
  Modal,
  Pressable,
  Text,
  TextInput,
  useWindowDimensions,
  View,
} from "react-native";
import Svg, { Circle, Path, Rect } from "react-native-svg";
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

export const MediaContext = React.createContext({
  enabled: false,
  api: "",
  getToken: (): string => "",
});
export type Attachment = { gif: Gif } | { photo: string } | null;
export function attachmentData(value: Attachment) {
  return value && "gif" in value ? { gif: value.gif.id } : value;
}

function MediaButton({
  label,
  press,
  busy,
  children,
}: {
  label: string;
  press: () => void;
  busy: boolean;
  children: React.ReactNode;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      disabled={busy}
      onPress={press}
      style={({ pressed }) => ({
        width: 44,
        height: 44,
        justifyContent: "center",
        alignItems: "center",
        opacity: pressed || busy ? 0.5 : 1,
      })}
    >
      {children}
    </Pressable>
  );
}

export function MediaField({
  kind,
  text,
  onChangeText,
  value,
  preparing,
  choose,
  busy,
  ...theme
}: Theme & {
  kind: "reason" | "comment";
  text: string;
  onChangeText: (text: string) => void;
  value: Attachment;
  preparing: (v: boolean) => void;
  choose: (v: Attachment) => void;
  busy: boolean;
}) {
  const { enabled } = React.useContext(MediaContext);
  const { width, fontScale } = useWindowDimensions();
  const comment = kind === "comment";
  const compact = width < 370 || fontScale > 1.1;
  const allowGif = configured && (comment || enabled);
  const { accent, dark, ink, muted } = theme;
  const [open, show] = useState(false);
  const [loading, setLoading] = useState(false);
  const current = useRef(true);
  useEffect(() => {
    current.current = true;
    return () => {
      current.current = false;
      preparing(false);
    };
  }, [preparing]);
  async function selectPhoto() {
    Keyboard.dismiss();
    setLoading(true);
    preparing(true);
    try {
      const result = await Library.launchImageLibraryAsync({
        mediaTypes: ["images"],
      });
      if (result.canceled || !current.current) return;
      const { uri, width, height } = result.assets[0];
      const longest = Math.max(width, height);
      const size = Math.min(longest || 960, 960);
      const img = await manipulateAsync(
        uri,
        [{ resize: width > height ? { width: size } : { height: size } }],
        { format: SaveFormat.JPEG, compress: 0.68, base64: true },
      );
      if (!img.base64 || img.base64.length > 700000) throw Error();
      if (current.current) choose({ photo: img.base64 });
    } catch {
      if (current.current)
        Alert.alert(
          "Photo illisible ou trop grande",
          "Essaie une autre photo.",
        );
    } finally {
      if (current.current) {
        setLoading(false);
        preparing(false);
      }
    }
  }
  const disabled = busy || loading;
  return (
    <View
      style={{
        flex: comment ? 1 : undefined,
        minWidth: 0,
        backgroundColor: "#9485cf21",
        borderColor: dark ? "#e4ddff25" : "#917dcb36",
        borderWidth: 1,
        borderRadius: comment ? 24 : 20,
        paddingLeft: 14,
        paddingRight: 4,
      }}
    >
      {value && (
        <View style={{ ...row, paddingTop: 10 }}>
          <Image
            source={
              "gif" in value
                ? value.gif.image
                : { uri: "data:image/jpeg;base64," + value.photo }
            }
            resizeMode="contain"
            accessibilityLabel="Aperçu de la pièce jointe"
            style={{ width: 76, height: 60, borderRadius: 12 }}
          />
          <MediaButton
            busy={disabled}
            label="Retirer la pièce jointe"
            press={() => choose(null)}
          >
            <Svg width={22} height={22} viewBox="0 0 24 24">
              <Circle cx={12} cy={12} r={11} fill="#9485cf35" />
              <Path
                d="M8 8l8 8m0-8-8 8"
                stroke={ink}
                strokeWidth={2}
                strokeLinecap="round"
              />
            </Svg>
          </MediaButton>
        </View>
      )}
      <View style={{ flexDirection: "row", alignItems: "center" }}>
        <TextInput
          style={{
            flex: 1,
            minWidth: 0,
            minHeight: comment ? 46 : 48,
            maxHeight: 130,
            fontSize: 16,
            color: ink,
            paddingVertical: 12,
            paddingHorizontal: 0,
          }}
          accessibilityLabel={comment ? "Ton commentaire" : "Justification"}
          placeholder={
            comment
              ? compact
                ? "Commenter…"
                : "Ton commentaire…"
              : "Justification"
          }
          placeholderTextColor={muted}
          maxLength={comment ? 280 : 140}
          autoCapitalize={comment ? "sentences" : "none"}
          autoCorrect={comment}
          multiline
          value={text}
          onChangeText={onChangeText}
          editable={!busy}
        />
        {enabled && (
          <MediaButton
            label="Ajouter une photo"
            busy={disabled}
            press={selectPhoto}
          >
            {loading ? (
              <ActivityIndicator
                accessibilityLabel="Préparation de la photo"
                color={accent}
              />
            ) : (
              <Svg
                width={23}
                height={23}
                viewBox="0 0 24 24"
                stroke={accent}
                strokeWidth={1.8}
                fill="none"
                strokeLinecap="round"
                strokeLinejoin="round"
              >
                <Rect x={2.5} y={3.5} width={19} height={17} rx={4} />
                <Circle cx={8.3} cy={9} r={1.65} />
                <Path d="M3 17l4.1-4a1.8 1.8 0 0 1 2.5 0l1.8 1.8 4-4a2 2 0 0 1 2.8 0l3.1 3.1" />
              </Svg>
            )}
          </MediaButton>
        )}
        {allowGif && (
          <MediaButton
            label="Ajouter un GIF"
            busy={disabled}
            press={() => {
              Keyboard.dismiss();
              show(true);
            }}
          >
            <View
              style={{
                borderRadius: 5,
                borderColor: accent,
                borderWidth: 1.5,
                paddingHorizontal: 3,
              }}
            >
              <Text
                maxFontSizeMultiplier={1.15}
                style={{
                  color: accent,
                  fontSize: 12,
                  lineHeight: 17,
                  fontWeight: "700",
                }}
              >
                GIF
              </Text>
            </View>
          </MediaButton>
        )}
      </View>
      {open && (
        <Picker
          {...theme}
          close={() => show(false)}
          select={(gif) => {
            choose({ gif });
            show(false);
          }}
        />
      )}
    </View>
  );
}

export function Media({ media, ink }: { media?: string | null; ink: string }) {
  return media ? <MediaItem key={media} media={media} ink={ink} /> : null;
}
function MediaItem({ media, ink }: { media: string; ink: string }) {
  const { api, getToken } = React.useContext(MediaContext);
  const photo = media.startsWith("photo:");
  const { current, reload } = useResults(photo ? "" : media);
  const [uri, setUri] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState(false);
  async function load() {
    setLoading(true);
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 12000);
    try {
      const res = await fetch(api, {
        method: "POST",
        headers: {
          Authorization: getToken(),
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ action: "photo", ref: Number(media.slice(6)) }),
        signal: controller.signal,
      });
      if (!res.ok) throw Error();
      const data = await res.json();
      setUri("data:image/jpeg;base64," + data.photo);
    } catch {
      setError(true);
    } finally {
      clearTimeout(timer);
      setLoading(false);
    }
  }
  const gif = current?.gifs[0];
  if (loading || (!photo && configured && !current))
    return <ActivityIndicator color={ink} />;
  if (!photo && !configured)
    return <Text style={{ color: ink }}>GIF indisponible</Text>;
  if (!gif && !uri)
    return (
      <Pressable
        accessibilityRole="button"
        onPress={photo ? load : reload}
        style={{ backgroundColor: "#9485cf21", borderRadius: 16, padding: 14 }}
      >
        <Text style={{ color: ink, fontWeight: "600" }}>
          {photo
            ? error
              ? "Réessayer de charger la photo"
              : "📷  Voir la photo"
            : "Réessayer de charger le GIF"}
        </Text>
      </Pressable>
    );
  return (
    <>
      <Image
        accessibilityLabel={gif?.title ?? "Photo jointe"}
        source={gif?.image ?? { uri }}
        resizeMode="contain"
        style={{
          width: "100%",
          height: 220,
          borderRadius: 16,
          backgroundColor: "#9485cf15",
        }}
      />
      {gif && brand}
    </>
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
  send: (body: string, media?: { photo: string }) => Promise<boolean>;
}) {
  const [attachment, setAttachment] = useState<Attachment>(null);
  const [draft, write] = useState("");
  const [preparing, setPreparing] = useState(false);
  if (!visible) return null;
  const { accent, muted, dark } = theme;
  const gif = attachment && "gif" in attachment ? attachment.gif : null;
  const photo = attachment && "photo" in attachment ? attachment : undefined;
  const body = encode(gif, draft);
  const valid = !preparing && !!(body || photo) && body.length <= 280 && !busy;
  return (
    <View style={{ gap: 6 }}>
      <View style={row}>
        <MediaField
          {...theme}
          kind="comment"
          text={draft}
          onChangeText={write}
          busy={busy}
          preparing={setPreparing}
          value={attachment}
          choose={setAttachment}
        />
        <Pressable
          accessibilityRole="button"
          accessibilityLabel="Envoyer le commentaire"
          accessibilityState={{ disabled: !valid }}
          style={({ pressed }) => ({
            width: 44,
            height: 44,
            borderRadius: 22,
            alignItems: "center",
            justifyContent: "center",
            backgroundColor: accent,
            opacity: valid ? (pressed ? 0.65 : 1) : 0.5,
          })}
          disabled={!valid}
          onPress={async () => {
            if (valid && (await send(body, photo))) {
              if (gif) ping(gif, "onsent");
              setAttachment(null);
              write("");
            }
          }}
        >
          <Svg width={23} height={23} viewBox="0 0 24 24">
            <Path
              d="M12 20V4m-7 7 7-7 7 7"
              stroke={dark ? "#17132b" : "#fff"}
              strokeWidth={2.5}
              strokeLinecap="round"
              strokeLinejoin="round"
              fill="none"
            />
          </Svg>
        </Pressable>
      </View>
      {body.length > 280 && (
        <Text style={{ color: muted }}>
          Raccourcis la légende de {body.length - 280} caractères pour inclure
          le GIF.
        </Text>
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
            <Media ink={ink} media={c.media} />
            {!!c.text && !(c.media && c.text === "📷 Photo") && (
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
