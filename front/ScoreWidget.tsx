import { Text, VStack } from "@expo/ui/swift-ui";
import { font } from "@expo/ui/swift-ui/modifiers";
import { createWidget } from "expo-widgets";
function ScoreWidget(props: { score: string; title: string }) {
  "widget";
  return (
    <VStack spacing={6}>
      <Text>✦ aura</Text>
      <Text modifiers={[font({ size: 34, weight: "bold" })]}>
        {props.score}
      </Text>
      <Text>{props.title}</Text>
    </VStack>
  );
}
export default createWidget("AuraScore", ScoreWidget, {
  score: "—",
  title: "Ouvre Aura",
});
