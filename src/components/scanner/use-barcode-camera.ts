"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { isValidGtin } from "@/lib/barcode";

export type CameraState =
  | { kind: "idle" }
  | { kind: "starting" }
  | { kind: "scanning"; engine: "native" | "zxing" }
  | { kind: "denied" }
  | { kind: "no_camera" }
  | { kind: "busy" }
  | { kind: "insecure" }
  | { kind: "unsupported" }
  | { kind: "error"; message: string };

/** Minimal typing for the Shape Detection API (Chrome/Android; not iOS Safari). */
interface DetectedBarcode {
  rawValue: string;
}
interface BarcodeDetectorLike {
  detect(source: HTMLVideoElement): Promise<DetectedBarcode[]>;
}
type BarcodeDetectorCtor = {
  new (opts: { formats: string[] }): BarcodeDetectorLike;
  getSupportedFormats?: () => Promise<string[]>;
};

const FORMATS = ["ean_13", "ean_8", "upc_a", "upc_e"];

/**
 * Camera barcode scanning. Starts only on an explicit call (user tap), stops
 * the camera as soon as a valid code is read, and always releases the camera
 * on unmount. Only codes passing the GTIN check digit are reported.
 */
export function useBarcodeCamera(onDetect: (code: string) => void) {
  const videoRef = useRef<HTMLVideoElement | null>(null);
  const [state, setState] = useState<CameraState>({ kind: "idle" });
  const streamRef = useRef<MediaStream | null>(null);
  const stopRef = useRef<() => void>(() => {});
  const onDetectRef = useRef(onDetect);
  useEffect(() => {
    onDetectRef.current = onDetect;
  }, [onDetect]);

  const stop = useCallback(() => {
    stopRef.current();
    stopRef.current = () => {};
    streamRef.current?.getTracks().forEach((t) => t.stop());
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
    setState((s) => (s.kind === "scanning" || s.kind === "starting" ? { kind: "idle" } : s));
  }, []);

  useEffect(() => stop, [stop]);

  const start = useCallback(async () => {
    if (typeof window === "undefined") return;
    if (!window.isSecureContext) return setState({ kind: "insecure" });
    if (!navigator.mediaDevices?.getUserMedia) return setState({ kind: "unsupported" });
    setState({ kind: "starting" });

    let stream: MediaStream;
    try {
      stream = await navigator.mediaDevices.getUserMedia({
        audio: false,
        video: { facingMode: { ideal: "environment" }, width: { ideal: 1280 }, height: { ideal: 720 } },
      });
    } catch (e) {
      const name = e instanceof DOMException ? e.name : "";
      if (name === "NotAllowedError" || name === "SecurityError") return setState({ kind: "denied" });
      if (name === "NotFoundError" || name === "OverconstrainedError") return setState({ kind: "no_camera" });
      if (name === "NotReadableError" || name === "AbortError") return setState({ kind: "busy" });
      return setState({ kind: "error", message: "Nepavyko įjungti kameros." });
    }
    streamRef.current = stream;
    const video = videoRef.current;
    if (!video) {
      stream.getTracks().forEach((t) => t.stop());
      return setState({ kind: "idle" });
    }
    video.srcObject = stream;
    video.setAttribute("playsinline", "true"); // iOS: don't go fullscreen
    video.muted = true;
    try {
      await video.play();
    } catch {
      /* autoplay quirks: frames still arrive */
    }

    let done = false;
    const report = (raw: string) => {
      const code = raw.replace(/\D/g, "");
      if (done || !isValidGtin(code)) return;
      done = true;
      navigator.vibrate?.(60);
      stop();
      onDetectRef.current(code);
    };

    const Native = (window as unknown as { BarcodeDetector?: BarcodeDetectorCtor }).BarcodeDetector;
    let nativeOk = false;
    if (Native) {
      try {
        const supported = (await Native.getSupportedFormats?.()) ?? FORMATS;
        nativeOk = FORMATS.some((f) => supported.includes(f));
      } catch {
        nativeOk = false;
      }
    }

    if (nativeOk && Native) {
      const detector = new Native({ formats: FORMATS });
      let raf = 0;
      let busy = false;
      const tick = async () => {
        if (done) return;
        if (!busy && video.readyState >= 2) {
          busy = true;
          try {
            const found = await detector.detect(video);
            for (const b of found) report(b.rawValue);
          } catch {
            /* transient decode errors are normal */
          }
          busy = false;
        }
        raf = requestAnimationFrame(tick);
      };
      raf = requestAnimationFrame(tick);
      stopRef.current = () => {
        done = true;
        cancelAnimationFrame(raf);
      };
      setState({ kind: "scanning", engine: "native" });
      return;
    }

    // Fallback: ZXing (pure JS). Loaded only when needed.
    try {
      const [{ BrowserMultiFormatReader }, { BarcodeFormat, DecodeHintType }] = await Promise.all([
        import("@zxing/browser"),
        import("@zxing/library"),
      ]);
      const hints = new Map();
      hints.set(DecodeHintType.POSSIBLE_FORMATS, [BarcodeFormat.EAN_13, BarcodeFormat.EAN_8, BarcodeFormat.UPC_A, BarcodeFormat.UPC_E]);
      const reader = new BrowserMultiFormatReader(hints, { delayBetweenScanAttempts: 150 });
      // Reuse our stream instead of letting ZXing open the camera again.
      const controls = await reader.decodeFromStream(stream, video, (result) => {
        if (result) report(result.getText());
      });
      stopRef.current = () => {
        done = true;
        controls.stop();
      };
      setState({ kind: "scanning", engine: "zxing" });
    } catch {
      stop();
      setState({ kind: "error", message: "Nepavyko paleisti skenerio. Įveskite kodą ranka." });
    }
  }, [stop]);

  return { videoRef, state, start, stop };
}
