export type VoiceLangCode = 'auto' | 'bn-BD' | 'en-US' | 'hi-IN' | 'ar-SA';
export type VoiceCaptureStage = 'listening' | 'transcribing';

export interface VoiceSessionController {
  stopAndTranscribe: () => void;
  cancel: () => void;
}

export function isVoiceSearchSupported(): boolean {
  if (typeof window === 'undefined') return false;
  const hasRecorder =
    Boolean(navigator.mediaDevices?.getUserMedia) && typeof MediaRecorder !== 'undefined';
  const hasSpeechApi = Boolean(
    (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition
  );
  return hasRecorder || hasSpeechApi;
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => {
      const result = typeof reader.result === 'string' ? reader.result : '';
      resolve(result);
    };
    reader.onerror = () => reject(new Error('Failed to read audio recording'));
    reader.readAsDataURL(blob);
  });
}

function getBestAudioMimeType(): string {
  if (typeof MediaRecorder === 'undefined') return 'audio/webm';
  const candidates = [
    'audio/webm;codecs=opus',
    'audio/webm',
    'audio/mp4',
    'audio/ogg;codecs=opus',
  ];
  for (const type of candidates) {
    try {
      if (MediaRecorder.isTypeSupported(type)) return type;
    } catch {
      // ignore
    }
  }
  return '';
}

function runBrowserSpeechFallback(options: {
  lang: VoiceLangCode;
  onResult: (transcript: string) => void;
  onError: (message: string) => void;
  onEnd: () => void;
}): VoiceSessionController {
  const SpeechRecognitionCtor =
    (window as any).SpeechRecognition || (window as any).webkitSpeechRecognition;

  if (!SpeechRecognitionCtor) {
    options.onError(
      options.lang === 'bn-BD'
        ? 'এই ব্রাউজারে মাইক্রোফোন সাপোর্ট পাওয়া যায়নি।'
        : 'Voice search could not access microphone in this browser.'
    );
    options.onEnd();
    return { stopAndTranscribe: () => {}, cancel: () => {} };
  }

  const recognition = new SpeechRecognitionCtor();
  recognition.lang =
    options.lang === 'auto' ? navigator.language || 'en-US' : options.lang;
  recognition.interimResults = false;
  recognition.maxAlternatives = 1;
  recognition.continuous = false;

  let finished = false;

  recognition.onresult = (event: any) => {
    const transcript = event?.results?.[0]?.[0]?.transcript?.trim() || '';
    if (transcript) {
      options.onResult(transcript);
    } else {
      options.onError(
        options.lang === 'bn-BD'
          ? 'কথা স্পষ্ট শোনা যায়নি, আবার চেষ্টা করুন।'
          : 'Could not catch that—please speak clearly near the mic.'
      );
    }
  };

  recognition.onerror = (event: any) => {
    const code = event?.error || '';
    if (code === 'not-allowed' || code === 'service-not-allowed') {
      options.onError(
        options.lang === 'bn-BD'
          ? 'দয়া করে ব্রাউজারে মাইক্রোফোন পারমিশন (Allow Mic) অন করুন।'
          : 'Please allow microphone permission in your browser settings.'
      );
    } else if (code !== 'aborted') {
      options.onError(
        options.lang === 'bn-BD'
          ? 'ভয়েস শোনা যায়নি, আবার মাইক বাটনে চাপ দিন।'
          : 'Could not hear voice—tap the mic and try again.'
      );
    }
  };

  recognition.onend = () => {
    if (!finished) {
      finished = true;
      options.onEnd();
    }
  };

  try {
    recognition.start();
  } catch {
    finished = true;
    options.onError('Microphone is currently busy.');
    options.onEnd();
  }

  return {
    stopAndTranscribe: () => {
      try {
        recognition.stop();
      } catch {
        // ignore
      }
    },
    cancel: () => {
      finished = true;
      try {
        recognition.abort();
      } catch {
        // ignore
      }
    },
  };
}

export function startVoiceRecognition(options: {
  lang: VoiceLangCode;
  onStageChange?: (stage: VoiceCaptureStage) => void;
  onResult: (transcript: string) => void;
  onError: (message: string) => void;
  onEnd: () => void;
}): VoiceSessionController {
  if (typeof window === 'undefined') {
    options.onError('Voice search is unavailable here.');
    options.onEnd();
    return { stopAndTranscribe: () => {}, cancel: () => {} };
  }

  const canRecord =
    Boolean(navigator.mediaDevices?.getUserMedia) && typeof MediaRecorder !== 'undefined';

  if (!canRecord) {
    options.onStageChange?.('listening');
    return runBrowserSpeechFallback(options);
  }

  let canceled = false;
  let stopped = false;
  let mediaStream: MediaStream | null = null;
  let recorder: MediaRecorder | null = null;
  let audioCtx: AudioContext | null = null;
  let silenceRaf = 0;
  let maxTimer: number | null = null;
  const chunks: BlobPart[] = [];

  const cleanupMedia = () => {
    if (silenceRaf) {
      cancelAnimationFrame(silenceRaf);
      silenceRaf = 0;
    }
    if (maxTimer !== null) {
      window.clearTimeout(maxTimer);
      maxTimer = null;
    }
    if (audioCtx) {
      audioCtx.close().catch(() => {});
      audioCtx = null;
    }
    if (mediaStream) {
      mediaStream.getTracks().forEach((t) => {
        try {
          t.stop();
        } catch {
          // ignore
        }
      });
      mediaStream = null;
    }
  };

  const stopRecording = () => {
    if (stopped) return;
    stopped = true;
    if (recorder && recorder.state !== 'inactive') {
      try {
        recorder.stop();
      } catch {
        cleanupMedia();
        if (!canceled) options.onEnd();
      }
    } else {
      cleanupMedia();
      if (!canceled) options.onEnd();
    }
  };

  (async () => {
    try {
      mediaStream = await navigator.mediaDevices.getUserMedia({
        audio: {
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });

      if (canceled) {
        cleanupMedia();
        return;
      }

      options.onStageChange?.('listening');

      const preferredMime = getBestAudioMimeType();
      recorder = preferredMime
        ? new MediaRecorder(mediaStream, { mimeType: preferredMime })
        : new MediaRecorder(mediaStream);

      const activeMime = recorder.mimeType || preferredMime || 'audio/webm';

      recorder.ondataavailable = (evt) => {
        if (evt.data && evt.data.size > 0) {
          chunks.push(evt.data);
        }
      };

      recorder.onstop = async () => {
        cleanupMedia();
        if (canceled) return;

        const blob = new Blob(chunks, { type: activeMime });
        if (blob.size < 400) {
          options.onError(
            options.lang === 'bn-BD'
              ? 'কোনো কথা শোনা যায়নি — মাইক চাপ দিয়ে ১-২ সেকেন্ড কথা বলুন।'
              : 'No speech detected—tap mic and speak for a moment.'
          );
          options.onEnd();
          return;
        }

        options.onStageChange?.('transcribing');

        try {
          const base64DataUrl = await blobToBase64(blob);
          const res = await fetch('/api/music/voice-transcribe', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              audioBase64: base64DataUrl,
              mimeType: activeMime,
              languageHint: options.lang,
            }),
          });
          const data = await res.json();

          if (!res.ok) {
            throw new Error(data.error || 'Voice transcription failed');
          }

          const transcript = typeof data.text === 'string' ? data.text.trim() : '';
          if (transcript) {
            options.onResult(transcript);
          } else {
            options.onError(
              options.lang === 'bn-BD'
                ? 'কথা স্পষ্ট বোঝা যায়নি — আরেকবার পরিষ্কার করে বলুন।'
                : 'Could not catch any words—please try speaking a little closer.'
            );
          }
        } catch (err: any) {
          options.onError(
            err?.message ||
              (options.lang === 'bn-BD'
                ? 'ভয়েস বুঝতে সমস্যা হয়েছে, আবার চেষ্টা করুন।'
                : 'Could not process voice audio—please try again.')
          );
        } finally {
          if (!canceled) {
            options.onEnd();
          }
        }
      };

      recorder.start(200);

      // Smart automatic silence detection: stops 1.35s after speaker finishes talking
      try {
        const AudioCtx = window.AudioContext || (window as any).webkitAudioContext;
        if (AudioCtx && mediaStream) {
          audioCtx = new AudioCtx();
          const source = audioCtx.createMediaStreamSource(mediaStream);
          const analyser = audioCtx.createAnalyser();
          analyser.fftSize = 1024;
          source.connect(analyser);

          const dataArr = new Uint8Array(analyser.fftSize);
          const startedAt = performance.now();
          let speechDetected = false;
          let lastLoudAt = startedAt;

          const monitorSilence = () => {
            if (canceled || stopped) return;
            analyser.getByteTimeDomainData(dataArr);
            let sumSquares = 0;
            for (let i = 0; i < dataArr.length; i++) {
              const centered = (dataArr[i] - 128) / 128;
              sumSquares += centered * centered;
            }
            const rms = Math.sqrt(sumSquares / dataArr.length);
            const now = performance.now();

            if (rms > 0.018) {
              speechDetected = true;
              lastLoudAt = now;
            }

            if (speechDetected && now - lastLoudAt > 1350 && now - startedAt > 1400) {
              stopRecording();
              return;
            }
            silenceRaf = requestAnimationFrame(monitorSilence);
          };
          silenceRaf = requestAnimationFrame(monitorSilence);
        }
      } catch {
        // Silence detector is optional; manual stop or max timer will still trigger
      }

      // Safety cap after 8.5 seconds so users never get stuck recording
      maxTimer = window.setTimeout(() => {
        stopRecording();
      }, 8500);
    } catch (err: any) {
      cleanupMedia();
      if (canceled) return;
      const errName = err?.name || '';
      if (errName === 'NotAllowedError' || errName === 'PermissionDeniedError') {
        options.onError(
          options.lang === 'bn-BD'
            ? 'মাইক্রোফোনের অনুমতি (Allow Microphone) দিন, নাহলে ভয়েস সার্চ চালু হবে না।'
            : 'Microphone permission was blocked. Please click Allow Microphone in your browser.'
        );
        options.onEnd();
      } else if (errName === 'NotFoundError' || errName === 'DevicesNotFoundError') {
        options.onError(
          options.lang === 'bn-BD'
            ? 'এই ডিভাইসে কোনো মাইক্রোফোন পাওয়া যায়নি।'
            : 'No microphone was detected on this device.'
        );
        options.onEnd();
      } else {
        // Fallback to native SpeechRecognition if recorder failed unexpectedly
        runBrowserSpeechFallback(options);
      }
    }
  })();

  return {
    stopAndTranscribe: () => stopRecording(),
    cancel: () => {
      canceled = true;
      stopped = true;
      if (recorder && recorder.state !== 'inactive') {
        try {
          recorder.stop();
        } catch {
          // ignore
        }
      }
      cleanupMedia();
    },
  };
}
