import {
  Circle,
  Capsule,
  HStack,
  VStack,
  ZStack,
  Spacer,
  Text,
} from "@expo/ui/swift-ui";
import {
  Animation,
  animation,
  containerBackground,
  contentTransition,
  font,
  foregroundStyle,
  frame,
  lineLimit,
  minimumScaleFactor,
  offset,
  opacity,
  padding,
  shadow,
  background,
  cornerRadius,
  scaleEffect,
} from "@expo/ui/swift-ui/modifiers";
import { createWidget, type WidgetEnvironment } from "expo-widgets";

type Snapshot = {
  score: string;
  pulse?: boolean;
  title: string;
  recent: { name: string; delta: number; time: string }[];
  podium: { name: string; points: number }[];
  rank: string;
};

function ScoreWidget(props: Snapshot, env: WidgetEnvironment) {
  "widget";
  const large = env.widgetFamily === "systemLarge";
  const wide = large || env.widgetFamily === "systemMedium";
  const recent = props.recent ?? [];
  const podium = props.podium ?? [];
  const n = Number(props.score) || 0;
  const accent =
    n <= -750
      ? "#ED809C"
      : n < 0
        ? "#FF92AA"
        : n === 0
          ? "#E7BFFF"
          : n < 250
            ? "#99D9FF"
            : n < 500
              ? "#BFACFF"
              : "#68FFE1";
  const glow =
    n <= -750
      ? "#421229"
      : n < 0
        ? "#AC1C46"
        : n === 0
          ? "#7F40C9"
          : n < 250
            ? "#19549A"
            : n < 500
              ? "#5635AE"
              : "#006C77";
  const muted = "#D9D6EB";
  const unit = Math.min(1, Math.max(-1, n / 1000));
  const motion = animation(Animation.easeInOut({ duration: 0.9 }), n);
  const compact = [lineLimit(1), minimumScaleFactor(0.62)];
  const latest = recent[0];
  const changed = latest?.delta ?? 0;
  const sign = changed > 0 ? "+" : "";
  const active =
    env.widgetRenderingMode === undefined ||
    env.widgetRenderingMode === "fullColor";
  const scoreColor = active ? accent : "#FFFFFF";
  const fill = active ? glow : "#57576A";
  const scoreView = (
    <HStack spacing={5}>
      <VStack alignment="leading" spacing={5}>
        <HStack spacing={6}>
          <ZStack>
            <Circle
              modifiers={[
                foregroundStyle(scoreColor),
                opacity(0.35),
                frame({ width: 18, height: 18 }),
                scaleEffect(props.pulse ? 1.52 : 1.04),
                animation(
                  Animation.easeInOut({ duration: 0.32 }).repeat({
                    repeatCount: 3,
                    autoreverses: true,
                  }),
                  n,
                ),
              ]}
            />
            <Circle
              modifiers={[
                foregroundStyle({
                  type: "radialGradient",
                  colors: ["#FFFFFF", scoreColor, fill],
                  center: { x: 0.3, y: 0.25 },
                  startRadius: 0,
                  endRadius: 14,
                }),
                frame({ width: 16, height: 16 }),
                shadow({ radius: 5, color: accent }),
                motion,
              ]}
            />
          </ZStack>
          <Text
            modifiers={[
              font({ size: 11, weight: "bold" }),
              foregroundStyle("#FFFFFF"),
            ]}
          >
            A U R A
          </Text>
        </HStack>
        <Text
          modifiers={[
            font({ size: large ? 43 : 35, weight: "bold", design: "rounded" }),
            foregroundStyle("#FFFFFF"),
            ...compact,
            contentTransition("numericText"),
            motion,
          ]}
        >
          {n > 0 ? "+" + props.score : props.score}
        </Text>
        <Text
          modifiers={[
            font({ size: 14, weight: "semibold" }),
            foregroundStyle(scoreColor),
            shadow({ radius: 4, color: fill }),
            contentTransition("interpolate"),
            ...compact,
            motion,
          ]}
        >
          {props.title}
        </Text>
        {latest && (
          <Text
            modifiers={[
              font({ size: 11, weight: "semibold" }),
              foregroundStyle("#FFFFFF"),
              ...compact,
              padding({ horizontal: 9, vertical: 5 }),
              background("#FFFFFF24"),
              cornerRadius(12),
            ]}
          >
            {sign + changed + "  ·  " + latest.time}
          </Text>
        )}
      </VStack>
      <Spacer minLength={0} />
      <ZStack>
        <Capsule
          modifiers={[
            frame({ width: 13, height: 110 }),
            foregroundStyle("#FFFFFF29"),
          ]}
        />
        <Capsule
          modifiers={[
            frame({ width: 8, height: Math.abs(unit) * 100 + 3 }),
            foregroundStyle(scoreColor),
            offset({ y: -25 * unit }),
            motion,
          ]}
        />
        <Capsule
          modifiers={[
            frame({ width: 18, height: 1 }),
            foregroundStyle("#FFFFFF99"),
          ]}
        />
        <Circle
          modifiers={[
            frame({ width: 7, height: 7 }),
            foregroundStyle("#FFFFFF"),
            shadow({ radius: 5, color: accent }),
            offset({ y: -50 * unit }),
            motion,
          ]}
        />
      </ZStack>
    </HStack>
  );
  return (
    <VStack
      spacing={large ? 18 : 0}
      modifiers={[
        padding({ all: large ? 19 : 14 }),
        containerBackground(
          {
            type: "radialGradient",
            colors: [fill, "#171329", "#090914"],
            center: { x: 0.88, y: 0.04 },
            startRadius: 0,
            endRadius: wide ? 315 : 183,
          },
          "widget",
        ),
      ]}
    >
      <HStack spacing={wide ? 16 : 0}>
        {wide ? (
          <VStack modifiers={[frame({ width: 125 })]}>{scoreView}</VStack>
        ) : (
          scoreView
        )}
        {wide && (
          <VStack alignment="leading" spacing={10}>
            <Text
              modifiers={[
                font({ size: 12, weight: "semibold" }),
                foregroundStyle(muted),
                ...compact,
              ]}
            >
              Dernières variations
            </Text>
            {!recent.length && (
              <Text modifiers={[font({ size: 12 }), foregroundStyle(muted)]}>
                Aucune variation
              </Text>
            )}
            {recent.map((item, i) => (
              <HStack key={i} spacing={4}>
                <Text
                  modifiers={[
                    font({ size: 13, weight: "medium" }),
                    foregroundStyle("#FFFFFF"),
                    ...compact,
                  ]}
                >
                  {"@" + item.name}
                </Text>
                <Spacer minLength={0} />
                <Text
                  modifiers={[
                    font({ size: 14, weight: "bold", design: "rounded" }),
                    foregroundStyle(item.delta > 0 ? "#82FFE0" : "#FFACBB"),
                    ...compact,
                  ]}
                >
                  {(item.delta > 0 ? "+" : "") + item.delta}
                </Text>
              </HStack>
            ))}
          </VStack>
        )}
      </HStack>
      {large && (
        <VStack
          alignment="leading"
          spacing={10}
          modifiers={[
            padding({ all: 13 }),
            background("#FFFFFF14"),
            cornerRadius(19),
          ]}
        >
          <HStack>
            <Text
              modifiers={[
                font({ size: 14, weight: "bold" }),
                foregroundStyle("#FFFFFF"),
                ...compact,
              ]}
            >
              Podium de la semaine
            </Text>
            <Spacer minLength={2} />
            <Text
              modifiers={[
                font({ size: 13, weight: "semibold" }),
                foregroundStyle(scoreColor),
                ...compact,
              ]}
            >
              {props.rank ?? ""}
            </Text>
          </HStack>
          {podium.map((player, i) => (
            <HStack key={i} spacing={8}>
              <Text
                modifiers={[
                  font({ size: 15, weight: "bold" }),
                  foregroundStyle(["#FFE38B", "#DBE6FF", "#FFB589"][i]),
                ]}
              >
                {"0" + (i + 1)}
              </Text>
              <Text
                modifiers={[
                  font({ size: 14 }),
                  foregroundStyle("#FFFFFF"),
                  ...compact,
                ]}
              >
                {"@" + player.name}
              </Text>
              <Spacer minLength={0} />
              <Text
                modifiers={[
                  font({ size: 15, weight: "bold", design: "rounded" }),
                  foregroundStyle("#FFFFFF"),
                ]}
              >
                {(player.points > 0 ? "+" : "") + player.points}
              </Text>
            </HStack>
          ))}
        </VStack>
      )}
    </VStack>
  );
}
export default createWidget<Snapshot>("AuraScore", ScoreWidget, {
  score: "—",
  title: "Ouvre Aura",
  recent: [],
  podium: [],
  rank: "",
});
