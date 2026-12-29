import { useState, useEffect, useRef, useCallback } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { useNavigate } from 'react-router-dom';
import {
  ChevronLeft, Loader2, RefreshCw, XCircle,
  Camera, CameraOff, SwitchCamera, FlipHorizontal2
} from 'lucide-react';
import jsQR from 'jsqr';
import { readPaymentCode } from '@/lib/checkout';
import { usePageTitle } from '@/hooks/usePageTitle';

type ScanStep = 'requesting' | 'scanning' | 'decoding' | 'failed' | 'camera_error';

export default function ScanToPay() {
  usePageTitle('Scan to Pay');
  const navigate = useNavigate();

  const [step, setStep] = useState<ScanStep>('requesting');
  const [errorMsg, setErrorMsg] = useState('');
  const [cameraErrorMsg, setCameraErrorMsg] = useState('');
  const [facingMode, setFacingMode] = useState<'environment' | 'user'>('environment');

  const videoRef = useRef<HTMLVideoElement>(null);
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const streamRef = useRef<MediaStream | null>(null);
  const rafRef = useRef<number | null>(null);
  const isProcessingRef = useRef(false);

  // ── Camera management ──────────────────────────────────────────
  const stopCamera = useCallback(() => {
    if (rafRef.current) {
      cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    if (streamRef.current) {
      streamRef.current.getTracks().forEach(t => t.stop());
      streamRef.current = null;
    }
    if (videoRef.current) {
      videoRef.current.srcObject = null;
    }
  }, []);

  const startCamera = useCallback(async (facing: 'environment' | 'user' = 'environment') => {
    stopCamera();
    setStep('requesting');
    setCameraErrorMsg('');

    // Constraint fallback chain for iOS/Android:
    // 1. Ideal facing + resolution  2. Just facing  3. Any video
    const constraintOptions: MediaStreamConstraints[] = [
      { video: { facingMode: { ideal: facing }, width: { ideal: 1280 }, height: { ideal: 720 } }, audio: false },
      { video: { facingMode: facing }, audio: false },
      { video: true, audio: false },
    ];

    let stream: MediaStream | null = null;
    let lastErr: any;
    for (const opts of constraintOptions) {
      try { stream = await navigator.mediaDevices.getUserMedia(opts); break; }
      catch (e) { lastErr = e; }
    }

    if (!stream) {
      const err = lastErr;
      console.error('Camera error:', err);
      setCameraErrorMsg(
        err?.name === 'NotAllowedError' ? 'Camera permission denied. Please allow camera access in your browser settings.'
        : err?.name === 'NotFoundError' ? 'No camera found on this device.'
        : err?.name === 'NotReadableError' ? 'Camera is already in use by another app.'
        : `Camera error: ${err?.message ?? 'Unknown error'}`
      );
      setStep('camera_error');
      return;
    }

    streamRef.current = stream;

    // Attach stream — videoRef is ALWAYS mounted (rendered at page root, never unmounted)
    // so this block executes reliably every time.
    const video = videoRef.current;
    if (video) {
      video.setAttribute('playsinline', 'true');
      video.setAttribute('webkit-playsinline', 'true');
      video.muted = true;
      video.srcObject = stream;
      // Try to play; on iOS autoplay may require user gesture but video will
      // still render once the element is visible.
      try { await video.play(); } catch { /* autoplay policy — renders on user gesture */ }
    }

    setStep('scanning');
  }, [stopCamera]);

  // Start camera on mount
  useEffect(() => {
    startCamera(facingMode);
    return () => stopCamera();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── QR scan loop ───────────────────────────────────────────────
  const scanFrame = useCallback(() => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (!video || !canvas || video.readyState < video.HAVE_ENOUGH_DATA) {
      rafRef.current = requestAnimationFrame(scanFrame);
      return;
    }

    canvas.width = video.videoWidth;
    canvas.height = video.videoHeight;
    const ctx = canvas.getContext('2d', { willReadFrequently: true });
    if (!ctx) { rafRef.current = requestAnimationFrame(scanFrame); return; }

    ctx.drawImage(video, 0, 0, canvas.width, canvas.height);
    const imageData = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const code = jsQR(imageData.data, imageData.width, imageData.height, {
      inversionAttempts: 'dontInvert',
    });

    if (code && code.data && !isProcessingRef.current) {
      isProcessingRef.current = true;
      handleQrDetected(code.data);
    } else {
      rafRef.current = requestAnimationFrame(scanFrame);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Start scan loop when step is 'scanning'
  useEffect(() => {
    if (step === 'scanning') {
      rafRef.current = requestAnimationFrame(scanFrame);
    } else {
      if (rafRef.current) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
    }
  }, [step, scanFrame]);

  // ── QR decode & session lookup ─────────────────────────────────
  const handleQrDetected = async (rawData: string) => {
    setStep('decoding');

    try {
      const id = readPaymentCode(rawData);
      if (!id) throw new Error('This is not a NetReward payment code.');
      stopCamera();
      // One payment page for links, codes and the desktop app.
      navigate(`/pay?session=${id}`, { replace: true });
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to read QR code. Please try again.');
      setStep('failed');
    }
  };

  const handleReset = () => {
    setErrorMsg('');
    isProcessingRef.current = false;
    startCamera(facingMode);
  };

  // ── Render ─────────────────────────────────────────────────────
  return (
    <motion.div
      className="min-h-screen bg-bg-primary flex flex-col pb-24"
      initial={{ opacity: 0 }}
      animate={{ opacity: 1 }}
    >
      {/*
        VIDEO ELEMENT — always mounted at the page root level.
        ROOT CAUSE FIX: The video element was previously inside the
        AnimatePresence conditional block (only rendered when step==='scanning').
        During startCamera(), step is 'requesting' → video element is UNMOUNTED
        → videoRef.current is null → stream never attached → blank screen.
        Fix: keep it always in the DOM, toggle visibility via CSS only.
      */}
      <div
        aria-hidden="true"
        style={{
          position: 'absolute',
          inset: 0,
          background: '#000',
          // Visible only during scanning/decoding — but NEVER unmounted
          visibility: (step === 'scanning' || step === 'decoding') ? 'visible' : 'hidden',
          zIndex: 0,
        }}
      >
        <video
          ref={videoRef}
          playsInline
          muted
          autoPlay
          style={{
            width: '100%',
            height: '100%',
            objectFit: 'cover',
            // Force own GPU compositing layer — prevents blank video inside
            // CSS-transformed parent (Framer Motion) on iOS Safari / Android WebView
            transform: 'translateZ(0)',
            WebkitTransform: 'translateZ(0)',
            display: 'block',
          }}
        />
      </div>

      {/* Hidden canvas for jsQR — always mounted too */}
      <canvas ref={canvasRef} style={{ display: 'none' }} />

      {/* Header */}
      <div className="flex items-center justify-between p-4 pt-8 z-10 relative">
        <button aria-label="Back"
          onClick={() => { stopCamera(); navigate(-1); }}
          className="p-2 bg-bg-secondary rounded-full"
        >
          <ChevronLeft size={20} className="text-text-primary" />
        </button>
        <h1 className="text-lg font-bold">Scan2Pay</h1>
        {step === 'scanning' ? (
          <button
            onClick={() => {
              const next = facingMode === 'environment' ? 'user' : 'environment';
              setFacingMode(next);
              startCamera(next);
            }}
            className="flex items-center gap-1.5 px-3 py-1.5 bg-bg-secondary rounded-full border border-glass-border"
            title={facingMode === 'environment' ? 'Switch to front camera' : 'Switch to rear camera'}
          >
            {facingMode === 'environment' ? (
              <>
                <SwitchCamera size={16} className="text-accent-primary" />
                <span className="text-[10px] font-bold text-accent-primary">Rear</span>
              </>
            ) : (
              <>
                <FlipHorizontal2 size={16} className="text-amber-400" />
                <span className="text-[10px] font-bold text-amber-400">Front</span>
              </>
            )}
          </button>
        ) : (
          <div className="w-10" />
        )}
      </div>

      <AnimatePresence mode="wait">

        {/* ── Requesting permission ── */}
        {step === 'requesting' && (
          <motion.div
            key="requesting"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-6"
          >
            <div className="w-20 h-20 bg-accent-primary/10 rounded-full flex items-center justify-center">
              <Camera size={36} className="text-accent-primary animate-pulse" />
            </div>
            <div>
              <h2 className="text-xl font-bold mb-2">Starting Camera</h2>
              <p className="text-sm text-text-secondary">Please allow camera access when prompted.</p>
            </div>
            <Loader2 size={24} className="animate-spin text-accent-primary" />
          </motion.div>
        )}

        {/* ── Camera error ── */}
        {step === 'camera_error' && (
          <motion.div
            key="camera_error"
            initial={{ opacity: 0, scale: 0.9 }} animate={{ opacity: 1, scale: 1 }}
            className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-6"
          >
            <div className="w-24 h-24 bg-amber-500/10 rounded-full flex items-center justify-center border-4 border-amber-500/20">
              <CameraOff size={44} className="text-amber-500" />
            </div>
            <div className="space-y-2">
              <h2 className="text-xl font-bold">Camera Unavailable</h2>
              <p className="text-sm text-text-secondary leading-relaxed max-w-xs mx-auto">{cameraErrorMsg}</p>
            </div>
            <div className="w-full space-y-3">
              <button
                onClick={() => startCamera(facingMode)}
                className="w-full py-4 bg-accent-primary text-primary-foreground font-bold rounded-xl flex items-center justify-center gap-2"
              >
                <RefreshCw size={18} /> Try Again
              </button>
              <button
                onClick={() => navigate(-1)}
                className="w-full py-3 bg-bg-secondary text-text-primary font-bold rounded-xl border border-glass-border"
              >
                Go Back
              </button>
            </div>
          </motion.div>
        )}

        {/* ── Scanning (live camera) ── */}
        {(step === 'scanning' || step === 'decoding') && (
          <motion.div
            key="scanning"
            initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }}
            className="flex-1 flex flex-col items-center justify-center relative"
          >

            {/* Overlay with viewfinder — on top of the always-mounted video */}
            <div className="relative z-10 flex flex-col items-center gap-8 px-6">
              <div className="text-center space-y-1">
                <h2 className="text-2xl font-bold text-white drop-shadow">Scan QR Code</h2>
                <p className="text-sm text-white/70 drop-shadow">Align the merchant's QR code within the frame</p>
              </div>

              {/* Viewfinder frame */}
              <div className="relative w-64 h-64">
                {/* Corner brackets */}
                <div className="absolute top-0 left-0 w-10 h-10 border-t-4 border-l-4 border-accent-primary rounded-tl-lg" />
                <div className="absolute top-0 right-0 w-10 h-10 border-t-4 border-r-4 border-accent-primary rounded-tr-lg" />
                <div className="absolute bottom-0 left-0 w-10 h-10 border-b-4 border-l-4 border-accent-primary rounded-bl-lg" />
                <div className="absolute bottom-0 right-0 w-10 h-10 border-b-4 border-r-4 border-accent-primary rounded-br-lg" />

                {/* Scan line */}
                {step === 'scanning' && (
                  <motion.div
                    className="absolute left-2 right-2 h-0.5 bg-accent-primary shadow-[0_0_12px_var(--accent-primary)]"
                    animate={{ top: ['8px', '248px', '8px'] }}
                    transition={{ duration: 2.2, repeat: Infinity, ease: 'linear' }}
                  />
                )}

                {/* Decoding spinner overlay */}
                {step === 'decoding' && (
                  <div className="absolute inset-0 flex items-center justify-center bg-black/40 rounded-lg">
                    <Loader2 size={40} className="text-accent-primary animate-spin" />
                  </div>
                )}
              </div>

              <div className="flex items-center gap-2 text-white font-medium bg-black/40 backdrop-blur-sm px-5 py-2.5 rounded-full border border-white/10">
                {step === 'decoding' ? (
                  <><Loader2 size={15} className="animate-spin" /><span className="text-sm">Reading QR code…</span></>
                ) : (
                  <><div className="w-2 h-2 bg-accent-primary rounded-full animate-pulse" /><span className="text-sm">Camera active — point at a QR code</span></>
                )}
              </div>
            </div>
          </motion.div>
        )}

        {/* ── Failed ── */}
        {step === 'failed' && (
          <motion.div
            key="failed"
            initial={{ opacity: 0, scale: 0.8 }} animate={{ opacity: 1, scale: 1 }}
            className="flex-1 flex flex-col items-center justify-center p-6 text-center space-y-6"
          >
            <div className="w-24 h-24 bg-red-500/10 rounded-full flex items-center justify-center border-4 border-red-500/20">
              <XCircle size={50} className="text-red-500" />
            </div>
            <div className="space-y-2">
              <h2 className="text-2xl font-bold">That didn't work</h2>
              <p className="text-sm text-text-secondary leading-relaxed">
                {errorMsg || 'We encountered an error while processing your payment. Please try again.'}
              </p>
            </div>
            <div className="w-full pt-4 space-y-3">
              <button
                onClick={handleReset}
                className="w-full py-4 bg-accent-primary text-primary-foreground font-bold rounded-xl shadow-lg shadow-accent-primary/20 flex items-center justify-center gap-2"
              >
                <RefreshCw size={18} /> Scan Again
              </button>
              <button
                onClick={() => navigate(-1)}
                className="w-full py-4 bg-bg-secondary text-text-primary font-bold rounded-xl border border-glass-border"
              >
                Cancel
              </button>
            </div>
          </motion.div>
        )}

      </AnimatePresence>

    </motion.div>
  );
}
