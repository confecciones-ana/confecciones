const maxOutputBytes = 195_000;
const maxInputBytes = 15 * 1024 * 1024;
const supported = new Set(["image/jpeg", "image/png", "image/webp"]);

export async function preparePhoto(file: File): Promise<File> {
  if (!supported.has(file.type)) throw new Error("Selecciona imágenes JPEG, PNG o WebP.");
  if (file.size > maxInputBytes) throw new Error(`La foto ${file.name} supera 15 MB.`);
  const image = await createImageBitmap(file).catch(() => { throw new Error(`No se pudo leer la foto ${file.name}.`); });
  try {
    const canvas = document.createElement("canvas");
    const context = canvas.getContext("2d");
    if (!context) throw new Error("El navegador no pudo preparar las fotos.");

    for (const size of [1600, 1200, 900, 640, 420]) {
      const scale = Math.min(1, size / Math.max(image.width, image.height));
      canvas.width = Math.max(1, Math.round(image.width * scale));
      canvas.height = Math.max(1, Math.round(image.height * scale));
      context.drawImage(image, 0, 0, canvas.width, canvas.height);
      const blob = await new Promise<Blob | null>((resolve) => canvas.toBlob(resolve, "image/webp", size >= 900 ? .81 : .7));
      if (blob && blob.size <= maxOutputBytes) {
        const extension = blob.type === "image/webp" ? "webp" : "png";
        return new File([blob], `${file.name.replace(/\.[^.]+$/, "")}.${extension}`, { type: blob.type });
      }
    }
    throw new Error(`No fue posible reducir la foto ${file.name}. Selecciona una imagen más pequeña.`);
  } finally {
    image.close();
  }
}
