/**
 * Reduce una foto del celular (que puede pesar 4–8 MB) a un JPEG de máximo
 * 1600 px por lado, para subir rápido con datos móviles.
 * Si el navegador no puede procesarla (ej. HEIC en algunos Android), se
 * devuelve el archivo original.
 */
export async function comprimirImagen(archivo: File, ladoMaximo = 1600, calidad = 0.8): Promise<File> {
  if (!archivo.type.startsWith("image/") || archivo.size < 300 * 1024) return archivo;
  try {
    const bitmap = await createImageBitmap(archivo);
    const escala = Math.min(1, ladoMaximo / Math.max(bitmap.width, bitmap.height));
    const ancho = Math.round(bitmap.width * escala);
    const alto = Math.round(bitmap.height * escala);
    const canvas = document.createElement("canvas");
    canvas.width = ancho;
    canvas.height = alto;
    const ctx = canvas.getContext("2d");
    if (!ctx) return archivo;
    ctx.drawImage(bitmap, 0, 0, ancho, alto);
    bitmap.close();
    const blob: Blob | null = await new Promise((res) => canvas.toBlob(res, "image/jpeg", calidad));
    if (!blob || blob.size >= archivo.size) return archivo;
    return new File([blob], archivo.name.replace(/\.[^.]+$/, "") + ".jpg", { type: "image/jpeg" });
  } catch {
    return archivo;
  }
}

export function extension(archivo: File): string {
  if (archivo.type === "image/jpeg") return "jpg";
  if (archivo.type === "image/png") return "png";
  if (archivo.type === "image/webp") return "webp";
  return (archivo.name.split(".").pop() || "jpg").toLowerCase().replace(/[^a-z0-9]/g, "") || "jpg";
}
