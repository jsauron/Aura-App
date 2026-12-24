/* global Buffer, __dirname */
// Render the two original SVG designs with the project's sharp installation.
const sharp = require("../../back/node_modules/sharp");
const path = require("node:path");
const seq = (n, fn) => Array.from({ length: n }, (_, i) => fn(i)).join("");
const circle = (x, y, r, fill) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}"/>`;
const sparkle = (x, y, size, fill) =>
  `<path transform="translate(${x} ${y}) scale(${size / 340})" fill="${fill}" d="M0 -340 Q12 -12 340 0 Q12 12 0 340 Q-12 12 -340 0 Q-12 -12 0 -340Z"/>`;
function design(nye) {
  const gold = "#ffcf74",
    ice = "#cefff4";
  const orbit = seq(24, (i) => {
    const a = (i * Math.PI) / 12,
      r = [403, 447, 432, 475, 390][i % 5],
      x = 512 + Math.cos(a) * r,
      y = 512 + Math.sin(a) * r;
    return i % 3 === 0
      ? sparkle(x, y, 20 + (i % 5) * 5, nye ? gold : ice)
      : circle(x, y, 5 + (i % 6), nye ? gold : ice);
  });
  const fireworks = [
    [224, 236, 110],
    [785, 270, 133],
    [845, 691, 73],
  ]
    .map(
      ([x, y, r]) =>
        `<g transform="translate(${x} ${y})">${seq(16, (i) => `<g transform="rotate(${22.5 * i})"><path d="M0 -24V-${r * (i % 2 ? 0.61 : 0.88)}" stroke="${i % 2 ? "#ff9964" : gold}" stroke-linecap="round" stroke-width="8"/>${circle(0, -r * (i % 2 ? 0.78 : 1.08), 5, "#fff1be")}</g>`)}</g>`,
    )
    .join("");
  const hat = `<g transform="translate(510 243) rotate(14)">
<path d="M-150 33 Q-100 -164 23 -170 Q144 -177 209 -42 Q124 -87 114 -19 L138 39Z" fill="url(#red)" stroke="#9a1a31" stroke-width="5"/>
<path d="M-98 -42 Q-37 -146 48 -140" fill="none" stroke="#ffae93" stroke-width="14" stroke-linecap="round"/>
<path d="M74 -102 Q111 -79 139 -74 Q113 -59 118 -12Z" fill="#aa0b33"/>
<rect x="-160" y="-9" width="316" height="82" rx="41" fill="url(#snow)"/>
${circle(201, -43, 47, "url(#snow)")}</g>`;
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1024" height="1024" viewBox="0 0 1024 1024">
<defs>
<radialGradient id="sky"><stop stop-color="${nye ? "#ffbd60" : "#7fffe2"}"/><stop offset=".59" stop-color="${nye ? "#75409a" : "#009679"}"/><stop offset="1" stop-color="${nye ? "#100822" : "#02192a"}"/></radialGradient>
<linearGradient id="gold" x2="0" y2="1"><stop stop-color="#ffe399"/><stop offset=".47" stop-color="#fffbee"/><stop offset=".8" stop-color="#ffb843"/><stop offset="1" stop-color="#ffdf92"/></linearGradient>
<linearGradient id="red" x2="0.7" y2="1"><stop stop-color="#ff7150"/><stop offset=".62" stop-color="#ee2042"/><stop offset="1" stop-color="#a80022"/></linearGradient>
<linearGradient id="snow" x2="0" y2="1"><stop stop-color="white"/><stop offset=".6" stop-color="#fff6e7"/><stop offset="1" stop-color="#c1dfec"/></linearGradient>
</defs>
<rect width="1024" height="1024" fill="url(#sky)"/>
${orbit}
<circle cx="512" cy="512" r="329" stroke="${nye ? gold : ice}" opacity=".68" fill="none" stroke-width="13"/>
${nye ? fireworks : ""}
${sparkle(512, nye ? 456 : 512, nye ? 290 : 343, nye ? "url(#gold)" : "#fffdf2")}
${nye ? `<text x="512" y="857" font-family="Arial" font-weight="900" font-size="181" letter-spacing="-6" text-anchor="middle" fill="#fff1c6" stroke="#29143f" stroke-width="14" paint-order="stroke">2027</text>` : hat}
</svg>`;
}
for (const [name, mode] of [
  ["Noel", false],
  ["Reveillon", true],
])
  sharp(Buffer.from(design(mode)))
    .flatten()
    .png()
    .toFile(path.join(__dirname, "../assets/" + name + ".png"));
