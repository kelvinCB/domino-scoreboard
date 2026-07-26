import { useCallback, useEffect, useRef, useState } from 'react';
import { Camera, CameraOff, Check, RefreshCw, X } from 'lucide-react';
import { detectPipsMultiScale, getStableCount } from './dominoVision';

const ERRORS = {
  NotAllowedError: 'Permiso denegado. Habilita la cámara para este sitio en los ajustes del navegador.',
  NotFoundError: 'No encontramos una cámara disponible en este dispositivo.',
  NotReadableError: 'Otra aplicación está usando la cámara. Ciérrala y vuelve a intentar.',
  SecurityError: 'El navegador bloqueó la cámara. Abre la app mediante HTTPS.',
};
const stopStream = (stream) => stream?.getTracks().forEach((track) => track.stop());

export default function PipScanner({ players, onClose, onUseScore }) {
  const videoRef = useRef(null);
  const canvasRef = useRef(null);
  const streamRef = useRef(null);
  const animationRef = useRef(0);
  const historyRef = useRef([]);
  const lastFrameRef = useRef(0);
  const [status, setStatus] = useState('idle');
  const [error, setError] = useState('');
  const [count, setCount] = useState(0);
  const [playerId, setPlayerId] = useState(players[0]?.id ?? '');
  const [isPortrait, setIsPortrait] = useState(() => window.matchMedia?.('(orientation: portrait)').matches ?? true);

  const stopCamera = useCallback(() => {
    cancelAnimationFrame(animationRef.current);
    stopStream(streamRef.current);
    streamRef.current = null;
    if (videoRef.current) videoRef.current.srcObject = null;
  }, []);

  const analyze = useCallback((timestamp) => {
    const video = videoRef.current;
    const canvas = canvasRef.current;
    if (video && canvas && video.readyState >= 2 && timestamp - lastFrameRef.current >= 140) {
      lastFrameRef.current = timestamp;
      const targetAspect = 16 / 9;
      let sourceX = 0;
      let sourceY = 0;
      let sourceWidth = video.videoWidth;
      let sourceHeight = video.videoHeight;
      const sourceIsLandscape = sourceWidth >= sourceHeight;
      if (sourceIsLandscape) {
        if (sourceWidth / sourceHeight > targetAspect) {
          const croppedWidth = sourceHeight * targetAspect;
          sourceX = (sourceWidth - croppedWidth) / 2;
          sourceWidth = croppedWidth;
        } else {
          const croppedHeight = sourceWidth / targetAspect;
          sourceY = (sourceHeight - croppedHeight) / 2;
          sourceHeight = croppedHeight;
        }
      }
      const width = Math.min(sourceIsLandscape ? 480 : 360, Math.round(sourceWidth));
      const height = sourceIsLandscape
        ? Math.round(width / targetAspect)
        : Math.round((sourceHeight / sourceWidth) * width);
      canvas.width = width;
      canvas.height = height;
      const context = canvas.getContext('2d', { willReadFrequently: true });
      context.drawImage(video, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, width, height);
      const pips = detectPipsMultiScale(context.getImageData(0, 0, width, height));
      const stable = getStableCount(historyRef.current, pips.length);
      historyRef.current = stable.history;
      setCount(stable.count);
      context.drawImage(video, sourceX, sourceY, sourceWidth, sourceHeight, 0, 0, width, height);
      context.strokeStyle = '#22c55e';
      context.lineWidth = 2;
      pips.forEach((pip) => {
        context.beginPath();
        context.arc(pip.x, pip.y, Math.max(pip.radius + 3, 5), 0, Math.PI * 2);
        context.stroke();
      });
    }
    animationRef.current = requestAnimationFrame(analyze);
  }, []);

  const startCamera = useCallback(async () => {
    stopCamera();
    setError('');
    setStatus('starting');
    setCount(0);
    historyRef.current = [];
    if (!window.isSecureContext) {
      setStatus('error');
      setError('La cámara requiere HTTPS. Abre la versión segura de esta app.');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia) {
      setStatus('error');
      setError('Este navegador no permite usar la cámara. Prueba Safari o Chrome actualizado.');
      return;
    }
    try {
      let stream;
      try {
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: { exact: 'environment' },
            width: { ideal: 1920 },
            height: { ideal: 1080 },
            aspectRatio: { ideal: 16 / 9 },
          },
        });
      } catch (cameraError) {
        if (cameraError.name !== 'OverconstrainedError') throw cameraError;
        stream = await navigator.mediaDevices.getUserMedia({
          audio: false,
          video: {
            facingMode: 'environment',
            width: { ideal: 1920 },
            height: { ideal: 1080 },
            aspectRatio: { ideal: 16 / 9 },
          },
        });
      }
      streamRef.current = stream;
      videoRef.current.srcObject = stream;
      await videoRef.current.play();
      stream.getVideoTracks()[0]?.addEventListener('ended', () => {
        setStatus('error');
        setError('La cámara se desconectó. Pulsa “Reintentar” para activarla de nuevo.');
      });
      setStatus('scanning');
      animationRef.current = requestAnimationFrame(analyze);
    } catch (cameraError) {
      setStatus('error');
      setError(ERRORS[cameraError.name] ?? 'No pudimos iniciar la cámara. Revisa los permisos e inténtalo otra vez.');
    }
  }, [analyze, stopCamera]);

  useEffect(() => stopCamera, [stopCamera]);

  useEffect(() => {
    const orientation = window.matchMedia?.('(orientation: portrait)');
    if (!orientation) return undefined;
    const updateOrientation = (event) => setIsPortrait(event.matches);
    orientation.addEventListener?.('change', updateOrientation);
    return () => orientation.removeEventListener?.('change', updateOrientation);
  }, []);

  const close = () => {
    stopCamera();
    onClose();
  };
  const useScore = () => {
    stopCamera();
    onUseScore(playerId, count);
  };

  return (
    <div className="camera-backdrop" role="presentation">
      <section className="camera-modal" role="dialog" aria-modal="true" aria-labelledby="camera-title">
        <header className="camera-header">
          <div><span>Conteo en el dispositivo</span><h2 id="camera-title">Escanear fichas</h2></div>
          <button className="camera-close" onClick={close} aria-label="Cerrar cámara"><X /></button>
        </header>
        <div className="camera-stage">
          <video ref={videoRef} className="camera-video" playsInline muted aria-label="Vista de la cámara" />
          <canvas ref={canvasRef} className="camera-overlay" aria-hidden="true" />
          {status !== 'scanning' && (
            <div className="camera-empty">
              {status === 'error' ? <CameraOff size={46} /> : <Camera size={46} />}
              {status === 'idle' && <p>Apunta a todas las fichas y mantén el teléfono quieto.</p>}
              {status === 'starting' && <p>Activando cámara…</p>}
              {status === 'error' && <p role="alert">{error}</p>}
              {status !== 'starting' && (
                <button className="camera-primary" onClick={startCamera}>
                  {status === 'error' ? <RefreshCw size={20} /> : <Camera size={20} />}
                  {status === 'error' ? 'Reintentar' : 'Activar cámara'}
                </button>
              )}
            </div>
          )}
          {status === 'scanning' && (
            <>
              <div className="scan-guide" aria-hidden="true"><i /><i /><i /><i /></div>
              {isPortrait && <div className="orientation-hint">Gira el teléfono para ver más fichas</div>}
            </>
          )}
        </div>
        <div className="camera-result" aria-live="polite" aria-atomic="true">
          <span>Puntos visibles</span><strong>{count}</strong>
          <small>Los círculos verdes indican las pintas detectadas.</small>
        </div>
        <div className="camera-tips"><span>Formato horizontal</span><span>Buena luz</span><span>Vista perpendicular</span></div>
        <div className="camera-actions">
          <label htmlFor="camera-player">Agregar a
            <select id="camera-player" value={playerId} onChange={(event) => setPlayerId(event.target.value)}>
              {players.map((player) => <option key={player.id} value={player.id}>{player.name}</option>)}
            </select>
          </label>
          <button className="camera-use-score" onClick={useScore} disabled={status !== 'scanning'}>
            <Check size={20} /> Usar {count} puntos
          </button>
        </div>
        <p className="camera-privacy">Privacidad: las imágenes se procesan en tu teléfono y nunca se suben.</p>
      </section>
    </div>
  );
}
