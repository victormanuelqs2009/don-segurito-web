"use client";

/**
 * Notas de voz desde el navegador. WhatsApp solo muestra como nota de voz el
 * formato ogg/opus, que Chrome y Safari no graban: por eso se usa un
 * codificador propio (opus-recorder, en public/audio/opus-encoder.js). Si
 * falla, se graba normal y se pasa a mp3 (llega como archivo de audio).
 */
export const MAX_SEGUNDOS = 300;

export interface Grabacion {
  terminar: () => Promise<File>;
  cancelar: () => void;
}

const OGG = "audio/ogg;codecs=opus";

export async function empezarGrabacion(): Promise<Grabacion> {
  if (!navigator.mediaDevices?.getUserMedia) throw new Error("Este navegador no puede grabar audio.");
  try {
    return await grabarOpus();
  } catch (e) {
    if (e instanceof DOMException && (e.name === "NotAllowedError" || e.name === "SecurityError")) {
      throw new Error("No se pudo usar el micrófono. Revisa el permiso del navegador.");
    }
    return grabarMp3();
  }
}

/** Nota de voz real (ogg/opus) en cualquier navegador, con un codificador propio. */
async function grabarOpus(): Promise<Grabacion> {
  const { default: Recorder } = await import("opus-recorder");
  if (!Recorder.isRecordingSupported()) throw new Error("sin soporte");
  const rec = new Recorder({
    encoderPath: "/audio/opus-encoder.js",
    encoderApplication: 2048, // voz
    encoderSampleRate: 48000,
    encoderBitRate: 32000,
    numberOfChannels: 1,
    mediaTrackConstraints: { echoCancellation: true, noiseSuppression: true, autoGainControl: true },
  });
  let datos: Uint8Array | null = null;
  const listo = new Promise<void>((resolve) => {
    rec.ondataavailable = (d) => {
      datos = d;
    };
    rec.onstop = () => resolve();
  });
  await rec.start();
  return {
    cancelar: () => {
      rec.stop().catch(() => rec.close());
    },
    terminar: async () => {
      await rec.stop();
      await listo;
      if (!datos) throw new Error("La grabación quedó vacía.");
      return new File([datos as BlobPart], "nota.ogg", { type: "audio/ogg" });
    },
  };
}

/** Plan B: grabar con el navegador y pasar a mp3 (llega como archivo de audio). */
async function grabarMp3(): Promise<Grabacion> {
  if (typeof MediaRecorder === "undefined") throw new Error("Este navegador no puede grabar audio.");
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
