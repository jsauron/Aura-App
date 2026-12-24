import sharp from "sharp";

export async function prepareMedia(input, check) {
  if (input == null) return null;
  if (input.gif !== undefined) {
    check(
      typeof input.gif === "string" &&
        /^[a-zA-Z0-9_-]{1,80}$/.test(input.gif) &&
        input.photo === undefined,
      "GIF invalide",
    );
    return { gif: input.gif };
  }
  check(
    typeof input.photo === "string" &&
      input.photo.length <= 700000 &&
      /^\/9j\/[A-Za-z0-9+/]+=*$/.test(input.photo),
    "Photo invalide",
  );
  try {
    // Re-encode without location, camera or other EXIF metadata.
    const bytes = await sharp(Buffer.from(input.photo, "base64"), {
      limitInputPixels: 16000000,
    })
      .rotate()
      .resize(960, 960, { fit: "inside", withoutEnlargement: true })
      .jpeg({ quality: 75 })
      .toBuffer();
    check(bytes.length <= 500000, "Photo trop grande");
    return { bytes };
  } catch {
    check(false, "Photo illisible ou trop grande");
  }
}

export async function attach(run, media, event, comment) {
  if (!media) return;
  await run(
    "INSERT INTO media(event,comment,gif,photo) VALUES(?,?,?,?)",
    event,
    comment,
    media.gif ?? null,
    media.bytes ?? null,
  );
}
