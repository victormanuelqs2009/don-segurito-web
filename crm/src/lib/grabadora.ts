"use client";

/**
 * Notas de voz desde el navegador. WhatsApp acepta ogg/opus (sale como nota
 * de voz) o mp3. Firefox graba ogg directo; Chrome y Safari graban otro
 * formato, así que se convierte a mp3 en el mismo navegador.
 */
export const MAX_SEGUNDOS = 300;

export interface Grabacion {
  terminar: () => Promise<File>;
  cancelar: () => void;
}

const OGG = "audio/ogg;codecs=opus";

export async function empezarGrabacion(): Promise<Grabacion> {
  if (typeof MediaRecorder === "undefined" || !navigator.mediaDevices?.getUserMedia) {
    throw new Error("Este navegador no puede grabar audio.");
  }
  let stream: MediaStream;
  try {
    stream = await navigator.mediaDevices.getUserMedia({ audio: true });
  } catch {
    throw new Error("No se pudo usar el micrófono. Revisa el permiso del navegador.");
  }
  const ogg = MediaRecorder.isTypeSupported(OGG);
  const rec = new MediaRecorder(stream, ogg ? { mimeType: OGG } : undefined);
  const partes: Blob[] = [];
  rec.ondataavailable = (e) => e.data.size && partes.push(e.data);
  rec.start();

  const parar = () =>
    new Promise<Blob>((resolve) => {
      rec.onstop = () => {
        stream.getTracks().forEach((t) => t.stop());
        resolve(new Blob(partes, { type: rec.mimeType }));
      };
      if (rec.state !== "inactive") rec.stop();
      else rec.onstop(new Event("stop"));
    });

  return {
    cancelar: () => void parar(),
    terminar: async () => {
      const blob = await parar();
      if (ogg) return new File([blob], "nota.ogg", { type: "audio/ogg" });
      return new File([await aMp3(blob)], "nota.mp3", { type: "audio/mpeg" });
    },
  };
}

async function aMp3(blob: Blob): Promise<Blob> {
  const ctx = new AudioContext();
  try {
    const audio = await ctx.decodeAudioData(await blob.arrayBuffer());
    // Una sola pista (mono) basta para la voz.
    const canal = audio.getChannelData(0);
    const pcm = new Int16Array(canal.length);
    for (let i = 0; i < canal.length; i++) pcm[i] = Math.max(-1, Math.min(1, canal[i])) * 0x7fff;
    const { Mp3Encoder } = await import("@breezystack/lamejs");
    const enc = new Mp3Encoder(1, audio.sampleRate, 64);
    const trozos: Uint8Array[] = [];
    for (let i = 0; i < pcm.length; i += 1152 * 20) trozos.push(enc.encodeBuffer(pcm.subarray(i, i + 1152 * 20)));
    trozos.push(enc.flush());
    return new Blob(trozos as BlobPart[], { type: "audio/mpeg" });
  } finally {
    void ctx.close();
  }
}
