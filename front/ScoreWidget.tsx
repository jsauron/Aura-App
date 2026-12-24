import {
  Circle,
  Capsule,
  HStack,
  VStack,
  ZStack,
  Spacer,
  Text,
  Image,
  Ellipse,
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
  strokeBorder,
  rotationEffect,
} from "@expo/ui/swift-ui/modifiers";
import { createWidget, type WidgetEnvironment } from "expo-widgets";

type Snapshot = {
  score: string;
  pulse?: boolean;
  title: string;
  recent: { name: string; delta: number; time: string }[];
  podium: { name: string; points: number }[];
  rank: string;
  viewer?: string;
};

function ScoreWidget(props: Snapshot, env: WidgetEnvironment) {
  "widget";
  const large = env.widgetFamily === "systemLarge";
  const wide = large || env.widgetFamily === "systemMedium";
  const current = Number(props.score) || 0;
  const latest = props.recent?.[0];
  const podium = (props.podium ?? []).slice(0, 3);
  const quiet =
    env.isLuminanceReduced ||
    (env.widgetRenderingMode !== undefined &&
      env.widgetRenderingMode !== "fullColor");
  const colors = quiet
    ? ["#EEEEFF", "#9999AC", "#555568", "#181822"]
    : current <= -750
      ? ["#FF9CAF", "#91213B", "#360D22", "#100916"]
      : current < 0
        ? ["#FFBAC3", "#FF385F", "#9B124E", "#400F2D"]
        : current === 0
          ? ["#FEECFF", "#C2ADF8", "#805CC9", "#281D46"]
          : current < 250
            ? ["#AFFAFF", "#5898FF", "#4552CC", "#172756"]
            : current < 500
              ? ["#FFDDFB", "#BB7DF9", "#704BFF", "#362357"]
              : current < 750
                ? ["#97EDFF", "#6C7AFF", "#844CFC", "#302264"]
                : current < 1000
                  ? ["#BCFFEA", "#2FCEBE", "#166AAD", "#0B394E"]
                  : ["#FFF2A1", "#FFAE39", "#FF735E", "#50223F"];
  const compact = [lineLimit(1), minimumScaleFactor(0.56)];
  const transition = animation(Animation.easeInOut({ duration: 0.6 }), current);
  const scale = wide ? 1 : 0.44;
  const pulse = props.pulse && !quiet;
  const orbit = (
    <ZStack
      modifiers={[
        frame({ width: wide ? 136 : 60, height: wide ? 116 : 58 }),
        offset({ x: wide ? 0 : 6, y: wide ? 0 : -28 }),
      ]}
    >
      <Circle
        modifiers={[
          foregroundStyle({
            type: "radialGradient",
            center: { x: 0.5, y: 0.5 },
            startRadius: 0,
            endRadius: 109 * scale,
            colors: [
              "#FFFFFF",
              colors[0],
              colors[1],
              colors[2] + "77",
              colors[2] + "00",
            ],
          }),
          frame({ width: 220 * scale, height: 220 * scale }),
          opacity(quiet ? 0.4 : 1),
          scaleEffect(pulse ? 1.09 : 1),
          animation(
            Animation.easeInOut({ duration: 0.32 }).repeat({
              repeatCount: 3,
              autoreverses: true,
            }),
            current,
          ),
        ]}
      />
      <Ellipse
        modifiers={[
          foregroundStyle("#FFFFFF00"),
          frame({ width: 182 * scale, height: 66 * scale }),
          strokeBorder({
            shape: "ellipse",
            color: "#E3DFFF99",
            style: { lineWidth: 0.9 },
          }),
          rotationEffect(-28),
        ]}
      />
      <Circle
        modifiers={[
          foregroundStyle("#FFFFFF"),
          frame({ width: wide ? 5 : 3, height: wide ? 5 : 3 }),
          offset({ x: -80 * scale, y: 43 * scale }),
        ]}
      />
      <Image
        systemName="sparkle"
        size={108 * scale}
        color="#FFFFFF"
        modifiers={[
          shadow({ color: colors[0], radius: 7 }),
          scaleEffect(pulse ? 1.055 : 1),
          transition,
        ]}
      />
      <Image
        systemName="sparkle"
        size={17 * scale}
        color={colors[0]}
        modifiers={[offset({ x: -54 * scale, y: -38 * scale })]}
      />
      <Image
        systemName="sparkle"
        size={22 * scale}
        color="#FFD2F7"
        modifiers={[offset({ x: 45 * scale, y: 35 * scale })]}
      />
      <Image
        systemName="sparkle"
        size={10 * scale}
        color="#FFFFFF"
        modifiers={[offset({ x: 43 * scale, y: -43 * scale })]}
      />
      {[-68, -42, -25, 24, 54, 72].map((x, i) => (
        <Circle
          key={i}
          modifiers={[
            frame({ width: 1.7, height: 1.7 }),
            foregroundStyle("#FFFFFFB0"),
            offset({ x: x * scale, y: [-15, 24, -56, 48, -24, 8][i] * scale }),
          ]}
        />
      ))}
    </ZStack>
  );
  const info = (
    <VStack alignment="leading" spacing={wide ? 3 : 4}>
      <HStack spacing={5}>
        <Image systemName="sparkle" size={17} color="#FFFFFF" />
        <Text
          modifiers={[
            font({ size: 16, weight: "bold" }),
            foregroundStyle("#FFFFFF"),
          ]}
        >
          Aura
        </Text>
      </HStack>
      <Text
        modifiers={[
          font({ size: wide ? 49 : 36, weight: "bold", design: "rounded" }),
          foregroundStyle("#FFFFFF"),
          ...compact,
          frame({ width: wide ? 144 : 81, alignment: "leading" }),
          contentTransition("numericText"),
          transition,
        ]}
      >
        {current > 0 ? "+" + props.score : props.score}
      </Text>
      <Text
        modifiers={[
          font({ size: wide ? 16 : 15, weight: "semibold" }),
          foregroundStyle(quiet ? "#FFFFFF" : "#E1D9FF"),
          ...compact,
          contentTransition("interpolate"),
          transition,
        ]}
      >
        {props.title}
      </Text>
      {latest && (
        <HStack
          spacing={5}
          modifiers={[
            padding({ horizontal: 9, vertical: 3 }),
            background("#FFFFFF22"),
            cornerRadius(16),
          ]}
        >
          <Text
            modifiers={[
              font({ size: 13, weight: "bold" }),
              foregroundStyle(
                quiet ? "#FFFFFF" : latest.delta > 0 ? "#89FFDF" : "#FFADBE",
              ),
              ...compact,
            ]}
          >
            {(latest.delta > 0 ? "+" : "") + latest.delta}
          </Text>
          {wide && (
            <Text
              modifiers={[
                font({ size: 12, weight: "medium" }),
                foregroundStyle("#FFFFFF"),
                ...compact,
              ]}
            >
              {"par @" + latest.name}
            </Text>
          )}
        </HStack>
      )}
    </VStack>
  );
  const maximum = Math.max(1, ...podium.map((p) => Math.abs(p.points)));
  return (
    <VStack
      spacing={large ? 11 : 0}
      modifiers={[
        padding({ horizontal: wide ? 16 : 13, vertical: large ? 14 : 9 }),
        containerBackground(
          {
            type: "linearGradient",
            colors: ["#0D0C27", colors[3]],
            startPoint: { x: 0, y: 0 },
            endPoint: { x: 1, y: 0.45 },
          },
          "widget",
        ),
      ]}
    >
      <ZStack>
        <HStack spacing={0}>
          <Spacer minLength={0} />
          {orbit}
        </HStack>
        <HStack spacing={0}>
          {info}
          <Spacer minLength={wide ? 122 : 0} />
        </HStack>
      </ZStack>
      {large && (
        <VStack
          spacing={6}
          modifiers={[
            padding({ all: 11 }),
            background("#FFFFFF16"),
            cornerRadius(20),
          ]}
        >
          <HStack>
            <Text
              modifiers={[
                font({ size: 15, weight: "bold" }),
                foregroundStyle("#FFFFFF"),
                ...compact,
              ]}
            >
              Cette semaine
            </Text>
            <Spacer minLength={4} />
            <Text
              modifiers={[
                font({ size: 13, weight: "semibold" }),
                foregroundStyle("#DED7FF"),
                ...compact,
              ]}
            >
              {props.rank ?? ""}
            </Text>
          </HStack>
          {!podium.length && (
            <Text modifiers={[font({ size: 14 }), foregroundStyle("#DED7FF")]}>
              Ouvre Aura pour voir ton classement
            </Text>
          )}
          {podium.map((p, i) => {
            const mine = p.name === props.viewer;
            const color = quiet
              ? "#FFFFFF"
              : ["#FFE391", "#BCACFF", "#FFB68C"][i];
            return (
              <HStack
                key={i}
                spacing={7}
                modifiers={[
                  padding({ horizontal: 6, vertical: 5 }),
                  background(mine ? "#A694FF42" : "#FFFFFF00"),
                  cornerRadius(12),
                ]}
              >
                <Text
                  modifiers={[
                    font({ size: 12, weight: "bold" }),
                    foregroundStyle(color),
                  ]}
                >
                  {"0" + (i + 1)}
                </Text>
                <Text
                  modifiers={[
                    font({ size: 13, weight: "semibold" }),
                    foregroundStyle("#FFFFFF"),
                    ...compact,
                  ]}
                >
                  {mine ? "Moi" : "@" + p.name}
                </Text>
                <Spacer minLength={0} />
                <ZStack alignment="leading">
                  <Capsule
                    modifiers={[
                      frame({ width: 68, height: 5 }),
                      foregroundStyle("#FFFFFF22"),
                    ]}
                  />
                  {p.points !== 0 && (
                    <Capsule
                      modifiers={[
                        frame({
                          width: Math.max(
                            3,
                            (68 * Math.abs(p.points)) / maximum,
                          ),
                          height: 5,
                        }),
                        foregroundStyle(
                          p.points < 0 && !quiet ? "#FF91AC" : color,
                        ),
                      ]}
                    />
                  )}
                </ZStack>
                <Text
                  modifiers={[
                    font({ size: 13, weight: "bold", design: "rounded" }),
                    foregroundStyle("#FFFFFF"),
                    ...compact,
                    frame({ width: 50, alignment: "trailing" }),
                  ]}
                >
                  {(p.points > 0 ? "+" : "") + p.points}
                </Text>
              </HStack>
            );
          })}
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
