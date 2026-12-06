import { useEffect, useRef, useState } from "react";
import { Mic, Square } from "lucide-react";
import { toast } from "sonner";
import { notebookAIErrorCode, transcribeNotebookAudio } from "@/lib/notebook";
import { useT } from "@/lib/prefs";

const MAX_AUDIO_BYTES = 25 * 1024 * 1024;

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Audio read failed"));
    reader.onload = () => {
      const result = typeof reader.result === "string" ? reader.result : "";
      const base64 = result.split(",")[1];
      if (base64) resolve(base64);
      else reject(new Error("Audio read failed"));
    };
    reader.readAsDataURL(blob);
  });
}

export function NotebookMicButton({
  onTranscript,
  onTypeFallback,
}: {
  onTranscript: (text: string) => void;
  onTypeFallback: () => void;
}) {
  const t = useT();
  const [state, setState] = useState<"idle" | "recording" | "busy">("idle");
  const recorderRef = useRef<MediaRecorder | null>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const cancelledRef = useRef(false);

  const stopTracks = () => {
    streamRef.current?.getTracks().forEach((track) => track.stop());
    streamRef.current = null;
  };

  useEffect(() => () => {
    cancelledRef.current = true;
    if (recorderRef.current && recorderRef.current.state !== "inactive") {
      recorderRef.current.onstop = null;
      recorderRef.current.stop();
    }
    streamRef.current?.getTracks().forEach((track) => track.stop());
  }, []);

  const start = async () => {
    if (!navigator.onLine) {
      toast.error(t("notebook.errors.offline"));
      onTypeFallback();
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === "undefined") {
      toast.error(t("notebook.errors.micUnsupported"));
      onTypeFallback();
      return;
    }

    cancelledRef.current = false;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      streamRef.current = stream;
      const mimeType = [
        "audio/webm;codecs=opus",
        "audio/ogg;codecs=opus",
        "audio/mp4",
        "audio/webm",
      ].find((type) => MediaRecorder.isTypeSupported(type));
      const recorder = new MediaRecorder(stream, mimeType ? { mimeType } : undefined);
      recorderRef.current = recorder;
      const chunks: Blob[] = [];
      recorder.ondataavailable = (event) => {
        if (event.data.size > 0) chunks.push(event.data);
      };
      recorder.onerror = () => {
        toast.error(t("notebook.errors.micFailed"));
        stopTracks();
        setState("idle");
      };
      recorder.onstop = () => {
        void (async () => {
          setState("busy");
          stopTracks();
          try {
            const blob = new Blob(chunks, { type: recorder.mimeType || mimeType || "audio/webm" });
            if (blob.size === 0) {
              toast.error(t("notebook.errors.nothingHeard"));
              return;
            }
            if (blob.size > MAX_AUDIO_BYTES) {
              toast.error(t("notebook.errors.audioTooLarge"));
              return;
            }
            if (!navigator.onLine) {
              toast.error(t("notebook.errors.offline"));
              onTypeFallback();
              return;
            }
            const base64 = await blobToBase64(blob);
            const transcript = await transcribeNotebookAudio(base64, blob.type);
            if (!cancelledRef.current) onTranscript(transcript);
          } catch (error) {
            if (cancelledRef.current) return;
            const code = notebookAIErrorCode(error);
            const key = code === "paymentRequired"
              ? "paymentRequired"
              : code === "rateLimited"
                ? "rateLimited"
                : code === "invalidOutput"
                  ? "nothingHeard"
                  : "unavailable";
            toast.error(t(`notebook.errors.${key}`));
          } finally {
            if (!cancelledRef.current) setState("idle");
          }
        })();
      };
      recorder.start(1000);
      setState("recording");
    } catch (error) {
      stopTracks();
      setState("idle");
      const blocked = error instanceof DOMException && ["NotAllowedError", "SecurityError"].includes(error.name);
      toast.error(t(blocked ? "notebook.errors.micBlocked" : "notebook.errors.micFailed"));
      onTypeFallback();
    }
  };

  const stop = () => {
    const recorder = recorderRef.current;
    if (recorder && recorder.state !== "inactive") {
      setState("busy");
      recorder.stop();
    }
  };

  return (
    <div className="flex flex-col items-center gap-1">
      <button
        type="button"
        aria-label={state === "recording" ? t("notebook.stopRecording") : t("notebook.startRecording")}
        aria-pressed={state === "recording"}
        title={state === "recording" ? t("notebook.stopRecording") : t("notebook.startRecording")}
        disabled={state === "busy"}
        onClick={() => state === "recording" ? stop() : void start()}
        className={`inline-flex size-14 items-center justify-center rounded-full bg-emerald text-primary-foreground shadow-soft transition-all duration-200 hover:brightness-105 disabled:opacity-70 ${state === "recording" ? "animate-pulse ring-4 ring-emerald/25" : ""}`}
      >
        {state === "busy" ? (
          <span className="size-5 animate-spin rounded-full border-2 border-current/40 border-t-current" />
        ) : state === "recording" ? (
          <Square className="size-5 fill-current" />
        ) : (
          <Mic className="size-6" />
        )}
      </button>
      <span className="text-xs text-muted-foreground">
        {state === "recording" ? t("notebook.recording") : state === "busy" ? t("notebook.transcribing") : t("notebook.speak")}
      </span>
    </div>
  );
}
