import { readFileSync } from "node:fs";
import { execFileSync } from "node:child_process";
import { pathToFileURL } from "node:url";

const project = "4311be9f-5a60-4592-8d91-2a53c23ce4b3";
const api = "https://aura-api-eight-murex.vercel.app/api";
const json = (path) => JSON.parse(readFileSync(path, "utf8"));

export async function checkBackend(request = fetch) {
  const response = await request(api + "/compatibility", {
    redirect: "error",
    cache: "no-store",
    signal: AbortSignal.timeout(10000),
  });
  if (
    response.status !== 200 ||
    !response.headers.get("content-type")?.startsWith("application/json")
  )
    throw Error(
      "API de compatibilité indisponible. Vérifier le déploiement Vercel de back/.",
    );
  const data = await response.json();
  if (
    data?.contract !== 1 ||
    !Array.isArray(data.features) ||
    !data.features.includes("media")
  )
    throw Error(
      "API incompatible. Le contrat 1 avec prise en charge des médias est requis.",
    );
  console.log("API compatible avec les médias.");
}

export function checkTarget(build, channel, runtime) {
  const branches = channel?.updateBranches;
  const routes = JSON.parse(channel?.branchMapping ?? "{}").data;
  if (
    channel?.name !== "production" ||
    channel.isPaused !== false ||
    branches?.length !== 1 ||
    branches[0].name !== "production" ||
    routes?.length !== 1 ||
    !routes[0].branchId ||
    routes[0].branchId !== branches[0].id ||
    routes[0].branchMappingLogic !== "true"
  )
    throw Error(
      "Canal production suspendu, réorienté ou en déploiement progressif. Vérifier Expo.",
    );
  if (
    build?.app?.id !== project ||
    build.appIdentifier !== "com.jsauron.aura" ||
    build.platform !== "IOS" ||
    build.status !== "FINISHED" ||
    build.distribution !== "STORE" ||
    build.buildProfile !== "production" ||
    !channel.id ||
    build.updateChannel?.id !== channel.id ||
    build.updateChannel.name !== "production"
  )
    throw Error("Aucun build iOS de production vérifiable.");
  if (!runtime || !build.runtime?.version)
    throw Error("Empreinte iOS manquante. Vérifier la réponse d’Expo.");
  if (runtime !== build.runtime.version)
    throw Error(
      "Empreinte native différente du build " +
        build.appBuildVersion +
        ". Un nouveau build TestFlight est nécessaire avant EAS Update.",
    );
  console.log(
    "Runtime compatible avec le build iOS " +
      build.appBuildVersion +
      " · " +
      runtime,
  );
}

export function checkConfig(config, env) {
  if (
    config.extra?.eas?.projectId !== project ||
    config.updates?.url !== "https://u.expo.dev/" + project ||
    config.ios?.bundleIdentifier !== "com.jsauron.aura" ||
    config.runtimeVersion?.policy !== "fingerprint"
  )
    throw Error(
      "Configuration native inattendue. Vérifier le projet et le runtime iOS.",
    );
  if (env.EXPO_PUBLIC_API_URL !== api || !env.EXPO_PUBLIC_GIPHY_API_KEY?.trim())
    throw Error(
      "Vérifier l’URL de l’API et la clé GIPHY dans l’environnement Expo production.",
    );
}

// Run from front/ with the exact production variables used to export the bundle.
if (
  process.argv[1] &&
  import.meta.url === pathToFileURL(process.argv[1]).href
) {
  try {
    switch (process.argv[2]) {
      case "backend":
        await checkBackend();
        break;
      case "bundle": {
        checkConfig(json("app.json").expo, process.env);
        const runtime = JSON.parse(
          execFileSync(
            "node_modules/.bin/expo-updates",
            [
              "runtimeversion:resolve",
              "--platform",
              "ios",
              "--workflow",
              "managed",
            ],
            { encoding: "utf8" },
          ),
        ).runtimeVersion;
        const [build] = json(process.env.RUNNER_TEMP + "/builds.json");
        const { currentPage } = json(process.env.RUNNER_TEMP + "/channel.json");
        checkTarget(build, currentPage, runtime);
        execFileSync(
          "node_modules/.bin/expo",
          [
            "export",
            "--platform",
            "ios",
            "--output-dir",
            "dist",
            "--dump-assetmap",
            "--clear",
          ],
          { stdio: "inherit" },
        );
        break;
      }
      default:
        throw Error("Commande de validation inconnue.");
    }
  } catch (err) {
    console.error("::error::" + err.message.split("\n")[0]);
    process.exitCode = 1;
  }
}
