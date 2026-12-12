declare module "opus-recorder" {
  export default class Recorder {
    static isRecordingSupported(): boolean;
    constructor(config?: Record<string, unknown>);
    ondataavailable: (datos: Uint8Array) => void;
    onstop: () => void;
    start(): Promise<void>;
    stop(): Promise<void>;
    close(): void;
  }
}
